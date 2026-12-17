"use client";

import { useState } from "react";

type PendingAccount = {
  id: string;
  full_name: string | null;
  role: "student" | "recruiter" | "college";
  created_at: string;
  email: string;
};

export default function AdminApprovals({
  pending,
}: {
  pending: PendingAccount[];
}) {
  const [items, setItems] = useState(pending);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const decide = async (
    id: string,
    decision: "approved" | "rejected",
  ) => {
    setBusy(id);
    setError("");

    try {
      const response = await fetch("/api/admin/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: id, decision }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update request.");
      }

      setItems((current) => current.filter((item) => item.id !== id));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not update request.",
      );
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="content-card">
      <div className="card-heading">
        <div>
          <span className="eyebrow">PLATFORM ADMIN</span>
          <h2>Account requests</h2>
          <p>
            Approve recruiter and College / TPO access after verifying the
            requester.
          </p>
        </div>
        {items.length > 0 ? (
          <span className="status-pill status-pending">
            {items.length} pending
          </span>
        ) : null}
      </div>

      {error && <p className="form-error">{error}</p>}

      {items.length === 0 ? (
        <div className="empty-state">No pending approvals. New requests will appear here.</div>
      ) : (
        <div className="simple-list">
          {items.map((item) => (
            <article className="simple-row approval-row" key={item.id}>
              <div className="directory-user">
                <span className="directory-avatar">
                  {(item.full_name || item.email || "U").charAt(0).toUpperCase()}
                </span>
                <div>
                  <b>{item.full_name || "Unnamed user"}</b>
                  <p>
                    {item.email} ·{" "}
                    {item.role === "college" ? "College / TPO" : "Recruiter"}
                  </p>
                  <small>
                    Requested {new Date(item.created_at).toLocaleDateString()}
                  </small>
                </div>
              </div>
              <div className="approval-actions">
                <button
                  className="button button-outline button-small"
                  disabled={!!busy}
                  onClick={() => decide(item.id, "rejected")}
                >
                  Reject
                </button>
                <button
                  className="button button-dark button-small"
                  disabled={!!busy}
                  onClick={() => decide(item.id, "approved")}
                >
                  {busy === item.id ? "Saving…" : "Approve"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
