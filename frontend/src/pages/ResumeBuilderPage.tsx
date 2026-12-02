import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Check,
  Lock,
  Palette,
  Sparkles,
  Target,
} from "lucide-react";
import { useActiveProfile } from "@/context/ActiveProfileContext";
import { useToast } from "@/components/ui/ToastContext";
import { Badge, Button, Card } from "@/components/ui/Primitives";
import { jobDescriptionsApi, profilesApi, resumesApi } from "@/services/api";
import { ResumeStudio } from "@/components/resume/ResumeStudio";
import { RESUME_TEMPLATES, resolveTemplateSpec } from "@/lib/templates";
import { TemplatePickerModal } from "@/components/resume/TemplatePickerModal";

export const ResumeBuilderPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const resumeIdParam = searchParams.get("resume_id");
  const jdIdParam = searchParams.get("jd_id");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { activeProfileSlug, setActiveProfileSlug } = useActiveProfile();

  // Wizard state
  const [wizardStep, setWizardStep] = useState<number>(1);
  const [selectedJdId, setSelectedJdId] = useState<string>(jdIdParam || "");
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [resumeTitle, setResumeTitle] = useState<string>("");
  const [providerOverride, setProviderOverride] = useState<string>("gemini");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("modern_professional");
  const [themeConfig, setThemeConfig] = useState<Record<string, any>>({});
  const [isTemplatePickerOpen, setIsTemplatePickerOpen] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);

  // Profiles list
  const { data: profilesData } = useQuery({
    queryKey: ["profiles-list"],
    queryFn: () => profilesApi.list(1, 100, false),
  });
  const profiles = profilesData?.items || [];

  // Active candidate details
  const { data: candidateDetail } = useQuery({
    queryKey: ["profile-detail", activeProfileSlug],
    queryFn: () => profilesApi.get(activeProfileSlug),
    enabled: Boolean(activeProfileSlug) && !resumeIdParam,
  });

  // Job descriptions for active candidate
  const { data: jdsData } = useQuery({
    queryKey: ["jds-list", candidateDetail?.id],
    queryFn: () => jobDescriptionsApi.list(candidateDetail?.id, 1, 50),
    enabled: Boolean(candidateDetail?.id) && !resumeIdParam,
  });
  const jds = jdsData?.items || [];

  useEffect(() => {
    if (jdIdParam) {
      setSelectedJdId(jdIdParam);
    } else if (!selectedJdId && jds.length > 0) {
      setSelectedJdId(jds[0].id);
    }
  }, [jdIdParam, jds, selectedJdId]);

  // Match analysis
  const { data: jdMatchData } = useQuery({
    queryKey: ["jd-match", selectedJdId, candidateDetail?.id],
    queryFn: () => jobDescriptionsApi.matchCandidate(selectedJdId, candidateDetail!.id),
    enabled: Boolean(selectedJdId && candidateDetail?.id) && !resumeIdParam,
  });

  useEffect(() => {
    if (jdMatchData?.recommended_projects && selectedProjectIds.length === 0) {
      const defaults = jdMatchData.recommended_projects
        .slice(0, 4)
        .map((p) => p.project_id);
      if (defaults.length > 0) {
        setSelectedProjectIds(defaults);
      }
    }
  }, [jdMatchData, selectedProjectIds.length]);

  // Active resume if editing an existing resume_id
  const {
    data: activeResume,
    isLoading: isLoadingResume,
    isError: isResumeError,
    error: resumeError,
  } = useQuery({
    queryKey: ["resume-detail", resumeIdParam],
    queryFn: () => resumesApi.get(resumeIdParam!),
    enabled: Boolean(resumeIdParam),
  });

  // Load profile projects when editing an existing resume so user can insert more profile projects
  const { data: editorProfileDetail } = useQuery({
    queryKey: ["profile-detail-id", activeResume?.profile_id],
    queryFn: () => profilesApi.get(activeResume!.profile_id),
    enabled: Boolean(activeResume?.profile_id),
  });

  const { data: editorJdDetail } = useQuery({
    queryKey: ["jd-detail", activeResume?.job_description_id],
    queryFn: () => jobDescriptionsApi.get(activeResume!.job_description_id!),
    enabled: Boolean(activeResume?.job_description_id),
  });

  const generateMutation = useMutation({
    mutationFn: () => {
      if (!candidateDetail?.id) throw new Error("Please select a candidate profile.");
      if (!selectedJdId) throw new Error("Please select a target job description.");
      const targetJd = jds.find((j) => j.id === selectedJdId);
      const fallbackTitle = `${candidateDetail.display_name || candidateDetail.full_name} — ${
        targetJd?.job_title || "Tailored Resume"
      }`;
      return resumesApi.generate({
        profile_id: candidateDetail.id,
        job_description_id: selectedJdId,
        selected_project_ids: selectedProjectIds.length > 0 ? selectedProjectIds : undefined,
        provider_override: providerOverride,
        resume_title: resumeTitle.trim() || fallbackTitle,
        template_id: selectedTemplateId,
        theme_config: themeConfig,
      });
    },
    onMutate: () => setGenerationError(null),
    onSuccess: (created) => {
      toast.success("Resume draft created", "Opening interactive Resume Studio.");
      queryClient.invalidateQueries({ queryKey: ["resumes-list"] });
      navigate(`/builder?resume_id=${created.id}`);
    },
    onError: (err: any) => {
      const msg = err?.message || "Failed to generate tailored resume.";
      setGenerationError(msg);
      toast.error("Generation failed", msg);
    },
  });

  // ============================================================================
  // VIEW 1: INTERACTIVE RESUME STUDIO (?resume_id=...)
  // ============================================================================
  if (resumeIdParam) {
    if (isLoadingResume) {
      return (
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-medium text-text-secondary">Loading Resume Studio...</p>
          </div>
        </div>
      );
    }

    if (isResumeError || !activeResume) {
      return (
        <div className="max-w-lg mx-auto mt-12">
          <Card className="p-6 text-center space-y-4">
            <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-base font-bold text-text-primary">Could Not Open Resume</h3>
              <p className="text-xs text-text-secondary">
                {(resumeError as any)?.message || "Resume not found or access denied."}
              </p>
            </div>
            <div className="flex justify-center gap-2">
              <Link to="/resumes">
                <Button variant="secondary" size="sm">
                  Back to Library
                </Button>
              </Link>
              <Link to="/builder">
                <Button variant="primary" size="sm">
                  Start New Resume
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      );
    }

    return (
      <ResumeStudio
        resume={activeResume}
        profileProjects={editorProfileDetail?.projects || []}
        jdKeywords={editorJdDetail?.extracted_skills || []}
      />
    );
  }

  // ============================================================================
  // VIEW 2: GUIDED RESUME CREATION WIZARD
  // ============================================================================
  const activeTemplateSpec = resolveTemplateSpec(selectedTemplateId, themeConfig);

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-indigo-400" />
            <span>Resume Tailoring Studio</span>
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Tailor verified experience, selected projects, and skills against any target job description.
          </p>
        </div>
        <Link to="/resumes">
          <Button variant="secondary" size="sm">
            Open Existing Drafts
          </Button>
        </Link>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-4 gap-2 bg-surface border border-surface-border rounded-xl p-2.5 text-xs font-semibold">
        {[
          { num: 1, label: "Candidate" },
          { num: 2, label: "Job Posting" },
          { num: 3, label: "Projects" },
          { num: 4, label: "Template & Create" },
        ].map((st) => (
          <button
            key={st.num}
            type="button"
            onClick={() => {
              if (st.num < wizardStep) setWizardStep(st.num);
            }}
            disabled={st.num > wizardStep}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg transition-colors ${
              wizardStep === st.num
                ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-bold"
                : st.num < wizardStep
                ? "text-emerald-400 hover:bg-surface-elevated cursor-pointer"
                : "text-text-muted opacity-60 cursor-not-allowed"
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                st.num < wizardStep
                  ? "bg-emerald-500/20 text-emerald-400"
                  : wizardStep === st.num
                  ? "bg-indigo-600 text-white"
                  : "bg-surface-elevated text-text-muted"
              }`}
            >
              {st.num < wizardStep ? <Check className="w-3 h-3" /> : st.num}
            </span>
            <span className="hidden sm:inline truncate">{st.label}</span>
          </button>
        ))}
      </div>

      {generationError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{generationError}</p>
        </div>
      )}

      {/* STEP 1: CANDIDATE PROFILE */}
      {wizardStep === 1 && (
        <Card className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-text-primary">Step 1: Select Candidate Profile</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Choose the profile whose verified projects, skills, and history will power this resume.
              </p>
            </div>
            <Link to="/import" className="text-xs font-semibold text-indigo-400 hover:underline">
              Or Import Existing Resume →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {profiles.map((cand) => {
              const isSelected = cand.slug === activeProfileSlug;
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => {
                    setActiveProfileSlug(cand.slug);
                    setSelectedProjectIds([]);
                  }}
                  className={`text-left rounded-xl p-4 border transition-all ${
                    isSelected
                      ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/30"
                      : "border-surface-border bg-surface-elevated/40 hover:border-surface-border/90"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${
                          cand.is_synthetic
                            ? "bg-amber-500/15 text-amber-400"
                            : "bg-indigo-500/15 text-indigo-400"
                        }`}
                      >
                        {cand.display_name?.charAt(0) || cand.full_name?.charAt(0) || "P"}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-text-primary text-sm truncate">{cand.full_name}</h4>
                        <p className="text-[11px] text-text-muted font-mono truncate">{cand.slug}</p>
                      </div>
                    </div>
                    <Badge variant={cand.is_synthetic ? "warning" : "success"}>
                      {cand.is_synthetic ? "Demo Template" : "Personal"}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-secondary mt-3 truncate">
                    {cand.professional_headline || "Software & Systems Engineer"}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end pt-3 border-t border-surface-border">
            <Button variant="primary" size="md" onClick={() => setWizardStep(2)}>
              Next: Target Job Description
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 2: JOB DESCRIPTION */}
      {wizardStep === 2 && (
        <Card className="p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-text-primary">Step 2: Select Target Job Posting</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Required keywords and role responsibilities guide skill prioritization and summary framing.
              </p>
            </div>
            <Link to="/job-descriptions" className="text-xs font-semibold text-indigo-400 hover:underline">
              + Add Job Posting
            </Link>
          </div>

          {jds.length === 0 ? (
            <div className="p-8 border border-dashed border-surface-border rounded-xl text-center space-y-3">
              <Briefcase className="w-8 h-8 text-text-muted mx-auto" />
              <p className="text-xs font-medium text-text-primary">No Job Descriptions Added Yet</p>
              <Link to="/job-descriptions">
                <Button variant="primary" size="sm">
                  Create Job Description First
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {jds.map((jd) => {
                const isSelected = jd.id === selectedJdId;
                return (
                  <button
                    key={jd.id}
                    type="button"
                    onClick={() => setSelectedJdId(jd.id)}
                    className={`w-full text-left rounded-xl p-4 border transition-all ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/30"
                        : "border-surface-border bg-surface-elevated/40 hover:border-surface-border/90"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-xs sm:text-sm text-text-primary">
                          {jd.job_title || "Target Position"}
                        </h4>
                        <div className="text-xs text-text-muted flex items-center gap-2 mt-0.5">
                          <span className="font-medium text-text-secondary">{jd.company_name}</span>
                          <span>·</span>
                          <span>{jd.extracted_skills?.length || 0} extracted skills</span>
                        </div>
                      </div>
                      {jd.match_percentage !== null && jd.match_percentage !== undefined && (
                        <Badge variant="primary">{Math.round(jd.match_percentage)}% Match</Badge>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-surface-border">
            <Button variant="secondary" size="sm" onClick={() => setWizardStep(1)}>
              Back
            </Button>
            <Button variant="primary" size="md" disabled={!selectedJdId} onClick={() => setWizardStep(3)}>
              Next: Select Projects
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 3: EVIDENCE & PROJECTS */}
      {wizardStep === 3 && (
        <Card className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-text-primary">Step 3: Review & Prioritize Projects</h3>
              <p className="text-xs text-text-muted mt-0.5">
                Pick up to 4 projects that best prove fit for this role. You can add or edit projects anytime in Studio.
              </p>
            </div>
            <Link to="/github" className="text-xs font-semibold text-indigo-400 hover:underline">
              Discover from GitHub →
            </Link>
          </div>

          {jdMatchData && (
            <div className="bg-surface-elevated/70 border border-surface-border rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-indigo-400" />
                  Candidate-to-JD Match Score
                </span>
                <span className="text-sm font-bold font-mono text-indigo-400">
                  {Math.round(jdMatchData.overall_match_percentage)}%
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {jdMatchData.matched_skills?.slice(0, 10).map((sk) => (
                  <Badge key={sk} variant="success">
                    ✓ {sk}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-text-primary">
              Selected Projects ({selectedProjectIds.length}/4 max)
            </div>

            {candidateDetail?.projects?.map((proj) => {
              const isSelected = selectedProjectIds.includes(proj.slug) || selectedProjectIds.includes(proj.id);
              const isPinned = Boolean(proj.is_fixed_project);

              return (
                <label
                  key={proj.id}
                  className={`flex items-start gap-3 rounded-xl p-4 border cursor-pointer transition-all ${
                    isSelected
                      ? "border-indigo-500/60 bg-indigo-500/10"
                      : "border-surface-border bg-surface-elevated/40 opacity-80 hover:opacity-100"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={(e) => {
                      if (e.target.checked) {
                        if (selectedProjectIds.length >= 4) {
                          toast.warning("Single-page limit", "Select at most 4 projects for clean 1-page formatting.");
                          return;
                        }
                        setSelectedProjectIds([...selectedProjectIds, proj.slug]);
                      } else {
                        setSelectedProjectIds(
                          selectedProjectIds.filter((id) => id !== proj.slug && id !== proj.id)
                        );
                      }
                    }}
                    className="mt-0.5 rounded border-surface-border text-indigo-600 focus:ring-indigo-500"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs sm:text-sm text-text-primary">{proj.title}</span>
                      {isPinned && (
                        <Badge variant="success">
                          <Lock className="w-2.5 h-2.5" /> Pinned
                        </Badge>
                      )}
                    </div>
                    {proj.subtitle && <p className="text-xs text-text-secondary mt-0.5">{proj.subtitle}</p>}
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-surface-border">
            <Button variant="secondary" size="sm" onClick={() => setWizardStep(2)}>
              Back
            </Button>
            <Button variant="primary" size="md" onClick={() => setWizardStep(4)}>
              Next: Template & Generate
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 4: TEMPLATE, ENGINE & GENERATE */}
      {wizardStep === 4 && (
        <Card className="p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-text-primary">Step 4: Choose Template & Generate</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Pick a curated single-page layout (switchable anytime inside Studio) and launch synthesis.
            </p>
          </div>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-text-muted font-medium mb-1">Resume Title</label>
                <input
                  type="text"
                  placeholder={`${candidateDetail?.display_name || "Candidate"} — Tailored Resume`}
                  value={resumeTitle}
                  onChange={(e) => setResumeTitle(e.target.value)}
                  className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-text-primary focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">AI Provider Engine</label>
                <select
                  value={providerOverride}
                  onChange={(e) => setProviderOverride(e.target.value)}
                  className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-text-primary focus:outline-none focus:border-indigo-500"
                >
                  <option value="gemini">Google Gemini (Primary)</option>
                  <option value="groq">Groq (Llama 3 Fast Inference)</option>
                  <option value="cerebras">Cerebras (Llama 3.1)</option>
                  <option value="mistral">Mistral AI</option>
                  <option value="offline">Offline Deterministic Engine</option>
                </select>
              </div>
            </div>

            {/* Template Quick Select Grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-text-muted font-medium">Starting Template</label>
                <button
                  type="button"
                  onClick={() => setIsTemplatePickerOpen(true)}
                  className="text-indigo-400 hover:underline font-semibold flex items-center gap-1"
                >
                  <Palette className="w-3.5 h-3.5" /> Customize Colors & Details
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {RESUME_TEMPLATES.map((tmpl) => {
                  const selected = tmpl.id === selectedTemplateId;
                  return (
                    <button
                      key={tmpl.id}
                      type="button"
                      onClick={() => setSelectedTemplateId(tmpl.id)}
                      className={`text-left rounded-xl p-3 border transition-all ${
                        selected
                          ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/30"
                          : "border-surface-border bg-surface-elevated/40 hover:border-surface-border/90"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-text-primary text-xs">{tmpl.name}</span>
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: tmpl.accent_hex }}
                        />
                      </div>
                      <p className="text-[11px] text-text-muted mt-1 line-clamp-2">{tmpl.category}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-surface-elevated/60 border border-surface-border rounded-xl p-4 space-y-1.5">
              <div className="font-semibold text-text-primary">Synthesis Summary</div>
              <ul className="text-text-muted space-y-1 list-disc list-inside">
                <li>
                  Profile: <span className="text-text-secondary">{candidateDetail?.full_name}</span>
                </li>
                <li>
                  Projects Included: <span className="text-text-secondary">{selectedProjectIds.length}</span>
                </li>
                <li>
                  Template: <span className="text-text-secondary">{activeTemplateSpec.name}</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-surface-border">
            <Button variant="secondary" size="sm" onClick={() => setWizardStep(3)}>
              Back
            </Button>
            <Button
              variant="primary"
              size="lg"
              loading={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
            >
              <Sparkles className="w-4 h-4" />
              {generateMutation.isPending ? "Tailoring Resume..." : "Generate Tailored Draft"}
            </Button>
          </div>
        </Card>
      )}

      <TemplatePickerModal
        open={isTemplatePickerOpen}
        onClose={() => setIsTemplatePickerOpen(false)}
        selectedTemplateId={selectedTemplateId}
        themeConfig={themeConfig}
        onApply={(id, cfg) => {
          setSelectedTemplateId(id);
          setThemeConfig(cfg);
        }}
      />
    </div>
  );
};
