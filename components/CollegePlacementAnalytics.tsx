
"use client";

import { useEffect, useState } from "react";

type AnalyticsData = {
  institution: {
    id: string;
    name: string;
  } | null;
  overview: {
    totalStudents: number;
    placedStudents: number;
    placementRate: number;
    totalApplications: number;
    activeJobs: number;
  };
  pipeline: {
    status: string;
    count: number;
  }[];
  batches: {
    year: string;
    totalStudents: number;
    placedStudents: number;
    placementRate: number;
  }[];
  jobs: {
    id: string;
    title: string;
    recruiter: string;
    applications: number;
    selected: number;
  }[];
  recruiters: {
    id: string;
    name: string;
    applications: number;
    selected: number;
    jobs: number;
  }[];
};

const STATUS_LABELS: Record<string, string> = {
  submitted: "Submitted",
  reviewing: "Reviewing",
  shortlisted: "Shortlisted",
  interviewed: "Interviewed",
  selected: "Selected",
  rejected: "Rejected",
};

export default function CollegePlacementAnalytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadAnalytics() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch("/api/college/analytics", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Unable to load placement analytics.",
          );
        }

        if (active) {
          setData(result);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load placement analytics.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadAnalytics();

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <section className="content-card" id="placement-analytics">
        <span className="eyebrow">PLACEMENT INTELLIGENCE</span>
        <h2>Placement & hiring analytics</h2>
        <div className="empty-state">Loading placement analytics…</div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="content-card" id="placement-analytics">
        <span className="eyebrow">PLACEMENT INTELLIGENCE</span>
        <h2>Placement & hiring analytics</h2>
        <p className="form-error" role="alert">{error}</p>
        <button
          type="button"
          className="button button-dark"
          onClick={() => window.location.reload()}
        >
          Reload dashboard
        </button>
      </section>
    );
  }

  if (!data) return null;

  const { overview, pipeline, batches, jobs, recruiters } = data;

  const maxPipeline = Math.max(
    1,
    ...pipeline.map((item) => item.count),
  );

  return (
    <section className="content-card" id="placement-analytics">
      <div className="card-heading">
        <div>
          <span className="eyebrow">PLACEMENT INTELLIGENCE</span>
          <h2>Placement & hiring analytics</h2>
          <p>
            Track student placement outcomes and hiring activity
            across your institution.
          </p>
        </div>
        <span className="tag">Live data</span>
      </div>

      {/* OVERVIEW */}
      <div className="stats-grid">
        <div className="stat-card">
          <span className="eyebrow">ENROLLED STUDENTS</span>
          <strong>{overview.totalStudents}</strong>
          <small>Students in your institution</small>
        </div>

        <div className="stat-card">
          <span className="eyebrow">PLACED STUDENTS</span>
          <strong>{overview.placedStudents}</strong>
          <small>At least one selected application</small>
        </div>

        <div className="stat-card">
          <span className="eyebrow">PLACEMENT RATE</span>
          <strong>{overview.placementRate}%</strong>
          <small>Selected students / enrolled students</small>
        </div>

        <div className="stat-card">
          <span className="eyebrow">TOTAL APPLICATIONS</span>
          <strong>{overview.totalApplications}</strong>
          <small>Applications submitted by your students</small>
        </div>
      </div>

      {/* PLACEMENT RATE VISUAL */}
      <div style={{ marginTop: "28px" }}>
        <div className="card-heading">
          <div>
            <h3>Overall placement progress</h3>
            <p>
              {overview.placedStudents} of {overview.totalStudents} enrolled
              students have a selected application.
            </p>
          </div>
          <strong>{overview.placementRate}%</strong>
        </div>

        <div
          style={{
            width: "100%",
            height: "12px",
            borderRadius: "20px",
            background: "rgba(120, 100, 160, 0.16)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${Math.min(100, overview.placementRate)}%`,
              height: "100%",
              borderRadius: "20px",
              background: "linear-gradient(90deg, #7138d8, #d33eaa)",
              transition: "width 300ms ease",
            }}
          />
        </div>
      </div>

      {/* HIRING PIPELINE */}
      <div style={{ marginTop: "36px" }}>
        <div className="card-heading">
          <div>
            <span className="eyebrow">APPLICATION FUNNEL</span>
            <h3>Hiring pipeline</h3>
            <p>Application counts grouped by their current status.</p>
          </div>
        </div>

        <div style={{ display: "grid", gap: "16px" }}>
          {pipeline.map((item) => (
            <div key={item.status}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "12px",
                  marginBottom: "7px",
                }}
              >
                <strong>
                  {STATUS_LABELS[item.status] || item.status}
                </strong>
                <strong>{item.count}</strong>
              </div>

              <div
                style={{
                  height: "9px",
                  background: "rgba(120, 100, 160, 0.14)",
                  borderRadius: "20px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${(item.count / maxPipeline) * 100}%`,
                    height: "100%",
                    background:
                      item.status === "selected"
                        ? "#269b70"
                        : item.status === "rejected"
                          ? "#d65a68"
                          : "linear-gradient(90deg, #7138d8, #d33eaa)",
                    borderRadius: "20px",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* BATCH-WISE PLACEMENTS */}
      <div style={{ marginTop: "40px" }}>
        <div className="card-heading">
          <div>
            <span className="eyebrow">GRADUATING COHORTS</span>
            <h3>Batch-wise placement performance</h3>
            <p>
              Placement rate is calculated using students with at least one
              selected application.
            </p>
          </div>
        </div>

        {batches.length === 0 ? (
          <div className="empty-state">
            No batch information is available yet.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Graduation batch</th>
                  <th>Total students</th>
                  <th>Placed students</th>
                  <th>Placement rate</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => (
                  <tr key={batch.year}>
                    <td><strong>{batch.year}</strong></td>
                    <td>{batch.totalStudents}</td>
                    <td>{batch.placedStudents}</td>
                    <td>
                      <span className="score-chip">
                        {batch.placementRate}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* JOB PERFORMANCE */}
      <div style={{ marginTop: "40px" }}>
        <div className="card-heading">
          <div>
            <span className="eyebrow">HIRING ACTIVITY</span>
            <h3>Job-wise application performance</h3>
            <p>Job openings that have received applications from your students.</p>
          </div>
        </div>

        {jobs.length === 0 ? (
          <div className="empty-state">
            No applications have been submitted to job openings yet.
          </div>
        ) : (
          <div className="network-grid">
            {jobs.map((job) => (
              <article className="network-card" key={job.id}>
                <div>
                  <h3>{job.title}</h3>
                  <p>{job.recruiter}</p>
                </div>

                <div className="skill-chips">
                  <span>{job.applications} applications</span>
                  <span>{job.selected} selected</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* RECRUITER PERFORMANCE */}
      <div style={{ marginTop: "40px" }}>
        <div className="card-heading">
          <div>
            <span className="eyebrow">RECRUITER ENGAGEMENT</span>
            <h3>Recruiter activity</h3>
            <p>Recruiter hiring activity involving your students.</p>
          </div>
        </div>

        {recruiters.length === 0 ? (
          <div className="empty-state">
            Recruiter activity will appear when your students apply for jobs.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Recruiter</th>
                  <th>Jobs</th>
                  <th>Applications</th>
                  <th>Selected</th>
                </tr>
              </thead>
              <tbody>
                {recruiters.map((recruiter) => (
                  <tr key={recruiter.id}>
                    <td><strong>{recruiter.name}</strong></td>
                    <td>{recruiter.jobs}</td>
                    <td>{recruiter.applications}</td>
                    <td>{recruiter.selected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
