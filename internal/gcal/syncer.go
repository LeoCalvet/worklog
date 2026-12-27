package gcal

import (
	"context"
	"errors"
	"fmt"
	"html"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/storage"
)

// Syncer orchestrates OAuth 2.0 loopback authentication and unidirectional push sync to Google Calendar.
type Syncer struct {
	store           *storage.Store
	tokens          TokenStore
	client          *Client
	openURL         func(string) error
	onStatusChanged func(domain.GoogleSyncStatus)
	nowFn           func() time.Time

	mu             sync.Mutex
	authCancel     context.CancelFunc
	authServer     *http.Server
	authInProgress bool

	syncMu       sync.Mutex
	asyncPending bool
	asyncRunning bool
	bgWG         sync.WaitGroup
}

func NewSyncer(
	store *storage.Store,
	tokens TokenStore,
	client *Client,
	openURL func(string) error,
	onStatusChanged func(domain.GoogleSyncStatus),
) *Syncer {
	if client == nil {
		client = NewClient()
	}
	return &Syncer{
		store:           store,
		tokens:          tokens,
		client:          client,
		openURL:         openURL,
		onStatusChanged: onStatusChanged,
		nowFn:           time.Now,
	}
}

func (s *Syncer) SetOpenURL(fn func(string) error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.openURL = fn
}

func (s *Syncer) SetOnStatusChanged(fn func(domain.GoogleSyncStatus)) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.onStatusChanged = fn
}

func (s *Syncer) SetClock(fn func() time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.nowFn = fn
}

func (s *Syncer) now() time.Time {
	s.mu.Lock()
	fn := s.nowFn
	s.mu.Unlock()
	return fn()
}

func (s *Syncer) notifyStatus() {
	s.mu.Lock()
	cb := s.onStatusChanged
	s.mu.Unlock()
	if cb == nil {
		return
	}
	if st, err := s.Status(); err == nil {
		cb(st)
	}
}

// Status returns a safe UI snapshot (never exposing ClientSecret or OAuth tokens).
func (s *Syncer) Status() (domain.GoogleSyncStatus, error) {
	creds, err := s.tokens.Load()
	if err != nil {
		return domain.GoogleSyncStatus{}, err
	}
	cfg, err := s.store.GetSettings()
	if err != nil {
		cfg = domain.DefaultSettings()
	}

	includeLocal := creds.IsConnected()
	pending, err := s.store.CountPendingSync(includeLocal)
	if err != nil {
		pending = 0
	}

	s.mu.Lock()
	authRunning := s.authInProgress
	s.mu.Unlock()

	return domain.GoogleSyncStatus{
		Configured:           creds.HasClient(),
		ClientID:             creds.ClientID,
		HasClientSecret:      strings.TrimSpace(creds.ClientSecret) != "",
		Connected:            creds.IsConnected(),
		AuthInProgress:       authRunning,
		AccountEmail:         creds.AccountEmail,
		SelectedCalendarID:   cfg.GoogleCalendarID,
		SelectedCalendarName: cfg.GoogleCalendarName,
		SyncEnabled:          cfg.GoogleSyncEnabled,
		PendingCount:         pending,
		LastSyncAt:           creds.LastSyncAt,
		LastSyncError:        creds.LastSyncError,
	}, nil
}

// SaveCredentials stores the user's Google OAuth Client ID and optional Client Secret locally (0600).
// Passing an empty clientSecret preserves any already-stored secret when the clientID is unchanged.
func (s *Syncer) SaveCredentials(clientID, clientSecret string) (domain.GoogleSyncStatus, error) {
	clientID = strings.TrimSpace(clientID)
	clientSecret = strings.TrimSpace(clientSecret)
	if clientID == "" {
		return domain.GoogleSyncStatus{}, errors.New("client ID is required")
	}

	creds, err := s.tokens.Load()
	if err != nil {
		creds = Credentials{}
	}

	if creds.ClientID != clientID {
		// Switching OAuth clients invalidates old tokens.
		creds.AccessToken = ""
		creds.RefreshToken = ""
		creds.Expiry = time.Time{}
		creds.AccountEmail = ""
		creds.ClientSecret = clientSecret
	} else if clientSecret != "" {
		creds.ClientSecret = clientSecret
	}
	creds.ClientID = clientID
	creds.LastSyncError = ""

	if err := s.tokens.Save(creds); err != nil {
		return domain.GoogleSyncStatus{}, err
	}
	s.notifyStatus()
	return s.Status()
}

