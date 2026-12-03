/**
 * TypeScript API interfaces matching FastAPI backend schemas.
 */

// ==============================================================================
// 1. Health & System Schemas
// ==============================================================================

export interface HealthResponse {
  status: string;
  app: string;
  version: string;
  environment: string;
  timestamp: string;
}

export interface ReadinessCheckItem {
  status: "ok" | "error" | "configured" | "active" | string;
  backend?: string;
  path?: string;
  version?: string;
  detail?: string;
}

export interface ReadinessResponse {
  status: "ready" | "degraded";
  timestamp: string;
  checks: {
    storage: ReadinessCheckItem;
    resume_engine: ReadinessCheckItem;
    database: ReadinessCheckItem;
    security_gate: {
      cloudflare_access_required: boolean;
      status: string;
    };
  };
}

export interface SystemInfoResponse {
  app_name: string;
  app_version: string;
  environment: string;
  python_version: string;
  platform: string;
  storage_backend: string;
}

export interface ProviderHealthItem {
  provider: string;
  configured: boolean;
  auth_status: string;
  connectivity: string;
  model_status: string;
  free_tier: boolean;
  priority_rank: number;
  is_enabled: boolean;
  details?: string;
}

export interface ProvidersStatusResponse {
  status: "success" | "error";
  primary_provider: string;
  fallback_sequence: string[];
  providers: ProviderHealthItem[];
  message?: string;
}

// ==============================================================================
// 2. Candidate Profiles & Child Resources Schemas
// ==============================================================================

export interface LinkItem {
  url: string;
  display: string;
}

export interface ProjectLink {
  label: string;
  url: string;
}

