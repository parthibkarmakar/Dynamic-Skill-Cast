"use client";

import { useState } from "react";
import StatCard from "@/components/StatCard";
import RecruiterApplicationsPanel from "@/components/RecruiterApplicationsPanel";
import AdvancedCandidateFilters from "@/components/AdvancedCandidateFilters";

type Match = {
  studentId: string;
  fitScore: number;
  matchedSkills: string[];
  skillGaps: string[];
  rationale: string;
  evidenceNotes: string[];
  candidate: any;
};

type CollegeDirectoryItem = {
  id: string;
  tpoName: string;
  headline: string;
  institutionName: string;
  studentCount: number;
  shortlistedCount: number;
};

type IndependentStudentItem = {
  id: string;
  name: string;
  headline: string;
  repository: string;
  readinessScore: number | null;
  skills: string[];
  assessmentCount: number;
};

export default function RecruiterWorkspace({
  jobs,
  candidates,
  shortlisted,
  collegeDirectory = [],
  independentStudents = [],
}: {
  jobs: any[];
  candidates: any[];
  shortlisted: any[];
  collegeDirectory?: CollegeDirectoryItem[];
  independentStudents?: IndependentStudentItem[];
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [skills, setSkills] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [jobList, setJobList] = useState(jobs);
  const [shortlistItems, setShortlistItems] =
    useState(shortlisted || []);

  const [matchingJob, setMatchingJob] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [saving, setSaving] = useState("");
  const [matchesJobId, setMatchesJobId] = useState("");

  const [editingJob, setEditingJob] = useState<any>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editSkills, setEditSkills] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [jobActionBusy, setJobActionBusy] = useState("");

  // CREATE JOB
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          description,
          requiredSkills: skills
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not create job."
        );
      }

      setJobList((old) => [
        result.job,
        ...old,
      ]);

      setTitle("");
      setDescription("");
      setSkills("");
      setNotice("Job opening published.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  // OPEN EDIT FORM
  const openEdit = (job: any) => {
    setEditingJob(job);
    setEditTitle(job.title || "");
    setEditDescription(job.description || "");
    setEditSkills(
      (job.required_skills || []).join(", ")
    );
    setError("");
    setNotice("");
  };

  // SAVE EDITED JOB
  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!editingJob) return;

    setEditBusy(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/jobs/${editingJob.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: editTitle,
            description: editDescription,
            requiredSkills: editSkills
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not update job."
        );
      }

      setJobList((old) =>
        old.map((job) =>
          job.id === editingJob.id
            ? { ...job, ...result.job }
            : job
        )
      );

      setEditingJob(null);
      setNotice(
        "Job details updated successfully."
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setEditBusy(false);
    }
  };

  // CLOSE / REOPEN JOB
  const toggleJobStatus = async (job: any) => {
    const action = job.is_active
      ? "close"
      : "reopen";

    if (
      !window.confirm(
        action === "close"
          ? `Close "${job.title}"?`
          : `Reopen "${job.title}"?`
      )
    ) {
      return;
    }

    setJobActionBusy(job.id);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/jobs/${job.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ||
            "Could not update job status."
        );
      }

      setJobList((old) =>
        old.map((item) =>
          item.id === job.id
            ? { ...item, ...result.job }
            : item
        )
      );

      setNotice(
        action === "close"
          ? "Hiring closed successfully."
          : "Hiring reopened successfully."
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setJobActionBusy("");
    }
  };

  // DELETE JOB
  const deleteJob = async (job: any) => {
    if (
      !window.confirm(
        `Permanently delete "${job.title}"? This action cannot be undone.`
      )
    ) {
      return;
    }

    setJobActionBusy(job.id);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/jobs/${job.id}`,
        {
          method: "DELETE",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not delete job."
        );
      }

      setJobList((old) =>
        old.filter((item) => item.id !== job.id)
      );

      setShortlistItems((old) =>
        old.filter(
          (item) => item.job_id !== job.id
        )
      );

      if (matchesJobId === job.id) {
        setMatches([]);
        setMatchesJobId("");
      }

      if (editingJob?.id === job.id) {
        setEditingJob(null);
      }

      setNotice("Job deleted successfully.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setJobActionBusy("");
    }
  };

  // FIND MATCHES
  const findMatches = async (job: any) => {
    setMatchingJob(job.id);
    setMatches([]);
    setMatchesJobId(job.id);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        "/api/jobs/match",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            jobId: job.id,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not match candidates."
        );
      }

      setMatches(result.matches || []);

      if (!result.matches?.length) {
        setNotice(
          "No eligible public student assessments matched this role yet."
        );
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setMatchingJob("");
    }
  };

  // SAVE CANDIDATE
  const shortlist = async (studentId: string) => {
    setSaving(studentId);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        "/api/jobs/shortlist",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            jobId: matchesJobId,
            studentId,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ||
            "Could not shortlist candidate."
        );
      }

      const person = matches.find(
        (item) => item.studentId === studentId
      );

      const role = jobList.find(
        (item) => item.id === matchesJobId
      );

      setShortlistItems((old) => [
        {
          id: `${matchesJobId}:${studentId}`,
          job_id: matchesJobId,
          student_id: studentId,
          status: "saved",
          created_at: new Date().toISOString(),
          student_name:
            person?.candidate?.name || "Student",
          job_title: role?.title || "Role",
        },
        ...old.filter(
          (item) =>
            !(
              item.job_id === matchesJobId &&
              item.student_id === studentId
            )
        ),
      ]);

      setNotice(
        "Candidate saved to your shortlist."
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving("");
    }
  };

  return (
    <div className="workspace-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            RECRUITER WORKSPACE
          </span>
          <h1>Hire with evidence.</h1>
          <p>
            Find technical capability behind the
            profile—not just keywords on a resume.
          </p>
        </div>

        <span className="status-pill">
          <i /> Approved workspace
        </span>
      </div>

      <div className="stats-grid">
        <StatCard
          label="Active openings"
          value={
            jobList.filter((j) => j.is_active).length
          }
          caption="Roles you are hiring for"
          glyph="▤"
        />

        <StatCard
          label="Visible candidate profiles"
          value={candidates.length}
          caption="Public, AI-assessed student profiles"
          glyph="♧"
        />

        <StatCard
          label="Registered colleges"
          value={collegeDirectory.length}
          caption="Approved college / TPO accounts"
          glyph="▦"
        />

        <StatCard
          label="Independent students"
          value={independentStudents.length}
          caption="Public, assessed, unaffiliated profiles"
          glyph="♧"
        />
      </div>
      
      <RecruiterApplicationsPanel />
      {/* CREATE JOB AND PUBLISHED JOBS */}
      <div className="two-column-layout">
        <section className="content-card" id="roles">
          <div className="card-heading">
            <div>
              <span className="eyebrow">
                CREATE AN OPENING
              </span>
              <h2>New job description</h2>
              <p>
                List the skills that matter. Gemini will
                compare them against evidence in public
                student profiles.
              </p>
            </div>
          </div>

          <form
            className="form-stack compact-form"
            onSubmit={submit}
          >
            <div className="field">
              <label>Job title</label>
              <input
                value={title}
                onChange={(e) =>
                  setTitle(e.target.value)
                }
                placeholder="e.g. Junior Full Stack Engineer"
                required
              />
            </div>

            <div className="field">
              <label>Role description</label>
              <textarea
                rows={5}
                value={description}
                onChange={(e) =>
                  setDescription(e.target.value)
                }
                placeholder="What will this person build? What experience matters?"
                required
              />
            </div>

            <div className="field">
              <label>
                Required skills{" "}
                <small>(comma-separated)</small>
              </label>
              <input
                value={skills}
                onChange={(e) =>
                  setSkills(e.target.value)
                }
                placeholder="React, TypeScript, SQL, REST APIs"
                required
              />
            </div>

            <button
              className="button button-dark"
              disabled={busy}
            >
              {busy
                ? "Publishing…"
                : "Publish opening →"}
            </button>
          </form>
        </section>

        <section className="content-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">
                YOUR OPENINGS
              </span>
              <h2>Published roles</h2>
              <p>
                Manage your openings and run AI evidence
                matching.
              </p>
            </div>
          </div>

          {jobList.length === 0 ? (
            <div className="empty-state">
              No job openings yet. Create your first role
              to begin matching.
            </div>
          ) : (
            <div className="simple-list">
              {jobList.map((job) => (
                <article
                  className="simple-row"
                  key={job.id}
                >
                  <div className="job-info">
                    <b>{job.title}</b>
                    <p>
                      {job.required_skills?.join(" · ")}
                    </p>
                    <small>
                      {new Date(
                        job.created_at
                      ).toLocaleDateString()}
                    </small>
                  </div>

                  <div className="role-row-actions">
                    <span className="tag">
                      {job.is_active
                        ? "Active"
                        : "Closed"}
                    </span>

                    <button
                      className="button button-outline button-small"
                      disabled={
                        !!matchingJob || !job.is_active
                      }
                      onClick={() => findMatches(job)}
                    >
                      {matchingJob === job.id
                        ? "Matching…"
                        : "Find matches ✳"}
                    </button>

                    <details className="job-actions-menu">
                      <summary
                        title="Manage job"
                        aria-label={`Manage ${job.title}`}
                      >
                        ⋮
                      </summary>

                      <div className="job-actions-dropdown">
                        <button
                          type="button"
                          onClick={() => openEdit(job)}
                          disabled={!!jobActionBusy}
                        >
                          ✎ Edit job
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            toggleJobStatus(job)
                          }
                          disabled={!!jobActionBusy}
                        >
                          {job.is_active
                            ? "⊖ Close hiring"
                            : "↻ Reopen hiring"}
                        </button>

                        <button
                          type="button"
                          className="delete-job-action"
                          onClick={() => deleteJob(job)}
                          disabled={!!jobActionBusy}
                        >
                          ♲ Delete job
                        </button>
                      </div>
                    </details>
                  </div>

                  {jobActionBusy === job.id && (
                    <small>Updating job…</small>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {error && (
        <p
          className="form-error workspace-alert"
          role="alert"
        >
          {error}
        </p>
      )}

      {notice && (
        <p
          className="form-success workspace-alert"
          role="status"
        >
          {notice}
        </p>
      )}

      {/* EDIT JOB */}
      {editingJob && (
        <section
          className="content-card"
          id="edit-job"
        >
          <div className="card-heading">
            <div>
              <span className="eyebrow">
                JOB MANAGEMENT
              </span>
              <h2>Edit job opening</h2>
              <p>
                Update the role details and required
                skills.
              </p>
            </div>

            <button
              type="button"
              className="button button-outline button-small"
              onClick={() => setEditingJob(null)}
            >
              Cancel
            </button>
          </div>

          <form
            className="form-stack"
            onSubmit={saveEdit}
          >
            <div className="field">
              <label>Job title</label>
              <input
                value={editTitle}
                onChange={(e) =>
                  setEditTitle(e.target.value)
                }
                minLength={3}
                maxLength={120}
                required
              />
            </div>

            <div className="field">
              <label>Role description</label>
              <textarea
                rows={6}
                value={editDescription}
                onChange={(e) =>
                  setEditDescription(e.target.value)
                }
                minLength={20}
                maxLength={5000}
                required
              />
            </div>

            <div className="field">
              <label>
                Required skills (comma-separated)
              </label>
              <input
                value={editSkills}
                onChange={(e) =>
                  setEditSkills(e.target.value)
                }
                required
              />
            </div>

            <button
              className="button button-dark"
              disabled={editBusy}
            >
              {editBusy
                ? "Saving changes…"
                : "Save changes →"}
            </button>
          </form>
        </section>
      )}

      <AdvancedCandidateFilters />

      {/* DSC NETWORK DIRECTORY */}
      <section
        className="content-card"
        id="network"
      >
        <div className="card-heading">
          <div>
            <span className="eyebrow">
              DYNAMIC SKILL-CAST NETWORK
            </span>
            <h2>Colleges & TPOs</h2>
            <p>
              Discover approved institutions and their
              registered TPO accounts on DSC.
            </p>
          </div>

          <span className="tag">
            {collegeDirectory.length} registered
          </span>
        </div>

        {collegeDirectory.length === 0 ? (
          <div className="empty-state">
            No approved college / TPO accounts are
            available yet.
          </div>
        ) : (
          <div className="network-grid">
            {collegeDirectory.map((college) => (
              <article
                className="network-card"
                key={college.id}
              >
                <div className="network-card-icon">
                  ▦
                </div>

                <div>
                  <h3>{college.institutionName}</h3>
                  <p>
                    <strong>TPO:</strong>{" "}
                    {college.tpoName}
                  </p>

                  {college.headline && (
                    <p>{college.headline}</p>
                  )}
                </div>

                <div className="network-card-stats">
                  <span>
                    <strong>
                      {college.studentCount}
                    </strong>{" "}
                    Students
                  </span>

                  <span>
                    <strong>
                      {college.shortlistedCount}
                    </strong>{" "}
                    TPO shortlisted
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* INDEPENDENT STUDENTS */}
      <section
        className="content-card"
        id="independent-students"
      >
        <div className="card-heading">
          <div>
            <span className="eyebrow">
              INDEPENDENT TALENT
            </span>
            <h2>Independent Students</h2>
            <p>
              Discover approved students with public
              profiles and repository assessments who
              have not joined an institution.
            </p>
          </div>

          <span className="tag">
            {independentStudents.length} visible
          </span>
        </div>

        {independentStudents.length === 0 ? (
          <div className="empty-state">
            No eligible independent student profiles
            are available yet.
          </div>
        ) : (
          <div className="network-grid">
            {independentStudents.map((student) => (
              <article
                className="network-card"
                key={student.id}
              >
                <div className="network-card-icon">
                  ♧
                </div>

                <div>
                  <h3>{student.name}</h3>
                  <p>
                    Independent / Not affiliated
                  </p>

                  {student.headline && (
                    <p>{student.headline}</p>
                  )}

                  {student.repository && (
                    <p>
                      <strong>Latest repository:</strong>{" "}
                      {student.repository}
                    </p>
                  )}

                  <p>
                    <strong>Readiness:</strong>{" "}
                    {student.readinessScore == null
                      ? "Not scored"
                      : `${student.readinessScore}/100`}
                  </p>

                  <p>
                    <strong>Assessments:</strong>{" "}
                    {student.assessmentCount}
                  </p>
                </div>

                {student.skills.length > 0 && (
                  <div className="skill-chips">
                    {student.skills.map((skill) => (
                      <span key={skill}>
                        {skill}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* AI MATCH RESULTS */}
      <section
        className="content-card"
        id="talent"
      >
        <div className="card-heading">
          <div>
            <span className="eyebrow">
              GEMINI MATCH ANALYSIS
            </span>
            <h2>Candidate matches</h2>
            <p>
              Matching is an advisory signal based on
              repository evidence, not an automated
              hiring decision.
            </p>
          </div>
        </div>

        {matches.length === 0 ? (
          <div className="empty-state">
            Choose “Find matches” on one of your job
            openings to compare eligible public student
            profiles.
          </div>
        ) : (
          <div className="match-list">
            {matches.map((match) => {
              const isSaved = shortlistItems.some(
                (item) =>
                  item.job_id === matchesJobId &&
                  item.student_id === match.studentId
              );

              return (
                <article
                  className="match-card"
                  key={match.studentId}
                >
                  <div className="match-main">
                    <div className="candidate-top">
                      <div className="avatar avatar-large">
                        {(
                          match.candidate?.name || "S"
                        ).slice(0, 1)}
                      </div>

                      <span className="score-chip">
                        {match.fitScore}% fit
                      </span>
                    </div>

                    <h3>
                      {match.candidate?.name || "Student"}
                    </h3>

                    <p>
                      <strong>Institution:</strong>{" "}
                      {match.candidate?.institutionName ||
                        "Independent / Not affiliated"}
                    </p>

                    <p>
                      {match.candidate?.headline}
                    </p>

                    <p>
                      {match.candidate?.repository}
                    </p>

                    <p className="match-rationale">
                      {match.rationale}
                    </p>

                    <div className="skill-chips">
                      {match.matchedSkills.map(
                        (skill) => (
                          <span
                            className="positive-chip"
                            key={skill}
                          >
                            ✓ {skill}
                          </span>
                        )
                      )}

                      {match.skillGaps.map((skill) => (
                        <span key={skill}>
                          {skill} · gap
                        </span>
                      ))}
                    </div>
                  </div>

                  <button
                    className="button button-outline button-small"
                    onClick={() =>
                      shortlist(match.studentId)
                    }
                    disabled={!!saving || isSaved}
                  >
                    {saving === match.studentId
                      ? "Saving…"
                      : isSaved
                        ? "Saved ✓"
                        : "Save candidate ☆"}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* SAVED CANDIDATES */}
      <section
        className="content-card"
        id="shortlist"
      >
        <div className="card-heading">
          <div>
            <span className="eyebrow">
              YOUR TALENT PIPELINE
            </span>
            <h2>Saved candidates</h2>
            <p>
              Keep track of candidates you have
              shortlisted across your openings.
            </p>
          </div>
        </div>

        {shortlistItems.length === 0 ? (
          <div className="empty-state">
            Candidates you save from an AI match will
            appear here.
          </div>
        ) : (
          <div className="simple-list">
            {shortlistItems.map((item) => (
              <article
                className="simple-row"
                key={item.id}
              >
                <div>
                  <b>{item.student_name}</b>
                  <p>{item.job_title}</p>
                  <small>
                    Saved{" "}
                    {new Date(
                      item.created_at
                    ).toLocaleDateString()}
                  </small>
                </div>

                <span className="tag">
                  {item.status}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}