
"use client";

import { useEffect, useState } from "react";

type Application = {
  id: string;
  job_id: string;
  student_id: string;
  student_name: string;
  student_headline: string;
  job_title: string;
  cover_letter: string | null;
  status: string;
  created_at: string;
};

const statuses = [
  { value: "submitted", label: "New application" },
  { value: "reviewing", label: "Under review" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "interviewed", label: "Interview stage" },
  { value: "selected", label: "Selected" },
  { value: "rejected", label: "Rejected" },
];

export default function RecruiterApplicationsPanel() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    let cancelled = false;

    async function fetchApplications() {
      try {
        const response = await fetch("/api/applications", {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load applications.");
        }

        if (!cancelled) {
          setApplications(data.applications || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load applications."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchApplications();

    return () => {
      cancelled = true;
    };
  }, []);

  const updateStatus = async (
    applicationId: string,
    status: string
  ) => {
    setUpdating(applicationId);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId, status }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not update application.");
      }

      setApplications((previous) =>
        previous.map((application) =>
          application.id === applicationId
            ? { ...application, status }
            : application
        )
      );

      setNotice("Application status updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update application."
      );
    } finally {
      setUpdating("");
    }
  };

  const filteredApplications =
    filter === "all"
      ? applications
      : applications.filter((application) => application.status === filter);

  const countFor = (status: string) =>
    applications.filter((application) => application.status === status).length;

  return (
    <section
      className="content-card recruiter-applications"
      id="recruiter-applications"
    >
      <div className="card-heading">
        <div>
          <span className="eyebrow">HIRING PIPELINE</span>
          <h2>Job applications</h2>
          <p>
            Review incoming applications and manage candidates throughout
            your recruitment process.
          </p>
        </div>
      </div>

      {error && (
        <p className="form-error application-feedback" role="alert">
          {error}
        </p>
      )}

      {notice && (
        <p className="form-success application-feedback" role="status">
          {notice}
        </p>
      )}

      <div className="application-summary-grid">
        {[
          { label: "Total applications", value: applications.length },
          { label: "New", value: countFor("submitted") },
          { label: "Reviewing", value: countFor("reviewing") },
          { label: "Shortlisted", value: countFor("shortlisted") },
          { label: "Selected", value: countFor("selected") },
        ].map((item) => (
          <div className="application-summary" key={item.label}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
          </div>
        ))}
      </div>

      <div className="field" style={{ maxWidth: 280, marginBottom: 20 }}>
        <label htmlFor="application-filter">Filter applications</label>
        <select
          id="application-filter"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="all">All applications</option>
          {statuses.map((status) => (
            <option key={status.value} value={status.value}>
              {status.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="candidate-empty-state">
          Loading applications...
        </div>
      ) : filteredApplications.length === 0 ? (
        <div className="candidate-empty-state">
          <strong>No applications found</strong>
          <p>
            {applications.length === 0
              ? "Applications submitted to your published jobs will appear here."
              : "No applications match the selected status."}
          </p>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 13 }}>
          {filteredApplications.map((application) => (
            <article className="application-card" key={application.id}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 14,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <h3>{application.student_name}</h3>

                  {application.student_headline && (
                    <p className="application-headline">
                      {application.student_headline}
                    </p>
                  )}

                  <div className="application-meta">
                    <span>
                      Applied for: <strong>{application.job_title}</strong>
                    </span>
                    <span>
                      Received{" "}
                      {new Date(application.created_at).toLocaleDateString(
                        "en-IN",
                        {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        }
                      )}
                    </span>
                  </div>
                </div>

                <span className="application-status-badge">
                  {statuses.find(
                    (item) => item.value === application.status
                  )?.label || application.status}
                </span>
              </div>

              <div className="cover-letter-box">
                <strong>Cover letter</strong>
                <p>
                  {application.cover_letter ||
                    "The student did not provide a cover letter."}
                </p>
              </div>

              <div className="field application-status-field">
                <label htmlFor={`status-${application.id}`}>
                  Update application status
                </label>

                <select
                  id={`status-${application.id}`}
                  value={application.status}
                  disabled={updating === application.id}
                  onChange={(event) =>
                    updateStatus(application.id, event.target.value)
                  }
                >
                  {statuses.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>

                {updating === application.id && (
                  <small>Updating status...</small>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
