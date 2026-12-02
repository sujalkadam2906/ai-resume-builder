import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  LayoutTemplate,
  MoreVertical,
  Palette,
  PenTool,
  Redo2,
  RefreshCw,
  Save,
  ShieldCheck,
  Target,
  Trash2,
  Undo2,
  Layers,
} from "lucide-react";
import { Button, Badge } from "@/components/ui/Primitives";
import { ConfirmDialog, Modal } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastContext";
import { resumesApi } from "@/services/api";
import { resolveTemplateSpec } from "@/lib/templates";
import { ResumePreview } from "./ResumePreview";
import { TemplatePickerModal } from "./TemplatePickerModal";
import { SectionNavigator, type StudioSectionKey } from "./SectionNavigator";
import { SectionEditors } from "./SectionEditors";
import { AIAssistDrawer, type AIAssistTarget } from "./AIAssistDrawer";
import type {
  ProjectResponse,
  ResumeContentManifest,
  ResumeResponse,
} from "@/types/api";

interface ResumeStudioProps {
  resume: ResumeResponse;
  profileProjects?: ProjectResponse[];
  jdKeywords?: string[];
}

interface Snapshot {
  manifest: ResumeContentManifest;
  title: string;
  templateId: string;
  themeConfig: Record<string, any>;
}

const cloneManifest = (m: ResumeContentManifest): ResumeContentManifest =>
  JSON.parse(JSON.stringify(m));

