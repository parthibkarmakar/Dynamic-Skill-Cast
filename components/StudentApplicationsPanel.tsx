"use client";

import { useEffect, useState } from "react";

type Job = {
  id: string;
  title: string;
  description: string;
  required_skills: string[];
  location: string | null;
  employment_type: string | null;
  recruiter_name: string;
  created_at: string;
};

type Application = {
  id: string;
  job_id: string;
  status: string;
  cover_letter: string | null;
  created_at: string;
};

const statusLabels: Record<string, string> = {
  submitted: "Application submitted",
  reviewing: "Under review",
  shortlisted: "Shortlisted",
  interviewed: "Interview stage",
  selected: "Selected",
  rejected: "Not selected",
};

export default function StudentApplicationsPanel() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [coverLetters, setCoverLetters] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  

  useEffect(() => {
    let cancelled = false;

    const fetchApplications = async () => {
      try {
        const response = await fetch("/api/applications", {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load job openings.");
        }

        if (!cancelled) {
          setJobs(data.jobs || []);
          setApplications(data.applications || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load applications.",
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

  const apply = async (jobId: string) => {
    setApplying(jobId);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/applications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          jobId,
          coverLetter: coverLetters[jobId] || "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not submit your application.");
      }

      setApplications((previous) => [data.application, ...previous]);

      setCoverLetters((previous) => ({
        ...previous,
        [jobId]: "",
      }));

      setNotice("Your application has been submitted successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit application.",
      );
    } finally {
      setApplying("");
    }
  };

  const appliedJobIds = new Set(
    applications.map((application) => application.job_id),
  );

  return (
    <section className="content-card" id="student-applications">
      <div className="card-heading">
        <div>
          <span className="eyebrow">CAREER OPPORTUNITIES</span>
          <h2>Explore jobs and apply</h2>
          <p>
            Discover active openings and track the progress of your applications
            in one place.
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" style={{ color: "#ef4444", marginBottom: 16 }}>
          {error}
        </p>
      )}

      {notice && <p style={{ color: "#a78bfa", marginBottom: 16 }}>{notice}</p>}

      <div style={{ marginBottom: 28 }}>
        <h3 style={{ marginBottom: 14 }}>Available openings</h3>

        {loading ? (
          <p>Loading available jobs...</p>
        ) : jobs.length === 0 ? (
          <p>No active job openings are available right now.</p>
        ) : (
          <div style={{ display: "grid", gap: 16 }}>
            {jobs.map((job) => {
              const alreadyApplied = appliedJobIds.has(job.id);

              return (
                <article
                  key={job.id}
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
                      <h3 style={{ margin: "0 0 6px" }}>{job.title}</h3>
                      <p style={{ margin: 0, opacity: 0.75 }}>
                        {job.recruiter_name}
                      </p>
                    </div>

                    <span className="status-pill">
                      {alreadyApplied ? "Applied" : "Open"}
                    </span>
                  </div>

                  <p style={{ lineHeight: 1.65, marginTop: 14 }}>
                    {job.description}
                  </p>

                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      flexWrap: "wrap",
                      marginBottom: 12,
                      opacity: 0.8,
                      fontSize: 13,
                    }}
                  >
                    {job.location && <span>📍 {job.location}</span>}
                    {job.employment_type && (
                      <span>💼 {job.employment_type}</span>
                    )}
                  </div>

                  {job.required_skills?.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 8,
                        marginBottom: 16,
                      }}
                    >
                      {job.required_skills.map((skill) => (
                        <span
                          key={skill}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 20,
                            background: "rgba(139,92,246,0.12)",
                            fontSize: 12,
                          }}
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  {!alreadyApplied && (
                    <>
                      <label
                        htmlFor={`cover-${job.id}`}
                        style={{
                          display: "block",
                          marginBottom: 7,
                          fontSize: 13,
                        }}
                      >
                        Cover letter (optional)
                      </label>

                      <textarea
                        id={`cover-${job.id}`}
                        rows={3}
                        maxLength={3000}
                        value={coverLetters[job.id] || ""}
                        onChange={(event) =>
                          setCoverLetters((previous) => ({
                            ...previous,
                            [job.id]: event.target.value,
                          }))
                        }
                        placeholder="Briefly introduce yourself and explain why you're interested..."
                        style={{
                          width: "100%",
                          boxSizing: "border-box",
                          marginBottom: 12,
                        }}
                      />

                      <button
                        type="button"
                        className="primary-button"
                        disabled={applying === job.id}
                        onClick={() => apply(job.id)}
                      >
                        {applying === job.id ? "Submitting..." : "Apply now"}
                      </button>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h3 style={{ marginBottom: 14 }}>My applications</h3>

        {loading ? (
          <p>Loading your applications...</p>
        ) : applications.length === 0 ? (
          <p>You haven't applied for any jobs yet.</p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {applications.map((application) => {
              const job = jobs.find((item) => item.id === application.job_id);

              return (
                <div
                  key={application.id}
                  style={{
                    padding: 14,
                    border: "1px solid rgba(167,139,250,0.18)",
                    borderRadius: 12,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <strong>{job?.title || "Job application"}</strong>
                    <p
                      style={{ margin: "5px 0 0", opacity: 0.7, fontSize: 13 }}
                    >
                      Applied{" "}
                      {new Date(application.created_at).toLocaleDateString()}
                    </p>
                  </div>

                  <span className="status-pill">
                    {statusLabels[application.status] || application.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
