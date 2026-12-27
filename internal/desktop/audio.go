//go:build !android

package desktop

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sync"
	"time"

	"github.com/LeoCalvet/worklog/internal/assets"
)

// LinuxAudioPlayer plays embedded WAV cues via PipeWire (pw-play), PulseAudio (paplay), or ALSA (aplay).
type LinuxAudioPlayer struct {
	mu      sync.Mutex
	bin     string
	tempDir string
	files   map[string]string
	loops   map[string]context.CancelFunc
}

func NewLinuxAudioPlayer() *LinuxAudioPlayer {
	bin := ""
	for _, candidate := range []string{"pw-play", "paplay", "aplay"} {
		if path, err := exec.LookPath(candidate); err == nil {
			bin = path
			break
		}
	}

	p := &LinuxAudioPlayer{
		bin:   bin,
		files: make(map[string]string),
		loops: make(map[string]context.CancelFunc),
	}

	dir, err := os.MkdirTemp("", "worklog-audio-*")
	if err == nil {
		p.tempDir = dir
		for _, cue := range []string{"pomodoro", "timer", "alarm"} {
			data := assets.SoundBytes(cue)
			if len(data) == 0 {
				continue
			}
			target := filepath.Join(dir, cue+".wav")
			if err := os.WriteFile(target, data, 0o600); err == nil {
				p.files[cue] = target
			}
		}
	}

	return p
}

func (p *LinuxAudioPlayer) fileFor(cue string) string {
	p.mu.Lock()
	defer p.mu.Unlock()
	if f, ok := p.files[cue]; ok {
		return f
	}
	return p.files["timer"]
}

func (p *LinuxAudioPlayer) PlayOnce(cue string) {
	if p.bin == "" {
		return
	}
	file := p.fileFor(cue)
	if file == "" {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = exec.CommandContext(ctx, p.bin, file).Run()
	}()
}

func (p *LinuxAudioPlayer) StartLoop(key, cue string) {
	if p.bin == "" {
		return
	}
	file := p.fileFor(cue)
	if file == "" {
		return
	}

	p.StopLoop(key)

	ctx, cancel := context.WithCancel(context.Background())
	p.mu.Lock()
	p.loops[key] = cancel
	p.mu.Unlock()

	go func() {
		for {
			select {
			case <-ctx.Done():
				return
			default:
			}
			cmd := exec.CommandContext(ctx, p.bin, file)
			_ = cmd.Run()

			select {
			case <-ctx.Done():
				return
			case <-time.After(1100 * time.Millisecond):
			}
		}
	}()
}

func (p *LinuxAudioPlayer) StopLoop(key string) {
	p.mu.Lock()
	cancel, ok := p.loops[key]
	if ok {
		delete(p.loops, key)
	}
	p.mu.Unlock()
	if ok && cancel != nil {
		cancel()
	}
}

func (p *LinuxAudioPlayer) StopAll() {
	p.mu.Lock()
	cancels := make([]context.CancelFunc, 0, len(p.loops))
	for k, c := range p.loops {
		cancels = append(cancels, c)
		delete(p.loops, k)
	}
	dir := p.tempDir
	p.tempDir = ""
	p.mu.Unlock()

	for _, c := range cancels {
		if c != nil {
			c()
		}
	}
	if dir != "" {
		_ = os.RemoveAll(dir)
	}
}

func (p *LinuxAudioPlayer) BackendName() string {
	if p.bin == "" {
		return "none"
	}
	return fmt.Sprintf("%s", filepath.Base(p.bin))
}