// ImportCredentialsJSON parses a downloaded Google Cloud credentials.json and saves it locally.
func (s *Syncer) ImportCredentialsJSON(rawJSON string) (domain.GoogleSyncStatus, error) {
	clientID, clientSecret, err := ParseGoogleCredentialsJSON([]byte(rawJSON))
	if err != nil {
		return domain.GoogleSyncStatus{}, err
	}
	return s.SaveCredentials(clientID, clientSecret)
}

// StartAuth launches a temporary loopback HTTP server on 127.0.0.1 and opens Google's OAuth consent screen.
// It returns the authorization URL so callers (or tests) can also inspect or open it manually.
func (s *Syncer) StartAuth() (string, error) {
	creds, err := s.tokens.Load()
	if err != nil {
		return "", err
	}
	if !creds.HasClient() {
		return "", errors.New("configure Google OAuth Client ID before connecting")
	}

	// Cancel any previously running auth attempt cleanly.
	s.CancelAuth()

	verifier, challenge, err := GeneratePKCE()
	if err != nil {
		return "", fmt.Errorf("generate PKCE: %w", err)
	}
	state, err := randomBase64URL(24)
	if err != nil {
		return "", fmt.Errorf("generate state: %w", err)
	}

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return "", fmt.Errorf("bind loopback callback server: %w", err)
	}
	redirectURI := fmt.Sprintf("http://%s/callback", ln.Addr().String())
	authURL := s.client.BuildAuthURL(creds.ClientID, redirectURI, state, challenge)

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	mux := http.NewServeMux()
	srv := &http.Server{Handler: mux}

	var finishOnce sync.Once
	finish := func() {
		finishOnce.Do(func() {
			s.mu.Lock()
			if s.authServer == srv {
				s.authServer = nil
				s.authCancel = nil
				s.authInProgress = false
			}
			s.mu.Unlock()
			cancel()
			go func() {
				shutCtx, shutCancel := context.WithTimeout(context.Background(), 2*time.Second)
				defer shutCancel()
				_ = srv.Shutdown(shutCtx)
			}()
			s.notifyStatus()
		})
	}

	mux.HandleFunc("/callback", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		lang := domain.LangEN
		if cfg, cfgErr := s.store.GetSettings(); cfgErr == nil {
			lang = cfg.Language
		}

		if errCode := q.Get("error"); errCode != "" {
			s.recordError("OAuth denied: " + errCode)
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(authResultHTML(lang, false, errCode)))
			finish()
			return
		}
		if q.Get("state") != state {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(authResultHTML(lang, false, "invalid OAuth state")))
			return
		}
		code := q.Get("code")
		if code == "" {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(authResultHTML(lang, false, "missing authorization code")))
			return
		}

		exCtx, exCancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer exCancel()

		tok, exErr := s.client.ExchangeCode(exCtx, creds.ClientID, creds.ClientSecret, code, verifier, redirectURI)
		if exErr != nil {
			s.recordError(exErr.Error())
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusBadGateway)
			_, _ = w.Write([]byte(authResultHTML(lang, false, exErr.Error())))
			finish()
			return
		}

		latest, _ := s.tokens.Load()
		latest.ClientID = creds.ClientID
		latest.ClientSecret = creds.ClientSecret
		latest.AccessToken = tok.AccessToken
		if tok.RefreshToken != "" {
			latest.RefreshToken = tok.RefreshToken
		}
		expiresIn := tok.ExpiresIn
		if expiresIn <= 0 {
			expiresIn = 3600
		}
		latest.Expiry = s.now().Add(time.Duration(expiresIn) * time.Second)
		latest.LastSyncError = ""

		// Fetch calendar list right away to discover account email and default destination calendar.
		cals, primaryEmail, calErr := s.client.ListCalendars(exCtx, latest.AccessToken)
		if calErr == nil {
			if primaryEmail != "" {
				latest.AccountEmail = primaryEmail
			}
			if cfg, cfgErr := s.store.GetSettings(); cfgErr == nil {
				if cfg.GoogleCalendarID == "" && len(cals) > 0 {
					cfg.GoogleCalendarID = cals[0].ID
					cfg.GoogleCalendarName = cals[0].Summary
				}
				cfg.GoogleSyncEnabled = true
				_ = s.store.SaveSettings(cfg)
			}
		}

		if saveErr := s.tokens.Save(latest); saveErr != nil {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(authResultHTML(lang, false, saveErr.Error())))
			finish()
			return
		}

		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write([]byte(authResultHTML(lang, true, latest.AccountEmail)))
		finish()
	})

	s.mu.Lock()
	s.authServer = srv
	s.authCancel = cancel
	s.authInProgress = true
	openFn := s.openURL
	s.mu.Unlock()
	s.notifyStatus()

	s.bgWG.Add(1)
	go func() {
		defer s.bgWG.Done()
		_ = srv.Serve(ln)
	}()

	s.bgWG.Add(1)
	go func() {
		defer s.bgWG.Done()
		<-ctx.Done()
		finish()
	}()

	if openFn != nil {
		if err := openFn(authURL); err != nil {
			// Keep loopback server alive so user can still open the returned URL manually if browser launch failed.
			return authURL, nil
		}
	}

	return authURL, nil
}

