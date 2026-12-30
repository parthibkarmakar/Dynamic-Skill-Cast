"use client";

import { useState } from "react";
import StatCard from "@/components/StatCard";
import CollegePlacementAnalytics from "@/components/CollegePlacementAnalytics";

type RecruiterJob = {
  id: string;
  title: string;
  requiredSkills: string[];
  location?: string;
  employmentType?: string;
};

type Recruiter = {
  id: string;
  name: string;
  headline: string;
  activeJobs: number;
  hiringDomains: string[];
  jobs: RecruiterJob[];
};

export default function CollegeWorkspace({
  institution,
  students: initialStudents,
  pendingRequests: initialPendingRequests = [],
  recruiterDirectory = [],
}: {
  institution: any;
  students: any[];
  pendingRequests?: any[];
  recruiterDirectory?: Recruiter[];
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(institution);
  const [students, setStudents] = useState(initialStudents);
  const [pendingRequests, setPendingRequests] = useState(
    initialPendingRequests,
  );
  const [requestBusy, setRequestBusy] = useState<string | null>(null);
  const [requestMessage, setRequestMessage] = useState("");
  const [shortlistBusy, setShortlistBusy] = useState<string | null>(null);
  const [shortlistMessage, setShortlistMessage] = useState("");
  const [selectedBatch, setSelectedBatch] = useState("all");
  const [removeBusy, setRemoveBusy] = useState<string | null>(null);
  const [removeMessage, setRemoveMessage] = useState("");

  const availableBatches = Array.from(
    new Set(
      students
        .map((student) => student.batch_year)
        .filter((year) => year !== null && year !== undefined && year !== "")
        .map(String),
    ),
  ).sort((a, b) => a.localeCompare(b));

  const filteredStudents =
    selectedBatch === "all"
      ? students
      : students.filter(
          (student) => String(student.batch_year) === selectedBatch,
        );

  const shortlistedCount = students.filter(
    (student) => student.is_shortlisted,
  ).length;

  // Only students who enabled institution analysis sharing
  // contribute to assessment statistics.
  const sharedStudents = students.filter(
    (student) => student.analysis_shared === true,
  );

  const totalSharedAnalyses = sharedStudents.reduce(
    (total, student) => total + (student.analysis_count || 0),
    0,
  );

  const studentsWithScores = sharedStudents.filter(
    (student) => typeof student.avg_score === "number",
  );

  const overallAverage = studentsWithScores.length
    ? Math.round(
        studentsWithScores.reduce(
          (total, student) => total + student.avg_score,
          0,
        ) / studentsWithScores.length,
      )
    : null;

  // Build batch statistics without including private assessments.
  const batches = students.reduce(
    (acc: any, student: any) => {
      const key = String(student.batch_year || "Not set");

      if (!acc[key]) {
        acc[key] = {
          year: key,
          count: 0,
          sharedCount: 0,
          scores: [],
        };
      }

      acc[key].count += 1;

      if (student.analysis_shared === true) {
        acc[key].sharedCount += 1;

        if (typeof student.avg_score === "number") {
          acc[key].scores.push(student.avg_score);
        }
      }

      return acc;
    },
    {} as Record<string, any>,
  );

  const batchRows = Object.values(batches)
    .map((batch: any) => ({
      ...batch,
      average: batch.scores.length
        ? Math.round(
            batch.scores.reduce(
              (total: number, score: number) => total + score,
              0,
            ) / batch.scores.length,
          )
        : null,
    }))
    .sort((a: any, b: any) => String(a.year).localeCompare(String(b.year)));

  // CREATE INSTITUTION
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/institutions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not create institution.");
      }

      setCreated(result.institution);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  // APPROVE / REJECT INSTITUTION JOIN REQUEST
  const reviewRequest = async (
    request: any,
    decision: "approved" | "rejected",
  ) => {
    const action = decision === "approved" ? "approve" : "reject";

    if (
      !window.confirm(
        `Are you sure you want to ${action} ${request.full_name}'s institution join request?`,
      )
    ) {
      return;
    }

    setRequestBusy(request.id);
    setRequestMessage("");

    try {
      const response = await fetch(
        `/api/college/institution-requests/${request.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            rejectionReason: null,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not process this request.");
      }

      setPendingRequests((current) =>
        current.filter((item: any) => item.id !== request.id),
      );

      setRequestMessage(
        decision === "approved"
          ? `${request.full_name} has been approved and added to your institution.`
          : `${request.full_name}'s request has been rejected.`,
      );

      // Reload server data so approved students appear in the directory.
      window.location.reload();
    } catch (err: any) {
      setRequestMessage(err.message);
    } finally {
      setRequestBusy(null);
    }
  };

  // SHORTLIST / REMOVE SHORTLIST
  const toggleShortlist = async (student: any) => {
    const nextStatus = !student.is_shortlisted;

    setShortlistBusy(student.id);
    setShortlistMessage("");

    try {
      const response = await fetch("/api/college/students/shortlist", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          studentId: student.id,
          shortlisted: nextStatus,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update shortlist.");
      }

      setStudents((current) =>
        current.map((item) =>
          item.id === student.id
            ? {
                ...item,
                is_shortlisted: nextStatus,
                shortlisted_at: nextStatus ? new Date().toISOString() : null,
              }
            : item,
        ),
      );

      setShortlistMessage(
        nextStatus
          ? `${student.full_name} has been shortlisted successfully.`
          : `${student.full_name} has been removed from the shortlist.`,
      );
    } catch (err: any) {
      setShortlistMessage(err.message);
    } finally {
      setShortlistBusy(null);
    }
  };

  // REMOVE STUDENT FROM INSTITUTION
  const removeStudent = async (student: any) => {
    const confirmed = window.confirm(
      `Remove ${student.full_name} from your institution? Their DSC account and assessment history will remain intact.`,
    );

    if (!confirmed) return;

    setRemoveBusy(student.id);
    setRemoveMessage("");

    try {
      const response = await fetch("/api/college/students/remove", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          studentId: student.id,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not remove student.");
      }

      setStudents((current) =>
        current.filter((item) => item.id !== student.id),
      );

      setRemoveMessage(
        `${student.full_name} has been removed from your institution.`,
      );
    } catch (err: any) {
      setRemoveMessage(err.message);
    } finally {
      setRemoveBusy(null);
    }
  };

  return (
    <div className="workspace-content">
      {/* PAGE HEADER */}
      <div className="page-heading">
        <div>
          <span className="eyebrow">COLLEGE / TPO WORKSPACE</span>
          <h1>Build a clearer view of talent.</h1>
          <p>
            Track student project evidence, technical strengths and readiness
            across your institution.
          </p>
        </div>

        <span className="status-pill">
          <i /> Approved workspace
        </span>
      </div>

      {/* INSTITUTION SETUP */}
      {!created ? (
        <section className="content-card narrow-card">
          <span className="eyebrow">GET STARTED</span>
          <h2>Create your institution workspace</h2>
          <p>
            Set up your institution profile first. You'll receive an invite code
            to share with students.
          </p>

          <form className="form-stack" onSubmit={create}>
            <div className="field">
              <label>Institution name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Institute of Engineering & Management"
                required
              />
            </div>

            {error && <p className="form-error">{error}</p>}

            <button className="button button-dark" disabled={busy}>
              {busy ? "Creating…" : "Create institution →"}
            </button>
          </form>
        </section>
      ) : (
        <>
          {/* INSTITUTION HERO */}
          <div className="institution-hero">
            <div>
              <span className="eyebrow eyebrow-light">INSTITUTION</span>
              <h2>{created.name}</h2>
              <p>Student cohort intelligence</p>
            </div>

            <div className="invite-code">
              <small>STUDENT INVITE CODE</small>
              <strong>{created.invite_code}</strong>
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard.writeText(created.invite_code)
                }
              >
                Copy code
              </button>
            </div>
          </div>

          {/* PENDING INSTITUTION JOIN REQUESTS */}
          <section className="content-card" id="pending-requests">
            <div className="card-heading">
              <div>
                <span className="eyebrow">INSTITUTION VERIFICATION</span>
                <h2>Pending student requests</h2>
                <p>
                  Review student academic information before approving
                  institution membership.
                </p>
              </div>

              <span className="tag">{pendingRequests.length} pending</span>
            </div>

            {requestMessage && (
              <p
                className={
                  requestMessage.toLowerCase().includes("approved") ||
                  requestMessage.toLowerCase().includes("rejected")
                    ? "form-success"
                    : "form-error"
                }
                role="status"
              >
                {requestMessage}
              </p>
            )}

            {pendingRequests.length === 0 ? (
              <div className="empty-state">
                No pending student requests at the moment.
              </div>
            ) : (
              <div className="network-grid">
                {pendingRequests.map((request: any) => (
                  <article className="network-card" key={request.id}>
                    <div className="network-card-icon">♙</div>

                    <div>
                      <h3>{request.full_name}</h3>
                      <p>{request.email || "Email unavailable"}</p>

                      <div className="network-job-titles">
                        <small>ACADEMIC INFORMATION</small>

                        <div className="network-job-item">
                          <p>
                            <strong>Institution:</strong>{" "}
                            {request.institution_name || "Not provided"}
                          </p>

                          <p>
                            <strong>Degree:</strong>{" "}
                            {request.degree || "Not provided"}
                          </p>

                          <p>
                            <strong>Department:</strong>{" "}
                            {request.department || "Not provided"}
                          </p>

                          <p>
                            <strong>University roll number:</strong>{" "}
                            {request.university_roll_number || "Not provided"}
                          </p>

                          <p>
                            <strong>Registration number:</strong>{" "}
                            {request.registration_number || "Not provided"}
                          </p>

                          <p>
                            <strong>Graduation year:</strong>{" "}
                            {request.graduation_year || "Not provided"}
                          </p>

                          <p>
                            <strong>Requested batch:</strong>{" "}
                            {request.batch_year}
                          </p>

                          <p>
                            <strong>Request submitted:</strong>{" "}
                            {new Date(request.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="role-row-actions">
                      <button
                        type="button"
                        className="button button-dark button-small"
                        disabled={requestBusy !== null}
                        onClick={() => reviewRequest(request, "approved")}
                      >
                        {requestBusy === request.id ? "Processing…" : "Approve"}
                      </button>

                      <button
                        type="button"
                        className="button button-outline button-small"
                        disabled={requestBusy !== null}
                        onClick={() => reviewRequest(request, "rejected")}
                      >
                        {requestBusy === request.id ? "Processing…" : "Reject"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* INSTITUTION STATISTICS */}
          <div className="stats-grid">
            <StatCard
              label="Enrolled students"
              value={students.length}
              caption="Students joined using your code"
              glyph="♧"
            />

            <StatCard
              label="Shortlisted students"
              value={shortlistedCount}
              caption="Eligible for recruiter matching"
              glyph="✓"
            />

            <StatCard
              label="Shared assessments"
              value={totalSharedAnalyses}
              caption={`${sharedStudents.length} students enabled sharing`}
              glyph="⌘"
            />

            <StatCard
              label="Average readiness"
              value={overallAverage !== null ? `${overallAverage}/100` : "—"}
              caption={
                studentsWithScores.length
                  ? `Based on ${studentsWithScores.length} sharing students`
                  : "No shared assessment scores"
              }
              glyph="◈"
            />
          </div>

          {/* PLACEMENT & HIRING ANALYTICS */}
          <CollegePlacementAnalytics />

          {/* BATCH INSIGHTS */}
          <section className="content-card" id="insights">
            <div className="card-heading">
              <div>
                <span className="eyebrow">BATCH-WISE INSIGHTS</span>
                <h2>Readiness by graduating batch</h2>
                <p>
                  Only student-authorized repository assessments contribute to
                  these statistics. Private assessments are excluded.
                </p>
              </div>
            </div>

            {batchRows.length === 0 ? (
              <div className="empty-state">
                Batch insights will appear when students join your institution.
              </div>
            ) : (
              <div className="batch-grid">
                {batchRows.map((batch: any) => (
                  <article className="batch-card" key={batch.year}>
                    <span>CLASS OF {batch.year}</span>

                    <strong>{batch.count}</strong>

                    <small>
                      {batch.average !== null
                        ? `Average readiness ${batch.average}/100`
                        : "No shared assessment scores"}
                    </small>

                    <small>
                      {batch.sharedCount} of {batch.count} students sharing
                      assessments
                    </small>

                    <div className="batch-track">
                      <i
                        style={{
                          width: `${batch.average ?? 0}%`,
                        }}
                      />
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* STUDENT DIRECTORY */}
          <section className="content-card" id="students">
            <div className="card-heading">
              <div>
                <span className="eyebrow">STUDENT COHORT</span>
                <h2>Student directory</h2>
                <p>
                  Invite students with your code. Students choose to join; they
                  are not added automatically. Assessment sharing is controlled
                  separately by each student.
                </p>
              </div>
            </div>

            {/* BATCH FILTER */}
            <div
              className="field"
              style={{ maxWidth: "280px", marginBottom: "20px" }}
            >
              <label htmlFor="student-batch-filter">
                Filter by graduation batch
              </label>

              <select
                id="student-batch-filter"
                value={selectedBatch}
                onChange={(e) => setSelectedBatch(e.target.value)}
              >
                <option value="all">All batches</option>

                {availableBatches.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>

            {shortlistMessage && (
              <p
                className={
                  shortlistMessage.toLowerCase().includes("successfully") ||
                  shortlistMessage.toLowerCase().includes("removed")
                    ? "form-success"
                    : "form-error"
                }
                role="status"
              >
                {shortlistMessage}
              </p>
            )}

            {removeMessage && (
              <p
                className={
                  removeMessage.includes("removed")
                    ? "form-success"
                    : "form-error"
                }
                role="status"
              >
                {removeMessage}
              </p>
            )}

            {students.length === 0 ? (
              <div className="empty-state">
                No students have joined yet. Share the invite code with your
                students.
              </div>
            ) : (
              <div className="table-wrap">
                <p>
                  Showing <strong>{filteredStudents.length}</strong> of{" "}
                  <strong>{students.length}</strong> students
                </p>

                <table>
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Projects assessed</th>
                      <th>Graduation batch</th>
                      <th>Avg. readiness</th>
                      <th>Shortlist status</th>
                      <th>Joined</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredStudents.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          style={{
                            textAlign: "center",
                            padding: "24px",
                          }}
                        >
                          No students found in this batch.
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((student: any) => (
                        <tr key={student.id}>
                          <td>
                            <b>{student.full_name}</b>
                            <small>{student.email}</small>
                          </td>

                          <td>
                            {student.analysis_shared
                              ? (student.analysis_count ?? 0)
                              : "Private"}
                          </td>

                          <td>{student.batch_year || "—"}</td>

                          <td>
                            {student.analysis_shared ? (
                              student.avg_score !== null &&
                              student.avg_score !== undefined ? (
                                <span className="score-chip">
                                  {student.avg_score}/100
                                </span>
                              ) : (
                                "No assessments"
                              )
                            ) : (
                              <span className="tag">Private</span>
                            )}
                          </td>

                          <td>
                            {student.is_shortlisted ? (
                              <span className="status-pill">
                                <i /> Shortlisted
                              </span>
                            ) : (
                              <span className="tag">Not shortlisted</span>
                            )}
                          </td>

                          <td>
                            {student.joined_at
                              ? new Date(student.joined_at).toLocaleDateString()
                              : "—"}
                          </td>

                          <td>
                            <div className="role-row-actions">
                              <button
                                type="button"
                                className={
                                  student.is_shortlisted
                                    ? "button button-secondary"
                                    : "button button-dark"
                                }
                                disabled={
                                  shortlistBusy !== null || removeBusy !== null
                                }
                                onClick={() => toggleShortlist(student)}
                              >
                                {shortlistBusy === student.id
                                  ? "Updating…"
                                  : student.is_shortlisted
                                    ? "Remove shortlist"
                                    : "Shortlist"}
                              </button>

                              <button
                                type="button"
                                className="button button-outline"
                                disabled={
                                  removeBusy !== null || shortlistBusy !== null
                                }
                                onClick={() => removeStudent(student)}
                              >
                                {removeBusy === student.id
                                  ? "Removing…"
                                  : "Remove student"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* RECRUITER DIRECTORY */}
          <section className="content-card" id="recruiters">
            <div className="card-heading">
              <div>
                <span className="eyebrow">DYNAMIC SKILL-CAST NETWORK</span>
                <h2>Recruiters on DSC</h2>
                <p>
                  Discover approved recruiters registered on Dynamic Skill-Cast
                  and explore their active hiring requirements.
                </p>
              </div>

              <span className="tag">
                {recruiterDirectory.length} registered
              </span>
            </div>

            {recruiterDirectory.length === 0 ? (
              <div className="empty-state">
                No approved recruiters are currently registered on Dynamic
                Skill-Cast.
              </div>
            ) : (
              <div className="network-grid">
                {recruiterDirectory.map((recruiter) => (
                  <article className="network-card" key={recruiter.id}>
                    <div className="network-card-icon">♙</div>

                    <div>
                      <h3>{recruiter.name}</h3>

                      {recruiter.headline && <p>{recruiter.headline}</p>}

                      <p>
                        <strong>{recruiter.activeJobs}</strong> active job
                        openings
                      </p>
                    </div>

                    {recruiter.jobs.length > 0 && (
                      <div className="network-job-titles">
                        <small>Currently hiring for</small>

                        {recruiter.jobs.map((job) => (
                          <div className="network-job-item" key={job.id}>
                            <b>{job.title}</b>

                            {job.location && <small>{job.location}</small>}

                            {job.employmentType && (
                              <small>{job.employmentType}</small>
                            )}

                            {job.requiredSkills.length > 0 && (
                              <div className="skill-chips">
                                {job.requiredSkills.map((skill) => (
                                  <span key={skill}>{skill}</span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {recruiter.hiringDomains.length > 0 && (
                      <div className="skill-chips">
                        {recruiter.hiringDomains.map((skill) => (
                          <span key={skill}>{skill}</span>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
