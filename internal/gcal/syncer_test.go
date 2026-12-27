package gcal

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
	"github.com/LeoCalvet/worklog/internal/storage"
)

func TestParseGoogleCredentialsJSON(t *testing.T) {
	installed := `{"installed":{"client_id":"cid-1.apps.googleusercontent.com","client_secret":"sec-1"}}`
	id, sec, err := ParseGoogleCredentialsJSON([]byte(installed))
	if err != nil || id != "cid-1.apps.googleusercontent.com" || sec != "sec-1" {
		t.Fatalf("installed parse failed: id=%q sec=%q err=%v", id, sec, err)
	}

	web := `{"web":{"client_id":"cid-2","client_secret":"sec-2"}}`
	id, sec, err = ParseGoogleCredentialsJSON([]byte(web))
	if err != nil || id != "cid-2" || sec != "sec-2" {
		t.Fatalf("web parse failed: id=%q sec=%q err=%v", id, sec, err)
	}

	flat := `{"client_id":"cid-3","client_secret":"sec-3"}`
	id, sec, err = ParseGoogleCredentialsJSON([]byte(flat))
	if err != nil || id != "cid-3" || sec != "sec-3" {
		t.Fatalf("flat parse failed: id=%q sec=%q err=%v", id, sec, err)
	}

	if _, _, err := ParseGoogleCredentialsJSON([]byte(`{}`)); err == nil {
		t.Fatalf("expected error on missing client_id")
	}
}

func TestFileTokenStorePermissionsAndRoundTrip(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "nested", "google_oauth.json")
	store := NewFileTokenStore(path)

	want := Credentials{
		ClientID:     "cid-test",
		ClientSecret: "secret-test",
		AccessToken:  "access-1",
		RefreshToken: "refresh-1",
		Expiry:       time.Now().Add(time.Hour).Truncate(time.Second),
		AccountEmail: "user@example.com",
	}
	if err := store.Save(want); err != nil {
		t.Fatalf("save: %v", err)
	}

	info, err := os.Stat(path)
	if err != nil {
		t.Fatalf("stat: %v", err)
	}
	if perm := info.Mode().Perm(); perm != 0o600 {
		t.Fatalf("expected 0600 permissions on token file, got %o", perm)
	}

	got, err := store.Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if got.ClientID != want.ClientID || got.ClientSecret != want.ClientSecret || got.RefreshToken != want.RefreshToken || got.AccountEmail != want.AccountEmail {
		t.Fatalf("round-trip mismatch: got=%+v want=%+v", got, want)
	}
}

func TestFormatEventSummaryAndBody(t *testing.T) {
	now := time.Date(2026, 12, 27, 10, 0, 0, 0, time.UTC)
	entry := domain.TimeEntry{
		ID:            42,
		Description:   "Go concurrency",
		ProjectName:   "Study",
		Mode:          domain.ModePomodoro,
		PomodoroCount: 2,
		StartedAt:     domain.FormatTime(now),
		EndedAt:       domain.FormatTime(now.Add(50 * time.Minute)),
		Tags: []domain.Tag{
			{Name: "focus"},
			{Name: "go"},
		},
	}

	payload := FormatEvent(entry)
	if payload.Summary != "[Study] Go concurrency" {
		t.Fatalf("unexpected summary: %q", payload.Summary)
	}
	if !strings.Contains(payload.Description, "Pomodoro (2 cycles)") || !strings.Contains(payload.Description, "#focus #go") {
		t.Fatalf("unexpected description: %q", payload.Description)
	}
	if payload.ExtendedProperties == nil || payload.ExtendedProperties.Private["worklogEntryId"] != "42" {
		t.Fatalf("expected worklogEntryId extended property, got %+v", payload.ExtendedProperties)
	}

	// No project falls back to plain description
	noProj := FormatEvent(domain.TimeEntry{Description: "Inbox review", Mode: domain.ModeStopwatch})
	if noProj.Summary != "Inbox review" {
		t.Fatalf("expected plain description, got %q", noProj.Summary)
	}

	// Empty project and empty description
	empty := FormatEvent(domain.TimeEntry{Mode: domain.ModeStopwatch})
	if empty.Summary != "Worklog session" {
		t.Fatalf("expected fallback title, got %q", empty.Summary)
	}
}