// CancelAuth stops any in-progress OAuth loopback server cleanly.
func (s *Syncer) CancelAuth() {
	s.mu.Lock()
	cancel := s.authCancel
	srv := s.authServer
	s.authCancel = nil
	s.authServer = nil
	s.authInProgress = false
	s.mu.Unlock()

	if cancel != nil {
		cancel()
	}
	if srv != nil {
		shutCtx, shutCancel := context.WithTimeout(context.Background(), time.Second)
		defer shutCancel()
		_ = srv.Shutdown(shutCtx)
	}
}

// Disconnect clears stored OAuth access/refresh tokens while keeping Client ID/Secret so reconnecting is 1 click.
func (s *Syncer) Disconnect() (domain.GoogleSyncStatus, error) {
	s.CancelAuth()
	creds, err := s.tokens.Load()
	if err != nil {
		creds = Credentials{}
	}
	creds.AccessToken = ""
	creds.RefreshToken = ""
	creds.Expiry = time.Time{}
	creds.AccountEmail = ""
	creds.LastSyncError = ""
	if err := s.tokens.Save(creds); err != nil {
		return domain.GoogleSyncStatus{}, err
	}
	if cfg, err := s.store.GetSettings(); err == nil {
		cfg.GoogleSyncEnabled = false
		_ = s.store.SaveSettings(cfg)
	}
	s.notifyStatus()
	return s.Status()
}

// ListCalendars returns the user's writable Google Calendars (refreshing access token if expired).
func (s *Syncer) ListCalendars(ctx context.Context) ([]domain.GoogleCalendarInfo, error) {
	tok, err := s.validAccessToken(ctx)
	if err != nil {
		return nil, err
	}
	cals, primaryEmail, err := s.client.ListCalendars(ctx, tok)
	if err != nil {
		s.recordError(err.Error())
		return nil, err
	}
	if primaryEmail != "" {
		if creds, lErr := s.tokens.Load(); lErr == nil && creds.AccountEmail != primaryEmail {
			creds.AccountEmail = primaryEmail
			_ = s.tokens.Save(creds)
		}
	}
	return cals, nil
}

// SelectCalendar sets the destination calendar for pushed Worklog events.
func (s *Syncer) SelectCalendar(calendarID, calendarName string) (domain.GoogleSyncStatus, error) {
	cfg, err := s.store.GetSettings()
	if err != nil {
		return domain.GoogleSyncStatus{}, err
	}
	cfg.GoogleCalendarID = strings.TrimSpace(calendarID)
	cfg.GoogleCalendarName = strings.TrimSpace(calendarName)
	if err := s.store.SaveSettings(cfg); err != nil {
		return domain.GoogleSyncStatus{}, err
	}
	s.notifyStatus()
	return s.Status()
}

// SetSyncEnabled toggles automatic push syncing to Google Calendar.
func (s *Syncer) SetSyncEnabled(enabled bool) (domain.GoogleSyncStatus, error) {
	cfg, err := s.store.GetSettings()
	if err != nil {
		return domain.GoogleSyncStatus{}, err
	}
	cfg.GoogleSyncEnabled = enabled
	if err := s.store.SaveSettings(cfg); err != nil {
		return domain.GoogleSyncStatus{}, err
	}
	s.notifyStatus()
	if enabled {
		s.TriggerAsync()
	}
	return s.Status()
}

