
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

  // Student academic details
  const [institutionName, setInstitutionName] = useState("");
  const [degree, setDegree] = useState("");
  const [department, setDepartment] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [graduationYear, setGraduationYear] = useState("");

  // Organization details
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
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            full_name: fullName.trim(),
            role,

            // Student academic information
            institution_name:
              role === "student" ? institutionName.trim() : "",
            degree: role === "student" ? degree.trim() : "",
            department: role === "student" ? department.trim() : "",
            university_roll_number:
              role === "student" ? rollNumber.trim() : "",
            registration_number:
              role === "student" ? registrationNumber.trim() : "",
            graduation_year:
              role === "student" ? graduationYear : "",

            // Organization information
            organization_name:
              role !== "student" ? organizationName.trim() : "",
            website_url: role !== "student" ? websiteUrl.trim() : "",
            linkedin_company_url:
              role !== "student" ? companyLinkedinUrl.trim() : "",
            applicant_linkedin_url:
              role !== "student" ? applicantLinkedinUrl.trim() : "",
            designation: role !== "student" ? designation.trim() : "",
            location: role !== "student" ? location.trim() : "",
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
          "Your account has been created. Please check your email and verify your email address before signing in."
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
          placeholder="Your full name"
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

      {role === "student" && (
        <section className="form-stack">
          <div>
            <span className="eyebrow">ACADEMIC INFORMATION</span>
            <h3>Tell us about your education</h3>
            <p className="muted-inline">
              These details help your college/TPO identify and review
              your institution membership request. You can leave
              fields blank if they do not apply.
            </p>
          </div>

          <div className="field">
            <label htmlFor="institutionName">
              College / University name (Optional)
            </label>
            <input
              id="institutionName"
              value={institutionName}
              onChange={(e) => setInstitutionName(e.target.value)}
              placeholder="Your college or university"
              autoComplete="organization"
            />
          </div>

          <div className="field">
            <label htmlFor="degree">Degree / Course (Optional)</label>
            <input
              id="degree"
              value={degree}
              onChange={(e) => setDegree(e.target.value)}
              placeholder="e.g. B.Tech, BCA, MCA, B.Sc"
            />
          </div>

          <div className="field">
            <label htmlFor="department">Department / Branch (Optional)</label>
            <input
              id="department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g. Computer Science, IT, ECE"
            />
          </div>

          <div className="field">
            <label htmlFor="rollNumber">
              University roll number (Optional)
            </label>
            <input
              id="rollNumber"
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              placeholder="Enter your university roll number"
            />
          </div>

          <div className="field">
            <label htmlFor="registrationNumber">
              Registration number (Optional)
            </label>
            <input
              id="registrationNumber"
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="Enter your registration number"
            />
          </div>

          <div className="field">
            <label htmlFor="graduationYear">
              Expected graduation year (Optional)
            </label>
            <input
              id="graduationYear"
              type="number"
              min={new Date().getFullYear() - 5}
              max={new Date().getFullYear() + 10}
              value={graduationYear}
              onChange={(e) => setGraduationYear(e.target.value)}
              placeholder="e.g. 2027"
            />
          </div>

          <p className="inline-note">
            Student accounts do not require administrator approval.
            Email verification is mandatory. Institution membership
            requires separate approval from your College/TPO.
          </p>
        </section>
      )}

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
