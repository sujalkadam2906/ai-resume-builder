import React, { useState } from "react";
import {
  User,
  FileText,
  Wrench,
  FolderGit2,
  Briefcase,
  GraduationCap,
  BookOpen,
  Award,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  CheckCircle2,
  GripVertical,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ResumeContentManifest } from "@/types/api";

export type StudioSectionKey =
  | "header"
  | "summary"
  | "skills"
  | "projects"
  | "experience"
  | "professional_development"
  | "education"
  | "certifications";

export const ORDERABLE_SECTION_KEYS = [
  "summary",
  "skills",
  "projects",
  "experience",
  "professional_development",
  "education",
  "certifications",
] as const;

export const SECTION_META: Record<
  StudioSectionKey,
  {
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    orderable: boolean;
  }
> = {
  header: {
    label: "Personal Info & Links",
    shortLabel: "Header",
    icon: User,
    orderable: false,
  },
  summary: {
    label: "Professional Summary",
    shortLabel: "Summary",
    icon: FileText,
    orderable: true,
  },
  skills: {
    label: "Technical Skills",
    shortLabel: "Skills",
    icon: Wrench,
    orderable: true,
  },
  projects: {
    label: "Projects",
    shortLabel: "Projects",
    icon: FolderGit2,
    orderable: true,
  },
  experience: {
    label: "Experience & Achievements",
    shortLabel: "Experience",
    icon: Briefcase,
    orderable: true,
  },
  professional_development: {
    label: "Prof. Development",
    shortLabel: "Prof. Dev",
    icon: BookOpen,
    orderable: true,
  },
  education: {
    label: "Education",
    shortLabel: "Education",
    icon: GraduationCap,
    orderable: true,
  },
  certifications: {
    label: "Certifications",
    shortLabel: "Certifications",
    icon: Award,
    orderable: true,
  },
};

export function getOrderedSectionKeys(sectionOrder?: string[] | null): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const key of [...(sectionOrder || []), ...ORDERABLE_SECTION_KEYS]) {
    if ((ORDERABLE_SECTION_KEYS as readonly string[]).includes(key) && !seen.has(key)) {
      seen.add(key);
      result.push(key);
    }
  }
  return result;
}

export function getSectionCompletion(
  manifest: ResumeContentManifest,
  key: StudioSectionKey
): { complete: boolean; countLabel?: string } {
  switch (key) {
    case "header":
      return {
        complete: Boolean(manifest.personal_info?.full_name?.trim() && manifest.personal_info?.email?.trim()),
      };
    case "summary": {
      const len = (manifest.summary || "").trim().length;
      return {
        complete: len >= 40,
        countLabel: len > 0 ? `${len}c` : undefined,
      };
    }
    case "skills": {
      const entries = Object.values(manifest.ordered_skills || {}).reduce(
        (acc, list) => acc + (Array.isArray(list) ? list.length : 0),
        0
      );
      return {
        complete: entries > 0,
        countLabel: entries > 0 ? `${entries}` : undefined,
      };
    }
    case "projects": {
      const count = manifest.projects?.length || 0;
      return {
        complete: count > 0,
        countLabel: `${count}`,
      };
    }
    case "experience": {
      const count = (manifest.leadership?.length || 0) + (manifest.achievements?.length || 0);
      return {
        complete: count > 0,
        countLabel: count > 0 ? `${count}` : undefined,
      };
    }
    case "professional_development": {
      const count = manifest.professional_development?.length || 0;
      return {
        complete: count > 0,
        countLabel: count > 0 ? `${count}` : undefined,
      };
    }
    case "education": {
      const count = manifest.education?.length || 0;
      return {
        complete: count > 0,
        countLabel: `${count}`,
      };
    }
    case "certifications": {
      const count = manifest.certifications?.length || 0;
      return {
        complete: count > 0,
        countLabel: count > 0 ? `${count}` : undefined,
      };
    }
  }
}

interface SectionNavigatorProps {
  manifest: ResumeContentManifest;
  activeSection: StudioSectionKey;
  onSelectSection: (section: StudioSectionKey) => void;
  hiddenSections: string[];
  onReorderSections: (nextOrder: string[]) => void;
  onToggleVisibility: (sectionKey: string) => void;
  onResetOrder: () => void;
}

