package assets

import (
	"bytes"
	"testing"
)

func TestTrayIconIsValidPNG(t *testing.T) {
	pngMagic := []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}
	if len(TrayIcon) < len(pngMagic) {
		t.Fatalf("expected embedded tray icon PNG, got %d bytes", len(TrayIcon))
	}
	if !bytes.HasPrefix(TrayIcon, pngMagic) {
		t.Fatalf("embedded tray icon does not have valid PNG header")
	}
}

func TestSoundBytesAreValidWAVs(t *testing.T) {
	for _, cue := range []string{"pomodoro", "timer", "alarm"} {
		data := SoundBytes(cue)
		if len(data) < 44 {
			t.Fatalf("cue %q: expected WAV header + PCM payload, got %d bytes", cue, len(data))
		}
		if string(data[0:4]) != "RIFF" || string(data[8:12]) != "WAVE" {
			t.Fatalf("cue %q: invalid WAV signature (%q / %q)", cue, string(data[0:4]), string(data[8:12]))
		}
	}

	// Unknown cue falls back to timer WAV
	fallback := SoundBytes("nonexistent-cue")
	timer := SoundBytes("timer")
	if !bytes.Equal(fallback, timer) {
		t.Fatalf("expected unknown cue to fall back to timer WAV")
	}
}
