import { supabase } from "@/lib/supabase";
import type {
  HealthResponse,
  ReadinessResponse,
  SystemInfoResponse,
  ProvidersStatusResponse,
  CandidateProfileSummary,
  CandidateProfileDetail,
  CandidateProfileCreate,
  CandidateProfileUpdate,
  ProfilePaginationResponse,
  EducationResponse,
  EducationCreate,
  EducationUpdate,
  ExperienceResponse,
  ExperienceCreate,
  ExperienceUpdate,
  SkillResponse,
  SkillCreate,
  SkillUpdate,
  BulkSkillUpdate,
  ProjectResponse,
  ProjectCreate,
  ProjectUpdate,
  CertificationResponse,
  CertificationCreate,
  CertificationUpdate,
  AchievementResponse,
  AchievementCreate,
  AchievementUpdate,
  ProfessionalDevelopmentResponse,
  ProfessionalDevelopmentCreate,
  ProfessionalDevelopmentUpdate,
  JobDescriptionResponse,
  JobDescriptionCreate,
  JobDescriptionUpdate,
  JobDescriptionPaginationResponse,
  JobDescriptionAnalysisResponse,
  CandidateMatchResponse,
  ResumeGenerateRequest,
  ResumeUpdateRequest,
  ResumeResponse,
  ResumePaginationResponse,
  ResumeApprovalResponse,
  ResumeVersionResponse,
  ATSEvaluationResponse,
  ResumeTemplateSpec,
  AIAssistRequest,
  AIAssistResponse,
  GitHubStatusResponse,
  GitHubConnectionResponse,
  GitHubSyncResponse,
  GitHubRepositoryResponse,
  ResumeImportResponse,
  ResumeImportConfirmRequest,
  CoverLetterResponse,
  CoverLetterPaginationResponse,
  CoverLetterGenerateRequest,
  CoverLetterRegenerateRequest,
  CoverLetterUpdateRequest,
  CoverLetterParagraphAssistRequest,
  CoverLetterParagraphAssistResponse,
} from "@/types/api";

const BACKEND_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
const API_BASE = `${BACKEND_BASE}/api/v1`;

export class ApiError extends Error {
  status: number;
  data: any;

  constructor(status: number, message: string, data?: any) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const headers = new Headers(options.headers || {});

  if (options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  // Attach Supabase access token if session exists
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  } catch (err) {
    // Session retrieval error - proceed without token (e.g. public endpoints or local dev bypass)
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errMessage = `HTTP ${res.status}: ${res.statusText}`;
    let errData: any = null;
    try {
      errData = await res.json();
      if (errData && errData.detail) {
        errMessage = typeof errData.detail === "string" ? errData.detail : JSON.stringify(errData.detail);
      }
    } catch {
      // not json
    }
    throw new ApiError(res.status, errMessage, errData);
  }

  if (res.status === 204) {
    return {} as T;
  }

  return res.json() as Promise<T>;
}

async function downloadBlob(path: string): Promise<{ blob: Blob; filename?: string }> {
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const headers = new Headers();

  // Attach Supabase access token if session exists
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  } catch (err) {
    // Session retrieval error
  }

  const res = await fetch(url, { headers });

  if (!res.ok) {
    let errMessage = `HTTP ${res.status}: ${res.statusText}`;
    let errData: any = null;
    try {
      errData = await res.json();
      if (errData && errData.detail) {
        errMessage = typeof errData.detail === "string" ? errData.detail : JSON.stringify(errData.detail);
      }
    } catch {
      // not json
    }
    throw new ApiError(res.status, errMessage, errData);
  }

  let filename: string | undefined;
  const disposition = res.headers.get("Content-Disposition");
  if (disposition) {
    const filenameMatch = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^;"']+)["']?/i);
    if (filenameMatch && filenameMatch[1]) {
      filename = decodeURIComponent(filenameMatch[1].trim());
    }
  }

  const blob = await res.blob();
  return { blob, filename };
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const objectUrl = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(objectUrl);
}

