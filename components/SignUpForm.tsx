
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

const roles = [
  {
    value: "student",
    title: "Student",
    desc: "Build an evidence-backed technical profile.",
  },
  {
    value: "recruiter",
    title: "Recruiter",
    desc: "Discover people through demonstrated skills.",
  },
  {
    value: "college",
    title: "College / TPO",
    desc: "Understand student capability across batches.",
  },
];

export default function SignUpForm() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("student");

  const [organizationName, setOrganizationName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [companyLinkedinUrl, setCompanyLinkedinUrl] = useState("");
  const [applicantLinkedinUrl, setApplicantLinkedinUrl] = useState("");
  const [designation, setDesignation] = useState("");
  const [location, setLocation] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const supabase = createSupabaseBrowserClient();

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            full_name: fullName,
            role,
            organization_name: role !== "student" ? organizationName : "",
            institution_name: role === "college" ? organizationName : "",
            website_url: role !== "student" ? websiteUrl : "",
            linkedin_company_url:
              role !== "student" ? companyLinkedinUrl : "",
            applicant_linkedin_url:
              role !== "student" ? applicantLinkedinUrl : "",
            designation: role !== "student" ? designation : "",
            location: role !== "student" ? location : "",
          },
        },
      });

      if (error) throw error;

      if (data.session) {
        const destination =
          role === "student"
            ? "/student/dashboard"
            : "/organization-application";

        router.push(destination);
        router.refresh();
      } else {
        setMessage(
          "Your account request has been created. Check your email to confirm the address before signing in."
        );
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create your account."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-stack" onSubmit={submit}>
      <div className="field">
        <label htmlFor="fullName">Full name</label>
        <input
          id="fullName"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Your name"
          autoComplete="name"
          required
        />
      </div>

      <div className="field">
        <label htmlFor="email">Email address</label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          required
        />
      </div>

      <div className="field">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters"
          minLength={8}
          autoComplete="new-password"
          required
        />
      </div>

      <div className="field">
        <label>Choose your workspace</label>

        <div className="role-choice">
          {roles.map((item) => (
            <button
              type="button"
              key={item.value}
              className={`role-option ${
                role === item.value ? "selected" : ""
              }`}
              onClick={() => setRole(item.value)}
            >
              <span className="role-check">
                {role === item.value ? "✓" : ""}
              </span>
              <b>{item.title}</b>
              <small>{item.desc}</small>
            </button>
          ))}
        </div>
      </div>

      {role !== "student" && (
        <>
          <div className="field">
            <label htmlFor="organizationName">
              {role === "college"
                ? "College / Institution name"
                : "Company name"}
            </label>
            <input
              id="organizationName"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder={
                role === "college"
                  ? "Your college or institution"
                  : "Your company name"
              }
              autoComplete="organization"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="websiteUrl">Official website URL</label>
            <input
              id="websiteUrl"
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://example.com"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="designation">Your designation</label>
            <input
              id="designation"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder={
                role === "college"
                  ? "TPO / Placement Officer / Principal"
                  : "HR Manager / Recruiter / Talent Acquisition"
              }
              required
            />
          </div>

          <div className="field">
            <label htmlFor="location">Organization location</label>
            <input
              id="location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="City, State, Country"
              autoComplete="address-level2"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="companyLinkedinUrl">
              {role === "college"
                ? "College LinkedIn URL (Optional)"
                : "Company LinkedIn URL"}
            </label>
            <input
              id="companyLinkedinUrl"
              type="url"
              value={companyLinkedinUrl}
              onChange={(e) => setCompanyLinkedinUrl(e.target.value)}
              placeholder="https://www.linkedin.com/company/..."
              required={role === "recruiter"}
            />
          </div>

          <div className="field">
            <label htmlFor="applicantLinkedinUrl">
              Your personal LinkedIn URL (Optional)
            </label>
            <input
              id="applicantLinkedinUrl"
              type="url"
              value={applicantLinkedinUrl}
              onChange={(e) => setApplicantLinkedinUrl(e.target.value)}
              placeholder="https://www.linkedin.com/in/..."
            />
          </div>

          <p className="inline-note">
            Your organization details will be reviewed by the DSC
            administrator. Workspace access requires approval.
          </p>
        </>
      )}

      {error && <p className="form-error">{error}</p>}

      {message && <p className="form-success">{message}</p>}

      <button
        className="button button-dark button-full"
        disabled={busy}
      >
        {busy ? "Creating account…" : "Create account"}
        <span>→</span>
      </button>

      <p className="form-foot">
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </form>
  );
}
