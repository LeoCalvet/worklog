package gcal

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// Credentials holds locally stored OAuth client settings and user tokens (0600 file).
type Credentials struct {
	ClientID      string    `json:"clientId"`
	ClientSecret  string    `json:"clientSecret"`
	AccessToken   string    `json:"accessToken"`
	RefreshToken  string    `json:"refreshToken"`
	Expiry        time.Time `json:"expiry"`
	AccountEmail  string    `json:"accountEmail"`
	LastSyncAt    string    `json:"lastSyncAt"`
	LastSyncError string    `json:"lastSyncError"`
}

func (c Credentials) HasClient() bool {
	return strings.TrimSpace(c.ClientID) != ""
}

func (c Credentials) IsConnected() bool {
	return c.HasClient() && (strings.TrimSpace(c.RefreshToken) != "" || strings.TrimSpace(c.AccessToken) != "")
}

// TokenStore persists Google OAuth credentials and tokens safely on disk or in memory.
type TokenStore interface {
	Load() (Credentials, error)
	Save(Credentials) error
}

// FileTokenStore stores credentials in a mode-0600 JSON file using atomic rename.
type FileTokenStore struct {
	mu   sync.Mutex
	path string
}

func NewFileTokenStore(path string) *FileTokenStore {
	return &FileTokenStore{path: path}
}

func (f *FileTokenStore) Path() string {
	return f.path
}

func (f *FileTokenStore) Load() (Credentials, error) {
	f.mu.Lock()
	defer f.mu.Unlock()

	data, err := os.ReadFile(f.path)
	if errors.Is(err, os.ErrNotExist) {
		return Credentials{}, nil
	}
	if err != nil {
		return Credentials{}, fmt.Errorf("read google credentials: %w", err)
	}
	var creds Credentials
	if err := json.Unmarshal(data, &creds); err != nil {
		return Credentials{}, fmt.Errorf("parse google credentials: %w", err)
	}
	return creds, nil
}

func (f *FileTokenStore) Save(creds Credentials) error {
	f.mu.Lock()
	defer f.mu.Unlock()

	dir := filepath.Dir(f.path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return fmt.Errorf("create credentials dir: %w", err)
	}

	data, err := json.MarshalIndent(creds, "", "  ")
	if err != nil {
		return fmt.Errorf("marshal google credentials: %w", err)
	}

	tmp := f.path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return fmt.Errorf("write temp credentials: %w", err)
	}
	if err := os.Chmod(tmp, 0o600); err != nil {
		_ = os.Remove(tmp)
		return fmt.Errorf("chmod temp credentials: %w", err)
	}
	if err := os.Rename(tmp, f.path); err != nil {
		_ = os.Remove(tmp)
		return fmt.Errorf("rename credentials file: %w", err)
	}
	return nil
}

// MemoryTokenStore is an in-memory TokenStore for deterministic tests.
type MemoryTokenStore struct {
	mu    sync.Mutex
	creds Credentials
}

func NewMemoryTokenStore() *MemoryTokenStore {
	return &MemoryTokenStore{}
}

func (m *MemoryTokenStore) Load() (Credentials, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.creds, nil
}

func (m *MemoryTokenStore) Save(creds Credentials) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.creds = creds
	return nil
}

// ParseGoogleCredentialsJSON extracts client_id and client_secret from a Google Cloud Console
// downloaded OAuth JSON file (supporting "installed", "web", or flat formats).
func ParseGoogleCredentialsJSON(raw []byte) (clientID string, clientSecret string, err error) {
	type inner struct {
		ClientID     string `json:"client_id"`
		ClientSecret string `json:"client_secret"`
	}
	var doc struct {
		Installed    *inner `json:"installed"`
		Web          *inner `json:"web"`
		ClientID     string `json:"client_id"`
		ClientSecret string `json:"client_secret"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		return "", "", fmt.Errorf("invalid credentials JSON: %w", err)
	}
	switch {
	case doc.Installed != nil && strings.TrimSpace(doc.Installed.ClientID) != "":
		return strings.TrimSpace(doc.Installed.ClientID), strings.TrimSpace(doc.Installed.ClientSecret), nil
	case doc.Web != nil && strings.TrimSpace(doc.Web.ClientID) != "":
		return strings.TrimSpace(doc.Web.ClientID), strings.TrimSpace(doc.Web.ClientSecret), nil
	case strings.TrimSpace(doc.ClientID) != "":
		return strings.TrimSpace(doc.ClientID), strings.TrimSpace(doc.ClientSecret), nil
	default:
		return "", "", errors.New("credentials JSON does not contain a client_id")
	}
}
