
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AuthPanel from "@/components/AuthPanel";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

export default function AdminLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setBusy(true);
    setError("");

    const supabase = createSupabaseBrowserClient();

    try {
      // Step 1: Authenticate administrator with Supabase
      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) {
        throw loginError;
      }

      // Step 2: Verify administrator authorization on the server
      const response = await fetch("/api/admin/access", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.authorized) {
        await supabase.auth.signOut();

        throw new Error(
          result.message ||
            "You are not authorized to access the administrator dashboard."
        );
      }

      // Step 3: Open the existing administrator dashboard
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthPanel
      title="Administrator Login"
      description="Sign in using your authorized administrator account."
    >
      <form
        className="form-stack admin-login-form"
        onSubmit={handleSubmit}
      >
        <div className="admin-form-field">
          <label htmlFor="admin-email">Email address</label>

          <input
            id="admin-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="username"
            required
            disabled={busy}
          />
        </div>

        <div className="admin-form-field">
          <label htmlFor="admin-password">Password</label>

          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            autoComplete="current-password"
            required
            disabled={busy}
          />
        </div>

        {error && (
          <p
            role="alert"
            style={{
              color: "#dc2626",
              fontSize: "13px",
              margin: 0,
            }}
          >
            {error}
          </p>
        )}

        <button type="submit" disabled={busy}>
          {busy ? "Verifying..." : "Sign in"}
          {!busy && <span> →</span>}
        </button>
      </form>
    </AuthPanel>
  );
}
