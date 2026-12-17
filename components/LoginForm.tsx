
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

export default function LoginForm() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    setBusy(true);
    setError("");

    try {
      const supabase = createSupabaseBrowserClient();

      // 1. Authenticate using Supabase.
      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) throw loginError;

      // 2. Ask the server to determine the correct destination.
      const response = await fetch(
        "/api/auth/login-destination",
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to determine login destination."
        );
      }

      // 3. Redirect based on server-verified access.
      router.replace(result.destination);
      router.refresh();

    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-stack" onSubmit={submit}>
      <div className="field">
        <label htmlFor="email">Email address</label>

        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          placeholder="you@example.com"
          required
        />
      </div>

      <div className="field">
        <div className="field-row">
          <label htmlFor="password">Password</label>

          <Link href="/forgot-password">
            Forgot password?
          </Link>
        </div>

        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </div>

      {error && (
        <p className="form-error">{error}</p>
      )}

      <button
        className="button button-dark button-full"
        disabled={busy}
      >
        {busy ? "Signing in…" : "Sign in"}
        <span>→</span>
      </button>

      <p className="form-foot">
        New to Dynamic Skill-Cast?{" "}
        <Link href="/signup">Create an account</Link>
      </p>
    </form>
  );
}
