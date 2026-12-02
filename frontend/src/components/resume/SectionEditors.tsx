import React, { useState } from "react";
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Sparkles,
  ExternalLink,
  FolderPlus,
  Check,
} from "lucide-react";
import { Button, Badge } from "@/components/ui/Primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { AIAssistTarget } from "./AIAssistDrawer";
import type { StudioSectionKey } from "./SectionNavigator";
import type {
  ProjectResponse,
  ResumeContentManifest,
} from "@/types/api";

interface SectionEditorsProps {
  activeSection: StudioSectionKey;
  manifest: ResumeContentManifest;
  onChange: (next: ResumeContentManifest) => void;
  onOpenAIAssist: (target: AIAssistTarget) => void;
  profileProjects?: ProjectResponse[];
  jdKeywords?: string[];
}

const inputCls =
  "w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-indigo-500 transition-colors";
const labelCls = "block text-[11px] font-medium text-text-muted mb-1";

export const SectionEditors: React.FC<SectionEditorsProps> = ({
  activeSection,
  manifest,
  onChange,
  onOpenAIAssist,
  profileProjects = [],
  jdKeywords = [],
}) => {
  const [newSkillCategory, setNewSkillCategory] = useState("");
  const [newCertification, setNewCertification] = useState("");
  const [showProfilePicker, setShowProfilePicker] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
  }>({ open: false, title: "", description: "", onConfirm: () => {} });

  const allSkillsFlat = Object.values(manifest.ordered_skills || {}).flat();

  // ============================================================================
  // 1. HEADER & CONTACT LINKS
  // ============================================================================
  if (activeSection === "header") {
    const p = manifest.personal_info || {
      full_name: "",
      display_name: "",
      phone: "",
      email: "",
      location: "",
    };
    const links = manifest.links || {};

    const updatePersonal = (field: string, value: string) => {
      onChange({
        ...manifest,
        personal_info: {
          ...p,
          [field]: value,
          ...(field === "full_name" && !p.display_name ? { display_name: value } : {}),
        },
      });
    };

    const updateLink = (key: "linkedin" | "github" | "portfolio", field: "display" | "url", value: string) => {
      const current = links[key] || { display: "", url: "" };
      onChange({
        ...manifest,
        links: {
          ...links,
          [key]: {
            ...current,
            [field]: value,
          },
        },
      });
    };

    return (
      <div className="space-y-5">
        <div>
          <h3 className="text-sm font-bold text-text-primary">Personal Info & Header Links</h3>
          <p className="text-xs text-text-muted mt-0.5">
            Contact details and top-of-page links displayed across web preview, PDF, and DOCX exports.
          </p>
        </div>

        <div className="bg-surface border border-surface-border rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Full Name</label>
              <input
                type="text"
                value={p.full_name || ""}
                onChange={(e) => updatePersonal("full_name", e.target.value)}
                placeholder="Jordan Patel"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Display Name (Resume Header)</label>
              <input
                type="text"
                value={p.display_name || ""}
                onChange={(e) => updatePersonal("display_name", e.target.value)}
                placeholder="Jordan Patel"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>Target Headline</label>
            <input
              type="text"
              value={manifest.headline || ""}
              onChange={(e) => onChange({ ...manifest, headline: e.target.value })}
              placeholder="Backend & Distributed Systems Engineer"
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Email</label>
              <input
                type="email"
                value={p.email || ""}
                onChange={(e) => updatePersonal("email", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Phone</label>
              <input
                type="text"
                value={p.phone || ""}
                onChange={(e) => updatePersonal("phone", e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Location</label>
              <input
                type="text"
                value={p.location || ""}
                onChange={(e) => updatePersonal("location", e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        </div>

        <div className="bg-surface border border-surface-border rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-text-primary uppercase tracking-wider">Header Links</h4>
          {(["linkedin", "github", "portfolio"] as const).map((key) => {
            const item = links[key] || { display: "", url: "" };
            return (
              <div key={key} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>{key.toUpperCase()} Label</label>
                  <input
                    type="text"
                    value={item.display || ""}
                    placeholder={key === "linkedin" ? "LinkedIn" : key === "github" ? "GitHub" : "Portfolio"}
                    onChange={(e) => updateLink(key, "display", e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>{key.toUpperCase()} URL</label>
                  <input
                    type="url"
                    value={item.url || ""}
                    placeholder={`https://${key}.com/...`}
                    onChange={(e) => updateLink(key, "url", e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ============================================================================
  // 2. PROFESSIONAL SUMMARY
  // ============================================================================
  if (activeSection === "summary") {
    const words = (manifest.summary || "").trim() ? (manifest.summary || "").trim().split(/\s+/).length : 0;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Professional Summary</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Concise 2–4 sentence positioning tailored to {manifest.target_role || "the target role"}.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onOpenAIAssist({
                  label: "Professional Summary",
                  action: "improve_summary",
                  currentText: manifest.summary || "",
                  contextRole: manifest.target_role,
                  contextSkills: allSkillsFlat.slice(0, 12),
                  jdKeywords,
                  onApply: (newText) => onChange({ ...manifest, summary: newText }),
                })
              }
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              Improve with AI
            </Button>
          </div>
        </div>

        <div className="bg-surface border border-surface-border rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-text-muted">
            <span>Executive Summary Text</span>
            <span className="font-mono">{words} words · {(manifest.summary || "").length} chars</span>
          </div>
          <textarea
            rows={5}
            value={manifest.summary || ""}
            onChange={(e) => onChange({ ...manifest, summary: e.target.value })}
            placeholder="Results-driven software engineer specializing in..."
            className={`${inputCls} leading-relaxed resize-y`}
          />
        </div>

        {manifest.tailoring_notes && manifest.tailoring_notes.length > 0 && (
          <div className="bg-surface-elevated/60 border border-surface-border rounded-xl p-4 space-y-2">
            <h4 className="text-xs font-bold text-text-primary uppercase tracking-wider">
              AI Tailoring Rationale
            </h4>
            <ul className="list-disc list-inside text-xs text-text-secondary space-y-1">
              {manifest.tailoring_notes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // 3. TECHNICAL SKILLS
  // ============================================================================
  if (activeSection === "skills") {
    const categories = Object.entries(manifest.ordered_skills || {});

    const updateCategorySkills = (cat: string, rawCommaStr: string) => {
      const list = rawCommaStr
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      onChange({
        ...manifest,
        ordered_skills: {
          ...(manifest.ordered_skills || {}),
          [cat]: list,
        },
      });
    };

    const handleAddCategory = () => {
      const clean = newSkillCategory.trim().toLowerCase().replace(/\s+/g, "_");
      if (!clean) return;
      if (manifest.ordered_skills?.[clean]) return;
      onChange({
        ...manifest,
        ordered_skills: {
          ...(manifest.ordered_skills || {}),
          [clean]: [],
        },
      });
      setNewSkillCategory("");
    };

    const removeCategory = (cat: string) => {
      const next = { ...(manifest.ordered_skills || {}) };
      delete next[cat];
      onChange({ ...manifest, ordered_skills: next });
    };

    return (
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-bold text-text-primary">Technical Skills</h3>
          <p className="text-xs text-text-muted mt-0.5">
            Group skills cleanly by category using comma-separated values. Empty categories are omitted on export.
          </p>
        </div>

        {/* Add Category */}
        <div className="flex gap-2">
          <input
            type="text"
            value={newSkillCategory}
            onChange={(e) => setNewSkillCategory(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddCategory()}
            placeholder="New category (e.g. cloud_devops, databases)"
            className={inputCls}
          />
          <Button variant="secondary" size="sm" onClick={handleAddCategory} className="shrink-0">
            <Plus className="w-3.5 h-3.5" />
            Add Category
          </Button>
        </div>

        <div className="space-y-3">
          {categories.length === 0 ? (
            <div className="p-6 text-center text-xs text-text-muted border border-dashed border-surface-border rounded-xl">
              No skill categories yet. Add a category above to get started.
            </div>
          ) : (
            categories.map(([category, skillsList]) => (
              <div
                key={category}
                className="bg-surface border border-surface-border rounded-xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-text-primary capitalize">
                    {category.replace(/_/g, " ")}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: `Remove "${category.replace(/_/g, " ")}"?`,
                        description: "All skills inside this category will be removed from this resume draft.",
                        onConfirm: () => removeCategory(category),
                      })
                    }
                    className="p-1 rounded text-text-muted hover:text-red-400 transition-colors"
                    title="Delete category"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={Array.isArray(skillsList) ? skillsList.join(", ") : String(skillsList || "")}
                  onChange={(e) => updateCategorySkills(category, e.target.value)}
                  placeholder="Python, TypeScript, FastAPI, PostgreSQL"
                  className={`${inputCls} font-mono`}
                />
              </div>
            ))
          )}
        </div>

        <ConfirmDialog
          open={confirmState.open}
          onClose={() => setConfirmState((s) => ({ ...s, open: false }))}
          onConfirm={confirmState.onConfirm}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel="Remove"
          danger
        />
      </div>
    );
  }

  // ============================================================================
  // 4. PROJECTS
  // ============================================================================
  if (activeSection === "projects") {
    const projects = manifest.projects || [];
    const existingIds = new Set(projects.map((p) => p.id));
    const importableProfileProjects = profileProjects.filter(
      (pp) => !existingIds.has(pp.slug) && !existingIds.has(pp.id)
    );

    const updateProject = (idx: number, patch: Record<string, any>) => {
      const next = [...projects];
      next[idx] = { ...next[idx], ...patch };
      onChange({ ...manifest, projects: next });
    };

    const moveProject = (idx: number, delta: -1 | 1) => {
      const target = idx + delta;
      if (target < 0 || target >= projects.length) return;
      const next = [...projects];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      onChange({ ...manifest, projects: next });
    };

    const addBlankProject = () => {
      const next = [
        ...projects,
        {
          id: `proj_${Date.now()}`,
          title: "New Engineering Project",
          subtitle: "Tech stack summary",
          bullets: ["Engineered core feature resulting in measurable improvement."],
          links: [],
        },
      ];
      onChange({ ...manifest, projects: next });
    };

    const addFromProfile = (proj: ProjectResponse) => {
      const next = [
        ...projects,
        {
          id: proj.slug || proj.id,
          title: proj.title,
          subtitle: proj.subtitle || proj.skills?.slice(0, 4).join(" · ") || "",
          bullets: proj.bullets && proj.bullets.length > 0 ? proj.bullets : [""],
          links: proj.links || [],
        },
      ];
      onChange({ ...manifest, projects: next });
      setShowProfilePicker(false);
    };

    const setProjectLink = (projIdx: number, labelType: "Live Demo" | "GitHub", url: string) => {
      const proj = projects[projIdx];
      const existing = [...(proj.links || [])];
      const matchIdx = existing.findIndex((l) =>
        labelType === "Live Demo"
          ? ["demo", "live", "live demo", "website", "app"].includes((l.label || "").toLowerCase())
          : ["github", "code", "repo", "repository"].includes((l.label || "").toLowerCase())
      );

      if (url.trim()) {
        if (matchIdx >= 0) existing[matchIdx] = { label: labelType, url: url.trim() };
        else existing.push({ label: labelType, url: url.trim() });
      } else if (matchIdx >= 0) {
        existing.splice(matchIdx, 1);
      }
      updateProject(projIdx, { links: existing });
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Projects ({projects.length})</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Reorder projects, attach GitHub or Live Demo links, and rewrite bullets with AI Assist.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {importableProfileProjects.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowProfilePicker(!showProfilePicker)}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                From Profile ({importableProfileProjects.length})
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={addBlankProject}>
              <Plus className="w-3.5 h-3.5" />
              Add Project
            </Button>
          </div>
        </div>

        {/* Profile Project Quick Picker */}
        {showProfilePicker && importableProfileProjects.length > 0 && (
          <div className="bg-indigo-500/5 border border-indigo-500/30 rounded-xl p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
              Add Verified Project from Profile
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {importableProfileProjects.map((pp) => (
                <button
                  key={pp.id}
                  type="button"
                  onClick={() => addFromProfile(pp)}
                  className="w-full text-left p-2.5 rounded-lg bg-surface border border-surface-border hover:border-indigo-500/40 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-text-primary truncate">{pp.title}</div>
                    <div className="text-[11px] text-text-muted truncate">{pp.subtitle || pp.skills?.join(", ")}</div>
                  </div>
                  <Badge variant="primary">Insert</Badge>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          {projects.map((proj, pIdx) => {
            const liveUrl =
              proj.links?.find((l) => ["demo", "live", "live demo", "website", "app"].includes((l.label || "").toLowerCase()))?.url || "";
            const ghUrl =
              proj.links?.find((l) => ["github", "code", "repo", "repository"].includes((l.label || "").toLowerCase()))?.url || "";

            return (
              <div
                key={proj.id || pIdx}
                className="bg-surface border border-surface-border rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-surface-border">
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge variant="default">#{pIdx + 1}</Badge>
                    <span className="text-xs font-bold text-text-primary truncate">{proj.title || "Untitled Project"}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveProject(pIdx, -1)}
                      disabled={pIdx === 0}
                      className="p-1 rounded text-text-muted hover:text-text-primary disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveProject(pIdx, 1)}
                      disabled={pIdx === projects.length - 1}
                      className="p-1 rounded text-text-muted hover:text-text-primary disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: `Remove "${proj.title}"?`,
                          description: "This removes the project from this tailored resume draft. Your master profile retains it.",
                          onConfirm: () => {
                            const next = [...projects];
                            next.splice(pIdx, 1);
                            onChange({ ...manifest, projects: next });
                          },
                        })
                      }
                      className="p-1 rounded text-text-muted hover:text-red-400"
                      title="Remove project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Project Title</label>
                    <input
                      type="text"
                      value={proj.title || ""}
                      onChange={(e) => updateProject(pIdx, { title: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Subtitle / Stack</label>
                    <input
                      type="text"
                      value={proj.subtitle || ""}
                      onChange={(e) => updateProject(pIdx, { subtitle: e.target.value })}
                      placeholder="React, FastAPI, PostgreSQL"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Live Demo URL</label>
                    <div className="relative">
                      <input
                        type="url"
                        value={liveUrl}
                        placeholder="https://demo.example.com"
                        onChange={(e) => setProjectLink(pIdx, "Live Demo", e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>GitHub URL</label>
                    <input
                      type="url"
                      value={ghUrl}
                      placeholder="https://github.com/user/repo"
                      onChange={(e) => setProjectLink(pIdx, "GitHub", e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Bullets */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-text-muted">Impact Bullets</span>
                    <button
                      type="button"
                      onClick={() => updateProject(pIdx, { bullets: [...(proj.bullets || []), ""] })}
                      className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Add Bullet
                    </button>
                  </div>

                  {(proj.bullets || []).map((bullet, bIdx) => (
                    <div key={bIdx} className="flex items-start gap-1.5">
                      <textarea
                        rows={2}
                        value={bullet}
                        onChange={(e) => {
                          const nextBullets = [...(proj.bullets || [])];
                          nextBullets[bIdx] = e.target.value;
                          updateProject(pIdx, { bullets: nextBullets });
                        }}
                        className={`${inputCls} resize-y leading-relaxed flex-1`}
                      />
                      <button
                        type="button"
                        title="Rewrite bullet with AI"
                        onClick={() =>
                          onOpenAIAssist({
                            label: `${proj.title} · Bullet ${bIdx + 1}`,
                            action: "rewrite_bullet",
                            currentText: bullet,
                            contextRole: manifest.target_role,
                            contextSkills: allSkillsFlat.slice(0, 10),
                            jdKeywords,
                            onApply: (newText) => {
                              const nextBullets = [...(proj.bullets || [])];
                              nextBullets[bIdx] = newText;
                              updateProject(pIdx, { bullets: nextBullets });
                            },
                          })
                        }
                        className="p-2 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete bullet"
                        onClick={() => {
                          const nextBullets = [...(proj.bullets || [])];
                          nextBullets.splice(bIdx, 1);
                          updateProject(pIdx, { bullets: nextBullets });
                        }}
                        className="p-2 rounded-lg text-text-muted hover:text-red-400 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <ConfirmDialog
          open={confirmState.open}
          onClose={() => setConfirmState((s) => ({ ...s, open: false }))}
          onConfirm={confirmState.onConfirm}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel="Remove"
          danger
        />
      </div>
    );
  }

  // ============================================================================
  // 5. EXPERIENCE & ACHIEVEMENTS
  // ============================================================================
  if (activeSection === "experience") {
    const leadership = manifest.leadership || [];
    const achievements = manifest.achievements || [];

    const updateLeadership = (idx: number, patch: Record<string, any>) => {
      const next = [...leadership];
      next[idx] = { ...next[idx], ...patch };
      onChange({ ...manifest, leadership: next });
    };

    const updateAchievement = (idx: number, patch: Record<string, any>) => {
      const next = [...achievements];
      next[idx] = { ...next[idx], ...patch };
      onChange({ ...manifest, achievements: next });
    };

    return (
      <div className="space-y-6">
        {/* Experience / Leadership */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Experience & Leadership</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Work experience, internships, and leadership roles with measurable impact bullets.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                onChange({
                  ...manifest,
                  leadership: [
                    ...leadership,
                    {
                      id: `exp_${Date.now()}`,
                      role: "Software Engineer",
                      organization: "Organization Name",
                      duration: "2024 – Present",
                      description: "",
                      bullets: [""],
                    },
                  ],
                })
              }
            >
              <Plus className="w-3.5 h-3.5" /> Add Experience
            </Button>
          </div>

          {leadership.map((exp, idx) => (
            <div key={exp.id || idx} className="bg-surface border border-surface-border rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-surface-border">
                <span className="text-xs font-bold text-text-primary">
                  {exp.role || "Role"} · {exp.organization || "Organization"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = [...leadership];
                    next.splice(idx, 1);
                    onChange({ ...manifest, leadership: next });
                  }}
                  className="p-1 rounded text-text-muted hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>Role / Title</label>
                  <input
                    type="text"
                    value={exp.role || ""}
                    onChange={(e) => updateLeadership(idx, { role: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Organization</label>
                  <input
                    type="text"
                    value={exp.organization || ""}
                    onChange={(e) => updateLeadership(idx, { organization: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Duration</label>
                  <input
                    type="text"
                    value={exp.duration || ""}
                    onChange={(e) => updateLeadership(idx, { duration: e.target.value })}
                    placeholder="Jun 2024 – Present"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Summary Line (optional)</label>
                <input
                  type="text"
                  value={exp.description || ""}
                  onChange={(e) => updateLeadership(idx, { description: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-text-muted">Role Bullets</span>
                  <button
                    type="button"
                    onClick={() => updateLeadership(idx, { bullets: [...(exp.bullets || []), ""] })}
                    className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Bullet
                  </button>
                </div>
                {(exp.bullets || []).map((b, bIdx) => (
                  <div key={bIdx} className="flex items-start gap-1.5">
                    <textarea
                      rows={2}
                      value={b}
                      onChange={(e) => {
                        const nextBullets = [...(exp.bullets || [])];
                        nextBullets[bIdx] = e.target.value;
                        updateLeadership(idx, { bullets: nextBullets });
                      }}
                      className={`${inputCls} flex-1`}
                    />
                    <button
                      type="button"
                      title="AI Assist"
                      onClick={() =>
                        onOpenAIAssist({
                          label: `${exp.role} · Bullet ${bIdx + 1}`,
                          action: "rewrite_bullet",
                          currentText: b,
                          contextRole: manifest.target_role,
                          contextSkills: allSkillsFlat.slice(0, 10),
                          jdKeywords,
                          onApply: (newText) => {
                            const nextBullets = [...(exp.bullets || [])];
                            nextBullets[bIdx] = newText;
                            updateLeadership(idx, { bullets: nextBullets });
                          },
                        })
                      }
                      className="p-2 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextBullets = [...(exp.bullets || [])];
                        nextBullets.splice(bIdx, 1);
                        updateLeadership(idx, { bullets: nextBullets });
                      }}
                      className="p-2 rounded-lg text-text-muted hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Achievements */}
        <div className="space-y-3 pt-4 border-t border-surface-border">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-text-primary">Key Achievements</h4>
              <p className="text-xs text-text-muted mt-0.5">
                Awards, hackathons, honors, and standout milestones.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onChange({
                  ...manifest,
                  achievements: [
                    ...achievements,
                    { id: `ach_${Date.now()}`, title: "Achievement Title", description: "", bullets: [] },
                  ],
                })
              }
            >
              <Plus className="w-3.5 h-3.5" /> Add Achievement
            </Button>
          </div>

          {achievements.map((ach, idx) => (
            <div key={ach.id || idx} className="bg-surface border border-surface-border rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={ach.title || ""}
                  onChange={(e) => updateAchievement(idx, { title: e.target.value })}
                  placeholder="Award or milestone title"
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = [...achievements];
                    next.splice(idx, 1);
                    onChange({ ...manifest, achievements: next });
                  }}
                  className="p-2 rounded-lg text-text-muted hover:text-red-400 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                rows={2}
                value={ach.description || ""}
                onChange={(e) => updateAchievement(idx, { description: e.target.value })}
                placeholder="Context, scale, and result..."
                className={inputCls}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ============================================================================
  // 6. PROFESSIONAL DEVELOPMENT
  // ============================================================================
  if (activeSection === "professional_development") {
    const items = manifest.professional_development || [];
    const updatePd = (idx: number, patch: Record<string, any>) => {
      const next = [...items];
      next[idx] = { ...next[idx], ...patch };
      onChange({ ...manifest, professional_development: next });
    };

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Professional Development</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Specialized training, workshops, bootcamps, and continuing education.
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              onChange({
                ...manifest,
                professional_development: [
                  ...items,
                  {
                    id: `pd_${Date.now()}`,
                    title: "Course or Program",
                    organization: "Institution",
                    date: "2025",
                    bullets: [],
                  },
                ],
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add Entry
          </Button>
        </div>

        {items.map((pd, idx) => (
          <div key={pd.id || idx} className="bg-surface border border-surface-border rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-surface-border">
              <span className="text-xs font-bold text-text-primary">{pd.title || "Training Entry"}</span>
              <button
                type="button"
                onClick={() => {
                  const next = [...items];
                  next.splice(idx, 1);
                  onChange({ ...manifest, professional_development: next });
                }}
                className="p-1 rounded text-text-muted hover:text-red-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Title</label>
                <input
                  type="text"
                  value={pd.title || ""}
                  onChange={(e) => updatePd(idx, { title: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Organization</label>
                <input
                  type="text"
                  value={pd.organization || ""}
                  onChange={(e) => updatePd(idx, { organization: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Date</label>
                <input
                  type="text"
                  value={pd.date || ""}
                  onChange={(e) => updatePd(idx, { date: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // ============================================================================
  // 7. EDUCATION
  // ============================================================================
  if (activeSection === "education") {
    const education = manifest.education || [];
    const updateEdu = (idx: number, patch: Record<string, any>) => {
      const next = [...education];
      next[idx] = { ...next[idx], ...patch };
      onChange({ ...manifest, education: next });
    };

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-text-primary">Education</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Academic degrees, institutions, dates, and optional GPA/CGPA.
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              onChange({
                ...manifest,
                education: [
                  ...education,
                  {
                    degree: "B.S. in Computer Science",
                    institution: "University Name",
                    duration: "2021 – 2025",
                    cgpa: "",
                  },
                ],
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add Degree
          </Button>
        </div>

        {education.map((edu, idx) => (
          <div key={idx} className="bg-surface border border-surface-border rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-surface-border">
              <span className="text-xs font-bold text-text-primary">{edu.degree || "Degree"}</span>
              <button
                type="button"
                onClick={() => {
                  const next = [...education];
                  next.splice(idx, 1);
                  onChange({ ...manifest, education: next });
                }}
                className="p-1 rounded text-text-muted hover:text-red-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Degree</label>
                <input
                  type="text"
                  value={edu.degree || ""}
                  onChange={(e) => updateEdu(idx, { degree: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Institution</label>
                <input
                  type="text"
                  value={edu.institution || ""}
                  onChange={(e) => updateEdu(idx, { institution: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Duration</label>
                <input
                  type="text"
                  value={edu.duration || ""}
                  onChange={(e) => updateEdu(idx, { duration: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>CGPA / Grade (optional)</label>
                <input
                  type="text"
                  value={edu.cgpa || edu.score || ""}
                  onChange={(e) => updateEdu(idx, { cgpa: e.target.value })}
                  placeholder="e.g. 8.9/10"
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // ============================================================================
  // 8. CERTIFICATIONS
  // ============================================================================
  const certs = manifest.certifications || [];
  const addCert = () => {
    const clean = newCertification.trim();
    if (!clean) return;
    onChange({ ...manifest, certifications: [...certs, clean] });
    setNewCertification("");
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-bold text-text-primary">Certifications</h3>
        <p className="text-xs text-text-muted mt-0.5">
          Industry credentials displayed as a crisp single-line or bulleted summary.
        </p>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={newCertification}
          onChange={(e) => setNewCertification(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addCert()}
          placeholder="e.g. AWS Certified Developer – Associate"
          className={inputCls}
        />
        <Button variant="secondary" size="sm" onClick={addCert} className="shrink-0">
          <Plus className="w-3.5 h-3.5" /> Add
        </Button>
      </div>

      <div className="space-y-2">
        {certs.map((cert, idx) => (
          <div
            key={idx}
            className="flex items-center gap-2 bg-surface border border-surface-border rounded-lg px-3 py-2"
          >
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <input
              type="text"
              value={cert}
              onChange={(e) => {
                const next = [...certs];
                next[idx] = e.target.value;
                onChange({ ...manifest, certifications: next });
              }}
              className="flex-1 bg-transparent text-xs text-text-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                const next = [...certs];
                next.splice(idx, 1);
                onChange({ ...manifest, certifications: next });
              }}
              className="p-1 rounded text-text-muted hover:text-red-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
