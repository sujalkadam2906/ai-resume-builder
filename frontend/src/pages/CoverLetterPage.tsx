import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileText,
  Sparkles,
  Download,
  Copy,
  Save,
  RotateCcw,
  Trash2,
  Plus,
  Check,
  AlertTriangle,
  Wand2,
  Briefcase,
  Building2,
  UserCheck,
  ChevronRight,
  Layers,
} from "lucide-react";
import { coverLettersApi, jobDescriptionsApi, resumesApi } from "@/services/api";
import { useToast } from "@/components/ui/ToastContext";
import { Badge, Button, Card, EmptyState } from "@/components/ui/Primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CoverLetterPreview } from "@/components/cover_letter/CoverLetterPreview";
import type {
  CoverLetterResponse,
  CoverLetterSectionKey,
  CoverLetterSections,
  JobDescriptionResponse,
  ResumeResponse,
} from "@/types/api";

function composeFullTextFromSections(sections: CoverLetterSections): string {
  const lines: string[] = [];
  if (sections.header?.full_name) lines.push(sections.header.full_name);
  const contacts = [sections.header?.email, sections.header?.phone, sections.header?.location].filter(Boolean);
  if (contacts.length) lines.push(contacts.join(" | "));
  const links = [sections.header?.linkedin, sections.header?.github, sections.header?.portfolio].filter(Boolean);
  if (links.length) lines.push(links.join(" | "));
  lines.push("");
  if (sections.date_str) lines.push(sections.date_str);
  lines.push(sections.recipient_name || "Hiring Manager");
  if (sections.company_name && sections.company_name !== "Hiring Team") {
    lines.push(sections.company_name);
  }
  lines.push("");
  if (sections.subject) {
    lines.push(`Subject: ${sections.subject}`);
    lines.push("");
  }
  if (sections.salutation) {
    lines.push(sections.salutation);
    lines.push("");
  }
  [sections.opening, ...(sections.body_paragraphs || []), sections.value_proposition, sections.closing]
    .filter((p) => p && p.trim())
    .forEach((p) => {
      lines.push(p.trim());
      lines.push("");
    });
  if (sections.sign_off) lines.push(sections.sign_off);
  if (sections.signature_name) lines.push(sections.signature_name);
  return lines.join("\n").trim();
}

