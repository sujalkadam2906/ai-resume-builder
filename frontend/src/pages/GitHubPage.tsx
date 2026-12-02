import React, { useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  GitBranch,
  RefreshCw,
  Shield,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Sparkles,
  Search,
  Star,
  Clock,
  FolderGit2,
  EyeOff,
  Check,
  Plus,
  Trash2,
  KeyRound,
  Unlink,
  ArrowUpRight,
} from "lucide-react";
import { githubApi, profilesApi, jobDescriptionsApi } from "@/services/api";
import { useActiveProfile } from "@/context/ActiveProfileContext";
import { useToast } from "@/components/ui/ToastContext";
import { Modal, ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Badge, Button, Card, EmptyState } from "@/components/ui/Primitives";
import type { GitHubRepositoryResponse } from "@/types/api";

export const GitHubPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeProfileSlug } = useActiveProfile();
  const toast = useToast();

  // Filters & controls
  const [categoryTab, setCategoryTab] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [targetRole, setTargetRole] = useState<string>("");
  const [targetJdId, setTargetJdId] = useState<string>("");

  // Connect / Token Modal
  const [isTokenModalOpen, setIsTokenModalOpen] = useState(false);
  const [patInput, setPatInput] = useState("");
  const [allowPrivateOnConnect, setAllowPrivateOnConnect] = useState(false);
  const [allowAiPrivateOnConnect, setAllowAiPrivateOnConnect] = useState(false);

  // Disconnect Confirm
  const [isDisconnectOpen, setIsDisconnectOpen] = useState(false);

  // Review & Import Modal
  const [reviewRepo, setReviewRepo] = useState<GitHubRepositoryResponse | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftSubtitle, setDraftSubtitle] = useState("");
  const [draftSkills, setDraftSkills] = useState("");
  const [draftBullets, setDraftBullets] = useState<string[]>([]);
  const [draftGithubUrl, setDraftGithubUrl] = useState("");
  const [draftDemoUrl, setDraftDemoUrl] = useState("");
  const [overwriteExisting, setOverwriteExisting] = useState(false);

  useEffect(() => {
    const connOk = searchParams.get("connected");
    const errMsg = searchParams.get("error");
    if (connOk === "1") {
      toast.success("GitHub Connected", "Your GitHub account is linked. Click Sync Repositories to discover projects.");
      setSearchParams({});
    } else if (errMsg) {
      toast.error("GitHub Authorization Failed", errMsg);
      setSearchParams({});
    }
  }, [searchParams, setSearchParams, toast]);

  const { data: statusData, isLoading: statusLoading } = useQuery({
    queryKey: ["github-status"],
    queryFn: githubApi.getStatus,
  });

  const { data: profilesData } = useQuery({
    queryKey: ["profiles-list"],
    queryFn: () => profilesApi.list(1, 50, false),
  });

  const { data: jdsData } = useQuery({
    queryKey: ["job-descriptions-list"],
    queryFn: () => jobDescriptionsApi.list(undefined, 1, 50),
  });

  const { data: repos = [], isLoading: reposLoading } = useQuery({
    queryKey: ["github-repos", categoryTab, statusFilter, searchQuery],
    queryFn: () =>
      githubApi.listRepositories({
        category: categoryTab,
        import_status: statusFilter,
        search: searchQuery || undefined,
      }),
    enabled: Boolean(statusData?.connection),
  });

  const writableProfiles = (profilesData?.items || []).filter((p) => !p.is_synthetic);
  const activeWritableSlug = writableProfiles.some((p) => p.slug === activeProfileSlug)
    ? activeProfileSlug
    : writableProfiles[0]?.slug || "";

  const startOAuthMutation = useMutation({
    mutationFn: (allowPrivate: boolean) => githubApi.startOAuth(allowPrivate),
    onSuccess: (res) => {
      if (res.oauth_configured && res.authorize_url) {
        window.location.href = res.authorize_url;
      } else {
        setIsTokenModalOpen(true);
        toast.info("OAuth App Not Configured", "Connect securely using a scoped GitHub Personal Access Token.");
      }
    },
    onError: (err: any) => toast.error("OAuth Failed", err.message),
  });

  const connectTokenMutation = useMutation({
    mutationFn: () =>
      githubApi.connectWithToken({
        access_token: patInput.trim(),
        allow_private_repos: allowPrivateOnConnect,
        allow_ai_private_analysis: allowAiPrivateOnConnect,
      }),
    onSuccess: () => {
      setPatInput("");
      setIsTokenModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["github-status"] });
      toast.success("GitHub Account Linked", "Credentials encrypted server-side. Starting repository discovery next.");
    },
    onError: (err: any) => toast.error("Connection Failed", err.message),
  });

  const updateSettingsMutation = useMutation({
    mutationFn: (data: { allow_private_repos?: boolean; allow_ai_private_analysis?: boolean }) =>
      githubApi.updateSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["github-status"] });
      toast.success("Privacy Preferences Updated");
    },
    onError: (err: any) => toast.error("Failed to update settings", err.message),
  });

  const disconnectMutation = useMutation({
    mutationFn: githubApi.disconnect,
    onSuccess: () => {
      setIsDisconnectOpen(false);
      queryClient.invalidateQueries({ queryKey: ["github-status"] });
      queryClient.invalidateQueries({ queryKey: ["github-repos"] });
      toast.info("GitHub Disconnected", "OAuth tokens removed. Previously imported profile projects are preserved.");
    },
    onError: (err: any) => toast.error("Disconnect Failed", err.message),
  });

  const syncMutation = useMutation({
    mutationFn: (forceFull: boolean) =>
      githubApi.sync({
        profile_id: activeWritableSlug || undefined,
        target_role: targetRole.trim() || undefined,
        target_jd_id: targetJdId || undefined,
        force_full: forceFull,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["github-status"] });
      queryClient.invalidateQueries({ queryKey: ["github-repos"] });
      toast.success("Repository Sync Complete", res.message);
    },
    onError: (err: any) => {
      queryClient.invalidateQueries({ queryKey: ["github-status"] });
      toast.error("Sync Error", err.message);
    },
  });

  const reviewActionMutation = useMutation({
    mutationFn: ({ id, override }: { id: string; override: boolean }) =>
      githubApi.reviewRepository(id, { manual_override: override, target_role: targetRole || undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["github-repos"] });
      toast.success("Repository Re-Scored", "Relevance ranking and flags updated.");
    },
    onError: (err: any) => toast.error("Review Failed", err.message),
  });

  const ignoreMutation = useMutation({
    mutationFn: (id: string) => githubApi.ignoreRepository(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["github-repos"] });
      toast.info("Repository Ignored");
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: (id: string) => githubApi.unlinkRepository(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["github-repos"] });
      queryClient.invalidateQueries({ queryKey: ["github-status"] });
      toast.info("Detached from Discovery Sync", "You can re-import or update it anytime.");
    },
  });

  const importMutation = useMutation({
    mutationFn: () =>
      githubApi.importRepository(reviewRepo!.id, {
        profile_id: activeWritableSlug,
        title: draftTitle.trim(),
        subtitle: draftSubtitle.trim(),
        skills: draftSkills
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        bullets: draftBullets.map((b) => b.trim()).filter(Boolean),
        links: [
          ...(draftDemoUrl.trim() ? [{ label: "Live Demo", url: draftDemoUrl.trim() }] : []),
          ...(draftGithubUrl.trim() ? [{ label: "GitHub", url: draftGithubUrl.trim() }] : []),
        ],
        overwrite_existing_project: overwriteExisting,
      }),
    onSuccess: () => {
      setReviewRepo(null);
      queryClient.invalidateQueries({ queryKey: ["github-repos"] });
      queryClient.invalidateQueries({ queryKey: ["github-status"] });
      queryClient.invalidateQueries({ queryKey: ["profile-detail"] });
      toast.success("Project Saved to Profile", "Approved project is now ready for resume tailoring.");
    },
    onError: (err: any) => toast.error("Import Failed", err.message),
  });

  const openReviewModal = (repo: GitHubRepositoryResponse, isUpdate = false) => {
    setReviewRepo(repo);
    const sum = repo.ai_summary || {};
    setDraftTitle(sum.suggested_title || repo.name);
    setDraftSubtitle(sum.suggested_subtitle || repo.primary_language || "");
    setDraftSkills((sum.verified_skills || repo.score_breakdown?.detected_skills || []).join(", "));
    setDraftBullets(
      sum.suggested_bullets && sum.suggested_bullets.length > 0
        ? [...sum.suggested_bullets]
        : [repo.description || `Engineered ${repo.name} using ${repo.primary_language || "modern tools"}.`]
    );
    setDraftGithubUrl(repo.html_url || "");
    setDraftDemoUrl(repo.homepage_url || "");
    setOverwriteExisting(isUpdate);
  };

  const conn = statusData?.connection;
  const counts = statusData?.counts || {};

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400 mb-1">
            Intelligent Project Discovery
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary flex items-center gap-2.5">
            <FolderGit2 className="w-6 h-6 text-brand-primary" />
            <span>GitHub Project Intelligence</span>
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1 max-w-2xl">
            Discover new and recently updated repositories, score technical relevance beyond naive updated timestamps, and review grounded summaries before adding to your career profile.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {!statusData?.connected ? (
            <>
              <Button onClick={() => startOAuthMutation.mutate(false)} variant="primary">
                <GitBranch className="w-4 h-4" />
                <span>Connect GitHub OAuth</span>
              </Button>
              <Button onClick={() => setIsTokenModalOpen(true)} variant="secondary">
                <KeyRound className="w-4 h-4" />
                <span>Connect with Token</span>
              </Button>
            </>
          ) : (
            <>
              <Button
                onClick={() => syncMutation.mutate(false)}
                disabled={syncMutation.isPending}
                variant="primary"
              >
                <RefreshCw className={`w-4 h-4 ${syncMutation.isPending ? "animate-spin" : ""}`} />
                <span>{syncMutation.isPending ? "Synchronizing..." : "Sync Repositories"}</span>
              </Button>
              <Button onClick={() => setIsDisconnectOpen(true)} variant="outline">
                <Unlink className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Warning if user has no writable personal profile yet */}
      {writableProfiles.length === 0 && (
        <Card className="p-4 border-amber-500/30 bg-amber-500/5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-text-secondary">
              <strong className="text-text-primary">No writable personal profile found.</strong> Clone the demo template or import/create a personal profile so you can import approved GitHub projects.
            </div>
          </div>
          <Link to="/profiles" className="text-xs font-semibold text-indigo-400 hover:underline shrink-0">
            Go to Profiles →
          </Link>
        </Card>
      )}

      {/* Connection Status & Privacy Controls Card */}
      {conn && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-surface-border">
            <div className="flex items-center gap-3.5">
              {conn.avatar_url ? (
                <img
                  src={conn.avatar_url}
                  alt={conn.github_username}
                  className="w-11 h-11 rounded-full border border-surface-border"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-indigo-500/15 text-indigo-400 flex items-center justify-center font-bold">
                  {conn.github_username.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-text-primary">@{conn.github_username}</span>
                  {conn.connection_status === "connected" ? (
                    <Badge variant="emerald">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Connected</span>
                    </Badge>
                  ) : (
                    <Badge variant="red">
                      <AlertTriangle className="w-3 h-3" />
                      <span>{conn.connection_status} — Reconnect Required</span>
                    </Badge>
                  )}
                  {conn.last_sync_status && (
                    <Badge variant={conn.last_sync_status === "completed" ? "indigo" : "amber"}>
                      Sync: {conn.last_sync_status}
                    </Badge>
                  )}
                </div>
                <div className="text-[11px] text-text-muted mt-1 flex items-center gap-3 flex-wrap">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Last sync:{" "}
                    {conn.last_sync_at ? new Date(conn.last_sync_at).toLocaleString() : "Not synced yet"}
                  </span>
                  <span>Scopes: {conn.token_scope || "public_repo"}</span>
                </div>
              </div>
            </div>

            {/* Privacy Switches */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  updateSettingsMutation.mutate({ allow_private_repos: !conn.allow_private_repos })
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  conn.allow_private_repos
                    ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-300"
                    : "border-surface-border bg-surface-elevated text-text-secondary"
                }`}
              >
                {conn.allow_private_repos ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>Private Repos: {conn.allow_private_repos ? "Authorized" : "Public Only"}</span>
              </button>

              {conn.allow_private_repos && (
                <button
                  type="button"
                  onClick={() =>
                    updateSettingsMutation.mutate({
                      allow_ai_private_analysis: !conn.allow_ai_private_analysis,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    conn.allow_ai_private_analysis
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : "border-surface-border bg-surface-elevated text-text-secondary"
                  }`}
                  title="Controls whether private repository READMEs can be summarized by external AI"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>
                    External AI on Private: {conn.allow_ai_private_analysis ? "Consented" : "Disabled"}
                  </span>
                </button>
              )}
            </div>
          </div>

          {conn.last_sync_error && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/25 p-3 text-xs text-red-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{conn.last_sync_error}</span>
            </div>
          )}

          {/* Target Role & JD Filter for Relevance Scoring */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">
                Target Role for Relevance Scoring
              </label>
              <input
                type="text"
                placeholder="e.g. Backend Engineer, ML Engineer"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-brand-primary"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-text-muted mb-1">
                Or Align Against Saved JD
              </label>
              <select
                value={targetJdId}
                onChange={(e) => setTargetJdId(e.target.value)}
                className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-brand-primary"
              >
                <option value="">General Engineering Relevance</option>
                {(jdsData?.items || []).map((jd) => (
                  <option key={jd.id} value={jd.id}>
                    {jd.job_title || "Untitled Role"} {jd.company_name ? `@ ${jd.company_name}` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={() => syncMutation.mutate(true)}
                disabled={syncMutation.isPending}
                variant="secondary"
                className="w-full"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>Re-Score & Full Sync</span>
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Discovery Empty / Unconnected State */}
      {!statusLoading && !statusData?.connection ? (
        <EmptyState
          icon={<FolderGit2 className="w-6 h-6" />}
          title="Connect Your GitHub Account"
          description="Securely link your GitHub profile to discover new and recently evolved projects, filter out toy/fork noise, inspect relevance scores, and review AI-grounded descriptions before adding them to your resume."
          action={
            <div className="flex flex-wrap gap-3 justify-center">
              <Button onClick={() => startOAuthMutation.mutate(false)} variant="primary">
                <GitBranch className="w-4 h-4" />
                <span>Connect GitHub OAuth</span>
              </Button>
              <Button onClick={() => setIsTokenModalOpen(true)} variant="secondary">
                <KeyRound className="w-4 h-4" />
                <span>Use Fine-Grained Token</span>
              </Button>
            </div>
          }
        />
      ) : (
        /* Filter Tabs & Discovered Repositories Grid */
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-surface border border-surface-border rounded-xl p-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              {[
                { id: "all", label: `All (${counts.total ?? repos.length})` },
                { id: "recommended", label: `Recommended (${counts.recommended ?? 0})` },
                { id: "newly_discovered", label: `New (${counts.newly_discovered ?? 0})` },
                { id: "recently_changed", label: "Recently Changed" },
                { id: "low_signal", label: "Deprioritized / Forks" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setCategoryTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    categoryTab === t.id
                      ? "bg-brand-primary text-white"
                      : "text-text-secondary hover:text-text-primary hover:bg-surface-elevated"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-surface-elevated border border-surface-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary"
              >
                <option value="all">Any Import Status</option>
                <option value="pending">Pending Review</option>
                <option value="imported">Imported</option>
                <option value="needs_update">Needs Update ({counts.needs_update ?? 0})</option>
                <option value="ignored">Ignored</option>
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter repos..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-surface-elevated border border-surface-border rounded-lg pl-8 pr-3 py-1.5 text-xs text-text-primary w-44 sm:w-52 focus:outline-none focus:border-brand-primary"
                />
              </div>
            </div>
          </div>

          {reposLoading ? (
            <Card className="p-12 text-center text-xs text-text-muted">
              Loading discovered repositories...
            </Card>
          ) : repos.length === 0 ? (
            <EmptyState
              icon={<RefreshCw className="w-5 h-5" />}
              title="No Repositories Found Yet"
              description="Click Sync Repositories above to fetch paginated repository metadata, commits, languages, and READMEs."
              action={
                <Button onClick={() => syncMutation.mutate(false)} disabled={syncMutation.isPending}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync Repositories Now</span>
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {repos.map((repo) => {
                const flags = repo.score_breakdown?.flags || [];
                const reasons = repo.score_breakdown?.reasons || [];
                const skills = repo.score_breakdown?.detected_skills || [];

                return (
                  <Card key={repo.id} className="p-5 flex flex-col justify-between gap-4 hover:border-indigo-500/40">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <a
                              href={repo.html_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sm font-bold text-text-primary hover:text-indigo-400 flex items-center gap-1 truncate"
                            >
                              <span className="truncate">{repo.name}</span>
                              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                            </a>
                            {repo.is_private && (
                              <Badge variant="amber">
                                <Lock className="w-2.5 h-2.5" /> Private
                              </Badge>
                            )}
                            {repo.is_fork && <Badge variant="muted">Fork</Badge>}
                            {repo.is_deleted_upstream && <Badge variant="red">Deleted Upstream</Badge>}
                          </div>
                          <div className="text-[11px] text-text-muted mt-0.5 flex items-center gap-3 flex-wrap">
                            {repo.primary_language && <span>{repo.primary_language}</span>}
                            <span className="inline-flex items-center gap-1">
                              <Star className="w-3 h-3" /> {repo.stars_count}
                            </span>
                            <span>
                              Pushed:{" "}
                              {repo.repo_pushed_at
                                ? new Date(repo.repo_pushed_at).toLocaleDateString()
                                : "Unknown"}
                            </span>
                            <span>{repo.recent_commit_count} recent commits</span>
                          </div>
                        </div>

                        {/* Relevance Score Pill */}
                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm font-mono font-bold px-2.5 py-1 rounded-lg border ${
                              repo.relevance_score >= 68
                                ? "bg-emerald-500/12 text-emerald-400 border-emerald-500/30"
                                : repo.relevance_score >= 45
                                ? "bg-indigo-500/12 text-indigo-400 border-indigo-500/30"
                                : "bg-surface-elevated text-text-muted border-surface-border"
                            }`}
                          >
                            {repo.relevance_score.toFixed(0)}/100
                          </div>
                          <div className="text-[10px] text-text-muted mt-0.5 capitalize">
                            {repo.import_status.replace("_", " ")}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-text-secondary leading-relaxed">
                        {repo.description || "No repository description provided on GitHub."}
                      </p>

                      {skills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {skills.slice(0, 7).map((sk) => (
                            <span
                              key={sk}
                              className="px-2 py-0.5 rounded-md bg-surface-elevated border border-surface-border text-[10px] text-text-secondary font-medium"
                            >
                              {sk}
                            </span>
                          ))}
                        </div>
                      )}

                      {reasons.length > 0 && (
                        <div className="rounded-lg bg-surface-elevated/60 border border-surface-border/70 p-2.5 space-y-1">
                          {reasons.slice(0, 2).map((r, i) => (
                            <div key={i} className="text-[11px] text-text-secondary flex items-start gap-1.5">
                              <span className="text-indigo-400">•</span>
                              <span>{r}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="pt-3 border-t border-surface-border flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        {repo.import_status === "needs_update" ? (
                          <Button
                            size="sm"
                            onClick={() => openReviewModal(repo, true)}
                            disabled={!activeWritableSlug}
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Review & Update</span>
                          </Button>
                        ) : repo.import_status === "imported" ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openReviewModal(repo, true)}
                            disabled={!activeWritableSlug}
                          >
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Imported · Edit</span>
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => openReviewModal(repo, false)}
                            disabled={!activeWritableSlug}
                          >
                            <Plus className="w-3 h-3" />
                            <span>Review & Import</span>
                          </Button>
                        )}

                        {repo.discovery_category === "low_signal" && !repo.manual_override && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              reviewActionMutation.mutate({ id: repo.id, override: true })
                            }
                          >
                            <span>Override Filter</span>
                          </Button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {repo.import_status === "imported" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => unlinkMutation.mutate(repo.id)}
                            title="Detach from profile link"
                          >
                            <Unlink className="w-3 h-3" />
                          </Button>
                        )}
                        {repo.import_status !== "ignored" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => ignoreMutation.mutate(repo.id)}
                            title="Ignore repository"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Connect via Personal Access Token Modal */}
      <Modal
        open={isTokenModalOpen}
        onClose={() => setIsTokenModalOpen(false)}
        title="Connect GitHub via Personal Access Token"
        subtitle="Token is verified with GitHub, encrypted server-side with Fernet AES, and never returned to the frontend."
        footer={
          <>
            <Button variant="outline" onClick={() => setIsTokenModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => connectTokenMutation.mutate()}
              disabled={!patInput.trim() || connectTokenMutation.isPending}
            >
              {connectTokenMutation.isPending ? "Verifying..." : "Verify & Connect"}
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="block text-text-secondary font-medium mb-1">
              GitHub Fine-Grained or Classic Personal Access Token
            </label>
            <input
              type="password"
              value={patInput}
              onChange={(e) => setPatInput(e.target.value)}
              placeholder="github_pat_... or ghp_..."
              className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-text-primary focus:outline-none focus:border-brand-primary font-mono"
            />
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-surface-border bg-surface-elevated/50 cursor-pointer">
            <input
              type="checkbox"
              checked={allowPrivateOnConnect}
              onChange={(e) => {
                setAllowPrivateOnConnect(e.target.checked);
                if (!e.target.checked) setAllowAiPrivateOnConnect(false);
              }}
              className="mt-0.5"
            />
            <div>
              <div className="font-semibold text-text-primary">Authorize Private Repository Discovery</div>
              <div className="text-[11px] text-text-muted mt-0.5">
                Leave unchecked to discover strictly public repositories.
              </div>
            </div>
          </label>

          {allowPrivateOnConnect && (
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 cursor-pointer">
              <input
                type="checkbox"
                checked={allowAiPrivateOnConnect}
                onChange={(e) => setAllowAiPrivateOnConnect(e.target.checked)}
                className="mt-0.5"
              />
              <div>
                <div className="font-semibold text-text-primary">Allow External AI on Private READMEs</div>
                <div className="text-[11px] text-text-muted mt-0.5">
                  When disabled, private repos are analyzed strictly locally without calling external LLM APIs.
                </div>
              </div>
            </label>
          )}
        </div>
      </Modal>

      {/* Review & Import Project Modal */}
      <Modal
        open={Boolean(reviewRepo)}
        onClose={() => setReviewRepo(null)}
        title={`Review Project: ${reviewRepo?.name || ""}`}
        subtitle="Edit titles, verified technologies, links, and accomplishment bullets before saving to your profile. Facts are never invented automatically."
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setReviewRepo(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => importMutation.mutate()}
              disabled={!activeWritableSlug || !draftTitle.trim() || importMutation.isPending}
            >
              {importMutation.isPending
                ? "Saving..."
                : reviewRepo?.imported_project_id
                ? "Save Updated Project"
                : "Add Approved Project to Profile"}
            </Button>
          </>
        }
      >
        {reviewRepo && (
          <div className="space-y-4 text-xs">
            {(reviewRepo.ai_summary?.needs_user_confirmation || []).length > 0 && (
              <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-3 space-y-1">
                <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Items Requiring Candidate Confirmation</span>
                </div>
                {reviewRepo.ai_summary.needs_user_confirmation!.map((item, idx) => (
                  <div key={idx} className="text-[11px] text-amber-200/80 pl-5">
                    • {item}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-text-muted font-medium mb-1">Project Title</label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-text-primary"
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Subtitle / Tech Stack</label>
                <input
                  type="text"
                  value={draftSubtitle}
                  onChange={(e) => setDraftSubtitle(e.target.value)}
                  className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-text-primary"
                />
              </div>
            </div>

            <div>
              <label className="block text-text-muted font-medium mb-1">Verified Skills (comma-separated)</label>
              <input
                type="text"
                value={draftSkills}
                onChange={(e) => setDraftSkills(e.target.value)}
                className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-text-primary"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-text-muted font-medium mb-1">GitHub URL</label>
                <input
                  type="url"
                  value={draftGithubUrl}
                  onChange={(e) => setDraftGithubUrl(e.target.value)}
                  className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-text-primary"
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Live Demo URL (optional)</label>
                <input
                  type="url"
                  value={draftDemoUrl}
                  onChange={(e) => setDraftDemoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-surface-elevated border border-surface-border rounded-lg px-3 py-2 text-text-primary"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-text-muted font-medium">Accomplishment Bullets (Human-Reviewed)</label>
                <button
                  type="button"
                  onClick={() => setDraftBullets((prev) => [...prev, ""])}
                  className="text-[11px] font-semibold text-indigo-400 hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Bullet
                </button>
              </div>
              {draftBullets.map((b, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <textarea
                    rows={2}
                    value={b}
                    onChange={(e) => {
                      const next = [...draftBullets];
                      next[idx] = e.target.value;
                      setDraftBullets(next);
                    }}
                    className="flex-1 bg-surface-elevated border border-surface-border rounded-lg px-3 py-1.5 text-text-primary text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftBullets((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-text-muted hover:text-red-400"
                    aria-label="Remove bullet"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {reviewRepo.imported_project_id && (
              <label className="flex items-center gap-2 p-2.5 rounded-lg border border-surface-border bg-surface-elevated/40">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                />
                <span className="text-[11px] text-text-secondary">
                  Overwrite previously saved description in my profile with these reviewed edits
                </span>
              </label>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={isDisconnectOpen}
        onClose={() => setIsDisconnectOpen(false)}
        onConfirm={() => disconnectMutation.mutate()}
        title="Disconnect GitHub Account?"
        description="Your stored encrypted GitHub token will be permanently cleared. Projects you already reviewed and approved in your Candidate Profile remain intact."
        confirmLabel="Disconnect GitHub"
        danger
        isLoading={disconnectMutation.isPending}
      />
    </div>
  );
};
