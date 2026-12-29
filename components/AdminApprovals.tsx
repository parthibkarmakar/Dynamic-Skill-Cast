
"use client";

import { useCallback, useEffect, useState } from "react";

type Application = {
  id: string;
  role: "college" | "recruiter";
  organization_name: string | null;
  website_url: string | null;
  linkedin_company_url: string | null;
  applicant_linkedin_url: string | null;
  designation: string | null;
  location: string | null;
  application_status: string;
  rejection_reason: string | null;
  admin_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
};

type ReviewItem = {
  id: string;
  full_name: string | null;
  role: "college" | "recruiter";
  account_status: string;
  created_at: string;
  email: string;
  emailVerified: boolean;
  application: Application | null;
  emailDomain: string;
  websiteDomain: string;
  domainMismatch: boolean;
};

type Decision = "approved" | "rejected" | "resubmission_required";

export default function AdminApprovals() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selected, setSelected] = useState<ReviewItem | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState("");

  const loadApplications = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/approvals", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not load organization applications."
        );
      }

      setItems(result.applications || []);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load organization applications."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Initial asynchronous data loading when the component mounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadApplications();
  }, [loadApplications]);

  const refreshApplications = () => {
    setLoading(true);
    setError("");
    setSuccess("");
    void loadApplications();
  };

  const openDecision = (
    item: ReviewItem,
    nextDecision: Decision
  ) => {
    if (!item.application) {
      setError(
        "This applicant has no organization application record. Ask them to submit their organization details first."
      );
      return;
    }

    if (
      nextDecision === "approved" &&
      !item.emailVerified
    ) {
      setError(
        "The applicant must verify their email before approval."
      );
      return;
    }

    setSelected(item);
    setDecision(nextDecision);
    setReason("");
    setError("");
    setSuccess("");
  };

  const closeDecision = () => {
    if (busy) return;

    setSelected(null);
    setDecision(null);
    setReason("");
    setError("");
  };

  const submitDecision = async () => {
    if (!selected || !decision) return;

    if (!selected.application) {
      setError("Organization application details are missing.");
      return;
    }

    if (decision !== "approved" && !reason.trim()) {
      setError("Please provide a reason before continuing.");
      return;
    }

    setBusy(selected.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/approvals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: selected.id,
          decision,
          reason: reason.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not update the application."
        );
      }

      setSelected(null);
      setDecision(null);
      setReason("");

      setSuccess(
        result.message || "Application updated successfully."
      );

      await loadApplications();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not update the application."
      );
    } finally {
      setBusy("");
    }
  };

  const formatDate = (value: string) => {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const getRoleLabel = (role: string) =>
    role === "college" ? "College / TPO" : "Recruiter";

  const getStatusLabel = (status?: string) => {
    switch (status) {
      case "approved":
        return "Approved";
      case "rejected":
        return "Rejected";
      case "resubmission_required":
        return "Corrections requested";
      case "under_review":
        return "Under review";
      case "pending":
        return "Pending review";
      default:
        return "Application details missing";
    }
  };

  return (
    <section className="content-card">
      <div className="card-heading">
        <div>
          <span className="eyebrow">PLATFORM ADMINISTRATION</span>

          <h2>Organization verification</h2>

          <p>
            Review College / TPO and Recruiter applications before
            granting access to their DSC workspaces.
          </p>
        </div>

        <button
          type="button"
          className="button button-outline button-small"
          onClick={refreshApplications}
          disabled={loading || !!busy}
        >
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {success && (
        <p className="form-success" role="status">
          {success}
        </p>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <div className="empty-state">
          Loading organization applications…
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          No organization applications are waiting for review.
        </div>
      ) : (
        <div className="simple-list">
          {items.map((item) => {
            const applicationMissing = !item.application;

            return (
              <article
                className="simple-row approval-row"
                key={item.id}
                style={{
                  display: "block",
                  padding: "20px",
                  marginBottom: "14px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    flexWrap: "wrap",
                    gap: "12px",
                  }}
                >
                  <div className="directory-user">
                    <span className="directory-avatar">
                      {(item.full_name || item.email || "U")
                        .charAt(0)
                        .toUpperCase()}
                    </span>

                    <div>
                      <b>{item.full_name || "Unnamed applicant"}</b>

                      <p>{item.email || "Email unavailable"}</p>

                      <small>
                        {getRoleLabel(item.role)} · Submitted{" "}
                        {formatDate(item.created_at)}
                      </small>
                    </div>
                  </div>

                  <span
                    className={
                      item.emailVerified
                        ? "status-pill status-approved"
                        : "status-pill status-pending"
                    }
                  >
                    {item.emailVerified
                      ? "Email verified"
                      : "Email not verified"}
                  </span>
                </div>

                <div
                  style={{
                    marginTop: "18px",
                    padding: "16px",
                    borderRadius: "10px",
                    background: "var(--surface-muted, #f7f7f7)",
                  }}
                >
                  <h3 style={{ marginBottom: "12px" }}>
                    Organization details
                  </h3>

                  <div className="approval-details-grid">
                    <div>
                      <small>Organization</small>
                      <p>
                        {item.application?.organization_name ||
                          "Not provided"}
                      </p>
                    </div>

                    <div>
                      <small>Designation</small>
                      <p>
                        {item.application?.designation ||
                          "Not provided"}
                      </p>
                    </div>

                    <div>
                      <small>Location</small>
                      <p>
                        {item.application?.location || "Not provided"}
                      </p>
                    </div>

                    <div>
                      <small>Application status</small>
                      <p>
                        {getStatusLabel(
                          item.application?.application_status
                        )}
                      </p>
                    </div>

                    <div>
                      <small>Organization website</small>

                      {item.application?.website_url ? (
                        <p>
                          <a
                            href={item.application.website_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {item.application.website_url}
                          </a>
                        </p>
                      ) : (
                        <p>Not provided</p>
                      )}
                    </div>

                    <div>
                      <small>Company / College LinkedIn</small>

                      {item.application?.linkedin_company_url ? (
                        <p>
                          <a
                            href={item.application.linkedin_company_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open organization LinkedIn
                          </a>
                        </p>
                      ) : (
                        <p>Not provided</p>
                      )}
                    </div>

                    <div>
                      <small>Applicant LinkedIn</small>

                      {item.application?.applicant_linkedin_url ? (
                        <p>
                          <a
                            href={item.application.applicant_linkedin_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open applicant LinkedIn
                          </a>
                        </p>
                      ) : (
                        <p>Not provided</p>
                      )}
                    </div>

                    <div>
                      <small>Registration email domain</small>
                      <p>{item.emailDomain || "Unavailable"}</p>
                    </div>

                    <div>
                      <small>Website domain</small>
                      <p>{item.websiteDomain || "Unavailable"}</p>
                    </div>
                  </div>
                </div>

                {applicationMissing && (
                  <div
                    role="alert"
                    style={{
                      marginTop: "14px",
                      padding: "14px",
                      border: "1px solid #e6b85c",
                      borderRadius: "9px",
                      background: "#fff8e8",
                      color: "#76520b",
                    }}
                  >
                    <b>Organization details missing</b>

                    <p style={{ marginTop: "5px" }}>
                      This account does not have an organization
                      application record. Approval and review actions
                      are unavailable until the applicant submits
                      their organization details.
                    </p>
                  </div>
                )}

                {item.domainMismatch && (
                  <div
                    role="alert"
                    style={{
                      marginTop: "14px",
                      padding: "14px",
                      border: "1px solid #e6b85c",
                      borderRadius: "9px",
                      background: "#fff8e8",
                      color: "#76520b",
                    }}
                  >
                    <b>⚠️ Manual verification recommended</b>

                    <p style={{ marginTop: "5px" }}>
                      The registration email domain does not match
                      the organization website domain. This is a
                      warning only, not an automatic rejection.
                      Please independently verify the applicant's
                      association with the organization.
                    </p>
                  </div>
                )}

                {!item.emailVerified && (
                  <div
                    style={{
                      marginTop: "14px",
                      padding: "12px",
                      borderRadius: "8px",
                      background: "#fff1f1",
                      color: "#a32626",
                    }}
                  >
                    Email verification is incomplete. Approval is
                    disabled until the applicant verifies their email.
                  </div>
                )}

                {item.application?.rejection_reason && (
                  <div style={{ marginTop: "14px" }}>
                    <small>Previous review reason</small>
                    <p>{item.application.rejection_reason}</p>
                  </div>
                )}

                {item.application?.admin_notes && (
                  <div style={{ marginTop: "14px" }}>
                    <small>Additional administrator notes</small>
                    <p>{item.application.admin_notes}</p>
                  </div>
                )}

                <div
                  className="approval-actions"
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    flexWrap: "wrap",
                    gap: "10px",
                    marginTop: "18px",
                  }}
                >
                  <button
                    type="button"
                    className="button button-outline button-small"
                    disabled={!!busy || applicationMissing}
                    onClick={() =>
                      openDecision(item, "resubmission_required")
                    }
                  >
                    Request corrections
                  </button>

                  <button
                    type="button"
                    className="button button-outline button-small"
                    disabled={!!busy || applicationMissing}
                    onClick={() => openDecision(item, "rejected")}
                  >
                    Reject
                  </button>

                  <button
                    type="button"
                    className="button button-dark button-small"
                    disabled={
                      !!busy ||
                      !item.emailVerified ||
                      applicationMissing
                    }
                    onClick={() => openDecision(item, "approved")}
                    title={
                      !item.emailVerified
                        ? "Email verification is required before approval."
                        : applicationMissing
                          ? "Organization application details are missing."
                          : "Approve this organization account."
                    }
                  >
                    {busy === item.id
                      ? "Saving…"
                      : "Approve account"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selected && decision && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="approval-dialog-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(0,0,0,0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
        >
          <div
            className="content-card"
            style={{
              width: "100%",
              maxWidth: "480px",
              background: "white",
              padding: "24px",
            }}
          >
            <h2 id="approval-dialog-title">
              {decision === "approved"
                ? "Approve organization account?"
                : decision === "rejected"
                  ? "Reject application?"
                  : "Request application corrections?"}
            </h2>

            <p style={{ marginTop: "8px" }}>
              {selected.application?.organization_name ||
                selected.full_name ||
                selected.email}
            </p>

            {decision === "approved" ? (
              <p style={{ marginTop: "14px" }}>
                The administrator's approval will grant this
                organization access to its DSC workspace.
              </p>
            ) : (
              <div style={{ marginTop: "16px" }}>
                <label
                  htmlFor="approval-reason"
                  style={{
                    display: "block",
                    marginBottom: "8px",
                    fontWeight: 600,
                  }}
                >
                  Reason / instructions for the applicant
                </label>

                <textarea
                  id="approval-reason"
                  value={reason}
                  onChange={(event) =>
                    setReason(event.target.value)
                  }
                  rows={4}
                  placeholder={
                    decision === "rejected"
                      ? "Explain why this application is being rejected…"
                      : "Explain which details the applicant needs to correct…"
                  }
                  style={{
                    width: "100%",
                    padding: "12px",
                    border: "1px solid #ccc",
                    borderRadius: "8px",
                    resize: "vertical",
                  }}
                />
              </div>
            )}

            {error && (
              <p className="form-error" style={{ marginTop: "12px" }}>
                {error}
              </p>
            )}

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
                flexWrap: "wrap",
                marginTop: "20px",
              }}
            >
              <button
                type="button"
                className="button button-outline button-small"
                disabled={!!busy}
                onClick={closeDecision}
              >
                Cancel
              </button>

              <button
                type="button"
                className="button button-dark button-small"
                disabled={
                  !!busy ||
                  (decision !== "approved" && !reason.trim())
                }
                onClick={submitDecision}
              >
                {busy
                  ? "Saving…"
                  : decision === "approved"
                    ? "Confirm approval"
                    : decision === "rejected"
                      ? "Confirm rejection"
                      : "Send correction request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