// OnEntryCreated marks a newly created entry as pending_create and triggers async push when sync is enabled.
func (s *Syncer) OnEntryCreated(entryID int64) {
	cfg, err := s.store.GetSettings()
	if err != nil || !cfg.GoogleSyncEnabled || cfg.GoogleCalendarID == "" {
		return
	}
	creds, err := s.tokens.Load()
	if err != nil || !creds.IsConnected() {
		return
	}
	_ = s.store.MarkEntryPendingCreate(entryID)
	s.TriggerAsync()
}

// OnEntryMutated triggers async push after an entry is updated or soft-deleted.
func (s *Syncer) OnEntryMutated(entryID int64) {
	cfg, err := s.store.GetSettings()
	if err != nil || !cfg.GoogleSyncEnabled || cfg.GoogleCalendarID == "" {
		return
	}
	creds, err := s.tokens.Load()
	if err != nil || !creds.IsConnected() {
		return
	}
	if entryID > 0 {
		_ = s.store.MarkEntryPendingCreate(entryID)
	}
	s.TriggerAsync()
}

// TriggerAsync schedules a coalesced background sync pass without blocking UI calls.
func (s *Syncer) TriggerAsync() {
	s.syncMu.Lock()
	if s.asyncRunning {
		s.asyncPending = true
		s.syncMu.Unlock()
		return
	}
	s.asyncRunning = true
	s.asyncPending = false
	s.syncMu.Unlock()

	s.bgWG.Add(1)
	go func() {
		defer s.bgWG.Done()
		for {
			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			_, _ = s.SyncPending(ctx, false)
			cancel()

			s.syncMu.Lock()
			if s.asyncPending {
				s.asyncPending = false
				s.syncMu.Unlock()
				continue
			}
			s.asyncRunning = false
			s.syncMu.Unlock()
			return
		}
	}()
}

// SyncPending pushes pending creates, updates, and deletes to the selected Google Calendar.
// When includeLocal is true (manual "Sync pending" button), unsynced local entries are pushed too.
func (s *Syncer) SyncPending(ctx context.Context, includeLocal bool) (domain.GoogleSyncResult, error) {
	cfg, err := s.store.GetSettings()
	if err != nil {
		return domain.GoogleSyncResult{}, err
	}
	if cfg.GoogleCalendarID == "" {
		return domain.GoogleSyncResult{}, errors.New("no destination Google Calendar selected")
	}

	token, err := s.validAccessToken(ctx)
	if err != nil {
		s.recordError(err.Error())
		return domain.GoogleSyncResult{Error: err.Error()}, err
	}

	entries, err := s.store.ListEntriesForSync(includeLocal)
	if err != nil {
		return domain.GoogleSyncResult{}, err
	}

	var res domain.GoogleSyncResult
	var firstErr error

	for _, entry := range entries {
		switch {
		case entry.DeletedAt != "" && entry.SyncStatus == domain.SyncStatusPendingDelete:
			if entry.GoogleEventID != "" {
				if _, delErr := s.client.DeleteEvent(ctx, token, cfg.GoogleCalendarID, entry.GoogleEventID); delErr != nil {
					res.Failed++
					if firstErr == nil {
						firstErr = delErr
					}
					continue
				}
			}
			if purgeErr := s.store.PurgeDeletedEntry(entry.ID); purgeErr != nil {
				res.Failed++
				if firstErr == nil {
					firstErr = purgeErr
				}
				continue
			}
			res.Deleted++

		case entry.GoogleEventID != "" && entry.SyncStatus == domain.SyncStatusPendingUpdate:
			payload := FormatEvent(entry)
			status, updErr := s.client.UpdateEvent(ctx, token, cfg.GoogleCalendarID, entry.GoogleEventID, payload)
			if updErr != nil {
				// Self-heal if event was deleted remotely or user switched destination calendar.
				if status == http.StatusNotFound || status == http.StatusGone {
					newID, crErr := s.client.CreateEvent(ctx, token, cfg.GoogleCalendarID, payload)
					if crErr != nil {
						res.Failed++
						if firstErr == nil {
							firstErr = crErr
						}
						continue
					}
					if markErr := s.store.MarkEntrySynced(entry.ID, newID); markErr != nil {
						res.Failed++
						if firstErr == nil {
							firstErr = markErr
						}
						continue
					}
					res.Created++
					continue
				}
				res.Failed++
				if firstErr == nil {
					firstErr = updErr
				}
				continue
			}
			if markErr := s.store.MarkEntrySynced(entry.ID, entry.GoogleEventID); markErr != nil {
				res.Failed++
				if firstErr == nil {
					firstErr = markErr
				}
				continue
			}
			res.Updated++

		default:
			// pending_create or local
			payload := FormatEvent(entry)
			eventID, crErr := s.client.CreateEvent(ctx, token, cfg.GoogleCalendarID, payload)
			if crErr != nil {
				res.Failed++
				if firstErr == nil {
					firstErr = crErr
				}
				continue
			}
			if markErr := s.store.MarkEntrySynced(entry.ID, eventID); markErr != nil {
				res.Failed++
				if firstErr == nil {
					firstErr = markErr
				}
				continue
			}
			res.Created++
		}
	}

	if creds, lErr := s.tokens.Load(); lErr == nil {
		if firstErr != nil {
			res.Error = firstErr.Error()
			creds.LastSyncError = firstErr.Error()
		} else {
			creds.LastSyncError = ""
			creds.LastSyncAt = domain.FormatTime(s.now())
		}
		_ = s.tokens.Save(creds)
	}
	s.notifyStatus()
	return res, firstErr
}

