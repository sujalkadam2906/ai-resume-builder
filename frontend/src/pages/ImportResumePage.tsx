import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Upload,
  FileText,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Sparkles,
  Trash2,
  Plus,
  ArrowRight,
  GitMerge,
} from "lucide-react";
import { importsApi, profilesApi } from "@/services/api";
import { useActiveProfile } from "@/context/ActiveProfileContext";
import { useToast } from "@/components/ui/ToastContext";
import { Badge, Button, Card } from "@/components/ui/Primitives";
import type { ResumeImportResponse } from "@/types/api";

const ALL_SECTIONS = [
  { key: "personal_info", label: "Personal & Contact" },
  { key: "skills", label: "Technical Skills" },
  { key: "experiences", label: "Work Experience & Leadership" },
  { key: "projects", label: "Projects" },
  { key: "educations", label: "Education" },
  { key: "certifications", label: "Certifications" },
  { key: "achievements", label: "Achievements" },
  { key: "professional_developments", label: "Training & Simulations" },
];

export const ImportResumePage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { activeProfileSlug, setActiveProfileSlug } = useActiveProfile();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetProfileSlug, setTargetProfileSlug] = useState<string>("");
  const [importSession, setImportSession] = useState<ResumeImportResponse | null>(null);
  const [reviewedData, setReviewedData] = useState<Record<string, any> | null>(null);
  const [importMode, setImportMode] = useState<"create_new" | "merge" | "replace">("create_new");
  const [newProfileName, setNewProfileName] = useState<string>("");
  const [selectedSections, setSelectedSections] = useState<string[]>(ALL_SECTIONS.map((s) => s.key));
  const [conflictResolutions, setConflictResolutions] = useState<
    Record<string, "keep_existing" | "use_imported" | "keep_both">
  >({});

  const { data: profilesData } = useQuery({
    queryKey: ["profiles-list"],
    queryFn: () => profilesApi.list(1, 50, false),
  });
  const writableProfiles = (profilesData?.items || []).filter((p) => !p.is_synthetic);

  const uploadMutation = useMutation({
    mutationFn: () => importsApi.uploadResume(selectedFile!, targetProfileSlug || undefined),
    onSuccess: (res) => {
      setImportSession(res);
      setReviewedData(JSON.parse(JSON.stringify(res.extracted_data || {})));
      const piName = res.extracted_data?.personal_info?.full_name?.value || "";
      setNewProfileName(piName);
      setImportMode(res.target_profile_id ? "merge" : "create_new");
      const defaults: Record<string, "keep_existing" | "use_imported" | "keep_both"> = {};
      for (const c of res.conflicts || []) {
        defaults[c.id] = c.recommended_action || "keep_existing";
      }
      setConflictResolutions(defaults);
      toast.success("Resume Extracted", "Review and confirm every field before saving to your profile.");
    },
    onError: (err: any) => {
      toast.error("Upload Failed", err.message || "Could not validate or parse uploaded document.");
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () =>
      importsApi.confirmImport(importSession!.id, {
        mode: importMode,
        target_profile_id: importMode === "create_new" ? undefined : targetProfileSlug || importSession?.target_profile_id || undefined,
        new_profile_name: importMode === "create_new" ? newProfileName.trim() || undefined : undefined,
        reviewed_data: reviewedData || {},
        conflict_resolutions: conflictResolutions,
        selected_sections: selectedSections,
      }),
    onSuccess: (savedProfile) => {
      queryClient.invalidateQueries({ queryKey: ["profiles-list"] });
      queryClient.invalidateQueries({ queryKey: ["profile-detail"] });
      setActiveProfileSlug(savedProfile.slug);
      toast.success("Profile Saved", `Imported career data saved to '${savedProfile.full_name}'.`);
      navigate("/profiles");
    },
    onError: (err: any) => {
      toast.error("Import Confirmation Failed", err.message);
    },
  });

  const handleFieldEdit = (field: string, value: string) => {
    setReviewedData((prev) => ({
      ...prev,
      personal_info: {
        ...(prev?.personal_info || {}),
        [field]: {
          ...(prev?.personal_info?.[field] || {}),
          value,
          confidence: "high",
          needs_confirmation: false,
        },
      },
    }));
  };

  const toggleSection = (key: string) => {
    setSelectedSections((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400 mb-1">
          Fast Onboarding & Profile Synthesis
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary flex items-center gap-2.5">
          <Upload className="w-6 h-6 text-brand-primary" />
          <span>Import Existing Resume</span>
        </h1>
        <p className="text-xs sm:text-sm text-text-secondary mt-1">
          Upload your current PDF or Word (.docx) resume. FormaCV validates the document safely, extracts career facts with confidence indicators, and never overwrites existing profile records without your review.
        </p>
      </div>

      {/* Step 1: Upload Form */}
      {!importSession || !reviewedData ? (
        <Card className="p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-2">
                1. Upload Resume Document (PDF or DOCX · Max 5 MB)
              </label>
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-surface-border hover:border-brand-primary rounded-2xl p-8 bg-surface-elevated/40 cursor-pointer transition-colors text-center">
                <FileText className="w-8 h-8 text-indigo-400 mb-2" />
                <span className="text-xs font-semibold text-text-primary">
                  {selectedFile ? selectedFile.name : "Click to select PDF or DOCX file"}
                </span>
                <span className="text-[11px] text-text-muted mt-1">
                  {selectedFile
                    ? `${(selectedFile.size / 1024).toFixed(1)} KB`
                    : "Text-based PDFs and Word documents only. Uploaded temp files are deleted right after parsing."}
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-2">
                  2. Destination Profile (Optional Conflict Check)
                </label>
                <select
                  value={targetProfileSlug}
                  onChange={(e) => setTargetProfileSlug(e.target.value)}
                  className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-xs text-text-primary"
                >
                  <option value="">Create a Brand-New Profile</option>
                  {writableProfiles.map((p) => (
                    <option key={p.id} value={p.slug}>
                      Merge / Compare against: {p.full_name} ({p.slug})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-text-muted mt-1.5 leading-relaxed">
                  Selecting an existing profile runs automatic duplicate and conflict detection so you can merge safely.
                </p>
              </div>

              <div className="rounded-xl bg-surface-elevated border border-surface-border p-3.5 text-[11px] text-text-secondary flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Security guarantees: strict magic-byte validation, prompt-injection sanitization, zero retention of raw uploaded files, and explicit confirmation before saving.
                </span>
              </div>

              <Button
                onClick={() => uploadMutation.mutate()}
                disabled={!selectedFile || uploadMutation.isPending}
                size="lg"
                className="w-full"
              >
                <Sparkles className="w-4 h-4" />
                <span>{uploadMutation.isPending ? "Validating & Extracting..." : "Extract & Review Resume"}</span>
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        /* Step 2: Review, Conflict Resolution & Confirmation */
        <div className="space-y-6">
          {/* Security / Extraction Warnings */}
          {(importSession.extraction_warnings.length > 0 || importSession.injection_flags.length > 0) && (
            <Card className="p-4 border-amber-500/30 bg-amber-500/5 space-y-1">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span>Security & Extraction Notices</span>
              </div>
              {importSession.extraction_warnings.map((w, i) => (
                <div key={i} className="text-[11px] text-amber-200/80 pl-6">• {w}</div>
              ))}
            </Card>
          )}

          {/* Import Strategy & Mode Bar */}
          <Card className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-text-primary flex items-center gap-2">
                <GitMerge className="w-4 h-4 text-indigo-400" />
                <span>Confirm Destination & Import Strategy</span>
              </div>
              <div className="text-[11px] text-text-muted">
                Source: {importSession.source_filename} ({importSession.file_type.toUpperCase()}) · Mode:{" "}
                <span className="font-mono">{reviewedData.extraction_mode || "extracted"}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(["create_new", "merge", "replace"] as const).map((m) => (
                <button
                  key={m}
                  disabled={m !== "create_new" && writableProfiles.length === 0}
                  onClick={() => {
                    setImportMode(m);
                    if (m !== "create_new" && !targetProfileSlug && writableProfiles[0]) {
                      setTargetProfileSlug(writableProfiles[0].slug);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium capitalize transition-colors disabled:opacity-40 ${
                    importMode === m
                      ? "border-brand-primary bg-indigo-500/15 text-text-primary"
                      : "border-surface-border bg-surface-elevated text-text-secondary"
                  }`}
                >
                  {m.replace("_", " ")}
                </button>
              ))}

              {importMode === "create_new" ? (
                <input
                  type="text"
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  placeholder="New Profile Full Name"
                  className="bg-surface-elevated border border-surface-border rounded-lg px-3 py-1.5 text-xs text-text-primary"
                />
              ) : (
                <select
                  value={targetProfileSlug || activeProfileSlug}
                  onChange={(e) => setTargetProfileSlug(e.target.value)}
                  className="bg-surface-elevated border border-surface-border rounded-lg px-3 py-1.5 text-xs text-text-primary"
                >
                  {writableProfiles.map((p) => (
                    <option key={p.id} value={p.slug}>
                      {p.full_name} ({p.slug})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </Card>

          {/* Conflict Resolution Panel */}
          {importMode !== "create_new" && (importSession.conflicts || []).length > 0 && (
            <Card className="p-5 space-y-3 border-amber-500/30">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span>Detected Conflicts Against Existing Profile ({importSession.conflicts.length})</span>
              </div>
              <div className="space-y-2">
                {importSession.conflicts.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-surface-border bg-surface-elevated/60 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="font-semibold text-text-primary">{c.label}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="text-text-muted truncate">
                          <strong>Existing:</strong> {c.existing_value}
                        </div>
                        <div className="text-indigo-300 truncate">
                          <strong>Imported:</strong> {c.imported_value}
                        </div>
                      </div>
                    </div>
                    <select
                      value={conflictResolutions[c.id] || "keep_existing"}
                      onChange={(e) =>
                        setConflictResolutions((prev) => ({
                          ...prev,
                          [c.id]: e.target.value as any,
                        }))
                      }
                      className="bg-surface border border-surface-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary shrink-0"
                    >
                      <option value="keep_existing">Keep Existing</option>
                      <option value="use_imported">Use Imported</option>
                      {c.section !== "personal_info" && <option value="keep_both">Keep Both</option>}
                    </select>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Section Selection Bar */}
          <div className="flex flex-wrap gap-2">
            {ALL_SECTIONS.map((sec) => {
              const active = selectedSections.includes(sec.key);
              return (
                <button
                  key={sec.key}
                  onClick={() => toggleSection(sec.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    active
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : "border-surface-border bg-surface text-text-muted"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{sec.label}</span>
                </button>
              );
            })}
          </div>

          {/* Personal Info Review */}
          {selectedSections.includes("personal_info") && (
            <Card className="p-5 space-y-4">
              <h3 className="text-sm font-semibold text-text-primary">Personal & Contact Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { key: "full_name", label: "Full Name" },
                  { key: "email", label: "Email" },
                  { key: "phone", label: "Phone" },
                  { key: "location", label: "Location" },
                  { key: "professional_headline", label: "Professional Headline" },
                ].map((f) => {
                  const fieldObj = reviewedData.personal_info?.[f.key] || {};
                  const conf = fieldObj.confidence || "low";
                  return (
                    <div key={f.key} className={f.key === "professional_headline" ? "sm:col-span-2" : ""}>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-text-muted font-medium">{f.label}</label>
                        <Badge variant={conf === "high" ? "emerald" : conf === "medium" ? "indigo" : "amber"}>
                          {fieldObj.needs_confirmation ? "Confirm" : conf}
                        </Badge>
                      </div>
                      <input
                        type="text"
                        value={fieldObj.value || ""}
                        onChange={(e) => handleFieldEdit(f.key, e.target.value)}
                        className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-1.5 text-text-primary"
                      />
                    </div>
                  );
                })}
                <div className="sm:col-span-2">
                  <label className="block text-text-muted font-medium mb-1">Professional Summary</label>
                  <textarea
                    rows={3}
                    value={reviewedData.personal_info?.professional_summary?.value || ""}
                    onChange={(e) => handleFieldEdit("professional_summary", e.target.value)}
                    className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-text-primary"
                  />
                </div>
              </div>
            </Card>
          )}

          {/* Extracted Lists Review */}
          {selectedSections.includes("skills") && (
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-text-primary">
                  Extracted Skills ({(reviewedData.skills || []).length})
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {(reviewedData.skills || []).map((sk: any, idx: number) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-elevated border border-surface-border text-xs text-text-primary"
                  >
                    <span>{sk.skill_name}</span>
                    <button
                      onClick={() =>
                        setReviewedData((prev) => ({
                          ...prev,
                          skills: (prev?.skills || []).filter((_: any, i: number) => i !== idx),
                        }))
                      }
                      className="text-text-muted hover:text-red-400"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </Card>
          )}

          {selectedSections.includes("experiences") && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-text-primary">
                Experiences ({(reviewedData.experiences || []).length})
              </h3>
              {(reviewedData.experiences || []).map((exp: any, idx: number) => (
                <div key={idx} className="rounded-lg border border-surface-border bg-surface-elevated/50 p-3.5 space-y-2 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={exp.role || ""}
                      placeholder="Role"
                      onChange={(e) => {
                        const arr = [...(reviewedData.experiences || [])];
                        arr[idx] = { ...arr[idx], role: e.target.value };
                        setReviewedData({ ...reviewedData, experiences: arr });
                      }}
                      className="bg-surface border border-surface-border rounded px-2.5 py-1 text-text-primary font-medium"
                    />
                    <input
                      value={exp.organization || ""}
                      placeholder="Organization"
                      onChange={(e) => {
                        const arr = [...(reviewedData.experiences || [])];
                        arr[idx] = { ...arr[idx], organization: e.target.value };
                        setReviewedData({ ...reviewedData, experiences: arr });
                      }}
                      className="bg-surface border border-surface-border rounded px-2.5 py-1 text-text-primary"
                    />
                    <div className="flex gap-2">
                      <input
                        value={exp.duration || ""}
                        placeholder="Duration (verify dates)"
                        onChange={(e) => {
                          const arr = [...(reviewedData.experiences || [])];
                          arr[idx] = { ...arr[idx], duration: e.target.value };
                          setReviewedData({ ...reviewedData, experiences: arr });
                        }}
                        className="flex-1 bg-surface border border-surface-border rounded px-2.5 py-1 text-text-primary"
                      />
                      <button
                        onClick={() =>
                          setReviewedData({
                            ...reviewedData,
                            experiences: (reviewedData.experiences || []).filter((_: any, i: number) => i !== idx),
                          })
                        }
                        className="p-1 text-text-muted hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </Card>
          )}

          {selectedSections.includes("projects") && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-text-primary">
                Projects ({(reviewedData.projects || []).length})
              </h3>
              {(reviewedData.projects || []).map((proj: any, idx: number) => (
                <div key={idx} className="rounded-lg border border-surface-border bg-surface-elevated/50 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={proj.title || ""}
                      onChange={(e) => {
                        const arr = [...(reviewedData.projects || [])];
                        arr[idx] = { ...arr[idx], title: e.target.value };
                        setReviewedData({ ...reviewedData, projects: arr });
                      }}
                      className="flex-1 bg-surface border border-surface-border rounded px-2.5 py-1 text-text-primary font-semibold"
                    />
                    <button
                      onClick={() =>
                        setReviewedData({
                          ...reviewedData,
                          projects: (reviewedData.projects || []).filter((_: any, i: number) => i !== idx),
                        })
                      }
                      className="p-1 text-text-muted hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    value={proj.subtitle || ""}
                    placeholder="Tech stack"
                    onChange={(e) => {
                      const arr = [...(reviewedData.projects || [])];
                      arr[idx] = { ...arr[idx], subtitle: e.target.value };
                      setReviewedData({ ...reviewedData, projects: arr });
                    }}
                    className="w-full bg-surface border border-surface-border rounded px-2.5 py-1 text-text-secondary"
                  />
                </div>
              ))}
            </Card>
          )}

          {selectedSections.includes("educations") && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-text-primary">
                Education ({(reviewedData.educations || []).length})
              </h3>
              {(reviewedData.educations || []).map((edu: any, idx: number) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                  <input
                    value={edu.degree || ""}
                    placeholder="Degree"
                    onChange={(e) => {
                      const arr = [...(reviewedData.educations || [])];
                      arr[idx] = { ...arr[idx], degree: e.target.value };
                      setReviewedData({ ...reviewedData, educations: arr });
                    }}
                    className="sm:col-span-2 bg-surface-elevated border border-surface-border rounded px-2.5 py-1.5 text-text-primary"
                  />
                  <input
                    value={edu.institution || ""}
                    placeholder="Institution"
                    onChange={(e) => {
                      const arr = [...(reviewedData.educations || [])];
                      arr[idx] = { ...arr[idx], institution: e.target.value };
                      setReviewedData({ ...reviewedData, educations: arr });
                    }}
                    className="bg-surface-elevated border border-surface-border rounded px-2.5 py-1.5 text-text-primary"
                  />
                  <input
                    value={edu.cgpa || ""}
                    placeholder="CGPA (optional)"
                    onChange={(e) => {
                      const arr = [...(reviewedData.educations || [])];
                      arr[idx] = { ...arr[idx], cgpa: e.target.value };
                      setReviewedData({ ...reviewedData, educations: arr });
                    }}
                    className="bg-surface-elevated border border-surface-border rounded px-2.5 py-1.5 text-text-primary"
                  />
                </div>
              ))}
            </Card>
          )}

          {/* Action Footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                importsApi.discardImport(importSession.id).catch(() => {});
                setImportSession(null);
                setReviewedData(null);
                setSelectedFile(null);
              }}
            >
              Discard & Upload Another
            </Button>
            <Button
              size="lg"
              onClick={() => confirmMutation.mutate()}
              disabled={confirmMutation.isPending}
            >
              <span>{confirmMutation.isPending ? "Saving to Profile..." : "Confirm & Save to Profile"}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
