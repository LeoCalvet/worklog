package storage

import (
	"math"
	"sort"
	"time"

	"github.com/LeoCalvet/worklog/internal/domain"
)

// GetStatsSummary computes aggregated productivity statistics for "today", "week", or "month".
func (s *Store) GetStatsSummary(period string, ref time.Time) (domain.StatsSummary, error) {
	now := ref.In(time.Local)
	startOfDay := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.Local)

	var fromDay, toDay time.Time
	switch period {
	case "week":
		// Monday-based week
		offset := (int(startOfDay.Weekday()) + 6) % 7
		fromDay = startOfDay.AddDate(0, 0, -offset)
		toDay = fromDay.AddDate(0, 0, 6)
	case "month":
		fromDay = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.Local)
		toDay = fromDay.AddDate(0, 1, -1)
	default:
		period = "today"
		fromDay = startOfDay
		toDay = startOfDay
	}

	fromStr := fromDay.Format("2006-01-02")
	toStr := toDay.Format("2006-01-02")

	entries, err := s.ListEntries(domain.EntryFilter{
		FromDate: fromStr,
		ToDate:   toStr,
	})
	if err != nil {
		return domain.StatsSummary{}, err
	}

	summary := domain.StatsSummary{
		Period:    period,
		From:      fromStr,
		To:        toStr,
		ByProject: []domain.ProjectStat{},
		ByTag:     []domain.TagStat{},
		ByDay:     []domain.DayStat{},
	}

	type projKey struct {
		hasID bool
		id    int64
	}
	projMap := make(map[projKey]*domain.ProjectStat)
	tagMap := make(map[int64]*domain.TagStat)
	dayMap := make(map[string]*domain.DayStat)

	// Pre-populate days in range so charts always have continuous dates.
	for d := fromDay; !d.After(toDay); d = d.AddDate(0, 0, 1) {
		ds := d.Format("2006-01-02")
		dayMap[ds] = &domain.DayStat{Date: ds}
	}

	for _, e := range entries {
		summary.TotalSeconds += e.DurationSeconds
		summary.TotalEntries++
		summary.TotalPomodoros += e.PomodoroCount

		var pk projKey
		pName := ""
		pColor := "#999999"
		if e.ProjectID != nil {
			pk = projKey{hasID: true, id: *e.ProjectID}
			pName = e.ProjectName
			pColor = e.ProjectColor
			if pColor == "" {
				pColor = "#999999"
			}
		}
		ps, ok := projMap[pk]
		if !ok {
			var pid *int64
			if pk.hasID {
				v := pk.id
				pid = &v
			}
			ps = &domain.ProjectStat{
				ProjectID:    pid,
				ProjectName:  pName,
				ProjectColor: pColor,
			}
			projMap[pk] = ps
		}
		ps.TotalSeconds += e.DurationSeconds
		ps.EntryCount++
		ps.PomodoroCount += e.PomodoroCount

		for _, t := range e.Tags {
			ts, ok := tagMap[t.ID]
			if !ok {
				ts = &domain.TagStat{
					TagID:    t.ID,
					TagName:  t.Name,
					TagColor: t.Color,
				}
				tagMap[t.ID] = ts
			}
			ts.TotalSeconds += e.DurationSeconds
			ts.EntryCount++
		}

		if st, err := domain.ParseTime(e.StartedAt); err == nil {
			ds := st.In(time.Local).Format("2006-01-02")
			if dm, ok := dayMap[ds]; ok {
				dm.TotalSeconds += e.DurationSeconds
				dm.PomodoroCount += e.PomodoroCount
				dm.EntryCount++
			}
		}
	}

	for _, ps := range projMap {
		if summary.TotalSeconds > 0 {
			ps.Percent = math.Round((float64(ps.TotalSeconds)/float64(summary.TotalSeconds))*1000) / 10
		}
		summary.ByProject = append(summary.ByProject, *ps)
	}
	sort.Slice(summary.ByProject, func(i, j int) bool {
		if summary.ByProject[i].TotalSeconds != summary.ByProject[j].TotalSeconds {
			return summary.ByProject[i].TotalSeconds > summary.ByProject[j].TotalSeconds
		}
		return summary.ByProject[i].ProjectName < summary.ByProject[j].ProjectName
	})

	for _, ts := range tagMap {
		if summary.TotalSeconds > 0 {
			ts.Percent = math.Round((float64(ts.TotalSeconds)/float64(summary.TotalSeconds))*1000) / 10
		}
		summary.ByTag = append(summary.ByTag, *ts)
	}
	sort.Slice(summary.ByTag, func(i, j int) bool {
		if summary.ByTag[i].TotalSeconds != summary.ByTag[j].TotalSeconds {
			return summary.ByTag[i].TotalSeconds > summary.ByTag[j].TotalSeconds
		}
		return summary.ByTag[i].TagName < summary.ByTag[j].TagName
	})

	for d := fromDay; !d.After(toDay); d = d.AddDate(0, 0, 1) {
		ds := d.Format("2006-01-02")
		summary.ByDay = append(summary.ByDay, *dayMap[ds])
	}

	return summary, nil
}