// Shutdown cancels any open loopback auth server and waits for active background sync jobs.
func (s *Syncer) Shutdown() {
	s.CancelAuth()
	s.bgWG.Wait()
}

func (s *Syncer) validAccessToken(ctx context.Context) (string, error) {
	creds, err := s.tokens.Load()
	if err != nil {
		return "", err
	}
	if !creds.IsConnected() {
		return "", errors.New("google account is not connected")
	}
	if creds.AccessToken != "" && !creds.Expiry.IsZero() && creds.Expiry.After(s.now().Add(60*time.Second)) {
		return creds.AccessToken, nil
	}
	if creds.RefreshToken == "" {
		if creds.AccessToken != "" {
			return creds.AccessToken, nil
		}
		return "", errors.New("google OAuth token expired; please reconnect")
	}

	tok, err := s.client.RefreshToken(ctx, creds.ClientID, creds.ClientSecret, creds.RefreshToken)
	if err != nil {
		return "", err
	}
	creds.AccessToken = tok.AccessToken
	if tok.RefreshToken != "" {
		creds.RefreshToken = tok.RefreshToken
	}
	expiresIn := tok.ExpiresIn
	if expiresIn <= 0 {
		expiresIn = 3600
	}
	creds.Expiry = s.now().Add(time.Duration(expiresIn) * time.Second)
	if err := s.tokens.Save(creds); err != nil {
		return "", err
	}
	return creds.AccessToken, nil
}

func (s *Syncer) recordError(msg string) {
	if creds, err := s.tokens.Load(); err == nil {
		creds.LastSyncError = msg
		_ = s.tokens.Save(creds)
	}
	s.notifyStatus()
}

func authResultHTML(lang string, ok bool, detail string) string {
	safeDetail := html.EscapeString(detail)
	title := "Worklog — Google Calendar"
	var heading, body string
	if ok {
		if lang == domain.LangPTBR {
			heading = "Conectado ao Google Agenda"
			body = "Tudo certo! Você já pode fechar esta aba e voltar para o Worklog."
		} else {
			heading = "Connected to Google Calendar"
			body = "All set! You can close this tab and return to Worklog."
		}
		if safeDetail != "" {
			body += " (" + safeDetail + ")"
		}
	} else {
		if lang == domain.LangPTBR {
			heading = "Falha ao conectar"
			body = "Não foi possível concluir a autenticação: " + safeDetail
		} else {
			heading = "Connection failed"
			body = "Could not complete Google authentication: " + safeDetail
		}
	}

	accent := "#299F4A"
	if !ok {
		accent = "#DC4C3E"
	}

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="%s">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>%s</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #FCFAF8; color: #202020; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 24px; }
  .card { max-width: 440px; background: #FFFFFF; border: 1px solid #E5E5E5; border-top: 3px solid %s; border-radius: 10px; padding: 28px; }
  h1 { margin: 0 0 8px; font-size: 20px; }
  p { margin: 0; font-size: 14px; color: #555555; line-height: 1.5; }
</style>
</head>
<body>
  <div class="card">
    <h1>%s</h1>
    <p>%s</p>
  </div>
</body>
</html>`, lang, title, accent, heading, body)
}