function syncSectionsFromFullText(prev: CoverLetterSections, editedText: string): CoverLetterSections {
  const blocks = editedText
    .trim()
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length === 0) return prev;

  const next: CoverLetterSections = {
    ...prev,
    header: { ...prev.header },
    body_paragraphs: [...(prev.body_paragraphs || [])],
  };

  const candName = (prev.header?.full_name || "").trim().toLowerCase();
  const dateRe = /^(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},\s+\d{4}$/i;
  const signoffRe = /^(?:sincerely|best regards|regards|warm regards|respectfully|yours truly),?/i;

  let subjectIdx: number | null = null;
  let salutationIdx: number | null = null;
  let signoffIdx: number | null = null;

  blocks.forEach((blk, idx) => {
    const low = blk.toLowerCase();
    const lines = blk.split("\n").map((l) => l.trim()).filter(Boolean);
    if (subjectIdx === null && low.startsWith("subject:")) {
      subjectIdx = idx;
      next.subject = blk.slice(blk.indexOf(":") + 1).trim();
    } else if (salutationIdx === null && /^dear\b/i.test(low) && lines.length === 1) {
      salutationIdx = idx;
      next.salutation = lines[0];
    } else if (signoffIdx === null && lines.length > 0 && signoffRe.test(lines[0])) {
      signoffIdx = idx;
      next.sign_off = lines[0];
      if (lines.length > 1) next.signature_name = lines[1];
    }
  });

  const boundaryCandidates: number[] = [];
  if (subjectIdx !== null) boundaryCandidates.push(subjectIdx);
  if (salutationIdx !== null) boundaryCandidates.push(salutationIdx);
  const preBoundary = boundaryCandidates.length > 0 ? Math.min(...boundaryCandidates) : 0;

  for (let i = 0; i < preBoundary; i++) {
    const lines = blocks[i].split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    if (i === 0 && ((candName && lines[0].toLowerCase() === candName) || lines.slice(1).some((l) => l.includes("|") || l.includes("@")))) {
      next.header.full_name = lines[0];
      continue;
    }
    const metaLines: string[] = [];
    lines.forEach((ln) => {
      if (dateRe.test(ln)) {
        next.date_str = ln;
      } else {
        metaLines.push(ln);
      }
    });
    if (metaLines.length >= 1) next.recipient_name = metaLines[0];
    if (metaLines.length >= 2) next.company_name = metaLines[1];
  }

  let startIdx = 0;
  if (salutationIdx !== null) startIdx = salutationIdx + 1;
  else if (subjectIdx !== null) startIdx = subjectIdx + 1;
  else if (blocks.length > 0 && candName && blocks[0].split("\n")[0].trim().toLowerCase() === candName) startIdx = 1;

  const endIdx = signoffIdx !== null ? signoffIdx : blocks.length;
  const bodyBlocks: string[] = [];
  for (let i = startIdx; i < endIdx; i++) {
    const blk = blocks[i];
    if (/^subject:/i.test(blk) || (/^dear\b/i.test(blk) && blk.split("\n").length === 1)) continue;
    bodyBlocks.push(blk);
  }

  if (bodyBlocks.length >= 4) {
    next.opening = bodyBlocks[0];
    next.closing = bodyBlocks[bodyBlocks.length - 1];
    next.value_proposition = bodyBlocks[bodyBlocks.length - 2];
    next.body_paragraphs = bodyBlocks.slice(1, bodyBlocks.length - 2);
  } else if (bodyBlocks.length === 3) {
    next.opening = bodyBlocks[0];
    next.body_paragraphs = [bodyBlocks[1]];
    next.value_proposition = "";
    next.closing = bodyBlocks[2];
  } else if (bodyBlocks.length === 2) {
    next.opening = bodyBlocks[0];
    next.body_paragraphs = [];
    next.value_proposition = "";
    next.closing = bodyBlocks[1];
  } else if (bodyBlocks.length === 1) {
    next.opening = bodyBlocks[0];
    next.body_paragraphs = [];
    next.value_proposition = "";
    next.closing = "";
  }

  return next;
}

