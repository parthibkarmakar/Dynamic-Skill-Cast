
"use client";

import { useCallback, useEffect, useState } from "react";

type AuditLog = {
  id: string;
  admin_id: string | null;
  adminName: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
};

export default function AdminAuditLog() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function fetchLogs() {
      try {
        const response = await fetch("/api/admin/audit-logs", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Could not load audit logs."
          );
        }

        if (!cancelled) {
          setLogs(result.logs || []);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load audit logs."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchLogs();

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const refreshLogs = useCallback(() => {
    setLoading(true);
    setRefreshKey((current) => current + 1);
  }, []);

  function formatAction(action: string) {
    const labels: Record<string, string> = {
      "organization.approved": "Organization approved",
      "organization.rejected": "Organization rejected",
      "organization.resubmission_required":
        "Resubmission requested",
      "user.suspended": "User suspended",
      "user.reactivated": "User reactivated",
      "profile_change.approved": "Profile changes approved",
      "profile_change.rejected": "Profile changes rejected",
    };

    return (
      labels[action] ||
      action.replace(/[._]/g, " ").replace(/\b\w/g, (letter) =>
        letter.toUpperCase()
      )
    );
  }

  function formatDate(value: string) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Unknown date";

    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function getTargetName(log: AuditLog) {
    const details = log.details || {};

    if (typeof details.organizationName === "string") {
      return details.organizationName;
    }

    if (typeof details.userId === "string") {
      return `User ${details.userId.slice(0, 8)}...`;
    }

    if (log.target_id) {
      return `${log.target_type} ${log.target_id.slice(0, 8)}...`;
    }

    return log.target_type;
  }

  return (
    <section className="content-card" id="audit-logs">
      <div className="card-heading">
        <div>
          <span className="eyebrow">
            SECURITY & ACCOUNTABILITY
          </span>
          <h2>Administrator activity logs</h2>
          <p>
            Review important actions performed by platform
            administrators.
          </p>
        </div>

        <button
          type="button"
          className="secondary-btn"
          onClick={refreshLogs}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "↻ Refresh"}
        </button>
      </div>

      {loading && logs.length === 0 ? (
        <div className="empty-state">
          Loading administrator activity...
        </div>
      ) : error ? (
        <div className="form-error">{error}</div>
      ) : logs.length === 0 ? (
        <div className="empty-state">
          No administrator activity has been recorded yet.
        </div>
      ) : (
        <>
          <div className="audit-log-summary">
            <strong>{logs.length}</strong>
            <span>Recent recorded activities</span>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Administrator</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Date & time</th>
                </tr>
              </thead>

              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <b>{log.adminName}</b>
                    </td>

                    <td>
                      <span className="audit-action">
                        {formatAction(log.action)}
                      </span>
                    </td>

                    <td>{getTargetName(log)}</td>

                    <td>
                      <small>{formatDate(log.created_at)}</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
