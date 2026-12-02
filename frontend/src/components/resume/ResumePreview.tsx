import React, { useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { resolveTemplateSpec } from "@/lib/templates";
import type { ResumeContentManifest } from "@/types/api";

interface ResumePreviewProps {
  manifest: ResumeContentManifest;
  templateId?: string;
  themeConfig?: Record<string, any>;
  scale?: number;
  onScaleChange?: (newScale: number) => void;
  isApproved?: boolean;
  versionNumber?: number;
}

const formatExternalUrl = (url?: string, defaultDomain?: string): string => {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("mailto:")) {
    return trimmed;
  }
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  if (!trimmed.includes("/") && !trimmed.includes(".") && defaultDomain) {
    return `https://${defaultDomain}/${trimmed}`;
  }
  return `https://${trimmed}`;
};

export const ResumePreview: React.FC<ResumePreviewProps> = ({
  manifest,
  templateId,
  themeConfig,
  scale: controlledScale,
  onScaleChange,
  isApproved = false,
  versionNumber = 1,
}) => {
  const [internalScale, setInternalScale] = useState<number>(0.85);
  const scale = controlledScale !== undefined ? controlledScale : internalScale;

  const spec = resolveTemplateSpec(
    templateId || manifest.template_id,
    themeConfig || manifest.theme_config
  );

  const handleZoom = (delta: number) => {
    const next = Math.max(0.55, Math.min(1.3, Number((scale + delta).toFixed(2))));
    if (onScaleChange) onScaleChange(next);
    else setInternalScale(next);
  };

  const handleFit = () => {
    if (onScaleChange) onScaleChange(0.85);
    else setInternalScale(0.85);
  };

  const {
    personal_info,
    links,
    headline,
    summary,
    ordered_skills,
    projects,
    leadership,
    professional_development,
    education,
    achievements,
    certifications,
    section_order,
  } = manifest;

  const fontClass = spec.font_family === "serif" ? "font-serif" : "font-sans";
  const isCentered = spec.header_alignment === "center";

  const SectionHeading: React.FC<{ title: string }> = ({ title }) => {
    if (spec.heading_style === "shaded_bar") {
      return (
        <div
          className="px-2 py-0.5 mb-1.5 border-b-[1.5px]"
          style={{
            backgroundColor: spec.heading_bg_hex || "#F1F5F9",
            borderLeft: `3px solid ${spec.accent_hex}`,
            borderBottomColor: spec.accent_hex,
          }}
        >
          <h2
            className={`text-[11.5px] font-bold tracking-wider uppercase ${fontClass}`}
            style={{ color: spec.primary_hex }}
          >
            {title}
          </h2>
        </div>
      );
    }

    if (spec.heading_style === "caps_accent") {
      return (
        <div
          className="px-1 py-0.5 mb-1.5 border-b"
          style={{
            backgroundColor: spec.heading_bg_hex || "#F8FAFC",
            borderBottomColor: spec.accent_hex,
          }}
        >
          <h2
            className={`text-[11.5px] font-bold tracking-widest uppercase ${fontClass}`}
            style={{ color: spec.primary_hex }}
          >
            {title}
          </h2>
        </div>
      );
    }

    return (
      <div
        className="pb-0.5 mb-1.5 border-b"
        style={{
          borderBottomColor: spec.heading_style === "clean_rule" ? spec.accent_hex : spec.primary_hex,
        }}
      >
        <h2
          className={`text-[11.5px] font-bold tracking-wider uppercase ${fontClass}`}
          style={{ color: spec.primary_hex }}
        >
          {title}
        </h2>
      </div>
    );
  };

  const defaultOrder = spec.default_section_order || [
    "summary",
    "skills",
    "projects",
    "professional_development",
    "education",
    "experience",
    "certifications",
  ];
  const rawOrder = section_order && section_order.length > 0 ? section_order : defaultOrder;
  const hiddenSet = new Set<string>(
    (themeConfig?.hidden_sections || manifest.theme_config?.hidden_sections || []) as string[]
  );
  const seen = new Set<string>();
  const orderedKeys: string[] = [];
  for (const k of [...rawOrder, ...defaultOrder]) {
    if (!seen.has(k) && !hiddenSet.has(k)) {
      seen.add(k);
      orderedKeys.push(k);
    }
  }

  return (
    <div className="flex flex-col h-full bg-surface-elevated/40 border border-surface-border rounded-xl overflow-hidden shadow-xs">
      {/* Toolbar */}
      <div className="h-11 px-4 bg-surface border-b border-surface-border flex items-center justify-between shrink-0 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <span className="text-xs font-semibold text-text-primary truncate">
            Live A4 Preview · {spec.name}
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-elevated text-text-muted border border-surface-border shrink-0">
            v{versionNumber} · {isApproved ? "Approved" : "Draft"}
          </span>
        </div>

        <div className="flex items-center gap-1 bg-surface-elevated border border-surface-border rounded-lg p-0.5 text-xs shrink-0">
          <button
            onClick={() => handleZoom(-0.1)}
            disabled={scale <= 0.55}
            className="p-1 rounded text-text-muted hover:text-text-primary disabled:opacity-40"
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="px-1.5 font-mono text-[11px] text-text-secondary min-w-[40px] text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => handleZoom(0.1)}
            disabled={scale >= 1.3}
            className="p-1 rounded text-text-muted hover:text-text-primary disabled:opacity-40"
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleFit}
            className="p-1 rounded text-text-muted hover:text-text-primary text-[10px] px-1.5 font-medium"
            title="Fit view"
          >
            Fit
          </button>
        </div>
      </div>

      {/* Scrollable A4 Viewport */}
      <div className="flex-1 overflow-auto p-4 sm:p-6 flex justify-center items-start bg-black/30">
        <div
          style={{
            transform: `scale(${scale})`,
            transformOrigin: "top center",
            width: "794px",
            minHeight: "1123px",
          }}
          className={`bg-white text-slate-900 shadow-2xl rounded-xs p-10 transition-transform duration-100 ease-out flex flex-col justify-between shrink-0 select-text relative ${fontClass}`}
        >
          {/* Optional Template Page Border matching PDF/DOCX */}
          {spec.show_page_border && (
            <div
              className="pointer-events-none absolute inset-[26px]"
              style={{ border: `1.5px solid ${spec.primary_hex}` }}
            />
          )}

          <div className="space-y-3.5 text-[11.5px] leading-normal relative z-10">
            {/* Header */}
            <div
              className={`pb-2.5 border-b ${isCentered ? "text-center" : "text-left"}`}
              style={{ borderBottomColor: spec.divider_hex }}
            >
              <h1
                className={`text-[22px] font-bold tracking-tight uppercase ${fontClass}`}
                style={{ color: spec.primary_hex }}
              >
                {personal_info?.display_name || personal_info?.full_name || "CANDIDATE NAME"}
              </h1>
              {headline && (
                <p
                  className="text-[12px] font-semibold tracking-wide mt-0.5"
                  style={{ color: spec.accent_hex }}
                >
                  {headline}
                </p>
              )}

              <div
                className={`flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] mt-1.5 font-medium ${
                  isCentered ? "justify-center" : "justify-start"
                }`}
                style={{ color: "#475569" }}
              >
                {personal_info?.phone && <span>{personal_info.phone}</span>}
                {personal_info?.email && (
                  <>
                    {personal_info?.phone && <span>|</span>}
                    <a
                      href={`mailto:${personal_info.email}`}
                      className="underline"
                      style={{ color: "#2563EB" }}
                    >
                      {personal_info.email}
                    </a>
                  </>
                )}
                {personal_info?.location && (
                  <>
                    <span>|</span>
                    <span>{personal_info.location}</span>
                  </>
                )}
              </div>

              {(links?.linkedin?.url || links?.github?.url || links?.portfolio?.url) && (
                <div
                  className={`flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] mt-1 font-medium ${
                    isCentered ? "justify-center" : "justify-start"
                  }`}
                >
                  {[
                    { item: links?.linkedin, dom: "linkedin.com/in", fallback: "LinkedIn" },
                    { item: links?.github, dom: "github.com", fallback: "GitHub" },
                    { item: links?.portfolio, dom: undefined, fallback: "Portfolio" },
                  ]
                    .filter((x) => Boolean(x.item?.url || x.item?.display))
                    .map((x, idx) => (
                      <React.Fragment key={idx}>
                        {idx > 0 && <span className="text-slate-400">|</span>}
                        <a
                          href={formatExternalUrl(x.item?.url || x.item?.display, x.dom)}
                          target="_blank"
                          rel="noreferrer"
                          className="underline"
                          style={{ color: "#2563EB" }}
                        >
                          {x.item?.display || x.fallback}
                        </a>
                      </React.Fragment>
                    ))}
                </div>
              )}
            </div>

            {/* Dynamically Ordered Sections */}
            {orderedKeys.map((secKey) => {
              if (secKey === "summary" && summary) {
                return (
                  <div key="summary">
                    <SectionHeading title="Professional Summary" />
                    <p className="text-[11px] leading-relaxed" style={{ color: "#1E293B" }}>
                      {summary}
                    </p>
                  </div>
                );
              }

              if (secKey === "skills" && ordered_skills && Object.keys(ordered_skills).length > 0) {
                return (
                  <div key="skills">
                    <SectionHeading title="Technical Skills" />
                    <div className="space-y-0.5 text-[10.5px]">
                      {Object.entries(ordered_skills).map(([cat, list]) =>
                        list && list.length > 0 ? (
                          <div key={cat} className="flex gap-1.5">
                            <span
                              className="font-bold shrink-0 capitalize"
                              style={{ color: spec.primary_hex }}
                            >
                              {cat.replace(/_/g, " ")}:
                            </span>
                            <span style={{ color: "#1E293B" }}>
                              {Array.isArray(list) ? list.join(", ") : list}
                            </span>
                          </div>
                        ) : null
                      )}
                    </div>
                  </div>
                );
              }

              if (secKey === "projects" && projects && projects.length > 0) {
                return (
                  <div key="projects">
                    <SectionHeading title="Projects" />
                    <div className="space-y-2">
                      {projects.map((proj, idx) => {
                        const validLinks = (proj.links || [])
                          .map((l) => {
                            const rawUrl = (l.url || "").trim();
                            if (!rawUrl) return null;
                            let label = (l.label || "").replace(/^\[|\]$/g, "").trim();
                            const low = label.toLowerCase();
                            if (["demo", "live", "live demo", "website", "app"].includes(low)) label = "Live Demo";
                            else if (["github", "code", "repo", "repository"].includes(low)) label = "GitHub";
                            else if (!label) label = "Link";
                            return { label, url: formatExternalUrl(rawUrl) };
                          })
                          .filter((x): x is { label: string; url: string } => Boolean(x && x.url));

                        return (
                          <div key={proj.id || idx} className="space-y-0.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-bold text-[11px]" style={{ color: spec.primary_hex }}>
                                {proj.title}
                              </span>
                              {validLinks.length > 0 && (
                                <div className="flex items-center gap-1.5 text-[10px] shrink-0">
                                  {validLinks.map((lnk, lIdx) => (
                                    <React.Fragment key={lIdx}>
                                      {lIdx > 0 && <span className="text-slate-400">|</span>}
                                      <a
                                        href={lnk.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="underline font-medium"
                                        style={{ color: "#2563EB" }}
                                      >
                                        {lnk.label}
                                      </a>
                                    </React.Fragment>
                                  ))}
                                </div>
                              )}
                            </div>
                            {proj.subtitle && (
                              <div className="text-[10.5px] font-medium" style={{ color: "#475569" }}>
                                {proj.subtitle.replace(/,/g, " · ")}
                              </div>
                            )}
                            {proj.bullets && proj.bullets.length > 0 && (
                              <ul className="list-disc list-outside ml-4 space-y-0.5 text-[10.8px]" style={{ color: "#1E293B" }}>
                                {proj.bullets.map((b, bIdx) => (
                                  <li key={bIdx} className="leading-snug">
                                    {b}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              if (
                secKey === "professional_development" &&
                professional_development &&
                professional_development.length > 0
              ) {
                return (
                  <div key="professional_development">
                    <SectionHeading title="Professional Development & Job Simulations" />
                    <div className="space-y-1.5">
                      {professional_development.map((pd, idx) => (
                        <div key={pd.id || idx}>
                          <div className="text-[11px]">
                            <span className="font-bold" style={{ color: spec.primary_hex }}>
                              {pd.title}
                            </span>
                            {pd.date && <span className="italic text-slate-600"> — {pd.date}</span>}
                          </div>
                          {pd.bullets && pd.bullets.length > 0 && (
                            <ul className="list-disc list-outside ml-4 text-[10.5px]" style={{ color: "#1E293B" }}>
                              {pd.bullets.map((b, bi) => (
                                <li key={bi}>{b}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }

              if (secKey === "education" && education && education.length > 0) {
                return (
                  <div key="education">
                    <SectionHeading title="Education" />
                    <div className="space-y-1">
                      {education.map((edu, idx) => (
                        <div key={idx} className="text-[11px]" style={{ color: "#1E293B" }}>
                          <span className="font-bold" style={{ color: spec.primary_hex }}>
                            {edu.degree}
                          </span>
                          {edu.institution && <span> | {edu.institution}</span>}
                          {edu.duration && <span className="text-slate-600"> ({edu.duration})</span>}
                          {edu.cgpa && <span className="font-semibold"> | CGPA: {edu.cgpa}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }

              if (
                secKey === "experience" &&
                ((leadership && leadership.length > 0) || (achievements && achievements.length > 0))
              ) {
                return (
                  <div key="experience">
                    <SectionHeading title="Leadership & Achievements" />
                    <ul className="list-disc list-outside ml-4 space-y-1 text-[10.8px]" style={{ color: "#1E293B" }}>
                      {leadership?.map((exp, idx) => (
                        <li key={`exp-${idx}`}>
                          <span className="font-bold" style={{ color: spec.primary_hex }}>
                            {exp.role} — {exp.organization}
                          </span>
                          {exp.duration && <span className="text-slate-600"> ({exp.duration})</span>}
                          {(exp.description || exp.bullets?.[0]) && (
                            <span>: {exp.description || exp.bullets.join(" ")}</span>
                          )}
                        </li>
                      ))}
                      {achievements?.map((ach, idx) => (
                        <li key={`ach-${idx}`}>
                          <span className="font-bold" style={{ color: spec.primary_hex }}>
                            {ach.title}:{" "}
                          </span>
                          <span>{ach.description}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              }

              if (secKey === "certifications" && certifications && certifications.length > 0) {
                return (
                  <div key="certifications">
                    <SectionHeading title="Certifications" />
                    <p className="text-[10.8px]" style={{ color: "#1E293B" }}>
                      {certifications.join(" · ")}
                    </p>
                  </div>
                );
              }

              return null;
            })}
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-[9px] text-slate-400 font-mono select-none">
            <span>A4 Standard · 210mm × 297mm</span>
            <span>{spec.name}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