export const CoverLetterPage: React.FC = () => {
  const queryClient = useQueryClient();
  const toast = useToast();

  // Step 1-2 Generator Form State
  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [companyName, setCompanyName] = useState<string>("");
  const [jobTitle, setJobTitle] = useState<string>("");
  const [recipientName, setRecipientName] = useState<string>("Hiring Manager");
  const [rawJdText, setRawJdText] = useState<string>("");
  const [generateError, setGenerateError] = useState<string>("");

  // Active Document & Editor State
  const [activeLetter, setActiveLetter] = useState<CoverLetterResponse | null>(null);
  const [draftSections, setDraftSections] = useState<CoverLetterSections | null>(null);
  const [fullTextDraft, setFullTextDraft] = useState<string>("");
  const [editorMode, setEditorMode] = useState<"sections" | "full_text">("sections");
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);

  // Paragraph Assist State
  const [assistTarget, setAssistTarget] = useState<{
    key: CoverLetterSectionKey;
    label: string;
    currentText: string;
  } | null>(null);
  const [assistInstruction, setAssistInstruction] = useState<string>(
    "Sharpen clarity and emphasize verified technical alignment cleanly."
  );
  const [assistSuggestion, setAssistSuggestion] = useState<{
    section_key: CoverLetterSectionKey;
    improved_text: string;
    model_used: string;
    warnings: string[];
  } | null>(null);

  // Confirm Dialogs
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState<boolean>(false);
  const [deleteTarget, setDeleteTarget] = useState<CoverLetterResponse | null>(null);

  // Fetch User's Resumes
  const { data: resumesData, isLoading: loadingResumes } = useQuery({
    queryKey: ["resumes-for-cover-letter"],
    queryFn: () => resumesApi.list(undefined, undefined, 1, 50),
  });

  // Fetch User's Saved JDs (quick-fill convenience)
  const { data: jdsData } = useQuery({
    queryKey: ["jds-for-cover-letter"],
    queryFn: () => jobDescriptionsApi.list(undefined, 1, 30),
  });

  // Fetch Saved Cover Letters
  const { data: coverLettersData, isLoading: loadingLetters } = useQuery({
    queryKey: ["cover-letters-list"],
    queryFn: () => coverLettersApi.list(1, 30),
  });

  const resumes: ResumeResponse[] = resumesData?.items || [];
  const savedJds: JobDescriptionResponse[] = jdsData?.items || [];
  const savedLetters: CoverLetterResponse[] = coverLettersData?.items || [];

  const effectiveResumeId = useMemo(() => {
    if (selectedResumeId && resumes.some((r) => r.id === selectedResumeId)) {
      return selectedResumeId;
    }
    return resumes[0]?.id || "";
  }, [selectedResumeId, resumes]);

  const loadLetterIntoEditor = (letter: CoverLetterResponse) => {
    setActiveLetter(letter);
    setDraftSections(letter.structured_sections);
    setFullTextDraft(letter.effective_content || letter.generated_content);
    setSelectedResumeId(letter.resume_id);
    setCompanyName(letter.company_name === "Hiring Team" ? "" : letter.company_name);
    setJobTitle(letter.job_title);
    setRecipientName(letter.recipient_name || "Hiring Manager");
    setRawJdText(letter.raw_jd_text);
    setAssistTarget(null);
    setAssistSuggestion(null);
    setIsDirty(false);
    setGenerateError("");
  };

  const resetForNewLetter = () => {
    setActiveLetter(null);
    setDraftSections(null);
    setFullTextDraft("");
    setAssistTarget(null);
    setAssistSuggestion(null);
    setIsDirty(false);
    setGenerateError("");
  };

  const handleSelectSavedJd = (jdId: string) => {
    const found = savedJds.find((j) => j.id === jdId);
    if (!found) return;
    setRawJdText(found.raw_text);
    if (found.company_name) setCompanyName(found.company_name);
    if (found.job_title) setJobTitle(found.job_title);
    setGenerateError("");
  };

  // Generate Mutation
  const generateMutation = useMutation({
    mutationFn: () =>
      coverLettersApi.generate({
        resume_id: effectiveResumeId,
        raw_jd_text: rawJdText.trim(),
        company_name: companyName.trim() || undefined,
        job_title: jobTitle.trim() || undefined,
        recipient_name: recipientName.trim() || "Hiring Manager",
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["cover-letters-list"] });
      loadLetterIntoEditor(created);
      toast.success("Cover letter generated", `Tailored for ${created.job_title} at ${created.company_name}.`);
    },
    onError: (err: any) => {
      const msg = err?.message || "Failed to generate cover letter. Your inputs were preserved.";
      setGenerateError(msg);
      toast.error("Generation failed", msg);
    },
  });

  // Save Edits Mutation
  const saveMutation = useMutation({
    mutationFn: () => {
      if (!activeLetter) throw new Error("No active cover letter");
      if (editorMode === "sections" && draftSections) {
        return coverLettersApi.patch(activeLetter.id, {
          job_title: jobTitle.trim() || activeLetter.job_title,
          company_name: companyName.trim() || activeLetter.company_name,
          recipient_name: recipientName.trim() || activeLetter.recipient_name,
          structured_sections: draftSections,
          edited_content: composeFullTextFromSections(draftSections),
        });
      }
      return coverLettersApi.patch(activeLetter.id, {
        job_title: jobTitle.trim() || activeLetter.job_title,
        company_name: companyName.trim() || activeLetter.company_name,
        recipient_name: recipientName.trim() || activeLetter.recipient_name,
        edited_content: fullTextDraft,
      });
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["cover-letters-list"] });
      loadLetterIntoEditor(updated);
      toast.success("Cover letter saved", "Your edits are saved and synced for PDF export.");
    },
    onError: (err: any) => toast.error("Save failed", err?.message || "Could not save edits."),
  });

  // Regenerate Mutation
  const regenerateMutation = useMutation({
    mutationFn: (confirmOverwrite: boolean) => {
      if (!activeLetter) throw new Error("No active cover letter");
      return coverLettersApi.regenerate(activeLetter.id, {
        company_name: companyName.trim() || undefined,
        job_title: jobTitle.trim() || undefined,
        recipient_name: recipientName.trim() || "Hiring Manager",
        raw_jd_text: rawJdText.trim().length >= 30 ? rawJdText.trim() : undefined,
        confirm_overwrite_edits: confirmOverwrite,
      });
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["cover-letters-list"] });
      setConfirmRegenerateOpen(false);
      loadLetterIntoEditor(updated);
      toast.success("Cover letter regenerated", "Fresh tailored draft ready for review.");
    },
    onError: (err: any) => {
      setConfirmRegenerateOpen(false);
      toast.error("Regeneration failed", err?.message || "Could not regenerate cover letter.");
    },
  });

  // Improve Selected Paragraph Mutation
  const assistMutation = useMutation({
    mutationFn: () => {
      if (!activeLetter || !assistTarget) throw new Error("Select a paragraph first");
      let liveText = assistTarget.currentText;
      if (draftSections) {
        if (assistTarget.key === "opening") liveText = draftSections.opening;
        else if (assistTarget.key === "value_proposition") liveText = draftSections.value_proposition;
        else if (assistTarget.key === "closing") liveText = draftSections.closing;
        else if (assistTarget.key.startsWith("body_")) {
          const idx = Number(assistTarget.key.split("_")[1]);
          liveText = draftSections.body_paragraphs?.[idx] ?? liveText;
        }
      }
      return coverLettersApi.improveParagraph(activeLetter.id, {
        section_key: assistTarget.key,
        current_text: liveText,
        instruction: assistInstruction.trim() || "Make it clearer and stronger while keeping facts strictly accurate.",
      });
    },
    onSuccess: (res) => {
      setAssistSuggestion(res);
    },
    onError: (err: any) => toast.error("Refinement failed", err?.message || "Unable to improve paragraph right now."),
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => coverLettersApi.delete(id),
    onSuccess: (_data, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ["cover-letters-list"] });
      if (activeLetter?.id === deletedId) {
        resetForNewLetter();
      }
      setDeleteTarget(null);
      toast.success("Cover letter deleted");
    },
    onError: (err: any) => toast.error("Delete failed", err?.message || "Could not delete cover letter."),
  });

  const handleGenerateClick = (e: React.FormEvent) => {
    e.preventDefault();
    setGenerateError("");

    if (!effectiveResumeId) {
      setGenerateError("Please select a resume first.");
      return;
    }
    const trimmedJd = rawJdText.trim();
    if (trimmedJd.length < 30 || trimmedJd.split(/\s+/).length < 5) {
      setGenerateError("Please paste a target job description (at least 30 characters and 5 words).");
      return;
    }
    if (generateMutation.isPending) return;
    generateMutation.mutate();
  };

  const updateSectionField = (
    updater: (prev: CoverLetterSections) => CoverLetterSections
  ) => {
    if (!draftSections) return;
    const next = updater(draftSections);
    setDraftSections(next);
    setFullTextDraft(composeFullTextFromSections(next));
    setIsDirty(true);
  };

  const handleApplyParagraphSuggestion = () => {
    if (!assistSuggestion || !draftSections) return;
    const { section_key, improved_text } = assistSuggestion;
    updateSectionField((prev) => {
      if (section_key === "opening") return { ...prev, opening: improved_text };
      if (section_key === "value_proposition") return { ...prev, value_proposition: improved_text };
      if (section_key === "closing") return { ...prev, closing: improved_text };
      if (section_key.startsWith("body_")) {
        const idx = Number(section_key.split("_")[1]);
        const nextBodies = [...(prev.body_paragraphs || [])];
        nextBodies[idx] = improved_text;
        return { ...prev, body_paragraphs: nextBodies };
      }
      return prev;
    });
    setAssistTarget(null);
    setAssistSuggestion(null);
    toast.success("Paragraph updated", "Click Save Edits when finished reviewing.");
  };

  const handleCopyText = async () => {
    const textToCopy =
      editorMode === "sections" && draftSections
        ? composeFullTextFromSections(draftSections)
        : fullTextDraft;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      toast.success("Copied to clipboard");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Copy failed", "Please copy the text manually from the editor.");
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeLetter) return;
    try {
      setDownloadingPdf(true);
      if (isDirty) {
        await saveMutation.mutateAsync();
      }
      await coverLettersApi.downloadPdf(activeLetter.id);
      toast.success("PDF downloaded", "Exported A4 Cover Letter PDF.");
    } catch (err: any) {
      toast.error("PDF export failed", err?.message || "Could not export cover letter PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const triggerRegenerate = () => {
    if (!activeLetter) return;
    const hasEdits = isDirty || activeLetter.has_user_edits;
    if (hasEdits) {
      setConfirmRegenerateOpen(true);
    } else {
      regenerateMutation.mutate(false);
    }
  };

  if (loadingResumes) {
    return (
      <div className="flex min-h-[45vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <p className="text-xs text-text-muted">Loading resumes & saved cover letters...</p>
        </div>
      </div>
    );
  }

  if (resumes.length === 0) {
    return (
      <div className="py-12">
        <EmptyState
          icon={<FileText className="w-6 h-6" />}
          title="No Tailored Resumes Found"
          description="Cover letters are strictly grounded in an existing resume from your workspace so every skill and project stays truthful. Create or import a resume first to begin."
          action={
            <div className="flex flex-wrap gap-3 justify-center">
              <Link to="/builder">
                <Button variant="primary">
                  <Sparkles className="w-4 h-4" />
                  Create a Resume
                </Button>
              </Link>
              <Link to="/import">
                <Button variant="secondary">Import Existing Resume</Button>
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const jdWordCount = rawJdText.trim() ? rawJdText.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-6 pb-10">
      {/* Top Hero Strip */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="indigo">Verified Grounding</Badge>
            <Badge variant="emerald">A4 PDF Parity</Badge>
          </div>
          <h2 className="font-serif text-2xl text-text-primary mt-2">
            AI Cover Letter Generator
          </h2>
          <p className="text-xs sm:text-sm text-text-secondary mt-1 max-w-2xl">
            Tailor a concise, truthful single-page cover letter directly from one of your saved resumes and a target job description.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {activeLetter && (
            <Button variant="secondary" size="md" onClick={resetForNewLetter}>
              <Plus className="w-4 h-4" />
              New Cover Letter
            </Button>
          )}
        </div>
      </div>

      {/* Saved Cover Letters Shelf */}
      {!loadingLetters && savedLetters.length > 0 && (
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                Saved Cover Letters ({savedLetters.length})
              </h3>
            </div>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {savedLetters.map((item) => {
              const selected = activeLetter?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => loadLetterIntoEditor(item)}
                  className={`group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer shrink-0 min-w-[230px] max-w-[290px] transition-all ${
                    selected
                      ? "bg-indigo-500/12 border-indigo-500/50 text-text-primary"
                      : "bg-surface-elevated/60 border-surface-border hover:border-indigo-500/30 text-text-secondary"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-primary truncate">
                      {item.company_name} — {item.job_title}
                    </p>
                    <p className="text-[11px] text-text-muted truncate mt-0.5">
                      Resume: {item.resume_title || "Tailored Resume"}
                      {item.has_user_edits ? " · Edited" : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete cover letter"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(item);
                    }}
                    className="p-1.5 rounded-lg text-text-muted hover:text-red-400 hover:bg-red-500/10 opacity-70 group-hover:opacity-100 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Generator Input Section (Steps 1–3) */}
      {!activeLetter && (
        <form onSubmit={handleGenerateClick} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Resume Selection + Metadata */}
          <Card className="lg:col-span-5 p-6 space-y-5">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                Step 1 · Select Resume
              </span>
              <h3 className="text-base font-semibold text-text-primary mt-1">
                Choose Grounding Resume
              </h3>
              <p className="text-xs text-text-secondary mt-1">
                Facts, contact header, projects, and skills are drawn solely from this resume and its candidate profile.
              </p>

              <label className="block text-xs font-medium text-text-secondary mt-4 mb-1.5">
                Tailored Resume
              </label>
              <select
                value={effectiveResumeId}
                onChange={(e) => setSelectedResumeId(e.target.value)}
                className="w-full rounded-xl bg-surface-elevated border border-surface-border px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              >
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.resume_title} ({r.status === "approved" ? "Approved" : "Draft"})
                  </option>
                ))}
              </select>
            </div>

            <div className="border-t border-surface-border pt-4 space-y-3.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                Optional Target Overrides
              </span>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-text-secondary mb-1">
                  <Building2 className="w-3.5 h-3.5 text-text-muted" />
                  Company Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g., Stripe, Acme Corp (auto-detected if blank)"
                  className="w-full rounded-xl bg-surface-elevated border border-surface-border px-3.5 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-text-secondary mb-1">
                  <Briefcase className="w-3.5 h-3.5 text-text-muted" />
                  Job Title / Role
                </label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g., Backend Engineer (auto-detected if blank)"
                  className="w-full rounded-xl bg-surface-elevated border border-surface-border px-3.5 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-text-secondary mb-1">
                  <UserCheck className="w-3.5 h-3.5 text-text-muted" />
                  Recipient Name
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Hiring Manager"
                  className="w-full rounded-xl bg-surface-elevated border border-surface-border px-3.5 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>
            </div>
          </Card>

          {/* Right Column: Job Description + Generate CTA */}
          <Card className="lg:col-span-7 p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                    Step 2 · Target Job Description
                  </span>
                  <h3 className="text-base font-semibold text-text-primary mt-1">
                    Paste Job Description
                  </h3>
                </div>

                {savedJds.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => handleSelectSavedJd(e.target.value)}
                    className="rounded-lg bg-surface-elevated border border-surface-border px-3 py-1.5 text-xs text-text-secondary focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  >
                    <option value="" disabled>
                      Prefill from saved JDs...
                    </option>
                    {savedJds.map((jd) => (
                      <option key={jd.id} value={jd.id}>
                        {(jd.company_name || "Company")} — {(jd.job_title || "Role")}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <textarea
                rows={12}
                value={rawJdText}
                onChange={(e) => {
                  setRawJdText(e.target.value);
                  if (generateError) setGenerateError("");
                }}
                placeholder="Paste the complete target job description (responsibilities, required stack, qualifications)..."
                className="w-full rounded-xl bg-surface-elevated border border-surface-border p-4 text-sm text-text-primary placeholder:text-text-muted leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/50 resize-y"
              />

              <div className="flex items-center justify-between text-[11px] text-text-muted">
                <span>{jdWordCount} words · Original JD is preserved cleanly with your draft</span>
                <span>Minimum 30 chars & 5 words</span>
              </div>

              {generateError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{generateError}</span>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-surface-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-text-muted">
                Zero-fabrication guard: unverified skills are never claimed.
              </p>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={generateMutation.isPending}
                disabled={generateMutation.isPending}
              >
                <Sparkles className="w-4 h-4" />
                {generateMutation.isPending ? "Drafting Cover Letter..." : "Generate Cover Letter"}
              </Button>
            </div>
          </Card>
        </form>
      )}

      {/* Active Cover Letter Review, Editor & A4 Live Preview (Step 4) */}
      {activeLetter && draftSections && (
        <div className="space-y-5">
          {/* Action Toolbar & Matching Intelligence Summary */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-text-primary">
                    {activeLetter.company_name} — {activeLetter.job_title}
                  </h3>
                  <Badge variant="indigo">
                    {activeLetter.matched_highlights?.experience_level === "fresher" ? "Early-Career Tone" : "Experienced Tone"}
                  </Badge>
                  <Badge variant="muted">Engine: {activeLetter.model_used}</Badge>
                  {isDirty && <Badge variant="amber">Unsaved Edits</Badge>}
                </div>
                <p className="text-xs text-text-secondary">
                  Matched Skills:{" "}
                  <span className="text-emerald-400 font-medium">
                    {(activeLetter.matched_highlights?.matched_skills || []).slice(0, 6).join(", ") || "General alignment"}
                  </span>
                  {(activeLetter.matched_highlights?.highlighted_projects || []).length > 0 && (
                    <>
                      {" · "}Highlighted Projects:{" "}
                      <span className="text-text-primary">
                        {activeLetter.matched_highlights.highlighted_projects.join(", ")}
                      </span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={handleCopyText}>
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy Text"}
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={triggerRegenerate}
                  loading={regenerateMutation.isPending}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Regenerate
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => saveMutation.mutate()}
                  loading={saveMutation.isPending}
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Edits
                </Button>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleDownloadPdf}
                  loading={downloadingPdf}
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </Button>
              </div>
            </div>

            {activeLetter.warnings?.length > 0 && (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  {activeLetter.warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Split Workspace: Editor (left) + Live A4 Preview (right) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Document Editor */}
            <Card className="xl:col-span-6 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border pb-3">
                <div>
                  <h4 className="text-sm font-semibold text-text-primary">Document Editor</h4>
                  <p className="text-[11px] text-text-muted">
                    Edit section-by-section with paragraph AI polish, or edit full letter text directly.
                  </p>
                </div>

                <div className="inline-flex rounded-lg bg-surface-elevated border border-surface-border p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (editorMode === "full_text" && draftSections) {
                        const synced = syncSectionsFromFullText(draftSections, fullTextDraft);
                        setDraftSections(synced);
                        setRecipientName(synced.recipient_name || "Hiring Manager");
                        setCompanyName(synced.company_name === "Hiring Team" ? "" : synced.company_name);
                      }
                      setEditorMode("sections");
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      editorMode === "sections"
                        ? "bg-indigo-500/20 text-indigo-300"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    Structured Sections
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (editorMode === "sections" && draftSections) {
                        setFullTextDraft(composeFullTextFromSections(draftSections));
                      }
                      setEditorMode("full_text");
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      editorMode === "full_text"
                        ? "bg-indigo-500/20 text-indigo-300"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    Full Text
                  </button>
                </div>
              </div>

              {editorMode === "sections" ? (
                <div className="space-y-4">
                  {/* Quick Recipient / Subject fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-text-muted mb-1">
                        Company Name
                      </label>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCompanyName(val);
                          updateSectionField((prev) => ({
                            ...prev,
                            company_name: val || "Hiring Team",
                            subject: val
                              ? `Application for ${jobTitle || activeLetter.job_title} — ${val}`
                              : `Application for ${jobTitle || activeLetter.job_title}`,
                          }));
                        }}
                        className="w-full rounded-lg bg-surface-elevated border border-surface-border px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-text-muted mb-1">
                        Recipient Name
                      </label>
                      <input
                        type="text"
                        value={draftSections.recipient_name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRecipientName(val);
                          updateSectionField((prev) => ({
                            ...prev,
                            recipient_name: val,
                            salutation: `Dear ${val || "Hiring Manager"},`,
                          }));
                        }}
                        className="w-full rounded-lg bg-surface-elevated border border-surface-border px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                      />
                    </div>
                  </div>

                  {/* Paragraph Sections with individual AI Improve buttons */}
                  {[
                    {
                      key: "opening" as CoverLetterSectionKey,
                      label: "Opening Paragraph",
                      value: draftSections.opening,
                      onChange: (val: string) => updateSectionField((p) => ({ ...p, opening: val })),
                    },
                    ...(draftSections.body_paragraphs || []).map((bp, idx) => ({
                      key: `body_${idx}` as CoverLetterSectionKey,
                      label: `Body Paragraph ${idx + 1}`,
                      value: bp,
                      onChange: (val: string) =>
                        updateSectionField((p) => {
                          const nextBodies = [...(p.body_paragraphs || [])];
                          nextBodies[idx] = val;
                          return { ...p, body_paragraphs: nextBodies };
                        }),
                    })),
                    {
                      key: "value_proposition" as CoverLetterSectionKey,
                      label: "Value Proposition",
                      value: draftSections.value_proposition,
                      onChange: (val: string) => updateSectionField((p) => ({ ...p, value_proposition: val })),
                    },
                    {
                      key: "closing" as CoverLetterSectionKey,
                      label: "Closing Paragraph",
                      value: draftSections.closing,
                      onChange: (val: string) => updateSectionField((p) => ({ ...p, closing: val })),
                    },
                  ].map((sec) => (
                    <div key={sec.key} className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-text-secondary">{sec.label}</label>
                        <button
                          type="button"
                          onClick={() => {
                            setAssistTarget({
                              key: sec.key,
                              label: sec.label,
                              currentText: sec.value,
                            });
                            setAssistSuggestion(null);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
                        >
                          <Wand2 className="w-3 h-3" />
                          Improve Paragraph
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={sec.value}
                        onChange={(e) => sec.onChange(e.target.value)}
                        className="w-full rounded-xl bg-surface-elevated border border-surface-border p-3 text-xs sm:text-sm text-text-primary leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/50 resize-y"
                      />
                    </div>
                  ))}

                  {/* Selected Paragraph Refinement Drawer */}
                  {assistTarget && (
                    <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/10 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                          <Wand2 className="w-3.5 h-3.5" />
                          Refine: {assistTarget.label}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setAssistTarget(null);
                            setAssistSuggestion(null);
                          }}
                          className="text-[11px] text-text-muted hover:text-text-primary"
                        >
                          Close
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={assistInstruction}
                          onChange={(e) => setAssistInstruction(e.target.value)}
                          placeholder="How should this paragraph be refined?"
                          className="flex-1 rounded-lg bg-surface border border-surface-border px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          loading={assistMutation.isPending}
                          onClick={() => assistMutation.mutate()}
                        >
                          Suggest Polish
                        </Button>
                      </div>

                      {assistSuggestion && (
                        <div className="rounded-lg bg-surface border border-surface-border p-3 space-y-2.5">
                          <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-400">
                            Suggested Revision ({assistSuggestion.model_used})
                          </p>
                          <p className="text-xs text-text-primary leading-relaxed">
                            {assistSuggestion.improved_text}
                          </p>
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setAssistSuggestion(null)}
                            >
                              Dismiss
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={handleApplyParagraphSuggestion}
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                              Apply to Draft
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <textarea
                  rows={22}
                  value={fullTextDraft}
                  onChange={(e) => {
                    setFullTextDraft(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full rounded-xl bg-surface-elevated border border-surface-border p-4 text-xs sm:text-sm font-mono text-text-primary leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/50 resize-y"
                />
              )}
            </Card>

            {/* Live A4 Paper Preview */}
            <div className="xl:col-span-6 space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-text-secondary">
                  A4 Print & PDF Preview
                </span>
                <span className="text-[11px] text-text-muted">
                  Selectable text · Single-page target layout
                </span>
              </div>
              <CoverLetterPreview
                sections={draftSections}
                editedFullText={fullTextDraft}
                editorMode={editorMode}
              />
            </div>
          </div>
        </div>
      )}

      {/* Overwrite Edits Confirmation Modal */}
      <ConfirmDialog
        open={confirmRegenerateOpen}
        onClose={() => setConfirmRegenerateOpen(false)}
        onConfirm={() => regenerateMutation.mutate(true)}
        title="Overwrite Your Custom Edits?"
        description="Regenerating the full cover letter will replace your manual edits with a newly drafted version. Continue?"
        confirmLabel="Regenerate Draft"
        danger
        isLoading={regenerateMutation.isPending}
      />

      {/* Delete Cover Letter Confirmation Modal */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        title="Delete Cover Letter?"
        description={`Delete the cover letter for ${deleteTarget?.company_name || "this company"} — ${deleteTarget?.job_title || "this role"}? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
};