export const ResumeStudio: React.FC<ResumeStudioProps> = ({
  resume,
  profileProjects = [],
  jdKeywords = [],
}) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const initialSnapshot = useMemo<Snapshot>(
    () => ({
      manifest: cloneManifest(resume.editable_manifest),
      title: resume.resume_title,
      templateId: resume.template_id || resume.editable_manifest.template_id || "modern_professional",
      themeConfig: resume.theme_config || resume.editable_manifest.theme_config || {},
    }),
    [resume]
  );

  const [manifest, setManifest] = useState<ResumeContentManifest>(initialSnapshot.manifest);
  const [title, setTitle] = useState<string>(initialSnapshot.title);
  const [templateId, setTemplateId] = useState<string>(initialSnapshot.templateId);
  const [themeConfig, setThemeConfig] = useState<Record<string, any>>(initialSnapshot.themeConfig);

  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);

  const [activeSection, setActiveSection] = useState<StudioSectionKey>("summary");
  const [mobileTab, setMobileTab] = useState<"sections" | "editor" | "preview">("editor");
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [aiTarget, setAiTarget] = useState<AIAssistTarget | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<"pdf" | "docx" | null>(null);

  const lastResumeIdRef = useRef<string>(resume.id);
  const autosaveTimerRef = useRef<number | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  // Sync state when navigating to a different resume ID
  useEffect(() => {
    if (lastResumeIdRef.current !== resume.id) {
      lastResumeIdRef.current = resume.id;
      setManifest(cloneManifest(resume.editable_manifest));
      setTitle(resume.resume_title);
      setTemplateId(resume.template_id || resume.editable_manifest.template_id || "modern_professional");
      setThemeConfig(resume.theme_config || resume.editable_manifest.theme_config || {});
      setPast([]);
      setFuture([]);
      setSaveState("saved");
    }
  }, [resume]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const pushHistory = useCallback(
    (nextSnapshot: Snapshot) => {
      setPast((prev) => [
        ...prev.slice(-29),
        {
          manifest: cloneManifest(manifest),
          title,
          templateId,
          themeConfig: { ...themeConfig },
        },
      ]);
      setFuture([]);
      setManifest(nextSnapshot.manifest);
      setTitle(nextSnapshot.title);
      setTemplateId(nextSnapshot.templateId);
      setThemeConfig(nextSnapshot.themeConfig);
      setSaveState("dirty");
    },
    [manifest, title, templateId, themeConfig]
  );

  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast((prev) => prev.slice(0, -1));
    setFuture((prev) => [
      {
        manifest: cloneManifest(manifest),
        title,
        templateId,
        themeConfig: { ...themeConfig },
      },
      ...prev.slice(0, 29),
    ]);
    setManifest(previous.manifest);
    setTitle(previous.title);
    setTemplateId(previous.templateId);
    setThemeConfig(previous.themeConfig);
    setSaveState("dirty");
  }, [past, manifest, title, templateId, themeConfig]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const nextSnap = future[0];
    setFuture((prev) => prev.slice(1));
    setPast((prev) => [
      ...prev.slice(-29),
      {
        manifest: cloneManifest(manifest),
        title,
        templateId,
        themeConfig: { ...themeConfig },
      },
    ]);
    setManifest(nextSnap.manifest);
    setTitle(nextSnap.title);
    setTemplateId(nextSnap.templateId);
    setThemeConfig(nextSnap.themeConfig);
    setSaveState("dirty");
  }, [future, manifest, title, templateId, themeConfig]);

  const saveMutation = useMutation({
    mutationFn: (payload: {
      nextTitle: string;
      nextTemplateId: string;
      nextThemeConfig: Record<string, any>;
      nextManifest: ResumeContentManifest;
    }) => {
      const mergedManifest: ResumeContentManifest = {
        ...payload.nextManifest,
        template_id: payload.nextTemplateId,
        theme_config: payload.nextThemeConfig,
      };
      return resumesApi.patch(resume.id, {
        resume_title: payload.nextTitle,
        template_id: payload.nextTemplateId,
        theme_config: payload.nextThemeConfig,
        editable_manifest: mergedManifest,
      });
    },
    onMutate: () => {
      setSaveState("saving");
    },
    onSuccess: (updated) => {
      setSaveState("saved");
      setLastSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      queryClient.setQueryData(["resume-detail", resume.id], updated);
      queryClient.invalidateQueries({ queryKey: ["resumes-list"] });
    },
    onError: (err: any) => {
      setSaveState("error");
      toast.error("Failed to save resume", err?.message || "Please retry.");
    },
  });

  // Debounced autosave for draft resumes only (prevents accidental version bumps on approved docs)
  useEffect(() => {
    if (resume.status !== "draft" || saveState !== "dirty") return;
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(() => {
      saveMutation.mutate({
        nextTitle: title,
        nextTemplateId: templateId,
        nextThemeConfig: themeConfig,
        nextManifest: manifest,
      });
    }, 1500);

    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest, title, templateId, themeConfig, saveState, resume.status]);

  const triggerManualSave = () => {
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    saveMutation.mutate({
      nextTitle: title,
      nextTemplateId: templateId,
      nextThemeConfig: themeConfig,
      nextManifest: manifest,
    });
  };

  const approveMutation = useMutation({
    mutationFn: async () => {
      if (saveState === "dirty") {
        await saveMutation.mutateAsync({
          nextTitle: title,
          nextTemplateId: templateId,
          nextThemeConfig: themeConfig,
          nextManifest: manifest,
        });
      }
      return resumesApi.approve(resume.id);
    },
    onSuccess: () => {
      setIsApprovalModalOpen(false);
      toast.success("Resume approved & locked", "PDF and DOCX exports are now unlocked.");
      queryClient.invalidateQueries({ queryKey: ["resume-detail", resume.id] });
      queryClient.invalidateQueries({ queryKey: ["resumes-list"] });
    },
    onError: (err: any) => {
      toast.error("Approval failed", err?.message || "Unable to approve resume.");
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: () => resumesApi.duplicate(resume.id),
    onSuccess: (cloned) => {
      toast.success("Resume duplicated", `Opened draft "${cloned.resume_title}".`);
      queryClient.invalidateQueries({ queryKey: ["resumes-list"] });
      navigate(`/builder?resume_id=${cloned.id}`);
    },
    onError: (err: any) => toast.error("Duplicate failed", err?.message || "Could not duplicate."),
  });

  const deleteMutation = useMutation({
    mutationFn: () => resumesApi.delete(resume.id),
    onSuccess: () => {
      toast.success("Resume deleted", "Removed from your library.");
      queryClient.invalidateQueries({ queryKey: ["resumes-list"] });
      navigate("/resumes");
    },
    onError: (err: any) => toast.error("Delete failed", err?.message || "Could not delete resume."),
  });

  const handleDownload = async (format: "pdf" | "docx") => {
    if (resume.status !== "approved" || saveState === "dirty") {
      toast.info(
        "Approval required before export",
        "Approve your latest changes first to compile an official immutable export."
      );
      setIsApprovalModalOpen(true);
      return;
    }
    setDownloadingFormat(format);
    try {
      const slugTitle = (title || "resume").replace(/[^a-zA-Z0-9._-]+/g, "_");
      if (format === "pdf") {
        await resumesApi.downloadPdf(resume.id, `${slugTitle}.pdf`);
      } else {
        await resumesApi.downloadDocx(resume.id, `${slugTitle}.docx`);
      }
      toast.success(`${format.toUpperCase()} downloaded`, "Generated from your locked template & content.");
    } catch (err: any) {
      toast.error(`${format.toUpperCase()} download failed`, err?.message || "Export error.");
    } finally {
      setDownloadingFormat(null);
    }
  };

  const activeSpec = resolveTemplateSpec(templateId, themeConfig);
  const hiddenSections: string[] = Array.isArray(themeConfig?.hidden_sections)
    ? themeConfig.hidden_sections
    : [];

  const handleManifestChange = (nextManifest: ResumeContentManifest) => {
    pushHistory({
      manifest: nextManifest,
      title,
      templateId,
      themeConfig,
    });
  };

  const handleToggleSectionVisibility = (sectionKey: string) => {
    const currentHidden = new Set(hiddenSections);
    if (currentHidden.has(sectionKey)) currentHidden.delete(sectionKey);
    else currentHidden.add(sectionKey);
    pushHistory({
      manifest,
      title,
      templateId,
      themeConfig: {
        ...themeConfig,
        hidden_sections: Array.from(currentHidden),
      },
    });
  };

  const handleReorderSections = (nextOrder: string[]) => {
    pushHistory({
      manifest: {
        ...manifest,
        section_order: nextOrder,
      },
      title,
      templateId,
      themeConfig,
    });
  };

  const handleResetOrder = () => {
    pushHistory({
      manifest: {
        ...manifest,
        section_order: activeSpec.default_section_order,
      },
      title,
      templateId,
      themeConfig: {
        ...themeConfig,
        hidden_sections: [],
      },
    });
    toast.info("Section order reset", `Applied default ${activeSpec.name} sequence.`);
  };

  const isApproved = resume.status === "approved";

  return (
    <div className="flex flex-col h-[calc(100vh-7.5rem)] min-h-[600px] gap-3">
      {/* Studio Top Bar */}
      <div className="bg-surface border border-surface-border rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0 shadow-subtle">
        {/* Left: Back, Editable Title & Status */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Link
            to="/resumes"
            className="p-1.5 rounded-lg bg-surface-elevated hover:bg-surface-border text-text-secondary hover:text-text-primary border border-surface-border shrink-0 transition-colors"
            title="Back to Resume Library"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>

          <div className="min-w-0 flex-1 max-w-md">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) =>
                  pushHistory({
                    manifest,
                    title: e.target.value,
                    templateId,
                    themeConfig,
                  })
                }
                aria-label="Resume title"
                className="bg-transparent border border-transparent hover:border-surface-border focus:border-indigo-500 rounded-md px-1.5 py-0.5 text-sm font-bold text-text-primary focus:outline-none truncate w-full"
              />
              {isApproved ? (
                <Badge variant="success" className="shrink-0">
                  <ShieldCheck className="w-3 h-3" /> Approved v{resume.current_version}
                </Badge>
              ) : (
                <Badge variant="warning" className="shrink-0">
                  Draft v{resume.current_version}
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-text-muted px-1.5 mt-0.5">
              <span>
                {manifest.target_company || "Target Company"} · {manifest.target_role || "Role"}
              </span>
              <span>·</span>
              {saveState === "saving" && <span className="text-indigo-400">Saving...</span>}
              {saveState === "saved" && (
                <span className="text-emerald-400">
                  {lastSavedAt ? `Saved at ${lastSavedAt}` : "All changes saved"}
                </span>
              )}
              {saveState === "dirty" && (
                <span className="text-amber-400">
                  {isApproved ? "Unsaved changes (saves as new draft)" : "Unsaved changes"}
                </span>
              )}
              {saveState === "error" && (
                <button
                  type="button"
                  onClick={triggerManualSave}
                  className="text-red-400 hover:underline font-semibold"
                >
                  Save failed — Retry
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Undo / Redo */}
          <div className="flex items-center bg-surface-elevated border border-surface-border rounded-lg p-0.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={past.length === 0}
              title="Undo"
              className="p-1.5 rounded-md text-text-secondary hover:text-text-primary disabled:opacity-35 transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              title="Redo"
              className="p-1.5 rounded-md text-text-secondary hover:text-text-primary disabled:opacity-35 transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Template Picker Trigger */}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsTemplateModalOpen(true)}
            title="Change resume template & accent theme"
          >
            <Palette className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden sm:inline">{activeSpec.name}</span>
          </Button>

          {/* Explicit Save Button */}
          {(saveState === "dirty" || saveState === "error") && (
            <Button
              variant="secondary"
              size="sm"
              loading={saveMutation.isPending}
              onClick={triggerManualSave}
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isApproved ? `Save as v${resume.current_version + 1}` : "Save"}</span>
            </Button>
          )}

          {/* Approve Button */}
          {(!isApproved || saveState === "dirty") && (
            <Button
              variant="primary"
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-500 shadow-none"
              onClick={() => setIsApprovalModalOpen(true)}
            >
              <Check className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Approve</span>
            </Button>
          )}

          {/* Export PDF / DOCX */}
          <Button
            variant={isApproved && saveState !== "dirty" ? "primary" : "secondary"}
            size="sm"
            loading={downloadingFormat === "pdf"}
            onClick={() => handleDownload("pdf")}
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={downloadingFormat === "docx"}
            onClick={() => handleDownload("docx")}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">DOCX</span>
          </Button>

          {/* More Actions Dropdown */}
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setIsMoreOpen((v) => !v)}
              aria-label="More resume actions"
              className="p-1.5 rounded-lg bg-surface-elevated hover:bg-surface-border border border-surface-border text-text-secondary hover:text-text-primary transition-colors"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {isMoreOpen && (
              <div className="absolute right-0 mt-1.5 w-48 bg-surface border border-surface-border rounded-xl shadow-elevated py-1 z-40">
                <Link
                  to={`/ats?resume_id=${resume.id}`}
                  onClick={() => setIsMoreOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 text-xs text-text-secondary hover:text-text-primary hover:bg-surface-elevated"
                >
                  <Target className="w-3.5 h-3.5 text-amber-400" /> Run ATS Check
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreOpen(false);
                    duplicateMutation.mutate();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-text-secondary hover:text-text-primary hover:bg-surface-elevated text-left"
                >
                  <Copy className="w-3.5 h-3.5 text-indigo-400" /> Duplicate Draft
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreOpen(false);
                    setIsDeleteConfirmOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-400 hover:bg-red-500/10 text-left"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Resume
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tablet / Mobile Pane Switcher */}
      <div className="flex lg:hidden bg-surface border border-surface-border rounded-xl p-1 text-xs shrink-0">
        {[
          { key: "sections", label: "Sections", icon: Layers },
          { key: "editor", label: "Editor", icon: PenTool },
          { key: "preview", label: "Live Preview", icon: Eye },
        ].map((t) => {
          const Icon = t.icon;
          const active = mobileTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setMobileTab(t.key as any)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-medium transition-colors ${
                active
                  ? "bg-indigo-600 text-white"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3-Pane Studio Canvas */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0 overflow-hidden">
        {/* Pane 1: Section Navigator */}
        <div
          className={`lg:col-span-3 xl:col-span-2 h-full min-h-0 ${
            mobileTab === "sections" ? "block" : "hidden lg:block"
          }`}
        >
          <SectionNavigator
            manifest={manifest}
            activeSection={activeSection}
            onSelectSection={(sec) => {
              setActiveSection(sec);
              if (mobileTab === "sections") setMobileTab("editor");
            }}
            hiddenSections={hiddenSections}
            onReorderSections={handleReorderSections}
            onToggleVisibility={handleToggleSectionVisibility}
            onResetOrder={handleResetOrder}
          />
        </div>

        {/* Pane 2: Focused Section Editor */}
        <div
          className={`lg:col-span-4 xl:col-span-5 h-full min-h-0 bg-surface border border-surface-border rounded-xl overflow-y-auto p-4 sm:p-5 ${
            mobileTab === "editor" ? "block" : "hidden lg:block"
          }`}
        >
          <SectionEditors
            activeSection={activeSection}
            manifest={manifest}
            onChange={handleManifestChange}
            onOpenAIAssist={(target) => setAiTarget(target)}
            profileProjects={profileProjects}
            jdKeywords={jdKeywords}
          />
        </div>

        {/* Pane 3: Live Synchronized Preview */}
        <div
          className={`lg:col-span-5 h-full min-h-0 overflow-hidden ${
            mobileTab === "preview" ? "block" : "hidden lg:block"
          }`}
        >
          <ResumePreview
            manifest={manifest}
            templateId={templateId}
            themeConfig={themeConfig}
            isApproved={isApproved && saveState !== "dirty"}
            versionNumber={resume.current_version}
          />
        </div>
      </div>

      {/* Modals & Drawers */}
      <TemplatePickerModal
        open={isTemplateModalOpen}
        onClose={() => setIsTemplateModalOpen(false)}
        selectedTemplateId={templateId}
        themeConfig={themeConfig}
        onApply={(nextId, nextConfig) => {
          pushHistory({
            manifest,
            title,
            templateId: nextId,
            themeConfig: nextConfig,
          });
          // Persist theme selection immediately
          saveMutation.mutate({
            nextTitle: title,
            nextTemplateId: nextId,
            nextThemeConfig: nextConfig,
            nextManifest: manifest,
          });
        }}
      />

      <AIAssistDrawer
        resumeId={resume.id}
        target={aiTarget}
        onClose={() => setAiTarget(null)}
      />

      <Modal
        open={isApprovalModalOpen}
        onClose={() => setIsApprovalModalOpen(false)}
        title="Approve & Lock Resume"
        subtitle={`Lock "${title}" as an immutable verified snapshot for PDF and DOCX compilation.`}
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setIsApprovalModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-500"
              loading={approveMutation.isPending}
              onClick={() => approveMutation.mutate()}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Approve & Lock
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-text-secondary">
          <div className="bg-surface-elevated border border-surface-border rounded-xl p-3.5 space-y-1.5">
            <div className="font-semibold text-text-primary">What locking does:</div>
            <ul className="list-disc list-inside space-y-1 text-text-muted">
              <li>Freezes Version snapshot with your active template ({activeSpec.name}).</li>
              <li>Unlocks single-page ReportLab PDF and python-docx DOCX downloads.</li>
              <li>Future edits automatically preserve this locked snapshot and start a new draft.</li>
            </ul>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
        title="Delete this resume?"
        description={`"${title}" and all its draft/export versions will be permanently deleted.`}
        confirmLabel="Delete Resume"
        danger
        loading={deleteMutation.isPending}
      />
    </div>
  );
};
