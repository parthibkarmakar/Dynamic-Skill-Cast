
"use client";

import { useEffect, useState } from "react";

type AnalyticsData = {
  recruitment: {
    totalApplications: number;
    submitted: number;
    reviewing: number;
    shortlisted: number;
    interviewed: number;
    selected: number;
    rejected: number;
  };
  jobs: {
    total: number;
    active: number;
    inactive: number;
  };
  monthlyActivity: {
    month: string;
    applications: number;
    jobs: number;
  }[];
  topJobs: {
    id: string;
    title: string;
    isActive: boolean;
    applications: number;
  }[];
};

export default function AdminAnalytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadAnalytics() {
      try {
        const response = await fetch("/api/admin/analytics", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to load analytics.");
        }

        if (!cancelled) {
          setData(result);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load analytics."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <section className="content-card admin-analytics">
        <div className="empty-state">Loading platform analytics...</div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="content-card admin-analytics">
        <div className="form-error">
          {error || "Analytics data unavailable."}
        </div>
      </section>
    );
  }

  const pipeline = [
    { label: "Submitted", value: data.recruitment.submitted },
    { label: "Reviewing", value: data.recruitment.reviewing },
    { label: "Shortlisted", value: data.recruitment.shortlisted },
    { label: "Interviewed", value: data.recruitment.interviewed },
    { label: "Selected", value: data.recruitment.selected },
    { label: "Rejected", value: data.recruitment.rejected },
  ];

  const maxActivity = Math.max(
    1,
    ...data.monthlyActivity.map((item) =>
      Math.max(item.applications, item.jobs)
    )
  );

  return (
    <section className="admin-analytics">
      <div className="admin-analytics-heading">
        <div>
          <span className="eyebrow">PLATFORM PERFORMANCE</span>
          <h2>Recruitment analytics</h2>
          <p>
            Platform-wide application activity and hiring progress.
          </p>
        </div>
        <span className="analytics-live-badge">Live database data</span>
      </div>

      <div className="analytics-summary-grid">
        <article className="analytics-summary-card">
          <span>Total applications</span>
          <strong>{data.recruitment.totalApplications}</strong>
          <small>All submitted applications</small>
        </article>

        <article className="analytics-summary-card">
          <span>Shortlisted</span>
          <strong>{data.recruitment.shortlisted}</strong>
          <small>Applications shortlisted</small>
        </article>

        <article className="analytics-summary-card">
          <span>Selected</span>
          <strong>{data.recruitment.selected}</strong>
          <small>Successful applications</small>
        </article>

        <article className="analytics-summary-card">
          <span>Active jobs</span>
          <strong>{data.jobs.active}</strong>
          <small>Out of {data.jobs.total} total jobs</small>
        </article>
      </div>

      <div className="analytics-panels-grid">
        <article className="analytics-panel">
          <div className="analytics-panel-heading">
            <div>
              <h3>Application pipeline</h3>
              <p>Current status of all applications</p>
            </div>
          </div>

          <div className="analytics-pipeline">
            {pipeline.map((item) => {
              const percentage =
                data.recruitment.totalApplications > 0
                  ? (item.value /
                      data.recruitment.totalApplications) *
                    100
                  : 0;

              return (
                <div className="pipeline-item" key={item.label}>
                  <div className="pipeline-label">
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                  </div>

                  <div className="pipeline-track">
                    <span style={{ width: `${percentage}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        <article className="analytics-panel">
          <div className="analytics-panel-heading">
            <div>
              <h3>Monthly activity</h3>
              <p>Last six months of platform activity</p>
            </div>
          </div>

          <div className="analytics-legend">
            <span><i className="legend-applications" /> Applications</span>
            <span><i className="legend-jobs" /> Job postings</span>
          </div>

          <div className="analytics-chart">
            {data.monthlyActivity.map((item) => (
              <div className="analytics-chart-column" key={item.month}>
                <div className="analytics-bars">
                  <div
                    className="analytics-bar analytics-bar-applications"
                    style={{
                      height: `${Math.max(
                        item.applications > 0 ? 5 : 0,
                        (item.applications / maxActivity) * 125
                      )}px`,
                    }}
                    title={`${item.applications} applications`}
                  />

                  <div
                    className="analytics-bar analytics-bar-jobs"
                    style={{
                      height: `${Math.max(
                        item.jobs > 0 ? 5 : 0,
                        (item.jobs / maxActivity) * 125
                      )}px`,
                    }}
                    title={`${item.jobs} job postings`}
                  />
                </div>

                <span>{item.month}</span>
              </div>
            ))}
          </div>
        </article>
      </div>

      <article className="analytics-panel analytics-top-jobs">
        <div className="analytics-panel-heading">
          <div>
            <h3>Top-performing job postings</h3>
            <p>Jobs ranked by number of received applications</p>
          </div>
        </div>

        {data.topJobs.length === 0 ? (
          <div className="empty-state">
            No job applications have been received yet.
          </div>
        ) : (
          <div className="analytics-job-list">
            {data.topJobs.map((job, index) => (
              <div className="analytics-job-row" key={job.id}>
                <span className="analytics-job-rank">
                  {String(index + 1).padStart(2, "0")}
                </span>

                <div className="analytics-job-info">
                  <strong>{job.title}</strong>
                  <small>
                    {job.isActive ? "Active posting" : "Inactive posting"}
                  </small>
                </div>

                <div className="analytics-job-count">
                  <strong>{job.applications}</strong>
                  <small>Applications</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </article>
    </section>
  );
}
