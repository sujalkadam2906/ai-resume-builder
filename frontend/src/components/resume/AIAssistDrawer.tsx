import React, { useEffect, useState } from "react";
import { Sparkles, Check, AlertTriangle, RefreshCw, ArrowRight } from "lucide-react";
import { Modal } from "@/components/ui/ConfirmDialog";
import { Badge, Button } from "@/components/ui/Primitives";
import { resumesApi } from "@/services/api";
import { useToast } from "@/components/ui/ToastContext";
import type { AIAssistRequest, AIAssistResponse } from "@/types/api";

export interface AIAssistTarget {
  label: string;
  action: AIAssistRequest["action"];
  currentText: string;
  contextRole?: string;
  contextSkills?: string[];
  jdKeywords?: string[];
  onApply: (newText: string) => void;
}

interface AIAssistDrawerProps {
  resumeId: string;
  target: AIAssistTarget | null;
  onClose: () => void;
}

const ACTION_OPTIONS: Array<{ value: AIAssistRequest["action"]; label: string }> = [
  { value: "improve_summary", label: "Improve Clarity" },
  { value: "rewrite_bullet", label: "Rewrite Bullet" },
  { value: "suggest_action_verbs", label: "Stronger Action Verbs" },
  { value: "tailor_to_jd", label: "Tailor to JD" },
];

export const AIAssistDrawer: React.FC<AIAssistDrawerProps> = ({
  resumeId,
  target,
  onClose,
}) => {
  const toast = useToast();
  const [action, setAction] = useState<AIAssistRequest["action"]>("rewrite_bullet");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AIAssistResponse | null>(null);
  const [selectedDraft, setSelectedDraft] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runAssist = async (requestedAction: AIAssistRequest["action"], currentTarget: AIAssistTarget) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const resp = await resumesApi.aiAssist(resumeId, {
        action: requestedAction,
        current_text: currentTarget.currentText,
        context_role: currentTarget.contextRole,
        context_skills: currentTarget.contextSkills,
        jd_keywords: currentTarget.jdKeywords,
      });
      setResult(resp);
      setSelectedDraft(resp.suggestion);
    } catch (err: any) {
      const msg = err?.message || "Failed to generate suggestion.";
      setErrorMsg(msg);
      toast.error("AI Assist failed", msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (target) {
      setAction(target.action);
      setResult(null);
      setSelectedDraft("");
      setErrorMsg(null);
      runAssist(target.action, target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  if (!target) return null;

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`AI Writing Assistant · ${target.label}`}
      subtitle="Review the suggested wording below before applying it. Nothing is modified until you confirm."
      maxWidth="max-w-3xl"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Discard
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={loading || !selectedDraft.trim()}
            onClick={() => {
              target.onApply(selectedDraft.trim());
              toast.success("Suggestion applied", "Review updated content in live preview.");
              onClose();
            }}
          >
            <Check className="w-3.5 h-3.5" />
            Apply to Resume
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Action Mode Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {ACTION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={loading}
                onClick={() => {
                  setAction(opt.value);
                  runAssist(opt.value, target);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  action === opt.value
                    ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-300"
                    : "bg-surface-elevated border-surface-border text-text-secondary hover:text-text-primary"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            variant="ghost"
            size="sm"
            loading={loading}
            onClick={() => runAssist(action, target)}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Regenerate
          </Button>
        </div>

        {/* Original vs Suggestion Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-surface-elevated/60 border border-surface-border rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                Current Text
              </span>
              <Badge variant="default">Original</Badge>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed whitespace-pre-wrap">
              {target.currentText || "(Empty field)"}
            </p>
          </div>

          <div className="bg-indigo-500/5 border border-indigo-500/30 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Editable Suggestion
              </span>
              {result?.analysis_mode && (
                <Badge variant="primary">{result.analysis_mode}</Badge>
              )}
            </div>

            {loading ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-text-muted">
                <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                <span>Generating grounded rewrite...</span>
              </div>
            ) : errorMsg ? (
              <p className="text-xs text-red-400 py-4">{errorMsg}</p>
            ) : (
              <textarea
                rows={4}
                value={selectedDraft}
                onChange={(e) => setSelectedDraft(e.target.value)}
                className="w-full rounded-lg bg-surface border border-surface-border px-3 py-2 text-xs text-text-primary leading-relaxed focus:outline-none focus:border-indigo-500"
              />
            )}
          </div>
        </div>

        {/* Alternative Variations */}
        {!loading && result?.alternatives && result.alternatives.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
              Alternative Phrasings (Click to select)
            </div>
            <div className="space-y-2">
              {result.alternatives.map((alt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedDraft(alt)}
                  className={`w-full text-left p-3 rounded-xl border text-xs leading-relaxed transition-all flex items-start justify-between gap-3 ${
                    selectedDraft === alt
                      ? "bg-indigo-500/15 border-indigo-500/40 text-text-primary"
                      : "bg-surface-elevated/50 border-surface-border text-text-secondary hover:text-text-primary hover:border-surface-border/90"
                  }`}
                >
                  <span>{alt}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-indigo-400" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Factual Safeguard Notice */}
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <p className="leading-relaxed">
            {result?.factual_warning ||
              "Verify that every metric, tool, and outcome matches your real work before applying."}
          </p>
        </div>
      </div>
    </Modal>
  );
};
