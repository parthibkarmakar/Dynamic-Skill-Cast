
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";

type Application = {
  id: string;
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
};

export default function OrganizationApplicationForm({
  role,
  initialApplication,
}: {
  role: "college" | "recruiter";
  initialApplication: Application | null;
}) {
  const router = useRouter();

  const [organizationName, setOrganizationName] = useState(
    initialApplication?.organization_name || ""
  );

  const [websiteUrl, setWebsiteUrl] = useState(
    initialApplication?.website_url || ""
  );

  const [companyLinkedinUrl, setCompanyLinkedinUrl] = useState(
    initialApplication?.linkedin_company_url || ""
  );

  const [applicantLinkedinUrl, setApplicantLinkedinUrl] = useState(
    initialApplication?.applicant_linkedin_url || ""
  );

  const [designation, setDesignation] = useState(
    initialApplication?.designation || ""
  );

  const [location, setLocation] = useState(
    initialApplication?.location || ""
  );

  const [applicationStatus, setApplicationStatus] = useState(
    initialApplication?.application_status || "not_submitted"
  );

  const [rejectionReason, setRejectionReason] = useState(
    initialApplication?.rejection_reason || ""
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const canEdit =
    applicationStatus === "not_submitted" ||
    applicationStatus === "resubmission_required" ||
    applicationStatus === "rejected";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/organization-application", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          organization_name: organizationName,
          website_url: websiteUrl,
          linkedin_company_url: companyLinkedinUrl,
          applicant_linkedin_url: applicantLinkedinUrl,
          designation,
          location,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not submit your application."
        );
      }

      // Update the displayed status immediately after successful submission.
      setApplicationStatus("pending");
      setRejectionReason("");

      setSuccess(
        result.message ||
          "Your application has been submitted successfully."
      );

      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not submit your application."
      );
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = () => {
    if (applicationStatus === "approved") return "Approved";
    if (applicationStatus === "rejected") return "Rejected";

    if (applicationStatus === "resubmission_required") {
      return "Corrections requested";
    }

    if (applicationStatus === "under_review") {
      return "Under review";
    }

    if (applicationStatus === "pending") {
      return "Pending review";
    }

    return "Not submitted";
  };

  const statusDescription = () => {
    if (applicationStatus === "approved") {
      return "Your organization has been approved. You can now access your DSC workspace.";
    }

    if (applicationStatus === "rejected") {
      return "Your previous application was rejected. Review the administrator's feedback and submit corrected information if resubmission is available.";
    }

    if (applicationStatus === "resubmission_required") {
      return "The administrator has requested corrections. Update the details below and submit your application again.";
    }

    if (applicationStatus === "under_review") {
      return "Your application is currently being reviewed by the DSC administrator.";
    }

    if (applicationStatus === "pending") {
      return "Your application has been submitted and is waiting for administrator review.";
    }

    return "Complete your organization details and submit them for administrator verification.";
  };

  return (
    <main className="pending-page">
      <section
        className="pending-card"
        style={{
          width: "min(100%, 760px)",
          maxWidth: "760px",
          textAlign: "left",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div>
            <span className="eyebrow">DYNAMIC SKILL-CAST</span>
            <h1 style={{ marginTop: "8px" }}>
              Organization verification
            </h1>
          </div>

          <LogoutButton />
        </div>

        <div
          style={{
            marginTop: "24px",
            padding: "16px",
            borderRadius: "10px",
            background: "#f5f6f8",
          }}
        >
          <span className="eyebrow">APPLICATION STATUS</span>

          <h2 style={{ marginTop: "6px" }}>
            {statusLabel()}
          </h2>

          <p style={{ marginTop: "8px" }}>
            {statusDescription()}
          </p>
        </div>

        {rejectionReason && (
          <div
            style={{
              marginTop: "16px",
              padding: "15px",
              borderRadius: "9px",
              border: "1px solid #e6b85c",
              background: "#fff8e8",
              color: "#76520b",
            }}
          >
            <b>Administrator feedback</b>

            <p style={{ marginTop: "6px" }}>
              {rejectionReason}
            </p>
          </div>
        )}

        {initialApplication?.admin_notes && (
          <div style={{ marginTop: "14px" }}>
            <b>Additional review notes</b>
            <p>{initialApplication.admin_notes}</p>
          </div>
        )}

        {success && (
          <p className="form-success" style={{ marginTop: "16px" }}>
            {success}
          </p>
        )}

        {canEdit ? (
          <form
            className="form-stack"
            onSubmit={submit}
            style={{ marginTop: "26px" }}
          >
            <h2>
              {role === "college"
                ? "College / TPO details"
                : "Recruiter / company details"}
            </h2>

            <p>
              Enter accurate information so the DSC administrator can
              verify your association with the organization.
            </p>

            <div className="field">
              <label htmlFor="organizationName">
                {role === "college" ? "College name" : "Company name"}
              </label>

              <input
                id="organizationName"
                value={organizationName}
                onChange={(event) =>
                  setOrganizationName(event.target.value)
                }
                placeholder={
                  role === "college"
                    ? "Enter your college name"
                    : "Enter your company name"
                }
                required
              />
            </div>

            <div className="field">
              <label htmlFor="websiteUrl">
                Official organization website
              </label>

              <input
                id="websiteUrl"
                type="url"
                value={websiteUrl}
                onChange={(event) =>
                  setWebsiteUrl(event.target.value)
                }
                placeholder="https://www.example.com"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="companyLinkedinUrl">
                Organization LinkedIn URL
                {role === "recruiter" ? " (Required)" : " (Optional)"}
              </label>

              <input
                id="companyLinkedinUrl"
                type="url"
                value={companyLinkedinUrl}
                onChange={(event) =>
                  setCompanyLinkedinUrl(event.target.value)
                }
                placeholder="https://www.linkedin.com/company/example"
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
                onChange={(event) =>
                  setApplicantLinkedinUrl(event.target.value)
                }
                placeholder="https://www.linkedin.com/in/your-profile"
              />
            </div>

            <div className="field">
              <label htmlFor="designation">
                Your designation
              </label>

              <input
                id="designation"
                value={designation}
                onChange={(event) =>
                  setDesignation(event.target.value)
                }
                placeholder={
                  role === "college"
                    ? "Example: Training and Placement Officer"
                    : "Example: HR Manager / Talent Acquisition"
                }
                required
              />
            </div>

            <div className="field">
              <label htmlFor="location">
                Organization location
              </label>

              <input
                id="location"
                value={location}
                onChange={(event) =>
                  setLocation(event.target.value)
                }
                placeholder="City, State, Country"
                required
              />
            </div>

            <div
              style={{
                padding: "13px",
                borderRadius: "8px",
                background: "#eef5ff",
                color: "#244c7c",
              }}
            >
              <b>Email and organization verification</b>

              <p style={{ marginTop: "5px" }}>
                Your DSC registration email may differ from your
                organization's website email domain. The administrator
                may manually verify this difference. A mismatch does not
                automatically reject your application.
              </p>
            </div>

            {error && <p className="form-error">{error}</p>}

            <button
              type="submit"
              className="button button-dark button-full"
              disabled={busy}
            >
              {busy
                ? "Submitting…"
                : applicationStatus === "resubmission_required" ||
                    applicationStatus === "rejected"
                  ? "Resubmit application"
                  : "Submit for verification"}

              <span>→</span>
            </button>
          </form>
        ) : (
          <div style={{ marginTop: "24px" }}>
            <h2>Submitted organization details</h2>

            <div style={{ marginTop: "16px" }}>
              <p>
                <b>Organization:</b> {organizationName || "—"}
              </p>

              <p>
                <b>Website:</b> {websiteUrl || "—"}
              </p>

              <p>
                <b>Organization LinkedIn:</b>{" "}
                {companyLinkedinUrl || "—"}
              </p>

              <p>
                <b>Your LinkedIn:</b>{" "}
                {applicantLinkedinUrl || "—"}
              </p>

              <p>
                <b>Designation:</b> {designation || "—"}
              </p>

              <p>
                <b>Location:</b> {location || "—"}
              </p>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