type mockGoogleServer struct {
	mu              sync.Mutex
	tokenRequests   []url.Values
	createdEvents   map[string]CalendarEventPayload
	updatedEvents   map[string]CalendarEventPayload
	deletedEvents   []string
	nextEventSeq    int
	failNextCreate  bool
	missingOnPatch  bool
	refreshCount    int
}

func newMockGoogleServer(t *testing.T) (*mockGoogleServer, *httptest.Server) {
	t.Helper()
	m := &mockGoogleServer{
		createdEvents: make(map[string]CalendarEventPayload),
		updatedEvents: make(map[string]CalendarEventPayload),
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/token" && r.Method == http.MethodPost:
			_ = r.ParseForm()
			m.mu.Lock()
			m.tokenRequests = append(m.tokenRequests, r.Form)
			grant := r.Form.Get("grant_type")
			if grant == "refresh_token" {
				m.refreshCount++
			}
			m.mu.Unlock()

			w.Header().Set("Content-Type", "application/json")
			if grant == "authorization_code" {
				_ = json.NewEncoder(w).Encode(TokenResponse{
					AccessToken:  "access-initial",
					RefreshToken: "refresh-persistent",
					ExpiresIn:    3600,
					TokenType:    "Bearer",
				})
				return
			}
			if grant == "refresh_token" {
				_ = json.NewEncoder(w).Encode(TokenResponse{
					AccessToken: "access-refreshed",
					ExpiresIn:   3600,
					TokenType:   "Bearer",
				})
				return
			}
			w.WriteHeader(http.StatusBadRequest)

		case r.URL.Path == "/calendar/v3/users/me/calendarList" && r.Method == http.MethodGet:
			if r.Header.Get("Authorization") == "" {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{
				"items": [
					{"id":"readonly@example.com","summary":"Holidays","accessRole":"reader"},
					{"id":"leo@example.com","summary":"leo@example.com","primary":true,"accessRole":"owner","backgroundColor":"#246FE0"},
					{"id":"worklog-cal@group.calendar.google.com","summary":"Worklog","primary":false,"accessRole":"owner","backgroundColor":"#DC4C3E"}
				]
			}`))

		case strings.HasPrefix(r.URL.Path, "/calendar/v3/calendars/") && strings.HasSuffix(r.URL.Path, "/events") && r.Method == http.MethodPost:
			var payload CalendarEventPayload
			if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			m.mu.Lock()
			if m.failNextCreate {
				m.failNextCreate = false
				m.mu.Unlock()
				w.WriteHeader(http.StatusServiceUnavailable)
				_, _ = w.Write([]byte(`{"error":{"code":503,"message":"temporary outage"}}`))
				return
			}
			m.nextEventSeq++
			id := "evt-" + string(rune('0'+m.nextEventSeq))
			m.createdEvents[id] = payload
			m.mu.Unlock()

			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]string{"id": id})

		case strings.HasPrefix(r.URL.Path, "/calendar/v3/calendars/") && strings.Contains(r.URL.Path, "/events/") && r.Method == http.MethodPatch:
			parts := strings.Split(r.URL.Path, "/events/")
			eventID := parts[len(parts)-1]
			var payload CalendarEventPayload
			if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			m.mu.Lock()
			if m.missingOnPatch {
				m.missingOnPatch = false
				m.mu.Unlock()
				w.WriteHeader(http.StatusNotFound)
				_, _ = w.Write([]byte(`{"error":{"code":404,"message":"not found"}}`))
				return
			}
			m.updatedEvents[eventID] = payload
			m.mu.Unlock()
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]string{"id": eventID})

		case strings.HasPrefix(r.URL.Path, "/calendar/v3/calendars/") && strings.Contains(r.URL.Path, "/events/") && r.Method == http.MethodDelete:
			parts := strings.Split(r.URL.Path, "/events/")
			eventID := parts[len(parts)-1]
			m.mu.Lock()
			m.deletedEvents = append(m.deletedEvents, eventID)
			m.mu.Unlock()
			w.WriteHeader(http.StatusNoContent)

		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	t.Cleanup(srv.Close)
	return m, srv
}

func TestOAuthLoopbackFlowAndFullUnidirectionalSync(t *testing.T) {
	store, err := storage.Open(":memory:")
	if err != nil {
		t.Fatalf("open memory store: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })

	mock, srv := newMockGoogleServer(t)
	client := &Client{
		HTTPClient:      srv.Client(),
		AuthURL:         srv.URL + "/auth",
		TokenURL:        srv.URL + "/token",
		CalendarBaseURL: srv.URL + "/calendar/v3",
	}
	tokens := NewMemoryTokenStore()

	statusCh := make(chan domain.GoogleSyncStatus, 16)
	syncer := NewSyncer(store, tokens, client, nil, func(st domain.GoogleSyncStatus) {
		select {
		case statusCh <- st:
		default:
		}
	})
	t.Cleanup(syncer.Shutdown)

	// 1. Save credentials via JSON import
	st, err := syncer.ImportCredentialsJSON(`{"installed":{"client_id":"my-cid","client_secret":"my-secret"}}`)
	if err != nil {
		t.Fatalf("import credentials: %v", err)
	}
	if !st.Configured || !st.HasClientSecret || st.Connected {
		t.Fatalf("unexpected status after import: %+v", st)
	}

	// 2. Start PKCE loopback OAuth and simulate browser redirect to /callback
	authURLStr, err := syncer.StartAuth()
	if err != nil {
		t.Fatalf("start auth: %v", err)
	}
	parsedAuth, err := url.Parse(authURLStr)
	if err != nil {
		t.Fatalf("parse auth url: %v", err)
	}
	q := parsedAuth.Query()
	if q.Get("code_challenge_method") != "S256" || q.Get("code_challenge") == "" || q.Get("state") == "" {
		t.Fatalf("missing PKCE parameters in auth URL: %s", authURLStr)
	}

	callbackURL := q.Get("redirect_uri") + "?state=" + url.QueryEscape(q.Get("state")) + "&code=auth-code-123"
	resp, err := http.Get(callbackURL)
	if err != nil {
		t.Fatalf("hit loopback callback: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on OAuth callback, got %d", resp.StatusCode)
	}

	st, err = syncer.Status()
	if err != nil {
		t.Fatalf("status: %v", err)
	}
	if !st.Connected || st.AccountEmail != "leo@example.com" || st.SelectedCalendarID != "leo@example.com" || !st.SyncEnabled {
		t.Fatalf("unexpected connected status: %+v", st)
	}

	// Verify PKCE code_verifier & client_secret were sent to token endpoint
	mock.mu.Lock()
	if len(mock.tokenRequests) != 1 || mock.tokenRequests[0].Get("code_verifier") == "" || mock.tokenRequests[0].Get("client_secret") != "my-secret" {
		t.Fatalf("expected PKCE code_verifier & client_secret in token exchange, got %+v", mock.tokenRequests)
	}
	mock.mu.Unlock()

	// 3. Switch destination calendar to dedicated "Worklog" calendar
	cals, err := syncer.ListCalendars(context.Background())
	if err != nil || len(cals) != 2 {
		t.Fatalf("expected 2 writable calendars (filtering reader), got %d err=%v", len(cals), err)
	}
	if _, err := syncer.SelectCalendar("worklog-cal@group.calendar.google.com", "Worklog"); err != nil {
		t.Fatalf("select calendar: %v", err)
	}

	// 4. Create a local entry (before push), verify offline failure retains queue, then retry successfully
	projs, _ := store.ListProjects(false)
	projID := projs[0].ID
	now := time.Date(2026, 12, 27, 14, 0, 0, 0, time.UTC)
	entry, err := store.CreateEntry(domain.TimeEntry{
		Description:     "Write OAuth tests",
		ProjectID:       &projID,
		Mode:            domain.ModePomodoro,
		StartedAt:       domain.FormatTime(now),
		EndedAt:         domain.FormatTime(now.Add(25 * time.Minute)),
		DurationSeconds: 1500,
		PomodoroCount:   1,
		SyncStatus:      domain.SyncStatusLocal,
	}, nil)
	if err != nil {
		t.Fatalf("create entry: %v", err)
	}

	// Force token expiry to verify automatic refresh_token flow
	creds, _ := tokens.Load()
	creds.Expiry = time.Now().Add(-5 * time.Minute)
	_ = tokens.Save(creds)

	mock.mu.Lock()
	mock.failNextCreate = true
	mock.mu.Unlock()

	res, err := syncer.SyncPending(context.Background(), true)
	if err == nil || res.Failed != 1 {
		t.Fatalf("expected 1 failure during outage, got res=%+v err=%v", res, err)
	}
	if mock.refreshCount != 1 {
		t.Fatalf("expected expired access token to trigger 1 refresh, got %d", mock.refreshCount)
	}

	// Retry succeeds and marks entry synced with Google event ID
	res, err = syncer.SyncPending(context.Background(), true)
	if err != nil || res.Created != 1 || res.Failed != 0 {
		t.Fatalf("expected retry sync to create 1 event, got res=%+v err=%v", res, err)
	}
	reloaded, _ := store.GetEntry(entry.ID)
	if reloaded == nil || reloaded.GoogleEventID != "evt-1" || reloaded.SyncStatus != domain.SyncStatusSynced {
		t.Fatalf("expected entry synced with evt-1, got %+v", reloaded)
	}
	if mock.createdEvents["evt-1"].Summary != "["+projs[0].Name+"] Write OAuth tests" {
		t.Fatalf("unexpected event title: %q", mock.createdEvents["evt-1"].Summary)
	}

	// 5. Mirrored edit -> PATCHes existing event
	_, err = store.UpdateEntry(domain.UpdateEntryInput{
		ID:            entry.ID,
		Description:   "Write OAuth & Sync tests",
		ProjectID:     &projID,
		StartedAt:     domain.FormatTime(now),
		EndedAt:       domain.FormatTime(now.Add(30 * time.Minute)),
		PomodoroCount: 1,
	})
	if err != nil {
		t.Fatalf("update entry: %v", err)
	}
	res, err = syncer.SyncPending(context.Background(), false)
	if err != nil || res.Updated != 1 {
		t.Fatalf("expected mirrored update, got res=%+v err=%v", res, err)
	}
	if mock.updatedEvents["evt-1"].Summary != "["+projs[0].Name+"] Write OAuth & Sync tests" {
		t.Fatalf("unexpected patched summary: %q", mock.updatedEvents["evt-1"].Summary)
	}

	// 6. Mirrored edit when remote event was deleted (404) -> self-heals by recreating
	_, err = store.UpdateEntry(domain.UpdateEntryInput{
		ID:            entry.ID,
		Description:   "Self-healed event",
		ProjectID:     &projID,
		StartedAt:     domain.FormatTime(now),
		EndedAt:       domain.FormatTime(now.Add(35 * time.Minute)),
		PomodoroCount: 2,
	})
	if err != nil {
		t.Fatalf("update entry 2: %v", err)
	}
	mock.mu.Lock()
	mock.missingOnPatch = true
	mock.mu.Unlock()

	res, err = syncer.SyncPending(context.Background(), false)
	if err != nil || res.Created != 1 {
		t.Fatalf("expected 404 self-heal to recreate event, got res=%+v err=%v", res, err)
	}
	reloaded, _ = store.GetEntry(entry.ID)
	if reloaded.GoogleEventID != "evt-2" || reloaded.SyncStatus != domain.SyncStatusSynced {
		t.Fatalf("expected self-healed event ID evt-2, got %+v", reloaded)
	}

	// 7. Mirrored delete -> creates tombstone, DELETEs evt-2 remotely, purges tombstone from SQLite
	if err := store.DeleteEntry(entry.ID); err != nil {
		t.Fatalf("delete entry: %v", err)
	}
	res, err = syncer.SyncPending(context.Background(), false)
	if err != nil || res.Deleted != 1 {
		t.Fatalf("expected mirrored delete, got res=%+v err=%v", res, err)
	}
	mock.mu.Lock()
	if len(mock.deletedEvents) != 1 || mock.deletedEvents[0] != "evt-2" {
		t.Fatalf("expected evt-2 deleted remotely, got %+v", mock.deletedEvents)
	}
	mock.mu.Unlock()
	pending, _ := store.CountPendingSync(true)
	if pending != 0 {
		t.Fatalf("expected 0 pending entries after purge, got %d", pending)
	}

	// 8. Disconnect clears tokens but preserves Client ID/Secret
	st, err = syncer.Disconnect()
	if err != nil {
		t.Fatalf("disconnect: %v", err)
	}
	if st.Connected || !st.Configured || !st.HasClientSecret || st.SyncEnabled {
		t.Fatalf("unexpected status after disconnect: %+v", st)
	}
}

func TestConsolidatedPomodoroSyncUpdatesSingleEvent(t *testing.T) {
	store, err := storage.Open(":memory:")
	if err != nil {
		t.Fatalf("open memory store: %v", err)
	}
	t.Cleanup(func() { _ = store.Close() })

	mock, srv := newMockGoogleServer(t)
	client := &Client{
		HTTPClient:      srv.Client(),
		AuthURL:         srv.URL + "/auth",
		TokenURL:        srv.URL + "/token",
		CalendarBaseURL: srv.URL + "/calendar/v3",
	}
	tokens := NewMemoryTokenStore()
	_ = tokens.Save(Credentials{
		ClientID:     "cid",
		ClientSecret: "sec",
		AccessToken:  "valid-token",
		RefreshToken: "refresh-token",
		Expiry:       time.Now().Add(time.Hour),
		AccountEmail: "leo@example.com",
	})

	cfg, _ := store.GetSettings()
	cfg.GoogleSyncEnabled = true
	cfg.GoogleCalendarID = "worklog-cal@group.calendar.google.com"
	cfg.PomodoroCalendarMode = domain.PomodoroCalendarConsolidated
	_ = store.SaveSettings(cfg)

	syncer := NewSyncer(store, tokens, client, nil, nil)
	t.Cleanup(syncer.Shutdown)

	projs, _ := store.ListProjects(false)
	pid := projs[0].ID
	start := time.Date(2026, 12, 27, 9, 0, 0, 0, time.UTC)

	// Cycle 1 creates a new entry -> syncs as evt-1
	entry, err := store.CreateEntry(domain.TimeEntry{
		Description:     "Deep work",
		ProjectID:       &pid,
		Mode:            domain.ModePomodoro,
		StartedAt:       domain.FormatTime(start),
		EndedAt:         domain.FormatTime(start.Add(25 * time.Minute)),
		DurationSeconds: 1500,
		PomodoroCount:   1,
		SessionGroupID:  "sess-cons",
		SyncStatus:      domain.SyncStatusPendingCreate,
	}, nil)
	if err != nil {
		t.Fatalf("create cycle 1: %v", err)
	}
	res, err := syncer.SyncPending(context.Background(), false)
	if err != nil || res.Created != 1 {
		t.Fatalf("sync cycle 1 failed: res=%+v err=%v", res, err)
	}

	// Cycle 2 consolidates into the same entry -> transitions to pending_update -> PATCHes evt-1
	_, err = store.UpdateConsolidatedEntry(
		entry.ID,
		"Deep work",
		&pid,
		domain.FormatTime(start.Add(55*time.Minute)),
		3000,
		2,
		nil,
	)
	if err != nil {
		t.Fatalf("consolidate cycle 2: %v", err)
	}
	res, err = syncer.SyncPending(context.Background(), false)
	if err != nil || res.Updated != 1 || res.Created != 0 {
		t.Fatalf("expected consolidated update on same event, got res=%+v err=%v", res, err)
	}
	mock.mu.Lock()
	patched := mock.updatedEvents["evt-1"]
	mock.mu.Unlock()
	if !strings.Contains(patched.Description, "Pomodoro (2 cycles)") {
		t.Fatalf("expected consolidated description to show 2 cycles, got %q", patched.Description)
	}
}
