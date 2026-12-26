import type { StatsSummary } from "../../api/types";
import { useI18n } from "../../i18n/context";
import { formatDurationHuman } from "../../lib/format";

interface StatsViewProps {
  period: "today" | "week" | "month";
  summary: StatsSummary | null;
  onChangePeriod: (p: "today" | "week" | "month") => void;
}

export function StatsView({ period, summary, onChangePeriod }: StatsViewProps) {
  const { t } = useI18n();
  const maxDaySec = summary
    ? Math.max(1, ...summary.byDay.map((d) => d.totalSeconds))
    : 1;

  return (
    <div className="w-full px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#202020] sm:text-[24px]">
            {t.stats.title}
          </h1>
          {summary && (
            <p className="mt-0.5 text-[12.5px] tabular-nums text-[#666666]">
              {summary.from === summary.to
                ? summary.from
                : `${summary.from} ${t.stats.dateTo} ${summary.to}`}
            </p>
          )}
        </div>

        <div className="inline-flex rounded-md bg-[#F5F3F0] p-0.5 text-[12.5px]">
          {(
            [
              ["today", t.stats.today],
              ["week", t.stats.thisWeek],
              ["month", t.stats.thisMonth],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onChangePeriod(val)}
              className={`rounded px-3 py-1 font-medium ${
                period === val
                  ? "bg-white text-[#202020] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-[#666666] hover:text-[#202020]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {!summary ? (
        <p className="py-12 text-center text-[13.5px] text-[#8F8F8F]">{t.stats.loading}</p>
      ) : (
        <div className="space-y-8">
          {/* Clean flat KPI row */}
          <div className="grid grid-cols-1 divide-y divide-[#EBEBEB] rounded-lg border border-[#E5E5E5] bg-[#FCFAF8] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-4">
              <p className="text-[12px] text-[#666666]">{t.stats.loggedTime}</p>
              <p className="mt-1 tabular-nums text-[22px] font-semibold text-[#202020]">
                {formatDurationHuman(summary.totalSeconds)}
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-[12px] text-[#666666]">{t.stats.sessions}</p>
              <p className="mt-1 tabular-nums text-[22px] font-semibold text-[#202020]">
                {summary.totalEntries}
              </p>
            </div>
            <div className="px-5 py-4">
              <p className="text-[12px] text-[#666666]">{t.stats.completedPomodoros}</p>
              <p className="mt-1 tabular-nums text-[22px] font-semibold text-[#202020]">
                {summary.totalPomodoros}
              </p>
            </div>
          </div>

          {/* Daily bars (week / month) */}
          {summary.byDay.length > 1 && (
            <section>
              <h2 className="mb-3 text-[14px] font-semibold text-[#202020]">
                {t.stats.dailyBreakdown}
              </h2>
              <div className="rounded-lg border border-[#E5E5E5] bg-white p-4">
                <div className="flex h-36 items-end gap-1.5">
                  {summary.byDay.map((d) => {
                    const heightPct =
                      d.totalSeconds > 0 ? Math.max(6, (d.totalSeconds / maxDaySec) * 100) : 0;
                    const dayLabel = d.date.slice(8, 10);
                    return (
                      <div
                        key={d.date}
                        title={`${d.date}: ${formatDurationHuman(d.totalSeconds)}`}
                        className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                      >
                        <div className="flex w-full flex-1 items-end justify-center">
                          <div
                            className={`w-full max-w-[28px] rounded-t-[3px] transition-all ${
                              d.totalSeconds > 0 ? "bg-[#DC4C3E]" : "bg-[#F0EFEA]"
                            }`}
                            style={{ height: d.totalSeconds > 0 ? `${heightPct}%` : "3px" }}
                          />
                        </div>
                        <span className="tabular-nums text-[10.5px] text-[#808080]">
                          {dayLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* By Project & By Tag */}
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <section>
              <h2 className="mb-3 border-b border-[#EBEBEB] pb-2 text-[14px] font-semibold text-[#202020]">
                {t.stats.byProject}
              </h2>
              {summary.byProject.length === 0 ? (
                <p className="py-4 text-[13px] text-[#8F8F8F]">{t.stats.noPeriodData}</p>
              ) : (
                <div className="space-y-3">
                  {summary.byProject.map((p, idx) => (
                    <div key={p.projectId ?? `none-${idx}`}>
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="flex items-center gap-2 font-medium text-[#202020]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: p.projectColor }}
                          />
                          {p.projectName || t.common.noProject}
                        </span>
                        <span className="tabular-nums text-[#666666]">
                          <strong className="font-medium text-[#202020]">
                            {formatDurationHuman(p.totalSeconds)}
                          </strong>{" "}
                          ({p.percent.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F0EFEA]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, p.percent)}%`,
                            backgroundColor: p.projectColor,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="mb-3 border-b border-[#EBEBEB] pb-2 text-[14px] font-semibold text-[#202020]">
                {t.stats.byTag}
              </h2>
              {summary.byTag.length === 0 ? (
                <p className="py-4 text-[13px] text-[#8F8F8F]">{t.stats.noPeriodTags}</p>
              ) : (
                <div className="space-y-3">
                  {summary.byTag.map((tg) => (
                    <div key={tg.tagId}>
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-[#202020]">#{tg.tagName}</span>
                        <span className="tabular-nums text-[#666666]">
                          <strong className="font-medium text-[#202020]">
                            {formatDurationHuman(tg.totalSeconds)}
                          </strong>{" "}
                          ({tg.percent.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F0EFEA]">
                        <div
                          className="h-full rounded-full bg-[#666666]"
                          style={{ width: `${Math.min(100, tg.percent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
