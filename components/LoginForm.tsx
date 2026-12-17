"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { dashboardPath } from "@/lib/roles";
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
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,account_status")
        .eq("id", data.user.id)
        .single();
      if (profileError || !profile)
        throw new Error(
          "Your profile is not ready yet. Confirm your email and try again.",
        );
      if (profile.account_status !== "approved") {
        router.replace("/pending");
        router.refresh();
        return;
      }
      router.replace(dashboardPath(profile.role));
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Unable to sign in.");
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
          <Link href="/forgot-password">Forgot password?</Link>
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
      {error && <p className="form-error">{error}</p>}
      <button className="button button-dark button-full" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
        <span>→</span>
      </button>
      <p className="form-foot">
        New to Dynamic Skill-Cast? <Link href="/signup">Create an account</Link>
      </p>
    </form>
  );
}
