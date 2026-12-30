
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type ProfileData = {
  fullName: string;
  headline: string;
  institutionName: string;
  degree: string;
  department: string;
  universityRollNumber: string;
  registrationNumber: string;
  graduationYear: string;
};

export default function StudentProfileForm({
  initialData,
}: {
  initialData: ProfileData;
}) {
  const router = useRouter();
  const [form, setForm] = useState(initialData);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const update = (field: keyof ProfileData, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not update your profile.");
      }

      setMessage(data.message || "Profile updated successfully.");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-stack" onSubmit={submit}>
      <section className="content-card">
        <div className="card-heading">
          <div>
            <span className="eyebrow">PERSONAL INFORMATION</span>
            <h2>About you</h2>
            <p>Keep your student identity and professional introduction up to date.</p>
          </div>
        </div>

        <div className="field">
          <label htmlFor="fullName">Full name</label>
          <input
            id="fullName"
            value={form.fullName}
            onChange={(e) => update("fullName", e.target.value)}
            maxLength={100}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="headline">Professional headline</label>
          <input
            id="headline"
            value={form.headline}
            onChange={(e) => update("headline", e.target.value)}
            placeholder="e.g. Computer Science Student | Full-Stack Developer"
            maxLength={160}
          />
        </div>
      </section>

      <section className="content-card">
        <div className="card-heading">
          <div>
            <span className="eyebrow">ACADEMIC INFORMATION</span>
            <h2>Your education</h2>
            <p>Update your college and academic identifiers.</p>
          </div>
        </div>

        <div className="field">
          <label htmlFor="institutionName">College / University</label>
          <input
            id="institutionName"
            value={form.institutionName}
            onChange={(e) => update("institutionName", e.target.value)}
            maxLength={180}
          />
        </div>

        <div className="two-column-layout">
          <div className="field">
            <label htmlFor="degree">Degree / Programme</label>
            <input
              id="degree"
              value={form.degree}
              onChange={(e) => update("degree", e.target.value)}
              placeholder="e.g. B.Tech"
              maxLength={120}
            />
          </div>

          <div className="field">
            <label htmlFor="department">Department</label>
            <input
              id="department"
              value={form.department}
              onChange={(e) => update("department", e.target.value)}
              placeholder="e.g. Computer Science"
              maxLength={120}
            />
          </div>

          <div className="field">
            <label htmlFor="universityRollNumber">University roll number</label>
            <input
              id="universityRollNumber"
              value={form.universityRollNumber}
              onChange={(e) =>
                update("universityRollNumber", e.target.value)
              }
              maxLength={80}
            />
          </div>

          <div className="field">
            <label htmlFor="registrationNumber">Registration number</label>
            <input
              id="registrationNumber"
              value={form.registrationNumber}
              onChange={(e) =>
                update("registrationNumber", e.target.value)
              }
              maxLength={80}
            />
          </div>

          <div className="field">
            <label htmlFor="graduationYear">Expected graduation year</label>
            <input
              id="graduationYear"
              type="number"
              min="2000"
              max="2100"
              value={form.graduationYear}
              onChange={(e) => update("graduationYear", e.target.value)}
              placeholder="e.g. 2027"
            />
          </div>
        </div>
      </section>

      {error && <p className="form-error">{error}</p>}
      {message && <p className="form-success">{message}</p>}

      <div>
        <button className="button button-dark" disabled={busy}>
          {busy ? "Saving changes…" : "Save profile changes"}
          <span>→</span>
        </button>
      </div>
    </form>
  );
}
