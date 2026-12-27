package gcal

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
)

const (
	DefaultAuthURL         = "https://accounts.google.com/o/oauth2/v2/auth"
	DefaultTokenURL        = "https://oauth2.googleapis.com/token"
	DefaultCalendarBaseURL = "https://www.googleapis.com/calendar/v3"

	OAuthScopes = "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly"
)

// Client talks directly to Google OAuth 2.0 and Google Calendar REST API v3 using only Go stdlib.
type Client struct {
	HTTPClient      *http.Client
	AuthURL         string
	TokenURL        string
	CalendarBaseURL string
}

func NewClient() *Client {
	return &Client{
		HTTPClient:      &http.Client{Timeout: 20 * time.Second},
		AuthURL:         DefaultAuthURL,
		TokenURL:        DefaultTokenURL,
		CalendarBaseURL: DefaultCalendarBaseURL,
	}
}

func (c *Client) httpClient() *http.Client {
	if c.HTTPClient != nil {
		return c.HTTPClient
	}
	return &http.Client{Timeout: 20 * time.Second}
}

func randomBase64URL(nBytes int) (string, error) {
	buf := make([]byte, nBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

// GeneratePKCE produces a cryptographically random PKCE verifier and S256 challenge.
func GeneratePKCE() (verifier string, challenge string, err error) {
	verifier, err = randomBase64URL(32)
	if err != nil {
		return "", "", err
	}
	sum := sha256.Sum256([]byte(verifier))
	challenge = base64.RawURLEncoding.EncodeToString(sum[:])
	return verifier, challenge, nil
}

// BuildAuthURL builds the Google OAuth 2.0 authorization URL with PKCE and offline access.
func (c *Client) BuildAuthURL(clientID, redirectURI, state, codeChallenge string) string {
	base := c.AuthURL
	if base == "" {
		base = DefaultAuthURL
	}
	q := url.Values{}
	q.Set("client_id", clientID)
	q.Set("redirect_uri", redirectURI)
	q.Set("response_type", "code")
	q.Set("scope", OAuthScopes)
	q.Set("state", state)
	q.Set("code_challenge", codeChallenge)
	q.Set("code_challenge_method", "S256")
	q.Set("access_type", "offline")
	q.Set("prompt", "consent")
	return base + "?" + q.Encode()
}

type TokenResponse struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	ExpiresIn    int    `json:"expires_in"`
	TokenType    string `json:"token_type"`
	Error        string `json:"error"`
	ErrorDesc    string `json:"error_description"`
}

func (c *Client) ExchangeCode(ctx context.Context, clientID, clientSecret, code, codeVerifier, redirectURI string) (TokenResponse, error) {
	form := url.Values{}
	form.Set("client_id", clientID)
	if clientSecret != "" {
		form.Set("client_secret", clientSecret)
	}
	form.Set("code", code)
	form.Set("code_verifier", codeVerifier)
	form.Set("redirect_uri", redirectURI)
	form.Set("grant_type", "authorization_code")
	return c.postToken(ctx, form)
}

func (c *Client) RefreshToken(ctx context.Context, clientID, clientSecret, refreshToken string) (TokenResponse, error) {
	form := url.Values{}
	form.Set("client_id", clientID)
	if clientSecret != "" {
		form.Set("client_secret", clientSecret)
	}
	form.Set("refresh_token", refreshToken)
	form.Set("grant_type", "refresh_token")
	return c.postToken(ctx, form)
}

func (c *Client) postToken(ctx context.Context, form url.Values) (TokenResponse, error) {
	tokenURL := c.TokenURL
	if tokenURL == "" {
		tokenURL = DefaultTokenURL
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, tokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		return TokenResponse{}, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := c.httpClient().Do(req)
	if err != nil {
		return TokenResponse{}, err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return TokenResponse{}, err
	}

	var tok TokenResponse
	if err := json.Unmarshal(body, &tok); err != nil {
		if resp.StatusCode >= 400 {
			return TokenResponse{}, fmt.Errorf("oauth token endpoint HTTP %d", resp.StatusCode)
		}
		return TokenResponse{}, fmt.Errorf("decode token response: %w", err)
	}
	if resp.StatusCode >= 400 || tok.Error != "" {
		msg := tok.Error
		if tok.ErrorDesc != "" {
			msg = msg + ": " + tok.ErrorDesc
		}
		if msg == "" {
			msg = fmt.Sprintf("HTTP %d", resp.StatusCode)
		}
		return TokenResponse{}, fmt.Errorf("google oauth error: %s", msg)
	}
	return tok, nil
}

// ListCalendars fetches all writable calendars from the authenticated user's Google Calendar list.
func (c *Client) ListCalendars(ctx context.Context, accessToken string) ([]domain.GoogleCalendarInfo, string, error) {
	base := strings.TrimRight(c.CalendarBaseURL, "/")
	if base == "" {
		base = DefaultCalendarBaseURL
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, base+"/users/me/calendarList", nil)
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)

	resp, err := c.httpClient().Do(req)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return nil, "", err
	}
	if resp.StatusCode >= 400 {
		return nil, "", parseGoogleAPIError(resp.StatusCode, body)
	}

	var parsed struct {
		Items []struct {
			ID              string `json:"id"`
			Summary         string `json:"summary"`
			SummaryOverride string `json:"summaryOverride"`
			Primary         bool   `json:"primary"`
			AccessRole      string `json:"accessRole"`
			BackgroundColor string `json:"backgroundColor"`
		} `json:"items"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return nil, "", fmt.Errorf("decode calendar list: %w", err)
	}

	cals := make([]domain.GoogleCalendarInfo, 0, len(parsed.Items))
	primaryEmail := ""
	for _, item := range parsed.Items {
		if item.Primary {
			primaryEmail = item.ID
		}
		if item.AccessRole != "owner" && item.AccessRole != "writer" {
			continue
		}
		summary := item.SummaryOverride
		if summary == "" {
			summary = item.Summary
		}
		cals = append(cals, domain.GoogleCalendarInfo{
			ID:              item.ID,
			Summary:         summary,
			Primary:         item.Primary,
			BackgroundColor: item.BackgroundColor,
		})
	}

	sort.SliceStable(cals, func(i, j int) bool {
		if cals[i].Primary != cals[j].Primary {
			return cals[i].Primary
		}
		return strings.ToLower(cals[i].Summary) < strings.ToLower(cals[j].Summary)
	})

	return cals, primaryEmail, nil
}

type eventDateTime struct {
	DateTime string `json:"dateTime"`
}

type eventExtendedProperties struct {
	Private map[string]string `json:"private,omitempty"`
}

// CalendarEventPayload is the Google Calendar v3 event resource body.
type CalendarEventPayload struct {
	Summary            string                   `json:"summary"`
	Description        string                   `json:"description,omitempty"`
	Start              eventDateTime            `json:"start"`
	End                eventDateTime            `json:"end"`
	ExtendedProperties *eventExtendedProperties `json:"extendedProperties,omitempty"`
}

// FormatEvent builds the Google Calendar event payload using the "[Project] Description" title format.
func FormatEvent(entry domain.TimeEntry) CalendarEventPayload {
	proj := strings.TrimSpace(entry.ProjectName)
	desc := strings.TrimSpace(entry.Description)

	var summary string
	switch {
	case proj != "" && desc != "":
		summary = fmt.Sprintf("[%s] %s", proj, desc)
	case proj != "":
		summary = fmt.Sprintf("[%s]", proj)
	case desc != "":
		summary = desc
	default:
		summary = "Worklog session"
	}

	var lines []string
	if entry.Mode == domain.ModePomodoro {
		if entry.PomodoroCount > 0 {
			lines = append(lines, fmt.Sprintf("Mode: Pomodoro (%d cycles)", entry.PomodoroCount))
		} else {
			lines = append(lines, "Mode: Pomodoro")
		}
	} else {
		lines = append(lines, "Mode: Stopwatch")
	}
	if proj != "" {
		lines = append(lines, "Project: "+proj)
	}
	if len(entry.Tags) > 0 {
		tagParts := make([]string, 0, len(entry.Tags))
		for _, tg := range entry.Tags {
			if strings.TrimSpace(tg.Name) != "" {
				tagParts = append(tagParts, "#"+strings.TrimSpace(tg.Name))
			}
		}
		if len(tagParts) > 0 {
			lines = append(lines, "Tags: "+strings.Join(tagParts, " "))
		}
	}
	lines = append(lines, "Logged by Worklog")

	return CalendarEventPayload{
		Summary:     summary,
		Description: strings.Join(lines, "\n"),
		Start:       eventDateTime{DateTime: entry.StartedAt},
		End:         eventDateTime{DateTime: entry.EndedAt},
		ExtendedProperties: &eventExtendedProperties{
			Private: map[string]string{
				"worklogEntryId": strconv.FormatInt(entry.ID, 10),
				"worklogMode":    entry.Mode,
			},
		},
	}
}

func (c *Client) CreateEvent(ctx context.Context, accessToken, calendarID string, payload CalendarEventPayload) (string, error) {
	base := strings.TrimRight(c.CalendarBaseURL, "/")
	if base == "" {
		base = DefaultCalendarBaseURL
	}
	endpoint := fmt.Sprintf("%s/calendars/%s/events", base, url.PathEscape(calendarID))

	raw, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(raw))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient().Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", err
	}
	if resp.StatusCode >= 400 {
		return "", parseGoogleAPIError(resp.StatusCode, body)
	}
	var created struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(body, &created); err != nil {
		return "", fmt.Errorf("decode created event: %w", err)
	}
	if created.ID == "" {
		return "", fmt.Errorf("google calendar returned empty event id")
	}
	return created.ID, nil
}

func (c *Client) UpdateEvent(ctx context.Context, accessToken, calendarID, eventID string, payload CalendarEventPayload) (int, error) {
	base := strings.TrimRight(c.CalendarBaseURL, "/")
	if base == "" {
		base = DefaultCalendarBaseURL
	}
	endpoint := fmt.Sprintf("%s/calendars/%s/events/%s", base, url.PathEscape(calendarID), url.PathEscape(eventID))

	raw, err := json.Marshal(payload)
	if err != nil {
		return 0, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPatch, endpoint, bytes.NewReader(raw))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient().Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return resp.StatusCode, err
	}
	if resp.StatusCode >= 400 {
		return resp.StatusCode, parseGoogleAPIError(resp.StatusCode, body)
	}
	return resp.StatusCode, nil
}

func (c *Client) DeleteEvent(ctx context.Context, accessToken, calendarID, eventID string) (int, error) {
	base := strings.TrimRight(c.CalendarBaseURL, "/")
	if base == "" {
		base = DefaultCalendarBaseURL
	}
	endpoint := fmt.Sprintf("%s/calendars/%s/events/%s", base, url.PathEscape(calendarID), url.PathEscape(eventID))

	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, endpoint, nil)
	if err != nil {
		return 0, err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)

	resp, err := c.httpClient().Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNoContent || resp.StatusCode == http.StatusOK || resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone {
		return resp.StatusCode, nil
	}
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	return resp.StatusCode, parseGoogleAPIError(resp.StatusCode, body)
}

func parseGoogleAPIError(statusCode int, body []byte) error {
	var apiErr struct {
		Error struct {
			Code    int    `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(body, &apiErr); err == nil && apiErr.Error.Message != "" {
		return fmt.Errorf("google calendar API (%d): %s", statusCode, apiErr.Error.Message)
	}
	return fmt.Errorf("google calendar API HTTP %d", statusCode)
}
