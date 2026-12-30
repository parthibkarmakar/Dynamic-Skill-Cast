"use client";

import { useCallback, useEffect, useState } from "react";

type ProfileChangeRequest = {
  id: string;
  user_id: string;
  role: "college" | "recruiter";
  proposed_data: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
  profile: {
    id: string;
    full_name: string | null;
    headline: string | null;
    role: string;
    account_status: string;
    is_suspended: boolean;
  } | null;
  currentApplication: {
    organization_name: string | null;
    website_url: string | null;
    linkedin_company_url: string | null;
    applicant_linkedin_url: string | null;
    designation: string | null;
    location: string | null;
    application_status: string;
  } | null;
};

const fields = [
  ["full_name", "Account name"],
  ["headline", "Headline"],
  ["organization_name", "Organization"],
  ["website_url", "Website"],
  ["linkedin_company_url", "Company LinkedIn"],
  ["applicant_linkedin_url", "Applicant LinkedIn"],
  ["designation", "Designation"],
  ["location", "Location"],
] as const;

function displayValue(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return "Not provided";
  return value;
}

export default function AdminProfileChangeRequests() {
  const [requests, setRequests] = useState<ProfileChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [rejectionReasons, setRejectionReasons] = useState<
    Record<string, string>
  >({});

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/profile-change-requests", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not load profile-change requests.",
        );
      }

      setRequests(result.requests || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading requests.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadInitialRequests = async () => {
      try {
        const response = await fetch("/api/admin/profile-change-requests", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Could not load profile-change requests.",
          );
        }

        if (!cancelled) {
          setRequests(result.requests || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load profile-change requests.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadInitialRequests();

    return () => {
      cancelled = true;
    };
  }, []);

  async function reviewRequest(
    requestId: string,
    decision: "approved" | "rejected",
  ) {
    const reason = rejectionReasons[requestId]?.trim() || "";

    if (decision === "rejected" && !reason) {
      setError("Please enter a rejection reason before rejecting.");
      return;
    }

    const confirmed = window.confirm(
      decision === "approved"
        ? "Approve and apply these profile changes?"
        : "Reject this profile-change request?",
    );

    if (!confirmed) return;

    setBusyId(requestId);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/profile-change-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          decision,
          reason,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not review this request.");
      }

      setSuccess(result.message || "Request reviewed successfully.");
      await loadRequests();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while reviewing this request.",
      );
    } finally {
      setBusyId(null);
    }
  }

  const pendingRequests = requests.filter(
    (request) => request.status === "pending",
  );

  const reviewedRequests = requests.filter(
    (request) => request.status !== "pending",
  );

  return (
    <section className="content-card" id="profile-change-requests">
      <div className="card-heading">
        <div>
          <span className="eyebrow">ADMINISTRATOR REVIEW</span>
          <h2>Profile change requests</h2>
          <p>
            Review proposed profile updates from approved Colleges and
            Recruiters before applying them to the platform.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadRequests()}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="stats-grid">
        <article className="stat-card">
          <div className="stat-top">
            <span>Pending requests</span>
            <span className="stat-glyph">◷</span>
          </div>
          <strong>{pendingRequests.length}</strong>
          <small>Awaiting administrator review</small>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span>Approved</span>
            <span className="stat-glyph">✓</span>
          </div>
          <strong>
            {requests.filter((item) => item.status === "approved").length}
          </strong>
          <small>Successfully reviewed</small>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <span>Rejected</span>
            <span className="stat-glyph">⊘</span>
          </div>
          <strong>
            {requests.filter((item) => item.status === "rejected").length}
          </strong>
          <small>Not approved</small>
        </article>
      </div>

      {error && <div className="form-error">{error}</div>}
      {success && <div className="form-success">{success}</div>}

      {loading ? (
        <div className="empty-state">Loading profile-change requests...</div>
      ) : pendingRequests.length === 0 ? (
        <div className="empty-state">
          No pending profile-change requests right now.
        </div>
      ) : (
        <div className="admin-request-list">
          {pendingRequests.map((request) => (
            <article className="content-card" key={request.id}>
              <div className="card-heading">
                <div>
                  <span className="eyebrow">
                    {request.role === "college" ? "COLLEGE / TPO" : "RECRUITER"}
                  </span>
                  <h3>
                    {request.profile?.full_name || "Account name unavailable"}
                  </h3>
                  <p>
                    Submitted{" "}
                    {new Date(request.created_at).toLocaleString("en-IN")}
                  </p>
                </div>

                <span className="status-pill">
                  <i />
                  Pending review
                </span>
              </div>

              {!request.profile || !request.currentApplication ? (
                <div className="form-error">
                  Account or approved application details could not be loaded.
                  Review this request carefully before taking action.
                </div>
              ) : null}

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th>Currently approved</th>
                      <th>Proposed change</th>
                    </tr>
                  </thead>

                  <tbody>
                    {fields.map(([key, label]) => {
                      let current: unknown = "";

                      if (key === "full_name") {
                        current = request.profile?.full_name;
                      } else if (key === "headline") {
                        current = request.profile?.headline;
                      } else {
                        const applicationKey = {
                          organization_name: "organization_name",
                          website_url: "website_url",
                          linkedin_company_url: "linkedin_company_url",
                          applicant_linkedin_url: "applicant_linkedin_url",
                          designation: "designation",
                          location: "location",
                        }[key] as keyof NonNullable<
                          typeof request.currentApplication
                        >;

                        current = request.currentApplication?.[applicationKey];
                      }

                      return (
                        <tr key={key}>
                          <td>
                            <b>{label}</b>
                          </td>
                          <td>{displayValue(current)}</td>
                          <td>
                            <b>{displayValue(request.proposed_data[key])}</b>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="form-group" style={{ marginTop: "18px" }}>
                <label htmlFor={`reason-${request.id}`}>
                  Rejection reason (required only when rejecting)
                </label>

                <textarea
                  id={`reason-${request.id}`}
                  rows={3}
                  value={rejectionReasons[request.id] || ""}
                  onChange={(event) =>
                    setRejectionReasons((previous) => ({
                      ...previous,
                      [request.id]: event.target.value,
                    }))
                  }
                  placeholder="Explain why these profile changes are being rejected..."
                  disabled={busyId === request.id}
                />
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="primary-button"
                  disabled={busyId === request.id}
                  onClick={() => void reviewRequest(request.id, "approved")}
                >
                  {busyId === request.id ? "Processing..." : "Approve changes"}
                </button>

                <button
                  type="button"
                  className="secondary-button"
                  disabled={busyId === request.id}
                  onClick={() => void reviewRequest(request.id, "rejected")}
                >
                  Reject request
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="network-admin-section">
        <div className="card-heading">
          <div>
            <span className="eyebrow">REVIEW HISTORY</span>
            <h2>Previously reviewed requests</h2>
          </div>
        </div>

        {reviewedRequests.length === 0 ? (
          <div className="empty-state">No previously reviewed requests.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Reviewed</th>
                  <th>Rejection reason</th>
                </tr>
              </thead>

              <tbody>
                {reviewedRequests.map((request) => (
                  <tr key={request.id}>
                    <td>{request.profile?.full_name || "Unknown account"}</td>
                    <td>{request.role}</td>
                    <td>{request.status}</td>
                    <td>
                      {request.reviewed_at
                        ? new Date(request.reviewed_at).toLocaleString("en-IN")
                        : "—"}
                    </td>
                    <td>{request.rejection_reason || "—"}</td>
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
