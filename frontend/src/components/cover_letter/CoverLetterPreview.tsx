import React from "react";
import type { CoverLetterSections } from "@/types/api";

interface CoverLetterPreviewProps {
  sections: CoverLetterSections;
  editedFullText?: string | null;
  editorMode: "sections" | "full_text";
}

/**
 * Live A4 Paper Preview mirroring ReportLab CoverLetterPDFRenderer typography & structure.
 */
export const CoverLetterPreview: React.FC<CoverLetterPreviewProps> = ({
  sections,
  editedFullText,
  editorMode,
}) => {
  const header = sections.header || {
    full_name: "",
    email: "",
    phone: "",
    location: "",
    linkedin: "",
    github: "",
    portfolio: "",
  };

  const contactItems = [header.email, header.phone, header.location].filter(Boolean);
  const linkItems = [header.linkedin, header.github, header.portfolio].filter(Boolean);

  const paragraphs = [
    sections.opening,
    ...(sections.body_paragraphs || []),
    sections.value_proposition,
    sections.closing,
  ].filter((p) => Boolean(p && p.trim()));

  // If user is actively editing in full_text mode, reflect raw paragraphs accurately in preview
  const rawEditedBlocks =
    editorMode === "full_text" && editedFullText
      ? editedFullText
          .split(/\n\s*\n/)
          .map((b) => b.trim())
          .filter(Boolean)
      : null;

  return (
    <div className="bg-white text-slate-900 rounded-xl shadow-elevated border border-slate-200/80 overflow-hidden mx-auto w-full max-w-[680px]">
      {/* A4 Page Ratio Container */}
      <div
        className="px-8 sm:px-12 py-10 sm:py-12 font-serif text-[13.5px] leading-[1.62] text-[#1E293B]"
        style={{ minHeight: "760px" }}
      >
        {rawEditedBlocks ? (
          <div className="space-y-4 whitespace-pre-wrap">
            {rawEditedBlocks.map((blk, i) => (
              <p
                key={i}
                className={
                  i === 0
                    ? "text-lg font-bold text-[#174A45] pb-2 border-b border-[#C47A42]/60"
                    : blk.toLowerCase().startsWith("subject:")
                      ? "font-semibold text-[#174A45]"
                      : ""
                }
              >
                {blk}
              </p>
            ))}
          </div>
        ) : (
          <>
            {/* Candidate Header */}
            <div className="pb-3 mb-5 border-b-[1.5px] border-[#C47A42]">
              <h2 className="text-[20px] font-bold tracking-tight text-[#174A45] leading-snug">
                {header.full_name || sections.signature_name || "Candidate"}
              </h2>
              {contactItems.length > 0 && (
                <p className="text-[11.5px] text-[#475569] mt-1 font-sans">
                  {contactItems.join("  |  ")}
                </p>
              )}
              {linkItems.length > 0 && (
                <p className="text-[11.5px] text-[#1D4ED8] mt-0.5 font-sans break-all">
                  {linkItems.join("  |  ")}
                </p>
              )}
            </div>

            {/* Date & Recipient Block */}
            <div className="space-y-1 mb-4 text-[13px]">
              {sections.date_str && <p className="text-[#334155] mb-3">{sections.date_str}</p>}
              <p className="font-medium text-[#1E293B]">{sections.recipient_name || "Hiring Manager"}</p>
              {sections.company_name && sections.company_name !== "Hiring Team" && (
                <p className="text-[#334155]">{sections.company_name}</p>
              )}
            </div>

            {/* Subject */}
            {sections.subject && (
              <p className="font-bold text-[#174A45] mb-4 text-[13.5px]">
                Subject: {sections.subject}
              </p>
            )}

            {/* Salutation */}
            <p className="mb-3.5">{sections.salutation || "Dear Hiring Manager,"}</p>

            {/* Letter Paragraphs */}
            <div className="space-y-3.5">
              {paragraphs.map((para, idx) => (
                <p key={idx} className="text-left">
                  {para}
                </p>
              ))}
            </div>

            {/* Signature */}
            <div className="mt-6 space-y-1">
              <p>{sections.sign_off || "Sincerely,"}</p>
              <p className="font-bold text-[#174A45]">
                {sections.signature_name || header.full_name || "Candidate"}
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
