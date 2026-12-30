"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import StatCard from "@/components/StatCard";
import StudentApplicationsPanel from "@/components/StudentApplicationsPanel";

type Repo = {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  private: boolean;
  language: string | null;
  description: string | null;
  updated_at: string;
};

type Analysis = {
  id: string;
  repo_full_name: string;
  readiness_score: number;
  summary: string;
  skills: any;
  analysis?: any;
  created_at: string;
};

export default function StudentWorkspace({
  name,
  githubLogin,
  installationId,
  initialAnalyses,
  institution,
  joinRequest,
  isProfilePublic,
  isAnalysisPublic,
}: {
  name: string;
  githubLogin?: string | null;
  installationId?: number | null;
  initialAnalyses: Analysis[];
  institution?: any;
  joinRequest?: any;
  isProfilePublic: boolean;
  isAnalysisPublic: boolean;
}) {
  const router = useRouter();

  const [currentInstitution, setCurrentInstitution] = useState(
    institution || null,
  );
  const [requestStatus, setRequestStatus] = useState(joinRequest || null);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [analyses, setAnalyses] = useState(initialAnalyses || []);
  const [loadingRepos, setLoadingRepos] = useState(Boolean(installationId));
  const [busyRepo, setBusyRepo] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [invite, setInvite] = useState("");
  const [batchYear, setBatchYear] = useState(
    String(new Date().getFullYear() + 1),
  );
  const [busyJoin, setBusyJoin] = useState(false);
  const [joinConsent, setJoinConsent] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const [profilePublic, setProfilePublic] = useState(isProfilePublic);
  const [visibilityBusy, setVisibilityBusy] = useState(false);

  const [analysisPublic, setAnalysisPublic] = useState(isAnalysisPublic);
  const [analysisVisibilityBusy, setAnalysisVisibilityBusy] = useState(false);

  const loadRepos = async () => {
    setLoadingRepos(true);
    setError("");

    try {
      const response = await fetch("/api/github/repositories", {
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load repositories.");
      }

      setRepos(data.repositories || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoadingRepos(false);
    }
  };

  useEffect(() => {
    if (!installationId) return;

    let cancelled = false;

    fetch("/api/github/repositories", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load repositories.");
        }

        if (!cancelled) {
          setRepos(data.repositories || []);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingRepos(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [installationId]);

  const analyze = async (repo: Repo) => {
    const accepted = window.confirm(
      `Dynamic Skill-Cast will send this repository's metadata, README and a limited selection of source-code excerpts to Google Gemini for assessment. The report is stored in your account. Recruiters can see your assessment only when your profile is public. Your institution can see assessment summaries only when you separately enable institution analysis sharing. Continue with ${repo.full_name}?`,
    );

    if (!accepted) return;

    setBusyRepo(repo.full_name);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/github/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          repositoryId: repo.id,
          fullName: repo.full_name,
          geminiConsent: true,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Analysis failed.");
      }

      setAnalyses((previous) => [
        data.analysis,
        ...previous.filter((item) => item.id !== data.analysis.id),
      ]);

      setNotice(`${repo.full_name} has been assessed.`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyRepo("");
    }
  };

  const joinInstitution = async (event: React.FormEvent) => {
    event.preventDefault();

    setBusyJoin(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/institutions/join", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inviteCode: invite.trim(),
          batchYear: Number(batchYear),
          consent: joinConsent,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not submit request.");
      }

      setRequestStatus({
        id: data.requestId,
        status: "pending",
        batch_year: Number(batchYear),
        institutions: {
          name: data.institutionName,
        },
      });

      setInvite("");
      setJoinConsent(false);

      setNotice(
        `Your request to join ${data.institutionName} has been submitted. Waiting for College/TPO approval.`,
      );

      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyJoin(false);
    }
  };

  const leaveInstitution = async () => {
    if (
      !window.confirm(
        "Leave this institution? Its administrators will no longer be able to access your institution-linked information.",
      )
    ) {
      return;
    }

    setLeaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/institutions/leave", {
        method: "POST",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not leave institution.");
      }

      setCurrentInstitution(null);
      setAnalysisPublic(false);

      setNotice("You have left the institution workspace.");

      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLeaving(false);
    }
  };

  const updateProfileVisibility = async (nextValue: boolean) => {
    setVisibilityBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/profile/visibility", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          isProfilePublic: nextValue,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not update visibility.");
      }

      setProfilePublic(nextValue);
      setNotice(
        nextValue
          ? "Your profile is now visible to recruiters."
          : "Your profile is now private from recruiters.",
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setVisibilityBusy(false);
    }
  };

  const updateAnalysisVisibility = async (nextValue: boolean) => {
    if (!currentInstitution) {
      setError(
        "Join an institution before enabling institution analysis sharing.",
      );
      return;
    }

    setAnalysisVisibilityBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/profile/analysis-visibility", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          isAnalysisPublic: nextValue,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not update institution analysis sharing.",
        );
      }

      setAnalysisPublic(data.isAnalysisPublic);

      setNotice(
        nextValue
          ? "Your repository assessment summaries are now shared with your institution."
          : "Your repository assessment summaries are now private from your institution.",
      );

      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAnalysisVisibilityBusy(false);
    }
  };

  const latest = analyses[0];

  const average = analyses.length
    ? Math.round(
        analyses.reduce(
          (total, analysis) => total + (analysis.readiness_score || 0),
          0,
        ) / analyses.length,
      )
    : 0;

  return (
    <div className="workspace-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">STUDENT WORKSPACE</span>
          <h1>Good to see you, {name.split(" ")[0]}.</h1>
          <p>Your technical profile, grounded in what you have built.</p>
        </div>

        <div className="heading-actions">
          <span className="status-pill">
            <i /> Profile active
          </span>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard
          label="Repositories reviewed"
          value={analyses.length}
          caption="Your analysed project evidence"
          glyph="⌘"
        />

        <StatCard
          label="Capability score"
          value={latest ? `${average}/100` : "—"}
          caption={
            latest
              ? "Average across analysed repos"
              : "Analyse a repository to begin"
          }
          glyph="◈"
        />

        <StatCard
          label="GitHub connection"
          value={installationId ? "Connected" : "Not connected"}
          caption={githubLogin || "Connect your GitHub account"}
          glyph="↗"
        />
      </div>
      
      <StudentApplicationsPanel />
      <section className="content-card github-card" id="repositories">
        <div className="card-heading">
          <div>
            <span className="eyebrow">SOURCE OF EVIDENCE</span>
            <h2>GitHub repositories</h2>
            <p>
              Choose repositories you want Dynamic Skill-Cast to assess.
              Repository metadata, README text and selected source excerpts are
              sent to Google Gemini to generate your assessment. Private source
              code is not shown to recruiters.
            </p>
          </div>

          <div className="github-mark">⌘</div>
        </div>

        {!githubLogin ? (
          <div className="connect-panel">
            <div className="connect-symbol">⌘</div>

            <div>
              <h3>Connect your GitHub account</h3>
              <p>
                Authorize your GitHub identity first. Then install the Dynamic
                Skill-Cast app and choose which repositories it can read.
              </p>
            </div>

            <a className="button button-dark" href="/api/github/oauth/start">
              Authorize GitHub <span>↗</span>
            </a>
          </div>
        ) : !installationId ? (
          <div className="connect-panel">
            <div className="connect-symbol">✓</div>

            <div>
              <h3>GitHub authorized as @{githubLogin}</h3>
              <p>
                One final step: install Dynamic Skill-Cast on this GitHub
                account and select the repositories you want to analyse.
              </p>
            </div>

            <a className="button button-dark" href="/api/github/install/start">
              Install app <span>↗</span>
            </a>
          </div>
        ) : (
          <>
            <div className="repo-toolbar">
              <div>
                <b>@{githubLogin}</b>
                <span className="muted-inline">
                  {" "}
                  · {repos.length} accessible repositories
                </span>
              </div>

              <div className="role-row-actions">
                <a
                  className="button button-outline button-small"
                  href="/api/github/install/start"
                >
                  Manage access
                </a>

                <button
                  className="button button-quiet button-small"
                  onClick={loadRepos}
                  disabled={loadingRepos}
                >
                  {loadingRepos ? "Refreshing…" : "Refresh"}
                </button>
              </div>
            </div>

            {loadingRepos && (
              <div className="empty-state">Loading repositories…</div>
            )}

            {!loadingRepos && repos.length === 0 && (
              <div className="empty-state">
                No repositories are currently selected for this installation.
                Update repository access in GitHub, then refresh.
              </div>
            )}

            <div className="repo-list">
              {repos.map((repo) => (
                <div className="repo-row" key={repo.id}>
                  <div className="repo-file-icon">
                    {repo.language?.slice(0, 1) || "⌘"}
                  </div>

                  <div className="repo-main">
                    <b>{repo.full_name}</b>
                    <p>{repo.description || "No description provided."}</p>

                    <div className="repo-meta">
                      <span>{repo.language || "Language not detected"}</span>
                      <span>{repo.private ? "Private" : "Public"}</span>
                      <span>
                        Updated {new Date(repo.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  <button
                    className="button button-outline button-small"
                    onClick={() => analyze(repo)}
                    disabled={!!busyRepo}
                  >
                    {busyRepo === repo.full_name ? "Analysing…" : "Analyse ↗"}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {error && <p className="form-error workspace-alert">{error}</p>}
      {notice && <p className="form-success workspace-alert">{notice}</p>}

      <section className="content-card" id="skills">
        <div className="card-heading">
          <div>
            <span className="eyebrow">AI-ASSESSED CAPABILITY</span>
            <h2>Your skill profile</h2>
            <p>
              Scores represent the evidence found in analysed repositories—not a
              certification or guarantee of proficiency.
            </p>
          </div>

          <label className="visibility-toggle">
            <input
              type="checkbox"
              checked={profilePublic}
              disabled={visibilityBusy}
              onChange={(event) =>
                updateProfileVisibility(event.target.checked)
              }
            />

            <span>
              {visibilityBusy
                ? "Saving…"
                : profilePublic
                  ? "Visible to recruiters"
                  : "Private profile"}
            </span>
          </label>
        </div>

        <div className="content-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">INSTITUTION PRIVACY</span>
              <h2>Share assessment summaries with your college</h2>
              <p>
                This setting is separate from recruiter profile visibility. Your
                college/TPO will only receive your repository assessment
                summaries when you enable this option.
              </p>
            </div>

            <label className="visibility-toggle">
              <input
                type="checkbox"
                checked={analysisPublic}
                disabled={!currentInstitution || analysisVisibilityBusy}
                onChange={(event) =>
                  updateAnalysisVisibility(event.target.checked)
                }
              />

              <span>
                {analysisVisibilityBusy
                  ? "Saving…"
                  : !currentInstitution
                    ? "Join an institution first"
                    : analysisPublic
                      ? "Shared with institution"
                      : "Private from institution"}
              </span>
            </label>
          </div>

          {!currentInstitution && (
            <p className="muted-inline">
              Join your institution before enabling assessment sharing.
            </p>
          )}

          {currentInstitution && (
            <p className="muted-inline">
              {analysisPublic
                ? "Your institution's authorized College/TPO administrators can access your assessment summaries."
                : "Your institution's administrators cannot access your repository assessment summaries while this setting is off."}
            </p>
          )}
        </div>

        {analyses.length === 0 ? (
          <div className="empty-state">
            Your skill profile will appear here after your first repository
            analysis.
          </div>
        ) : (
          <div className="analysis-grid">
            {analyses.map((analysis) => (
              <article className="analysis-card" key={analysis.id}>
                <div className="analysis-card-top">
                  <span className="tag">{analysis.repo_full_name}</span>
                  <span className="score-chip">
                    {analysis.readiness_score}/100
                  </span>
                </div>

                <h3>{analysis.summary}</h3>

                <div className="skill-chips">
                  {(Array.isArray(analysis.skills) ? analysis.skills : [])
                    .slice(0, 8)
                    .map((skill: any) => (
                      <span key={skill.name}>
                        {skill.name} · {skill.score}
                      </span>
                    ))}
                </div>

                {analysis.analysis?.strengths?.length > 0 && (
                  <div className="analysis-insight">
                    <b>Strength signals</b>
                    <p>{analysis.analysis.strengths.slice(0, 3).join(" · ")}</p>
                  </div>
                )}

                {analysis.analysis?.improvementAreas?.length > 0 && (
                  <div className="analysis-insight">
                    <b>Areas to develop</b>
                    <p>
                      {analysis.analysis.improvementAreas
                        .slice(0, 3)
                        .join(" · ")}
                    </p>
                  </div>
                )}

                <small>
                  Analysed {new Date(analysis.created_at).toLocaleDateString()}
                </small>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="content-card" id="institution">
        <div className="card-heading">
          <div>
            <span className="eyebrow">COLLEGE CONNECTION</span>
            <h2>Institution</h2>
            <p>
              Submit your institution invite code. Your membership becomes
              active only after the College/TPO administrator approves your
              request.
            </p>
          </div>
        </div>

        {currentInstitution ? (
          <div className="institution-banner">
            <div className="institution-avatar">
              {currentInstitution.name?.slice(0, 1) || "I"}
            </div>

            <div>
              <b>{currentInstitution.name}</b>
              <small>
                Approved institution member · assessment sharing is{" "}
                {analysisPublic ? "enabled" : "disabled"}
              </small>
            </div>

            <button
              className="button button-outline button-small"
              onClick={leaveInstitution}
              disabled={leaving}
            >
              {leaving ? "Leaving…" : "Leave institution"}
            </button>
          </div>
        ) : requestStatus?.status === "pending" ? (
          <div className="connect-panel">
            <div className="connect-symbol">◷</div>

            <div>
              <h3>Institution request pending</h3>
              <p>
                Your request to join{" "}
                <strong>
                  {requestStatus.institutions?.name || "your institution"}
                </strong>{" "}
                has been submitted successfully.
              </p>
              <p>
                Your membership will become active only after the institution's
                authorized College/TPO administrator approves your request.
              </p>
              <span className="status-pill">
                <i /> Awaiting approval
              </span>
            </div>
          </div>
        ) : (
          <>
            {requestStatus?.status === "rejected" && (
              <div className="connect-panel">
                <div className="connect-symbol">!</div>

                <div>
                  <h3>Previous request was rejected</h3>
                  <p>
                    Your request to join{" "}
                    {requestStatus.institutions?.name || "the institution"} was
                    not approved.
                  </p>

                  {requestStatus.rejection_reason && (
                    <p>
                      <strong>Reason:</strong> {requestStatus.rejection_reason}
                    </p>
                  )}

                  <p>
                    You can submit a new request using an institution invite
                    code.
                  </p>
                </div>
              </div>
            )}

            <form
              className="form-stack join-consent-form"
              onSubmit={joinInstitution}
            >
              <div className="inline-form join-form">
                <input
                  value={invite}
                  onChange={(event) => setInvite(event.target.value)}
                  placeholder="Institution invite code"
                  maxLength={8}
                  required
                />

                <input
                  aria-label="Expected graduation year"
                  type="number"
                  min={new Date().getFullYear() - 2}
                  max={new Date().getFullYear() + 8}
                  value={batchYear}
                  onChange={(event) => setBatchYear(event.target.value)}
                  placeholder="Graduation year"
                  required
                />

                <button
                  className="button button-dark button-small"
                  disabled={busyJoin || !joinConsent}
                >
                  {busyJoin ? "Submitting…" : "Request to join"}
                </button>
              </div>

              <label className="consent-check">
                <input
                  type="checkbox"
                  checked={joinConsent}
                  onChange={(event) => setJoinConsent(event.target.checked)}
                />

                <span>
                  I agree to share my name, email and graduation year with this
                  institution's authorized College/TPO administrators for
                  membership verification. Repository assessment summaries
                  remain private unless I separately enable institution analysis
                  sharing.
                </span>
              </label>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
