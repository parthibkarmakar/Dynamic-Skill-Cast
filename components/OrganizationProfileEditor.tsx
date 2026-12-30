
"use client";

import { useState } from "react";

type ProfileData = {
  fullName: string;
  headline: string;
  organizationName: string;
  websiteUrl: string;
  linkedinCompanyUrl: string;
  applicantLinkedinUrl: string;
  designation: string;
  location: string;
};

export default function OrganizationProfileEditor({
  initialData,
  role,
}: {
  initialData: ProfileData;
  role: "college" | "recruiter";
}) {
  const [form, setForm] = useState(initialData);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<
    "success" | "error" | ""
  >("");

  const update = (field: keyof ProfileData, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();

    setBusy(true);
    setMessage("");
    setMessageType("");

    try {
      const response = await fetch(
        "/api/profile-change-requests",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(form),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Could not submit profile changes."
        );
      }

      setMessage(
        result.message ||
          "Your changes have been submitted for review."
      );
      setMessageType("success");
    } catch (error: any) {
      setMessage(
        error.message || "Something went wrong."
      );
      setMessageType("error");
    } finally {
      setBusy(false);
    }
  };

  const isCollege = role === "college";

  return (
    <section className="content-card" id="organization-profile">
      <div className="card-heading">
        <div>
          <span className="eyebrow">
            ACCOUNT SETTINGS
          </span>
          <h2>Edit organization profile</h2>
          <p>
            Update your approved account details. Changes
            become visible only after administrator approval.
          </p>
        </div>
        <span className="tag">Admin review required</span>
      </div>

      {message && (
        <p
          className={
            messageType === "success"
              ? "form-success"
              : "form-error"
          }
          role="status"
        >
          {message}
        </p>
      )}

      <form className="form-stack" onSubmit={submit}>
        <div className="field">
          <label>
            {isCollege ? "TPO / Contact name" : "Recruiter name"}
          </label>
          <input
            value={form.fullName}
            onChange={(e) =>
              update("fullName", e.target.value)
            }
            maxLength={100}
            required
          />
        </div>

        <div className="field">
          <label>Headline</label>
          <input
            value={form.headline}
            onChange={(e) =>
              update("headline", e.target.value)
            }
            maxLength={160}
            placeholder="Professional headline"
          />
        </div>

        <div className="field">
          <label>
            {isCollege ? "Institution name" : "Company name"}
          </label>
          <input
            value={form.organizationName}
            onChange={(e) =>
              update("organizationName", e.target.value)
            }
            maxLength={180}
            required
          />
        </div>

        <div className="field">
          <label>Organization website</label>
          <input
            type="url"
            value={form.websiteUrl}
            onChange={(e) =>
              update("websiteUrl", e.target.value)
            }
            placeholder="https://example.com"
            required
          />
        </div>

        <div className="field">
          <label>Company LinkedIn URL</label>
          <input
            type="url"
            value={form.linkedinCompanyUrl}
            onChange={(e) =>
              update("linkedinCompanyUrl", e.target.value)
            }
            placeholder="https://linkedin.com/company/..."
            required={!isCollege}
          />
        </div>

        <div className="field">
          <label>Personal LinkedIn URL</label>
          <input
            type="url"
            value={form.applicantLinkedinUrl}
            onChange={(e) =>
              update("applicantLinkedinUrl", e.target.value)
            }
            placeholder="https://linkedin.com/in/..."
          />
        </div>

        <div className="field">
          <label>Designation</label>
          <input
            value={form.designation}
            onChange={(e) =>
              update("designation", e.target.value)
            }
            maxLength={120}
            required
          />
        </div>

        <div className="field">
          <label>Location</label>
          <input
            value={form.location}
            onChange={(e) =>
              update("location", e.target.value)
            }
            maxLength={160}
            required
          />
        </div>

        <button
          type="submit"
          className="button button-dark"
          disabled={busy}
        >
          {busy
            ? "Submitting request…"
            : "Submit changes for approval →"}
        </button>
      </form>
    </section>
  );
}
