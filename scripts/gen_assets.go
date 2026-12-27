//go:build ignore

package main

import (
	"encoding/binary"
	"image"
	"image/color"
	"image/png"
	"math"
	"os"
	"path/filepath"
)

func main() {
	must(os.MkdirAll("internal/assets/sounds", 0o755))
	must(os.MkdirAll("build", 0o755))

	// App icons (512x512 for desktop/AppImage, 64x64 for System Tray, Android mipmaps)
	must(writeIcon("build/appicon.png", 512))
	must(writeIcon("internal/assets/tray_icon.png", 64))

	androidIcons := map[string]int{
		"mipmap-mdpi":    48,
		"mipmap-hdpi":    72,
		"mipmap-xhdpi":   96,
		"mipmap-xxhdpi":  144,
		"mipmap-xxxhdpi": 192,
	}
	for dir, size := range androidIcons {
		base := filepath.Join("build/android/app/src/main/res", dir)
		if _, err := os.Stat(base); err == nil {
			must(writeIcon(filepath.Join(base, "ic_launcher.png"), size))
			must(writeIcon(filepath.Join(base, "ic_launcher_round.png"), size))
		}
	}

	// Embedded WAV alert sounds (44.1kHz, 16-bit mono PCM)
	must(writeWAV("internal/assets/sounds/pomodoro.wav", synthPomodoroChime()))
	must(writeWAV("internal/assets/sounds/timer.wav", synthTimerBeep()))
	must(writeWAV("internal/assets/sounds/alarm.wav", synthAlarmTone()))
}

func must(err error) {
	if err != nil {
		panic(err)
	}
}

// writeIcon renders a crisp Todoist-inspired red rounded-square clock icon with 4x supersampling.
func writeIcon(path string, size int) error {
	const ss = 4
	hi := size * ss
	img := image.NewNRGBA(image.Rect(0, 0, size, size))

	bg := color.NRGBA{R: 0xDC, G: 0x4C, B: 0x3E, A: 0xFF} // #DC4C3E
	fg := color.NRGBA{R: 0xFF, G: 0xFF, B: 0xFF, A: 0xFF}

	sample := func(fx, fy float64) color.NRGBA {
		// Normalized coordinates in [-1, 1]
		nx := (fx/float64(hi))*2 - 1
		ny := (fy/float64(hi))*2 - 1

		// Rounded square SDF (radius 0.34, half-extent 0.90)
		rx := math.Abs(nx) - (0.90 - 0.34)
		ry := math.Abs(ny) - (0.90 - 0.34)
		outside := math.Hypot(math.Max(rx, 0), math.Max(ry, 0))
		inside := math.Min(math.Max(rx, ry), 0)
		boxDist := outside + inside - 0.34
		if boxDist > 0 {
			return color.NRGBA{0, 0, 0, 0}
		}

		// Subtle vertical depth inside the red tile (very subtle, not neon)
		tile := bg
		if ny > 0 {
			shift := uint8(ny * 10)
			if tile.R > shift {
				tile.R -= shift
			}
			if tile.G > shift/2 {
				tile.G -= shift / 2
			}
		}

		// Clock outer ring: center (0, 0), radius 0.50, thickness 0.095
		dist := math.Hypot(nx, ny)
		if math.Abs(dist-0.50) <= 0.055 {
			return fg
		}

		// Hour hand (pointing ~10:10 -> upward-left or 12:00 vertical)
		// Let's draw a crisp 12:00 vertical hand and 2:30 diagonal hand (clean productivity clock look)
		if pointToSegment(nx, ny, 0, 0, 0, -0.32) <= 0.052 {
			return fg
		}
		if pointToSegment(nx, ny, 0, 0, 0.24, 0.14) <= 0.048 {
			return fg
		}

		// Center pivot
		if dist <= 0.075 {
			return fg
		}

		return tile
	}

	for y := 0; y < size; y++ {
		for x := 0; x < size; x++ {
			var r, g, b, a float64
			for sy := 0; sy < ss; sy++ {
				for sx := 0; sx < ss; sx++ {
					c := sample(float64(x*ss+sx)+0.5, float64(y*ss+sy)+0.5)
					alpha := float64(c.A) / 255.0
					r += float64(c.R) * alpha
					g += float64(c.G) * alpha
					b += float64(c.B) * alpha
					a += alpha
				}
			}
			n := float64(ss * ss)
			outA := a / n
			if outA <= 0.0001 {
				img.SetNRGBA(x, y, color.NRGBA{0, 0, 0, 0})
			} else {
				img.SetNRGBA(x, y, color.NRGBA{
					R: uint8(math.Round(math.Min(255, (r/n)/outA))),
					G: uint8(math.Round(math.Min(255, (g/n)/outA))),
					B: uint8(math.Round(math.Min(255, (b/n)/outA))),
					A: uint8(math.Round(math.Min(255, outA*255))),
				})
			}
		}
	}

	f, err := os.Create(filepath.Clean(path))
	if err != nil {
		return err
	}
	defer f.Close()
	return png.Encode(f, img)
}