// ==============================================================================
// 1. System & Health API
// ==============================================================================

export const systemApi = {
  getHealth: () => request<HealthResponse>("/health"),
  getReadiness: () => request<ReadinessResponse>("/health/ready"),
  getSystemInfo: () => request<SystemInfoResponse>("/system/info"),
  getProvidersStatus: () => request<ProvidersStatusResponse>("/system/providers"),
};

// ==============================================================================
// 2. Candidate Profiles API
// ==============================================================================

export const profilesApi = {
  list: (page = 1, size = 20, includeArchived = false) =>
    request<ProfilePaginationResponse>(
      `/profiles?page=${page}&size=${size}&include_archived=${includeArchived}`
    ),

  get: (profileIdOrSlug: string) =>
    request<CandidateProfileDetail>(`/profiles/${profileIdOrSlug}`),

  create: (data: CandidateProfileCreate) =>
    request<CandidateProfileDetail>("/profiles", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  patch: (profileIdOrSlug: string, data: CandidateProfileUpdate) =>
    request<CandidateProfileDetail>(`/profiles/${profileIdOrSlug}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  archive: (profileIdOrSlug: string) =>
    request<{ status: string; profile_id: string; slug: string; message: string }>(
      `/profiles/${profileIdOrSlug}`,
      { method: "DELETE" }
    ),

  restore: (profileIdOrSlug: string) =>
    request<{ status: string; profile_id: string; slug: string; message: string }>(
      `/profiles/${profileIdOrSlug}/restore`,
      { method: "POST" }
    ),

  clone: (profileIdOrSlug: string, data?: { new_slug?: string; new_name?: string }) =>
    request<CandidateProfileDetail>(`/profiles/${profileIdOrSlug}/clone`, {
      method: "POST",
      body: JSON.stringify(data || {}),
    }),

  // Child: Education
  listEducation: (profileId: string) =>
    request<EducationResponse[]>(`/profiles/${profileId}/education`),
  createEducation: (profileId: string, data: EducationCreate) =>
    request<EducationResponse>(`/profiles/${profileId}/education`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateEducation: (profileId: string, educationId: string, data: EducationUpdate) =>
    request<EducationResponse>(`/profiles/${profileId}/education/${educationId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteEducation: (profileId: string, educationId: string) =>
    request<void>(`/profiles/${profileId}/education/${educationId}`, {
      method: "DELETE",
    }),

  // Child: Experience
  listExperience: (profileId: string) =>
    request<ExperienceResponse[]>(`/profiles/${profileId}/experience`),
  createExperience: (profileId: string, data: ExperienceCreate) =>
    request<ExperienceResponse>(`/profiles/${profileId}/experience`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateExperience: (profileId: string, experienceId: string, data: ExperienceUpdate) =>
    request<ExperienceResponse>(`/profiles/${profileId}/experience/${experienceId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteExperience: (profileId: string, experienceId: string) =>
    request<void>(`/profiles/${profileId}/experience/${experienceId}`, {
      method: "DELETE",
    }),

  // Child: Skills
  listSkills: (profileId: string) =>
    request<SkillResponse[]>(`/profiles/${profileId}/skills`),
  createSkill: (profileId: string, data: SkillCreate) =>
    request<SkillResponse>(`/profiles/${profileId}/skills`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateSkill: (profileId: string, skillId: string, data: SkillUpdate) =>
    request<SkillResponse>(`/profiles/${profileId}/skills/${skillId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteSkill: (profileId: string, skillId: string) =>
    request<void>(`/profiles/${profileId}/skills/${skillId}`, {
      method: "DELETE",
    }),
  bulkUpdateSkills: (profileId: string, data: BulkSkillUpdate) =>
    request<SkillResponse[]>(`/profiles/${profileId}/skills/bulk`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  // Child: Projects
  listProjects: (profileId: string) =>
    request<ProjectResponse[]>(`/profiles/${profileId}/projects`),
  getProject: (profileId: string, projectIdentifier: string) =>
    request<ProjectResponse>(`/profiles/${profileId}/projects/${projectIdentifier}`),
  createProject: (profileId: string, data: ProjectCreate) =>
    request<ProjectResponse>(`/profiles/${profileId}/projects`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateProject: (profileId: string, projectIdentifier: string, data: ProjectUpdate) =>
    request<ProjectResponse>(`/profiles/${profileId}/projects/${projectIdentifier}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteProject: (profileId: string, projectIdentifier: string) =>
    request<void>(`/profiles/${profileId}/projects/${projectIdentifier}`, {
      method: "DELETE",
    }),

  // Child: Certifications
  listCertifications: (profileId: string) =>
    request<CertificationResponse[]>(`/profiles/${profileId}/certifications`),
  createCertification: (profileId: string, data: CertificationCreate) =>
    request<CertificationResponse>(`/profiles/${profileId}/certifications`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateCertification: (profileId: string, certId: string, data: CertificationUpdate) =>
    request<CertificationResponse>(`/profiles/${profileId}/certifications/${certId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteCertification: (profileId: string, certId: string) =>
    request<void>(`/profiles/${profileId}/certifications/${certId}`, {
      method: "DELETE",
    }),

  // Child: Achievements
  listAchievements: (profileId: string) =>
    request<AchievementResponse[]>(`/profiles/${profileId}/achievements`),
  createAchievement: (profileId: string, data: AchievementCreate) =>
    request<AchievementResponse>(`/profiles/${profileId}/achievements`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateAchievement: (profileId: string, achId: string, data: AchievementUpdate) =>
    request<AchievementResponse>(`/profiles/${profileId}/achievements/${achId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteAchievement: (profileId: string, achId: string) =>
    request<void>(`/profiles/${profileId}/achievements/${achId}`, {
      method: "DELETE",
    }),

  // Child: Professional Development
  listProfessionalDevelopment: (profileId: string) =>
    request<ProfessionalDevelopmentResponse[]>(`/profiles/${profileId}/professional-development`),
  createProfessionalDevelopment: (profileId: string, data: ProfessionalDevelopmentCreate) =>
    request<ProfessionalDevelopmentResponse>(`/profiles/${profileId}/professional-development`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateProfessionalDevelopment: (profileId: string, pdId: string, data: ProfessionalDevelopmentUpdate) =>
    request<ProfessionalDevelopmentResponse>(`/profiles/${profileId}/professional-development/${pdId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteProfessionalDevelopment: (profileId: string, pdId: string) =>
    request<void>(`/profiles/${profileId}/professional-development/${pdId}`, {
      method: "DELETE",
    }),
};

// ==============================================================================
// 3. Job Descriptions API
// ==============================================================================

export const jobDescriptionsApi = {
  list: (profileId?: string, page = 1, size = 20) => {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    if (profileId) params.set("profile_id", profileId);
    return request<JobDescriptionPaginationResponse>(`/job-descriptions?${params.toString()}`);
  },

  get: (jdId: string) =>
    request<JobDescriptionResponse>(`/job-descriptions/${jdId}`),

  create: (data: JobDescriptionCreate) =>
    request<JobDescriptionResponse>("/job-descriptions", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  patch: (jdId: string, data: JobDescriptionUpdate) =>
    request<JobDescriptionResponse>(`/job-descriptions/${jdId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  delete: (jdId: string) =>
    request<void>(`/job-descriptions/${jdId}`, {
      method: "DELETE",
    }),

  analyze: (jdId: string, profileId?: string) => {
    const params = profileId ? `?profile_id=${encodeURIComponent(profileId)}` : "";
    return request<JobDescriptionAnalysisResponse>(`/job-descriptions/${jdId}/analyze${params}`, {
      method: "POST",
    });
  },

  getAnalysis: (jdId: string) =>
    request<JobDescriptionAnalysisResponse>(`/job-descriptions/${jdId}/analysis`),

  matchCandidate: (jdId: string, profileId: string) =>
    request<CandidateMatchResponse>(`/job-descriptions/${jdId}/match?profile_id=${encodeURIComponent(profileId)}`),
};

// ==============================================================================
// 4. Resumes & ATS API
// ==============================================================================

export const resumesApi = {
  list: (profileId?: string, status?: string, page = 1, size = 20) => {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    if (profileId) params.set("profile_id", profileId);
    if (status) params.set("status", status);
    return request<ResumePaginationResponse>(`/resumes?${params.toString()}`);
  },

  get: (resumeId: string) =>
    request<ResumeResponse>(`/resumes/${resumeId}`),

  generate: (data: ResumeGenerateRequest) =>
    request<ResumeResponse>("/resumes/generate", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  patch: (resumeId: string, data: ResumeUpdateRequest) =>
    request<ResumeResponse>(`/resumes/${resumeId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  approve: (resumeId: string) =>
    request<ResumeApprovalResponse>(`/resumes/${resumeId}/approve`, {
      method: "POST",
    }),

  listVersions: (resumeId: string) =>
    request<ResumeVersionResponse[]>(`/resumes/${resumeId}/versions`),

  getVersion: (resumeId: string, versionNumber: number) =>
    request<ResumeVersionResponse>(`/resumes/${resumeId}/versions/${versionNumber}`),

  evaluate: (resumeId: string) =>
    request<ATSEvaluationResponse>(`/resumes/${resumeId}/evaluate`, {
      method: "POST",
    }),

  listEvaluations: (resumeId: string) =>
    request<ATSEvaluationResponse[]>(`/resumes/${resumeId}/evaluations`),

  listTemplates: () =>
    request<{ templates: ResumeTemplateSpec[] }>("/resumes/templates"),

  duplicate: (resumeId: string) =>
    request<ResumeResponse>(`/resumes/${resumeId}/duplicate`, {
      method: "POST",
    }),

  delete: (resumeId: string) =>
    request<void>(`/resumes/${resumeId}`, {
      method: "DELETE",
    }),

  aiAssist: (resumeId: string, data: AIAssistRequest) =>
    request<AIAssistResponse>(`/resumes/${resumeId}/ai-assist`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getExportPdfUrl: (resumeId: string) => `${API_BASE}/resumes/${resumeId}/export/pdf`,
  getExportDocxUrl: (resumeId: string) => `${API_BASE}/resumes/${resumeId}/export/docx`,

  downloadPdf: async (resumeId: string, fallbackFilename?: string) => {
    const { blob, filename } = await downloadBlob(`/resumes/${resumeId}/export/pdf`);
    triggerBlobDownload(blob, filename || fallbackFilename || `resume-${resumeId}.pdf`);
  },

  downloadDocx: async (resumeId: string, fallbackFilename?: string) => {
    const { blob, filename } = await downloadBlob(`/resumes/${resumeId}/export/docx`);
    triggerBlobDownload(blob, filename || fallbackFilename || `resume-${resumeId}.docx`);
  },
};

// ==============================================================================
// 5. GitHub Intelligence & Sync API
// ==============================================================================

export const githubApi = {
  getStatus: () => request<GitHubStatusResponse>("/github/status"),

  startOAuth: (allowPrivate = false) =>
    request<{ authorize_url?: string | null; oauth_configured: boolean; message: string }>(
      `/github/oauth/start?allow_private=${allowPrivate}`
    ),

  connectWithToken: (data: {
    access_token: string;
    allow_private_repos: boolean;
    allow_ai_private_analysis: boolean;
  }) =>
    request<GitHubConnectionResponse>("/github/connect/token", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateSettings: (data: { allow_private_repos?: boolean; allow_ai_private_analysis?: boolean }) =>
    request<GitHubConnectionResponse>("/github/settings", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  disconnect: () =>
    request<void>("/github/connection", { method: "DELETE" }),

  sync: (data: { target_role?: string; target_jd_id?: string; profile_id?: string; force_full?: boolean }) =>
    request<GitHubSyncResponse>("/github/sync", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  listRepositories: (params?: { category?: string; import_status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== "all") qs.set("category", params.category);
    if (params?.import_status && params.import_status !== "all") qs.set("import_status", params.import_status);
    if (params?.search) qs.set("search", params.search);
    const tail = qs.toString() ? `?${qs.toString()}` : "";
    return request<GitHubRepositoryResponse[]>(`/github/repositories${tail}`);
  },

  reviewRepository: (repoId: string, data: { manual_override?: boolean; target_role?: string }) =>
    request<GitHubRepositoryResponse>(`/github/repositories/${repoId}/review`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  importRepository: (
    repoId: string,
    data: {
      profile_id: string;
      title?: string;
      subtitle?: string;
      skills?: string[];
      bullets?: string[];
      links?: Array<{ label: string; url: string }>;
      overwrite_existing_project?: boolean;
    }
  ) =>
    request<ProjectResponse>(`/github/repositories/${repoId}/import`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  ignoreRepository: (repoId: string) =>
    request<GitHubRepositoryResponse>(`/github/repositories/${repoId}/ignore`, { method: "POST" }),

  unlinkRepository: (repoId: string) =>
    request<GitHubRepositoryResponse>(`/github/repositories/${repoId}/unlink`, { method: "POST" }),
};

// ==============================================================================
// 6. Existing Resume Import API
// ==============================================================================

export const importsApi = {
  uploadResume: (file: File, targetProfileId?: string) => {
    const fd = new FormData();
    fd.append("file", file);
    if (targetProfileId) fd.append("target_profile_id", targetProfileId);
    return request<ResumeImportResponse>("/imports/resume", {
      method: "POST",
      body: fd,
    });
  },

  listImports: () => request<ResumeImportResponse[]>("/imports"),

  getImport: (importId: string) => request<ResumeImportResponse>(`/imports/${importId}`),

  confirmImport: (importId: string, data: ResumeImportConfirmRequest) =>
    request<CandidateProfileDetail>(`/imports/${importId}/confirm`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  discardImport: (importId: string) =>
    request<void>(`/imports/${importId}`, { method: "DELETE" }),
};

// ==============================================================================
// 7. AI Cover Letter API
// ==============================================================================

export const coverLettersApi = {
  list: (page = 1, size = 30, resumeId?: string) => {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    if (resumeId) params.set("resume_id", resumeId);
    return request<CoverLetterPaginationResponse>(`/cover-letters?${params.toString()}`);
  },

  get: (coverLetterId: string) =>
    request<CoverLetterResponse>(`/cover-letters/${coverLetterId}`),

  generate: (data: CoverLetterGenerateRequest) =>
    request<CoverLetterResponse>("/cover-letters/generate", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  regenerate: (coverLetterId: string, data: CoverLetterRegenerateRequest) =>
    request<CoverLetterResponse>(`/cover-letters/${coverLetterId}/regenerate`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  improveParagraph: (coverLetterId: string, data: CoverLetterParagraphAssistRequest) =>
    request<CoverLetterParagraphAssistResponse>(`/cover-letters/${coverLetterId}/improve-paragraph`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  patch: (coverLetterId: string, data: CoverLetterUpdateRequest) =>
    request<CoverLetterResponse>(`/cover-letters/${coverLetterId}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  delete: (coverLetterId: string) =>
    request<void>(`/cover-letters/${coverLetterId}`, {
      method: "DELETE",
    }),

  downloadPdf: async (coverLetterId: string, fallbackFilename?: string) => {
    const { blob, filename } = await downloadBlob(`/cover-letters/${coverLetterId}/export/pdf`);
    triggerBlobDownload(blob, filename || fallbackFilename || `cover-letter-${coverLetterId}.pdf`);
  },
};

// For backward compatibility
export const apiService = systemApi;
