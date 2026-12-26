package engine

import "github.com/LeoCalvet/worklog/internal/domain"

// Notifier sends desktop notifications to the OS.
type Notifier interface {
	Notify(title, body string)
}

// AudioPlayer plays embedded alert cues without blocking callers.
type AudioPlayer interface {
	PlayOnce(cue string)
	StartLoop(key, cue string)
	StopLoop(key string)
	StopAll()
}

// EventSink receives real-time backend updates to forward to the UI and System Tray.
type EventSink interface {
	OnTrackerTick(state domain.TrackerState)
	OnTrackerEntrySaved(entry domain.TimeEntry)
	OnTrackerPhaseCompleted(phase string, completedPomodoros int, state domain.TrackerState)
	OnIdleDetected(prompt domain.IdlePrompt, state domain.TrackerState)
	OnTimersUpdated(timers []domain.CountdownTimer)
	OnTimerFinished(timer domain.CountdownTimer)
	OnAlarmTriggered(alarm domain.RingingAlarm)
	OnAlarmResolved(alarmID int64, action string)
}

// NopNotifier is a safe no-op Notifier for tests and headless environments.
type NopNotifier struct{}

func (NopNotifier) Notify(string, string) {}

// NopAudioPlayer is a safe no-op AudioPlayer for tests.
type NopAudioPlayer struct{}

func (NopAudioPlayer) PlayOnce(string)          {}
func (NopAudioPlayer) StartLoop(string, string) {}
func (NopAudioPlayer) StopLoop(string)          {}
func (NopAudioPlayer) StopAll()                 {}

// NopEventSink is a safe no-op EventSink for tests.
type NopEventSink struct{}

func (NopEventSink) OnTrackerTick(domain.TrackerState)                        {}
func (NopEventSink) OnTrackerEntrySaved(domain.TimeEntry)                     {}
func (NopEventSink) OnTrackerPhaseCompleted(string, int, domain.TrackerState) {}
func (NopEventSink) OnIdleDetected(domain.IdlePrompt, domain.TrackerState)    {}
func (NopEventSink) OnTimersUpdated([]domain.CountdownTimer)                  {}
func (NopEventSink) OnTimerFinished(domain.CountdownTimer)                    {}
func (NopEventSink) OnAlarmTriggered(domain.RingingAlarm)                     {}
func (NopEventSink) OnAlarmResolved(int64, string)                            {}
