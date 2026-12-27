import { useState } from "react";
import {
  AlarmClock,
  BarChart2,
  CalendarDays,
  Hash,
  Maximize2,
  Menu,
  Plus,
  Settings,
  X,
} from "lucide-react";
import type { Project, Tag } from "../api/types";
import { useI18n } from "../i18n/context";
import { formatDurationHuman } from "../lib/format";
import type { NavTab } from "./Sidebar";

interface MobileHeaderProps {
  todayTotalSeconds: number;
  selectedProject: Project | null;
  onOpenDrawer: () => void;
  onOpenManualEntry: () => void;
  onOpenFocusMode: () => void;
}

export function MobileHeader({
  todayTotalSeconds,
  selectedProject,
  onOpenDrawer,
  onOpenManualEntry,
  onOpenFocusMode,
}: MobileHeaderProps) {
  const { t } = useI18n();
  return (
    <header className="flex shrink-0 items-center justify-between border-b border-[#EFECE8] bg-[#FCFAF8] px-3.5 py-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label={t.nav.openDrawer}
          className="rounded-md p-1.5 text-[#444444] hover:bg-[#EFECE8]"
        >
          <Menu className="h-4 w-4" />
        </button>
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] bg-[#DC4C3E] text-white">
          <AlarmClock className="h-3 w-3" strokeWidth={2.3} />
        </span>
        <span className="truncate text-[14px] font-semibold text-[#202020]">
          {selectedProject ? selectedProject.name : t.appName}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <span className="tabular-nums text-[12px] font-medium text-[#666666]">
          {formatDurationHuman(todayTotalSeconds)}
        </span>
        <button
          type="button"
          onClick={onOpenFocusMode}
          aria-label={t.focusMode.enter}
          title={t.focusMode.enter}
          className="rounded-md border border-[#E5E5E5] bg-white p-1.5 text-[#555555] hover:border-[#DC4C3E] hover:text-[#DC4C3E]"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onOpenManualEntry}
          aria-label={t.workspace.manual}
          title={t.workspace.manual}
          className="rounded-md bg-[#FDF1EF] p-1.5 text-[#DC4C3E] hover:bg-[#FCE3DF]"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}

interface MobileBottomNavProps {
  activeTab: NavTab;
  runningTimersCount: number;
  onSelectTab: (tab: NavTab) => void;
}

export function MobileBottomNav({
  activeTab,
  runningTimersCount,
  onSelectTab,
}: MobileBottomNavProps) {
  const { t } = useI18n();
  const items: Array<{ id: NavTab; label: string; icon: typeof CalendarDays; badge?: number }> = [
    { id: "workspace", label: t.nav.workspaceMobile, icon: CalendarDays },
    { id: "clock", label: t.nav.clock, icon: AlarmClock, badge: runningTimersCount || undefined },
    { id: "stats", label: t.nav.stats, icon: BarChart2 },
    { id: "settings", label: t.nav.settingsMobile, icon: Settings },
  ];

  return (
    <nav
      aria-label={t.nav.bottomLabel}
      className="grid shrink-0 grid-cols-4 border-t border-[#EBEBEB] bg-[#FCFAF8] px-1 py-1"
    >
      {items.map(({ id, label, icon: Icon, badge }) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectTab(id)}
            className={`relative flex flex-col items-center justify-center gap-0.5 rounded-md py-1.5 text-[11px] font-medium transition-colors ${
              active ? "text-[#DC4C3E]" : "text-[#666666] hover:text-[#202020]"
            }`}
          >
            <Icon className="h-4 w-4" strokeWidth={active ? 2.2 : 1.8} />
            <span>{label}</span>
            {badge !== undefined && badge > 0 && (
              <span className="absolute right-3 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC4C3E] px-1 text-[10px] font-semibold text-white">
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

interface MobileDrawerProps {
  open: boolean;
  projects: Project[];
  tags: Tag[];
  selectedProjectId: number | null;
  onClose: () => void;
  onSelectProject: (projectId: number | null) => void;
  onOpenNewProject: () => void;
  onCreateTag: (name: string) => Promise<void>;
  onDeleteTag: (id: number) => Promise<void>;
}

export function MobileDrawer({
  open,
  projects,
  tags,
  selectedProjectId,
  onClose,
  onSelectProject,
  onOpenNewProject,
  onCreateTag,
  onDeleteTag,
}: MobileDrawerProps) {
  const { t } = useI18n();
  const [newTag, setNewTag] = useState("");

  if (!open) return null;

  const handleTagAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTag.trim().replace(/^#/, "");
    if (!cleaned) return;
    await onCreateTag(cleaned);
    setNewTag("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.nav.projectsAndTags}
      className="fixed inset-0 z-50 flex bg-black/25"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-[260px] max-w-[85vw] flex-col border-r border-[#EFECE8] bg-[#FCFAF8]">
        <div className="flex items-center justify-between border-b border-[#EFECE8] px-4 py-3">
          <span className="text-[14px] font-semibold text-[#202020]">{t.nav.projectsAndTags}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.nav.closeMenu}
            className="rounded p-1 text-[#666666] hover:bg-[#EFECE8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="text-[12px] font-semibold text-[#666666]">{t.nav.myProjects}</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNewProject();
              }}
              aria-label={t.nav.newProject}
              className="rounded p-0.5 text-[#666666] hover:bg-[#EFECE8]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onSelectProject(null);
                onClose();
              }}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] ${
                selectedProjectId === null
                  ? "bg-[#FDF1EF] font-medium text-[#DC4C3E]"
                  : "text-[#202020] hover:bg-[#F3F1EE]"
              }`}
            >
              {t.common.allProjects}
            </button>
            {projects
              .filter((p) => !p.archived)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectProject(p.id);
                    onClose();
                  }}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] ${
                    selectedProjectId === p.id
                      ? "bg-[#FDF1EF] font-medium text-[#DC4C3E]"
                      : "text-[#202020] hover:bg-[#F3F1EE]"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="truncate">{p.name}</span>
                </button>
              ))}
          </div>

          <div className="mt-6">
            <span className="mb-1.5 block px-1 text-[12px] font-semibold text-[#666666]">
              {t.nav.tags}
            </span>
            <form onSubmit={handleTagAdd} className="mb-2 flex gap-1">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder={t.nav.addTagPlaceholder}
                className="w-full rounded border border-[#DCDCDC] bg-white px-2 py-1 text-[12px] outline-none focus:border-[#DC4C3E]"
              />
              <button
                type="submit"
                className="rounded bg-[#DC4C3E] px-2 py-1 text-[11.5px] font-medium text-white"
              >
                +
              </button>
            </form>
            <div className="flex flex-wrap gap-1">
              {tags.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1 rounded border border-[#E8E5E0] bg-white px-2 py-0.5 text-[12px] text-[#555555]"
                >
                  <Hash className="h-3 w-3 text-[#8F8F8F]" />
                  {tag.name}
                  <button
                    type="button"
                    onClick={() => onDeleteTag(tag.id)}
                    aria-label={t.nav.removeTag(tag.name)}
                    className="text-[#8F8F8F] hover:text-[#DC4C3E]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
