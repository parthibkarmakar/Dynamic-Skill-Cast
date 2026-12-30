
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

    const fetchApplications = async () => {
      try {
        const response = await fetch("/api/applications", {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error || "Could not load applications."
          );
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
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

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
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          applicationId,
          status,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not update application."
        );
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
      : applications.filter(
          (application) => application.status === filter
        );

  const countFor = (status: string) =>
    applications.filter(
      (application) => application.status === status
    ).length;

  return (
    <section className="content-card" id="recruiter-applications">
      <div className="card-heading">
        <div>
          <span className="eyebrow">HIRING PIPELINE</span>
          <h2>Job applications</h2>
          <p>
            Review incoming applications and manage candidates
            throughout your recruitment process.
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" style={{ color: "#ef4444", marginBottom: 16 }}>
          {error}
        </p>
      )}

      {notice && (
        <p style={{ color: "#a78bfa", marginBottom: 16 }}>
          {notice}
        </p>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
          gap: 10,
          marginBottom: 22,
        }}
      >
        {[
          { label: "Total", value: applications.length },
          { label: "New", value: countFor("submitted") },
          { label: "Reviewing", value: countFor("reviewing") },
          { label: "Shortlisted", value: countFor("shortlisted") },
          { label: "Selected", value: countFor("selected") },
        ].map((item) => (
          <div
            key={item.label}
            style={{
              padding: 14,
              border: "1px solid rgba(167,139,250,0.2)",
              borderRadius: 12,
              background: "rgba(255,255,255,0.025)",
            }}
          >
            <p style={{ margin: 0, fontSize: 12, opacity: 0.7 }}>
              {item.label}
            </p>
            <strong style={{ display: "block", fontSize: 23, marginTop: 5 }}>
              {item.value}
            </strong>
          </div>
        ))}
      </div>

      <div className="field" style={{ maxWidth: 260, marginBottom: 18 }}>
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
        <p>Loading applications...</p>
      ) : filteredApplications.length === 0 ? (
        <div
          style={{
            padding: 24,
            textAlign: "center",
            border: "1px dashed rgba(167,139,250,0.25)",
            borderRadius: 12,
          }}
        >
          <h3 style={{ marginTop: 0 }}>No applications found</h3>
          <p style={{ marginBottom: 0, opacity: 0.7 }}>
            {applications.length === 0
              ? "Applications submitted to your published jobs will appear here."
              : "No applications match the selected status."}
          </p>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {filteredApplications.map((application) => (
            <article
              key={application.id}
              style={{
                padding: 18,
                border: "1px solid rgba(167,139,250,0.2)",
                borderRadius: 14,
                background: "rgba(255,255,255,0.025)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <h3 style={{ margin: "0 0 5px" }}>
                    {application.student_name}
                  </h3>

                  {application.student_headline && (
                    <p style={{ margin: "0 0 8px", opacity: 0.75 }}>
                      {application.student_headline}
                    </p>
                  )}

                  <p style={{ margin: 0, fontSize: 13, opacity: 0.75 }}>
                    Applied for: {application.job_title}
                  </p>

                  <p style={{ margin: "5px 0 0", fontSize: 12, opacity: 0.6 }}>
                    Received{" "}
                    {new Date(application.created_at).toLocaleDateString()}
                  </p>
                </div>

                <span className="status-pill">
                  {statuses.find(
                    (item) => item.value === application.status
                  )?.label || application.status}
                </span>
              </div>

              <div
                style={{
                  marginTop: 16,
                  padding: 14,
                  borderRadius: 10,
                  background: "rgba(0,0,0,0.12)",
                }}
              >
                <strong style={{ fontSize: 13 }}>Cover letter</strong>
                <p
                  style={{
                    margin: "8px 0 0",
                    lineHeight: 1.65,
                    whiteSpace: "pre-wrap",
                    opacity: application.cover_letter ? 0.9 : 0.6,
                  }}
                >
                  {application.cover_letter ||
                    "The student did not provide a cover letter."}
                </p>
              </div>

              <div
                className="field"
                style={{ maxWidth: 280, marginTop: 16, marginBottom: 0 }}
              >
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
