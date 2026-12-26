import { useState } from "react";
import {
  AlarmClock,
  BarChart2,
  CalendarDays,
  Hash,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  X,
} from "lucide-react";
import type { Project, Tag } from "../api/types";
import { useI18n } from "../i18n/context";

export type NavTab = "workspace" | "clock" | "stats" | "settings";

interface SidebarProps {
  activeTab: NavTab;
  selectedProjectId: number | null;
  collapsed: boolean;
  projects: Project[];
  tags: Tag[];
  todayEntryCount: number;
  runningTimersCount: number;
  onSelectTab: (tab: NavTab) => void;
  onSelectProject: (projectId: number | null) => void;
  onToggleCollapse: () => void;
  onOpenNewProject: () => void;
  onCreateTag: (name: string) => Promise<void>;
  onDeleteTag: (id: number) => Promise<void>;
}

export function Sidebar({
  activeTab,
  selectedProjectId,
  collapsed,
  projects,
  tags,
  todayEntryCount,
  runningTimersCount,
  onSelectTab,
  onSelectProject,
  onToggleCollapse,
  onOpenNewProject,
  onCreateTag,
  onDeleteTag,
}: SidebarProps) {
  const { t } = useI18n();
  const [addingTag, setAddingTag] = useState(false);
  const [newTagName, setNewTagName] = useState("");

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof CalendarDays;
    badge?: number;
  }> = [
    { id: "workspace", label: t.nav.workspace, icon: CalendarDays, badge: todayEntryCount || undefined },
    { id: "clock", label: t.nav.clock, icon: AlarmClock, badge: runningTimersCount || undefined },
    { id: "stats", label: t.nav.stats, icon: BarChart2 },
    { id: "settings", label: t.nav.settings, icon: Settings },
  ];

  if (collapsed) {
    return (
      <aside className="flex w-12 shrink-0 flex-col items-center border-r border-[#EFECE8] bg-[#FCFAF8] py-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={t.nav.expandSidebar}
          title={`${t.nav.expandSidebar} (Ctrl+M)`}
          className="rounded p-1.5 text-[#666666] hover:bg-[#EFECE8] hover:text-[#202020]"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
        <nav className="mt-4 flex flex-col gap-1.5">
          {navItems.map(({ id, icon: Icon, label }) => {
            const isActive = activeTab === id && (id !== "workspace" || selectedProjectId === null);
            return (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={label}
                onClick={() => {
                  onSelectProject(null);
                  onSelectTab(id);
                }}
                className={`rounded-md p-2 transition-colors ${
                  isActive
                    ? "bg-[#FDF1EF] text-[#DC4C3E]"
                    : "text-[#666666] hover:bg-[#F3F1EE] hover:text-[#202020]"
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </nav>
      </aside>
    );
  }

  const handleTagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTagName.trim().replace(/^#/, "");
    if (!cleaned) return;
    await onCreateTag(cleaned);
    setNewTagName("");
    setAddingTag(false);
  };

  return (
    <aside className="flex w-[224px] shrink-0 flex-col border-r border-[#EFECE8] bg-[#FCFAF8] select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-3.5 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-[#DC4C3E] text-white">
            <AlarmClock className="h-3.5 w-3.5" strokeWidth={2.2} />
          </span>
          <span className="text-[14px] font-semibold tracking-[-0.01em] text-[#202020]">
            {t.appName}
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={t.nav.collapseSidebar}
          title={`${t.nav.collapseSidebar} (Ctrl+M)`}
          className="rounded p-1 text-[#666666] hover:bg-[#EFECE8] hover:text-[#202020]"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Main navigation */}
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        <nav aria-label={t.nav.mainLabel} className="space-y-0.5">
          {navItems.map(({ id, label, icon: Icon, badge }) => {
            const isActive = activeTab === id && (id !== "workspace" || selectedProjectId === null);
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelectProject(null);
                  onSelectTab(id);
                }}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-[13.5px] transition-colors ${
                  isActive
                    ? "bg-[#FDF1EF] font-medium text-[#DC4C3E]"
                    : "text-[#202020] hover:bg-[#F3F1EE]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${isActive ? "text-[#DC4C3E]" : "text-[#666666]"}`}
                    strokeWidth={1.85}
                  />
                  {label}
                </span>
                {badge !== undefined && badge > 0 && (
                  <span
                    className={`tabular-nums text-[11.5px] ${
                      isActive ? "text-[#DC4C3E]" : "text-[#8F8F8F]"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Projects section (Todoist-style) */}
        <div className="mt-5">
          <div className="flex items-center justify-between px-2.5 pb-1.5">
            <span className="text-[12px] font-semibold text-[#666666]">{t.nav.myProjects}</span>
            <button
              type="button"
              onClick={onOpenNewProject}
              aria-label={t.nav.newProject}
              title={t.nav.newProject}
              className="rounded p-0.5 text-[#666666] hover:bg-[#EFECE8] hover:text-[#202020]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-0.5">
            {projects
              .filter((p) => !p.archived)
              .map((project) => {
                const isSelected = activeTab === "workspace" && selectedProjectId === project.id;
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => {
                      onSelectProject(isSelected ? null : project.id);
                      onSelectTab("workspace");
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13.5px] transition-colors ${
                      isSelected
                        ? "bg-[#FDF1EF] font-medium text-[#DC4C3E]"
                        : "text-[#202020] hover:bg-[#F3F1EE]"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: project.color }}
                    />
                    <span className="truncate">{project.name}</span>
                  </button>
                );
              })}
            {projects.filter((p) => !p.archived).length === 0 && (
              <p className="px-2.5 py-1 text-[12px] text-[#8F8F8F]">{t.nav.noActiveProjects}</p>
            )}
          </div>
        </div>

        {/* Tags section */}
        <div className="mt-5">
          <div className="flex items-center justify-between px-2.5 pb-1.5">
            <span className="text-[12px] font-semibold text-[#666666]">{t.nav.tags}</span>
            <button
              type="button"
              onClick={() => setAddingTag((v) => !v)}
              aria-label={t.nav.newTag}
              title={t.nav.newTag}
              className="rounded p-0.5 text-[#666666] hover:bg-[#EFECE8] hover:text-[#202020]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {addingTag && (
            <form onSubmit={handleTagSubmit} className="mb-2 flex items-center gap-1 px-2">
              <input
                type="text"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder={t.nav.tagPlaceholder}
                autoFocus
                className="w-full rounded border border-[#DCDCDC] bg-white px-2 py-1 text-[12.5px] text-[#202020] outline-none focus:border-[#DC4C3E]"
              />
              <button
                type="submit"
                className="rounded bg-[#DC4C3E] px-2 py-1 text-[12px] font-medium text-white hover:bg-[#C53727]"
              >
                {t.common.ok}
              </button>
            </form>
          )}

          <div className="flex flex-wrap gap-1 px-2">
            {tags.map((tag) => (
              <span
                key={tag.id}
                className="group inline-flex items-center gap-1 rounded border border-[#E8E5E0] bg-white px-2 py-0.5 text-[12px] text-[#555555]"
              >
                <Hash className="h-3 w-3 text-[#8F8F8F]" />
                {tag.name}
                <button
                  type="button"
                  onClick={() => onDeleteTag(tag.id)}
                  aria-label={t.nav.removeTag(tag.name)}
                  className="ml-0.5 hidden text-[#8F8F8F] hover:text-[#DC4C3E] group-hover:inline"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