export interface EducationResponse {
  id: string;
  profile_id: string;
  degree: string;
  institution: string;
  duration?: string | null;
  start_year?: number | null;
  end_year?: number | null;
  cgpa?: string | null;
  score?: string | null;
  scale?: string | null;
  source: string;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface EducationCreate {
  degree: string;
  institution: string;
  duration?: string | null;
  start_year?: number | null;
  end_year?: number | null;
  cgpa?: string | null;
  score?: string | null;
  scale?: string | null;
  source?: string;
  display_order?: number;
}

export interface EducationUpdate {
  degree?: string;
  institution?: string;
  duration?: string | null;
  start_year?: number | null;
  end_year?: number | null;
  cgpa?: string | null;
  score?: string | null;
  scale?: string | null;
  source?: string;
  display_order?: number;
}

export interface ExperienceResponse {
  id: string;
  profile_id: string;
  role: string;
  organization: string;
  duration?: string | null;
  metrics?: string | null;
  description?: string | null;
  bullets: string[];
  source: string;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface ExperienceCreate {
  role: string;
  organization: string;
  duration?: string | null;
  metrics?: string | null;
  description?: string | null;
  bullets?: string[];
  source?: string;
  display_order?: number;
}

export interface ExperienceUpdate {
  role?: string;
  organization?: string;
  duration?: string | null;
  metrics?: string | null;
  description?: string | null;
  bullets?: string[];
  source?: string;
  display_order?: number;
}

export interface SkillResponse {
  id: string;
  profile_id: string;
  category: string;
  skill_name: string;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface SkillCreate {
  category: string;
  skill_name: string;
  display_order?: number;
}

export interface SkillUpdate {
  category?: string;
  skill_name?: string;
  display_order?: number;
}

export interface BulkSkillUpdate {
  skills_by_category: Record<string, string[]>;
}

export interface ProjectResponse {
  id: string;
  profile_id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  notice?: string | null;
  is_fixed_project: boolean;
  fixed_position?: number | null;
  display_order: number;
  categories: string[];
  skills: string[];
  links: ProjectLink[];
  bullets: string[];
  metrics: string[];
  evidence_source?: string | null;
  verification_status: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectCreate {
  slug: string;
  title: string;
  subtitle?: string | null;
  notice?: string | null;
  is_fixed_project?: boolean;
  fixed_position?: number | null;
  display_order?: number;
  categories?: string[];
  skills?: string[];
  links?: ProjectLink[];
  bullets?: string[];
  metrics?: string[];
  evidence_source?: string | null;
  verification_status?: string;
}

export interface ProjectUpdate {
  slug?: string;
  title?: string;
  subtitle?: string | null;
  notice?: string | null;
  is_fixed_project?: boolean;
  fixed_position?: number | null;
  display_order?: number;
  categories?: string[];
  skills?: string[];
  links?: ProjectLink[];
  bullets?: string[];
  metrics?: string[];
  evidence_source?: string | null;
  verification_status?: string;
}

export interface CertificationResponse {
  id: string;
  profile_id: string;
  name: string;
  issuer?: string | null;
  issue_date?: string | null;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface CertificationCreate {
  name: string;
  issuer?: string | null;
  issue_date?: string | null;
  display_order?: number;
}

export interface CertificationUpdate {
  name?: string;
  issuer?: string | null;
  issue_date?: string | null;
  display_order?: number;
}

export interface AchievementResponse {
  id: string;
  profile_id: string;
  title: string;
  description?: string | null;
  bullets: string[];
  source: string;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface AchievementCreate {
  title: string;
  description?: string | null;
  bullets?: string[];
  source?: string;
  display_order?: number;
}

export interface AchievementUpdate {
  title?: string;
  description?: string | null;
  bullets?: string[];
  source?: string;
  display_order?: number;
}

export interface ProfessionalDevelopmentResponse {
  id: string;
  profile_id: string;
  title: string;
  organization: string;
  date?: string | null;
  bullets: string[];
  source?: string | null;
  conflict_note?: string | null;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface ProfessionalDevelopmentCreate {
  title: string;
  organization: string;
  date?: string | null;
  bullets?: string[];
  source?: string | null;
  conflict_note?: string | null;
  display_order?: number;
}

export interface ProfessionalDevelopmentUpdate {
  title?: string;
  organization?: string;
  date?: string | null;
  bullets?: string[];
  source?: string | null;
  conflict_note?: string | null;
  display_order?: number;
}

export interface CandidateProfileSummary {
  id: string;
  slug: string;
  full_name: string;
  display_name: string;
  professional_headline?: string | null;
  location?: string | null;
  is_synthetic: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface CandidateProfileDetail extends CandidateProfileSummary {
  email?: string | null;
  phone?: string | null;
  open_to_relocate: boolean;
  immediate_joiner: boolean;
  professional_summary?: string | null;
  headlines: Record<string, any>;
  summaries: Record<string, any>;
  links: Record<string, any>;
  config_rules: Record<string, any>;
  educations: EducationResponse[];
  experiences: ExperienceResponse[];
  skills: SkillResponse[];
  projects: ProjectResponse[];
  certifications: CertificationResponse[];
  achievements: AchievementResponse[];
  professional_developments: ProfessionalDevelopmentResponse[];
}

export interface CandidateProfileCreate {
  slug: string;
  full_name: string;
  display_name?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  open_to_relocate?: boolean;
  immediate_joiner?: boolean;
  professional_headline?: string | null;
  professional_summary?: string | null;
  headlines?: Record<string, any>;
  summaries?: Record<string, any>;
  links?: Record<string, any>;
  config_rules?: Record<string, any>;
  is_synthetic?: boolean;
}

export interface CandidateProfileUpdate {
  full_name?: string;
  display_name?: string;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  open_to_relocate?: boolean;
  immediate_joiner?: boolean;
  professional_headline?: string | null;
  professional_summary?: string | null;
  headlines?: Record<string, any>;
  summaries?: Record<string, any>;
  links?: Record<string, any>;
  config_rules?: Record<string, any>;
  is_synthetic?: boolean;
}

export interface ProfilePaginationResponse {
  items: CandidateProfileSummary[];
  total: number;
  page: number;
  size: number;
  pages: number;
}

// ==============================================================================
// 3. Job Descriptions & Candidate Matching Schemas
// ==============================================================================

export interface JobDescriptionResponse {
  id: string;
  profile_id?: string | null;
  job_title?: string | null;
  company_name?: string | null;
  raw_text: string;
  source_url?: string | null;
  extracted_skills: string[];
  match_percentage?: number | null;
  created_at: string;
  updated_at: string;
}

export interface JobDescriptionCreate {
  profile_id?: string | null;
  job_title?: string | null;
  company_name?: string | null;
  raw_text: string;
  source_url?: string | null;
}

export interface JobDescriptionUpdate {
  job_title?: string | null;
  company_name?: string | null;
  raw_text?: string | null;
  source_url?: string | null;
}

export interface JobDescriptionPaginationResponse {
  items: JobDescriptionResponse[];
  total: number;
  page: number;
  size: number;
  pages: number;
}

export interface JobDescriptionAnalysisResponse {
  id: string;
  job_title?: string | null;
  company_name?: string | null;
  required_skills: string[];
  preferred_skills: string[];
  technical_stack: Record<string, string[]>;
  responsibilities: string[];
  experience_requirements?: string | null;
  education_requirements?: string | null;
  domain?: string | null;
  important_keywords: string[];
  match_percentage?: number | null;
  is_ai_extracted: boolean;
  confidence_note: string;
}

export interface ProjectMatchScore {
  project_id: string;
  title: string;
  subtitle: string;
  is_fixed: boolean;
  fixed_position?: number | null;
  overall_score: number;
  score_breakdown: {
    required_skills?: number;
    responsibilities?: number;
    tech_stack?: number;
    domain?: number;
    [key: string]: number | undefined;
  };
  ranking_explanation: string;
}

export interface CandidateMatchResponse {
  candidate_id: string;
  candidate_slug: string;
  job_description_id: string;
  overall_match_percentage: number;
  matched_skills: string[];
  missing_skills: string[];
  unsupported_skills: string[];
  recommended_projects: ProjectMatchScore[];
  project_selection_warnings?: string | null;
}

// ==============================================================================
// 4. Resume Generation, Versioning & ATS Evaluation Schemas
// ==============================================================================

export interface ResumeGenerateRequest {
  profile_id: string;
  job_description_id: string;
  selected_project_ids?: string[];
  selected_skills?: string[];
  provider_override?: string;
  resume_title?: string;
  template_id?: string;
  theme_config?: Record<string, any>;
}

export interface ResumeUpdateRequest {
  resume_title?: string;
  template_id?: string;
  theme_config?: Record<string, any>;
  editable_manifest?: ResumeContentManifest | Record<string, any>;
}

export interface ManifestLinkItem {
  url: string;
  display: string;
}

export interface ManifestLinksProfile {
  linkedin?: ManifestLinkItem;
  github?: ManifestLinkItem;
  portfolio?: ManifestLinkItem;
  [key: string]: ManifestLinkItem | undefined;
}

export interface ManifestPersonalInfo {
  full_name: string;
  display_name: string;
  phone: string;
  email: string;
  location: string;
  open_to_relocate?: boolean;
  immediate_joiner?: boolean;
}

export interface ManifestProject {
  id: string;
  title: string;
  subtitle: string;
  is_fixed?: boolean;
  bullets: string[];
  links?: Array<{ label: string; url: string }>;
}

export interface ManifestExperienceItem {
  id: string;
  role: string;
  organization: string;
  duration?: string | null;
  metrics?: string | null;
  description?: string;
  bullets: string[];
  source?: string;
}

export interface ManifestEducationItem {
  degree: string;
  institution: string;
  duration: string;
  start_year?: number;
  end_year?: number;
  cgpa?: string;
  score?: string;
  scale?: string;
  source?: string;
}

export interface ManifestAchievementItem {
  id: string;
  title: string;
  description?: string;
  bullets: string[];
  source?: string;
}

export interface ManifestProfessionalDevelopmentItem {
  id: string;
  title: string;
  organization: string;
  date: string;
  bullets: string[];
  source?: string;
  conflict_note?: string | null;
}

export interface ResumeContentManifest {
  target_company: string;
  target_role: string;
  model_used: string;
  personal_info: ManifestPersonalInfo;
  links: ManifestLinksProfile;
  headline: string;
  summary: string;
  ordered_skills: Record<string, string[]>;
  projects: ManifestProject[];
  leadership: ManifestExperienceItem[];
  professional_development?: ManifestProfessionalDevelopmentItem[];
  education: ManifestEducationItem[];
  achievements?: ManifestAchievementItem[];
  research_publications?: Array<{ title: string; venue: string; year: number; doi?: string; doi_url?: string }>;
  certifications?: string[];
  tailoring_notes?: string[];
  template_id?: string;
  theme_config?: Record<string, any>;
  section_order?: string[] | null;
  created_at?: string | null;
}

export interface ResumeResponse {
  id: string;
  profile_id: string;
  job_description_id?: string | null;
  resume_title: string;
  status: "draft" | "approved";
  template_id?: string;
  theme_config?: Record<string, any>;
  current_version: number;
  editable_manifest: ResumeContentManifest;
  created_at: string;
  updated_at: string;
}

export interface ResumePaginationResponse {
  items: ResumeResponse[];
  total: number;
  page: number;
  size: number;
  pages: number;
}

export interface ResumeApprovalResponse {
  id: string;
  status: "approved";
  approved_version: number;
  message: string;
}

export interface ResumeVersionResponse {
  id: string;
  resume_id: string;
  version_number: number;
  manifest_snapshot: Record<string, any>;
  pdf_storage_key?: string | null;
  docx_storage_key?: string | null;
  preview_storage_key?: string | null;
  ats_score?: number | null;
  ats_analysis: Record<string, any>;
  created_at: string;
}

export interface ATSEvaluationResponse {
  id: string;
  resume_id: string;
  overall_score: number;
  format_score?: number | null;
  relevance_score?: number | null;
  quality_score?: number | null;
  score_breakdown: Record<string, any>;
  matched_keywords: string[];
  missing_keywords: string[];
  critical_issues: string[];
  warnings: string[];
  suggestions: string[];
  disclaimer: string;
  created_at: string;
}

// ==============================================================================
// 5. Curated Resume Templates & Contextual AI Assist
// ==============================================================================

export interface ResumeTemplateSpec {
  id: string;
  name: string;
  category: string;
  description: string;
  ats_compatibility_note: string;
  is_ats_recommended: boolean;
  primary_hex: string;
  accent_hex: string;
  heading_bg_hex?: string | null;
  divider_hex: string;
  font_family: "serif" | "sans";
  heading_style: "shaded_bar" | "underline" | "clean_rule" | "caps_accent";
  header_alignment: "center" | "left";
  show_page_border: boolean;
  default_section_order: string[];
}

export interface AIAssistRequest {
  action: "improve_summary" | "rewrite_bullet" | "suggest_action_verbs" | "tailor_to_jd";
  current_text: string;
  context_role?: string;
  context_skills?: string[];
  jd_keywords?: string[];
}

export interface AIAssistResponse {
  original_text: string;
  suggestion: string;
  alternatives: string[];
  factual_warning: string;
  analysis_mode: string;
}

// ==============================================================================
// 6. GitHub Discovery & Synchronization Schemas
// ==============================================================================

export interface GitHubConnectionResponse {
  id: string;
  user_id: string;
  github_user_id: string;
  github_username: string;
  avatar_url?: string | null;
  token_scope?: string | null;
  allow_private_repos: boolean;
  allow_ai_private_analysis: boolean;
  connection_status: "connected" | "expired" | "revoked" | "disconnected";
  last_sync_at?: string | null;
  last_sync_status?: string | null;
  last_sync_error?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GitHubStatusResponse {
  connected: boolean;
  oauth_configured: boolean;
  connection?: GitHubConnectionResponse | null;
  counts: {
    total?: number;
    newly_discovered?: number;
    recommended?: number;
    imported?: number;
    needs_update?: number;
  };
}

export interface GitHubSyncResponse {
  status: string;
  newly_discovered: number;
  updated_repos: number;
  unchanged_repos: number;
  removed_upstream: number;
  total_repositories: number;
  rate_limit_remaining?: number | null;
  rate_limit_reset_at?: string | null;
  message: string;
}

export interface GitHubRepositoryResponse {
  id: string;
  github_repo_id: string;
  full_name: string;
  name: string;
  description?: string | null;
  html_url: string;
  homepage_url?: string | null;
  is_private: boolean;
  is_fork: boolean;
  is_archived: boolean;
  is_deleted_upstream: boolean;
  primary_language?: string | null;
  languages: Record<string, number>;
  topics: string[];
  stars_count: number;
  forks_count: number;
  size_kb: number;
  repo_created_at?: string | null;
  repo_updated_at?: string | null;
  repo_pushed_at?: string | null;
  last_commit_sha?: string | null;
  last_commit_at?: string | null;
  recent_commit_count: number;
  readme_excerpt?: string | null;
  relevance_score: number;
  score_breakdown: {
    target_role_relevance?: number;
    originality_ownership?: number;
    project_completeness?: number;
    tech_stack_depth?: number;
    recent_development?: number;
    documentation_quality?: number;
    flags?: string[];
    reasons?: string[];
    detected_skills?: string[];
    duplicate_match?: string | null;
  };
  ai_summary: {
    suggested_title?: string;
    suggested_subtitle?: string;
    suggested_bullets?: string[];
    verified_skills?: string[];
    links?: Array<{ label: string; url: string }>;
    needs_user_confirmation?: string[];
    analysis_mode?: string;
  };
  discovery_category: "newly_discovered" | "recently_changed" | "recommended" | "discovered" | "low_signal";
  import_status: "pending" | "imported" | "ignored" | "needs_update" | "removed";
  imported_project_id?: string | null;
  manual_override: boolean;
  last_synced_at?: string | null;
}

// ==============================================================================
// 7. Existing Resume Import Schemas
// ==============================================================================

export interface ResumeImportResponse {
  id: string;
  user_id: string;
  target_profile_id?: string | null;
  source_filename: string;
  file_type: string;
  file_size_bytes: number;
  status: "pending_review" | "confirmed" | "discarded" | "failed";
  extracted_data: Record<string, any>;
  conflicts: Array<{
    id: string;
    section: string;
    field: string;
    label: string;
    existing_value: string;
    imported_value: string;
    recommended_action: "keep_existing" | "use_imported" | "keep_both";
  }>;
  extraction_warnings: string[];
  injection_flags: string[];
  confirmed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResumeImportConfirmRequest {
  mode: "merge" | "replace" | "create_new";
  target_profile_id?: string | null;
  new_profile_name?: string | null;
  reviewed_data: Record<string, any>;
  conflict_resolutions: Record<string, "keep_existing" | "use_imported" | "keep_both">;
  selected_sections: string[];
}

// ==============================================================================
// 8. AI Cover Letter Generator Schemas
// ==============================================================================

export interface CoverLetterHeader {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  portfolio: string;
}

export interface CoverLetterSections {
  header: CoverLetterHeader;
  date_str: string;
  recipient_name: string;
  company_name: string;
  subject: string;
  salutation: string;
  opening: string;
  body_paragraphs: string[];
  value_proposition: string;
  closing: string;
  sign_off: string;
  signature_name: string;
  tone: "fresher" | "experienced";
}

export interface CoverLetterMatchedHighlights {
  matched_skills: string[];
  highlighted_projects: string[];
  missing_skills: string[];
  experience_level: string;
}

export type CoverLetterSectionKey =
  | "opening"
  | "body_0"
  | "body_1"
  | "body_2"
  | "value_proposition"
  | "closing";

export interface CoverLetterGenerateRequest {
  resume_id: string;
  raw_jd_text: string;
  company_name?: string;
  job_title?: string;
  recipient_name?: string;
  ai_provider?: string;
}

export interface CoverLetterRegenerateRequest {
  company_name?: string;
  job_title?: string;
  recipient_name?: string;
  raw_jd_text?: string;
  ai_provider?: string;
  confirm_overwrite_edits?: boolean;
}

export interface CoverLetterUpdateRequest {
  job_title?: string;
  company_name?: string;
  recipient_name?: string;
  edited_content?: string;
  structured_sections?: CoverLetterSections;
}

export interface CoverLetterParagraphAssistRequest {
  section_key: CoverLetterSectionKey;
  current_text: string;
  instruction?: string;
  ai_provider?: string;
}

export interface CoverLetterParagraphAssistResponse {
  section_key: CoverLetterSectionKey;
  improved_text: string;
  model_used: string;
  warnings: string[];
}

export interface CoverLetterResponse {
  id: string;
  user_id: string;
  resume_id: string;
  profile_id?: string | null;
  resume_title?: string | null;
  job_title: string;
  company_name: string;
  recipient_name: string;
  raw_jd_text: string;
  generated_content: string;
  edited_content?: string | null;
  effective_content: string;
  structured_sections: CoverLetterSections;
  matched_highlights: CoverLetterMatchedHighlights;
  model_used: string;
  generation_count: number;
  has_user_edits: boolean;
  warnings: string[];
  created_at: string;
  updated_at: string;
}

export interface CoverLetterPaginationResponse {
  items: CoverLetterResponse[];
  total: number;
  page: number;
  size: number;
  pages: number;
}
