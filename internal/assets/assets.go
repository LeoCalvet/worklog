package assets

import (
	"embed"
	_ "embed"
)

//go:embed tray_icon.png
var TrayIcon []byte

//go:embed sounds/*.wav
var SoundsFS embed.FS

// SoundBytes returns the embedded WAV bytes for the requested cue name
// ("pomodoro", "timer", or "alarm"), falling back to "timer".
func SoundBytes(name string) []byte {
	switch name {
	case "pomodoro", "timer", "alarm":
	default:
		name = "timer"
	}
	data, err := SoundsFS.ReadFile("sounds/" + name + ".wav")
	if err != nil {
		return nil
	}
	return data
}
