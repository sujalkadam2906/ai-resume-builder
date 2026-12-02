import React from "react";
import { CheckCircle2, Info, ShieldCheck, Palette } from "lucide-react";
import { Modal } from "@/components/ui/ConfirmDialog";
import { Badge } from "@/components/ui/Primitives";
import { RESUME_TEMPLATES } from "@/lib/templates";

interface TemplatePickerModalProps {
  open: boolean;
  onClose: () => void;
  selectedTemplateId: string;
  themeConfig: Record<string, any>;
  onApply: (templateId: string, themeConfig: Record<string, any>) => void;
}

const ACCENT_SWATCHES = [
  { label: "Default", value: "" },
  { label: "Indigo", value: "#4338CA" },
  { label: "Cobalt", value: "#2563EB" },
  { label: "Emerald", value: "#047857" },
  { label: "Slate", value: "#334155" },
  { label: "Bronze", value: "#9A7B4F" },
  { label: "Monochrome", value: "#111827" },
];

export const TemplatePickerModal: React.FC<TemplatePickerModalProps> = ({
  open,
  onClose,
  selectedTemplateId,
  themeConfig,
  onApply,
}) => {
  const [draftId, setDraftId] = React.useState(selectedTemplateId || "modern_professional");
  const [draftConfig, setDraftConfig] = React.useState<Record<string, any>>(themeConfig || {});

  React.useEffect(() => {
    if (open) {
      setDraftId(selectedTemplateId || "modern_professional");
      setDraftConfig(themeConfig || {});
    }
  }, [open, selectedTemplateId, themeConfig]);

  const activeSpec = RESUME_TEMPLATES.find((t) => t.id === draftId) || RESUME_TEMPLATES[0];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Resume Templates & Typography"
      subtitle="Switch visual themes anytime without losing or altering your resume content. PDF, DOCX, and live preview stay synchronized."
      maxWidth="max-w-4xl"
      footer={
        <>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium border border-surface-border bg-surface hover:bg-surface-elevated text-text-secondary"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onApply(draftId, draftConfig);
              onClose();
            }}
            className="px-5 py-2 rounded-lg text-xs font-semibold bg-brand-primary hover:bg-brand-hover text-white shadow-subtle"
          >
            Apply Template
          </button>
        </>
      }
    >
      <div className="space-y-6">
        {/* Curated 6-Template Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {RESUME_TEMPLATES.map((tmpl) => {
            const isSelected = tmpl.id === draftId;
            return (
              <button
                key={tmpl.id}
                type="button"
                onClick={() => {
                  setDraftId(tmpl.id);
                  setDraftConfig({
                    font_family: tmpl.font_family,
                    show_page_border: tmpl.show_page_border,
                    header_alignment: tmpl.header_alignment,
                  });
                }}
                className={`text-left rounded-xl border p-4 transition-all flex flex-col justify-between ${
                  isSelected
                    ? "border-brand-primary bg-indigo-500/8 ring-1 ring-brand-primary shadow-card"
                    : "border-surface-border bg-surface-elevated/50 hover:border-text-muted/50"
                }`}
              >
                <div>
                  {/* Mini Document Wireframe Preview */}
                  <div
                    className="h-24 rounded-lg bg-white p-3 mb-3 border border-slate-200 flex flex-col justify-between overflow-hidden"
                    style={
                      tmpl.show_page_border
                        ? { boxShadow: `inset 0 0 0 2px ${tmpl.primary_hex}` }
                        : undefined
                    }
                  >
                    <div className={tmpl.header_alignment === "center" ? "text-center" : "text-left"}>
                      <div
                        className="h-2 w-24 rounded-sm inline-block"
                        style={{ backgroundColor: tmpl.primary_hex }}
                      />
                      <div
                        className="h-1 w-32 rounded-sm mt-1 mx-auto opacity-70"
                        style={{
                          backgroundColor: tmpl.accent_hex,
                          marginLeft: tmpl.header_alignment === "left" ? 0 : "auto",
                        }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div
                        className="h-1.5 w-full rounded-xs"
                        style={{
                          backgroundColor: tmpl.heading_bg_hex || tmpl.divider_hex,
                          borderLeft: tmpl.heading_style === "shaded_bar" ? `2px solid ${tmpl.accent_hex}` : undefined,
                        }}
                      />
                      <div className="h-1 w-5/6 bg-slate-200 rounded-xs" />
                      <div className="h-1 w-4/6 bg-slate-200 rounded-xs" />
                      <div
                        className="h-1 w-full rounded-xs"
                        style={{ backgroundColor: tmpl.divider_hex }}
                      />
                      <div className="h-1 w-3/4 bg-slate-200 rounded-xs" />
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-text-primary">{tmpl.name}</div>
                      <div className="text-[10px] text-text-muted">{tmpl.category}</div>
                    </div>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-brand-primary shrink-0" />}
                  </div>

                  <p className="text-[11px] text-text-secondary mt-2 leading-relaxed">
                    {tmpl.description}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-surface-border/70 flex items-center justify-between text-[10px]">
                  <Badge variant="emerald">
                    <ShieldCheck className="w-3 h-3" />
                    <span>{tmpl.font_family === "serif" ? "Serif" : "Sans"} · A4</span>
                  </Badge>
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20"
                    style={{ backgroundColor: tmpl.accent_hex }}
                    title={`Accent ${tmpl.accent_hex}`}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Honest ATS Compatibility Note */}
        <div className="rounded-xl bg-surface-elevated border border-surface-border p-3.5 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
          <div className="text-[11px] text-text-secondary leading-relaxed">
            <strong className="text-text-primary">{activeSpec.name} — ATS Trade-off Note: </strong>
            {activeSpec.ats_compatibility_note}
          </div>
        </div>

        {/* Customization Controls */}
        <div className="rounded-xl border border-surface-border bg-surface-elevated/40 p-4 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
            <Palette className="w-4 h-4 text-brand-primary" />
            <span>Customize Theme Details</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            {/* Accent Color */}
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                Accent Color Override
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ACCENT_SWATCHES.map((sw) => {
                  const active = (draftConfig.accent_color || "") === sw.value;
                  return (
                    <button
                      key={sw.label}
                      type="button"
                      onClick={() =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          accent_color: sw.value || undefined,
                        }))
                      }
                      className={`px-2 py-1 rounded-md border text-[10px] flex items-center gap-1.5 transition-all ${
                        active
                          ? "border-brand-primary bg-indigo-500/15 text-text-primary font-semibold"
                          : "border-surface-border bg-surface text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      {sw.value && (
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: sw.value }}
                        />
                      )}
                      <span>{sw.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Typography */}
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                Typography Family
              </label>
              <div className="flex gap-2">
                {(["sans", "serif"] as const).map((fam) => (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => setDraftConfig((prev) => ({ ...prev, font_family: fam }))}
                    className={`flex-1 py-1.5 px-3 rounded-lg border text-xs font-medium capitalize ${
                      (draftConfig.font_family || activeSpec.font_family) === fam
                        ? "border-brand-primary bg-indigo-500/15 text-text-primary"
                        : "border-surface-border bg-surface text-text-secondary"
                    }`}
                  >
                    {fam === "serif" ? "Serif (Times)" : "Sans (Modern)"}
                  </button>
                ))}
              </div>
            </div>

            {/* Page Border */}
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1.5">
                Header & Outer Frame
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      show_page_border: !(prev.show_page_border ?? activeSpec.show_page_border),
                    }))
                  }
                  className={`flex-1 py-1.5 px-3 rounded-lg border text-xs font-medium ${
                    (draftConfig.show_page_border ?? activeSpec.show_page_border)
                      ? "border-brand-primary bg-indigo-500/15 text-text-primary"
                      : "border-surface-border bg-surface text-text-secondary"
                  }`}
                >
                  {(draftConfig.show_page_border ?? activeSpec.show_page_border)
                    ? "Page Border: On"
                    : "Page Border: Off"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