func pointToSegment(px, py, ax, ay, bx, by float64) float64 {
	dx, dy := bx-ax, by-ay
	lenSq := dx*dx + dy*dy
	if lenSq == 0 {
		return math.Hypot(px-ax, py-ay)
	}
	t := ((px-ax)*dx + (py-ay)*dy) / lenSq
	t = math.Max(0, math.Min(1, t))
	return math.Hypot(px-(ax+t*dx), py-(ay+t*dy))
}

const sampleRate = 44100

func synthPomodoroChime() []int16 {
	// Warm two-note chime: C5 (523.25 Hz) -> G5 (783.99 Hz)
	dur := 1.5
	total := int(dur * sampleRate)
	buf := make([]float64, total)

	addBellNote(buf, 0.00, 0.90, 523.25, 0.38)
	addBellNote(buf, 0.28, 1.15, 783.99, 0.42)
	return floatToPCM16(buf)
}

func synthTimerBeep() []int16 {
	// Three crisp soft chimes: A5 (880 Hz)
	dur := 1.25
	total := int(dur * sampleRate)
	buf := make([]float64, total)

	addTonePulse(buf, 0.00, 0.18, 880.0, 0.36)
	addTonePulse(buf, 0.28, 0.18, 880.0, 0.36)
	addTonePulse(buf, 0.56, 0.38, 1046.5, 0.40)
	return floatToPCM16(buf)
}

func synthAlarmTone() []int16 {
	// Clear, pleasant alarm cadence: two double pulses (E5 -> A5)
	dur := 1.8
	total := int(dur * sampleRate)
	buf := make([]float64, total)

	addTonePulse(buf, 0.00, 0.16, 659.25, 0.42)
	addTonePulse(buf, 0.20, 0.20, 880.00, 0.45)
	addTonePulse(buf, 0.65, 0.16, 659.25, 0.42)
	addTonePulse(buf, 0.85, 0.24, 880.00, 0.45)
	return floatToPCM16(buf)
}

func addBellNote(buf []float64, startSec, durSec, freq, amp float64) {
	start := int(startSec * sampleRate)
	length := int(durSec * sampleRate)
	for i := 0; i < length && start+i < len(buf); i++ {
		t := float64(i) / sampleRate
		attack := math.Min(1.0, t/0.012)
		decay := math.Exp(-t * 3.8)
		sig := math.Sin(2*math.Pi*freq*t) +
			0.30*math.Sin(2*math.Pi*freq*2*t)*math.Exp(-t*5.5) +
			0.12*math.Sin(2*math.Pi*freq*3*t)*math.Exp(-t*8.0)
		buf[start+i] += amp * attack * decay * sig
	}
}

func addTonePulse(buf []float64, startSec, durSec, freq, amp float64) {
	start := int(startSec * sampleRate)
	length := int(durSec * sampleRate)
	for i := 0; i < length && start+i < len(buf); i++ {
		t := float64(i) / sampleRate
		attack := math.Min(1.0, t/0.01)
		release := math.Min(1.0, (durSec-t)/0.04)
		env := attack * math.Max(0, release)
		sig := math.Sin(2*math.Pi*freq*t) + 0.18*math.Sin(2*math.Pi*freq*2*t)
		buf[start+i] += amp * env * sig
	}
}

func floatToPCM16(buf []float64) []int16 {
	out := make([]int16, len(buf))
	for i, v := range buf {
		if v > 0.95 {
			v = 0.95
		} else if v < -0.95 {
			v = -0.95
		}
		out[i] = int16(v * 32767)
	}
	return out
}

func writeWAV(path string, samples []int16) error {
	f, err := os.Create(filepath.Clean(path))
	if err != nil {
		return err
	}
	defer f.Close()

	dataBytes := uint32(len(samples) * 2)
	chunkSize := 36 + dataBytes

	// RIFF header
	if _, err := f.Write([]byte("RIFF")); err != nil {
		return err
	}
	if err := binary.Write(f, binary.LittleEndian, chunkSize); err != nil {
		return err
	}
	if _, err := f.Write([]byte("WAVE")); err != nil {
		return err
	}
	// fmt subchunk
	if _, err := f.Write([]byte("fmt ")); err != nil {
		return err
	}
	if err := binary.Write(f, binary.LittleEndian, uint32(16)); err != nil {
		return err
	}
	if err := binary.Write(f, binary.LittleEndian, uint16(1)); err != nil { // PCM
		return err
	}
	if err := binary.Write(f, binary.LittleEndian, uint16(1)); err != nil { // mono
		return err
	}
	if err := binary.Write(f, binary.LittleEndian, uint32(sampleRate)); err != nil {
		return err
	}
	if err := binary.Write(f, binary.LittleEndian, uint32(sampleRate*2)); err != nil { // byte rate
		return err
	}
	if err := binary.Write(f, binary.LittleEndian, uint16(2)); err != nil { // block align
		return err
	}
	if err := binary.Write(f, binary.LittleEndian, uint16(16)); err != nil { // bits per sample
		return err
	}
	// data subchunk
	if _, err := f.Write([]byte("data")); err != nil {
		return err
	}
	if err := binary.Write(f, binary.LittleEndian, dataBytes); err != nil {
		return err
	}
	return binary.Write(f, binary.LittleEndian, samples)
}
