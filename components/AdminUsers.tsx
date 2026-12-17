"use client";

import { useCallback, useEffect, useState } from "react";

type AdminUser = {
  id: string;
  full_name: string | null;
  role: "student" | "recruiter" | "college";
  account_status: "approved" | "pending" | "rejected";
  is_suspended: boolean;
  created_at: string;
  email: string;
};

type ApiResponse = {
  success?: boolean;
  users?: AdminUser[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  error?: string;
};

export default function AdminUsers() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState("");

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        search,
        role,
        status,
        page: String(page),
        limit: "20",
      });

      const response = await fetch(`/api/admin/users?${params.toString()}`);
      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load users.");
      }

      setUsers(result.users || []);
      setTotal(result.pagination?.total || 0);
      setTotalPages(result.pagination?.totalPages || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load users.");
    } finally {
      setLoading(false);
    }
  }, [search, role, status, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchUsers();
    }, 0);

    return () => clearTimeout(timer);
  }, [fetchUsers]);

  const handleSuspension = async (userId: string, suspended: boolean) => {
    const action = suspended ? "suspend" : "reactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} this account?`,
    );

    if (!confirmed) return;

    setActionLoading(userId);
    setActionMessage("");
    setError("");

    try {
      const response = await fetch("/api/admin/users/suspension", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ userId, suspended }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Could not ${action} account.`);
      }

      setActionMessage(
        suspended
          ? "Account suspended successfully."
          : "Account reactivated successfully.",
      );

      await fetchUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Could not ${action} account.`,
      );
    } finally {
      setActionLoading(null);
    }
  };
  const changeFilter = (setter: (value: string) => void, value: string) => {
    setter(value);
    setPage(1);
  };

  return (
    <section className="content-card">
      <div className="card-heading">
        <div>
          <span className="eyebrow">PLATFORM ADMIN</span>
          <h2>User management</h2>
          <p>View and search all registered platform accounts.</p>
        </div>
        <span className="status-pill status-approved">{total} users</span>
      </div>

      <div className="user-directory-filters">
        <input
          type="search"
          placeholder="Search by name or email..."
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          aria-label="Search users"
        />

        <select
          value={role}
          onChange={(event) => changeFilter(setRole, event.target.value)}
          aria-label="Filter by role"
        >
          <option value="all">All roles</option>
          <option value="student">Student</option>
          <option value="recruiter">Recruiter</option>
          <option value="college">College / TPO</option>
        </select>

        <select
          value={status}
          onChange={(event) => changeFilter(setStatus, event.target.value)}
          aria-label="Filter by account status"
        >
          <option value="all">All statuses</option>
          <option value="approved">Approved</option>
          <option value="pending">Pending</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {error && <p className="form-error">{error}</p>}
      {actionMessage && (
        <p className="status-pill status-approved">{actionMessage}</p>
      )}

      {loading ? (
        <div className="empty-state">Loading users...</div>
      ) : users.length === 0 ? (
        <div className="empty-state">No users found matching your filters.</div>
      ) : (
        <div className="user-directory-table-wrap">
          <table className="user-directory-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Account status</th>
                <th>Account access</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="directory-user">
                      <span className="directory-avatar">
                        {(user.full_name || user.email || "U")
                          .charAt(0)
                          .toUpperCase()}
                      </span>
                      <div>
                        <strong>{user.full_name || "Unnamed user"}</strong>
                        <small>{user.email}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="directory-role">
                      {user.role === "college"
                        ? "College / TPO"
                        : user.role.charAt(0).toUpperCase() +
                          user.role.slice(1)}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`status-pill status-${user.account_status}`}
                    >
                      {user.account_status.charAt(0).toUpperCase() +
                        user.account_status.slice(1)}
                    </span>
                  </td>
                  <td>
                    <div>
                      <span
                        className={`status-pill ${
                          user.is_suspended
                            ? "status-rejected"
                            : "status-approved"
                        }`}
                      >
                        {user.is_suspended ? "Suspended" : "Active"}
                      </span>

                      <div style={{ marginTop: "8px" }}>
                        <button
                          type="button"
                          className="button button-outline button-small"
                          disabled={actionLoading !== null}
                          onClick={() =>
                            handleSuspension(user.id, !user.is_suspended)
                          }
                        >
                          {actionLoading === user.id
                            ? "Processing..."
                            : user.is_suspended
                              ? "Reactivate"
                              : "Suspend"}
                        </button>
                      </div>
                    </div>
                  </td>
                  <td>{new Date(user.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="user-directory-footer">
        <span>
          Showing {users.length} of {total} users
        </span>

        <div className="directory-pagination">
          <button
            type="button"
            className="button button-outline button-small"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => current - 1)}
          >
            Previous
          </button>

          <span>
            Page {page} of {Math.max(1, totalPages)}
          </span>

          <button
            type="button"
            className="button button-outline button-small"
            disabled={page >= totalPages || loading || totalPages === 0}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