export const SectionNavigator: React.FC<SectionNavigatorProps> = ({
  manifest,
  activeSection,
  onSelectSection,
  hiddenSections,
  onReorderSections,
  onToggleVisibility,
  onResetOrder,
}) => {
  const [draggedKey, setDraggedKey] = useState<string | null>(null);
  const orderedSections = getOrderedSectionKeys(manifest.section_order);
  const hiddenSet = new Set(hiddenSections);

  const moveItem = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= orderedSections.length) return;
    const next = [...orderedSections];
    const [moved] = next.splice(index, 1);
    next.splice(nextIdx, 0, moved);
    onReorderSections(next);
  };

  const handleDrop = (targetKey: string) => {
    if (!draggedKey || draggedKey === targetKey) {
      setDraggedKey(null);
      return;
    }
    const fromIdx = orderedSections.indexOf(draggedKey);
    const toIdx = orderedSections.indexOf(targetKey);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedKey(null);
      return;
    }
    const next = [...orderedSections];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onReorderSections(next);
    setDraggedKey(null);
  };

  const headerStatus = getSectionCompletion(manifest, "header");
  const HeaderIcon = SECTION_META.header.icon;

  return (
    <div className="flex flex-col h-full bg-surface border border-surface-border rounded-xl overflow-hidden">
      <div className="px-3.5 py-3 border-b border-surface-border flex items-center justify-between bg-surface-elevated/40">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
            Sections
          </h3>
          <p className="text-[10px] text-text-muted mt-0.5">
            Drag or use arrows to reorder
          </p>
        </div>
        <button
          type="button"
          onClick={onResetOrder}
          title="Reset default template order"
          className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {/* Pinned Header Section */}
        <button
          type="button"
          onClick={() => onSelectSection("header")}
          className={cn(
            "w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs transition-all border",
            activeSection === "header"
              ? "bg-indigo-500/15 border-indigo-500/40 text-text-primary font-semibold"
              : "border-transparent text-text-secondary hover:bg-surface-elevated hover:text-text-primary"
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            <HeaderIcon
              className={cn(
                "w-3.5 h-3.5 shrink-0",
                activeSection === "header" ? "text-indigo-400" : "text-text-muted"
              )}
            />
            <span className="truncate">{SECTION_META.header.label}</span>
          </div>
          {headerStatus.complete ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
          )}
        </button>

        <div className="pt-2 pb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">
          Ordered Resume Body
        </div>

        {/* Draggable Ordered Sections */}
        {orderedSections.map((key, idx) => {
          const typedKey = key as StudioSectionKey;
          const meta = SECTION_META[typedKey];
          if (!meta) return null;
          const Icon = meta.icon;
          const isActive = activeSection === typedKey;
          const isHidden = hiddenSet.has(key);
          const completion = getSectionCompletion(manifest, typedKey);

          return (
            <div
              key={key}
              draggable
              onDragStart={() => setDraggedKey(key)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(key)}
              onDragEnd={() => setDraggedKey(null)}
              className={cn(
                "group rounded-lg border transition-all",
                isActive
                  ? "bg-indigo-500/15 border-indigo-500/40"
                  : "border-transparent hover:bg-surface-elevated/80",
                draggedKey === key && "opacity-50",
                isHidden && "opacity-60"
              )}
            >
              <div className="flex items-center gap-1 px-1.5 py-1.5">
                <span
                  className="cursor-grab text-text-muted/60 hover:text-text-secondary p-0.5 shrink-0"
                  title="Drag to reorder"
                >
                  <GripVertical className="w-3 h-3" />
                </span>

                <button
                  type="button"
                  onClick={() => onSelectSection(typedKey)}
                  className="flex-1 flex items-center gap-2 min-w-0 text-left py-0.5"
                >
                  <Icon
                    className={cn(
                      "w-3.5 h-3.5 shrink-0",
                      isActive ? "text-indigo-400" : "text-text-muted"
                    )}
                  />
                  <span
                    className={cn(
                      "text-xs truncate",
                      isActive ? "font-semibold text-text-primary" : "text-text-secondary",
                      isHidden && "line-through"
                    )}
                  >
                    {meta.shortLabel}
                  </span>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  {completion.countLabel && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-elevated text-text-muted border border-surface-border mr-0.5">
                      {completion.countLabel}
                    </span>
                  )}
                  {completion.complete ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mr-0.5" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-surface-border shrink-0 mr-1" />
                  )}

                  <div className="hidden group-hover:flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => moveItem(idx, -1)}
                      disabled={idx === 0}
                      title="Move up"
                      className="p-0.5 rounded text-text-muted hover:text-text-primary disabled:opacity-30"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, 1)}
                      disabled={idx === orderedSections.length - 1}
                      title="Move down"
                      className="p-0.5 rounded text-text-muted hover:text-text-primary disabled:opacity-30"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleVisibility(key)}
                    title={isHidden ? "Show section in resume" : "Hide section from resume"}
                    className={cn(
                      "p-1 rounded transition-colors",
                      isHidden
                        ? "text-amber-400 hover:bg-amber-500/10"
                        : "text-text-muted hover:text-text-primary hover:bg-surface-elevated"
                    )}
                  >
                    {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
