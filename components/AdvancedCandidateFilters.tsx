
"use client";

import { useEffect, useMemo, useState } from "react";

type Candidate = {
  id: string;
  name: string;
  headline: string;
  institutionName: string;
  batchYear: number | null;
  readinessScore: number;
  repository: string;
  skills: string[];
  assessedAt: string;
};

export default function AdvancedCandidateFilters() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [institutions, setInstitutions] = useState<string[]>([]);
  const [batches, setBatches] = useState<number[]>([]);

  const [search, setSearch] = useState("");
  const [skill, setSkill] = useState("");
  const [institution, setInstitution] = useState("all");
  const [batch, setBatch] = useState("all");
  const [minimumScore, setMinimumScore] = useState("0");
  const [maximumScore, setMaximumScore] = useState("100");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadCandidates() {
      try {
        const response = await fetch("/api/recruiter/candidates", {
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Could not load candidates.");
        }

        if (!cancelled) {
          setCandidates(data.candidates || []);
          setInstitutions(data.institutions || []);
          setBatches(data.batches || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load candidates."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadCandidates();

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredCandidates = useMemo(() => {
    const query = search.trim().toLowerCase();
    const skillQuery = skill.trim().toLowerCase();

    const min = Math.max(0, Math.min(100, Number(minimumScore) || 0));
    const max = Math.max(0, Math.min(100, Number(maximumScore) || 100));

    return candidates.filter((candidate) => {
      const matchesSearch =
        !query ||
        candidate.name.toLowerCase().includes(query) ||
        candidate.headline.toLowerCase().includes(query) ||
        candidate.repository.toLowerCase().includes(query);

      const matchesSkill =
        !skillQuery ||
        candidate.skills.some((item) =>
          item.toLowerCase().includes(skillQuery)
        );

      const matchesInstitution =
        institution === "all" ||
        candidate.institutionName === institution;

      const matchesBatch =
        batch === "all" || String(candidate.batchYear) === batch;

      const matchesScore =
        min <= max &&
        candidate.readinessScore >= min &&
        candidate.readinessScore <= max;

      return (
        matchesSearch &&
        matchesSkill &&
        matchesInstitution &&
        matchesBatch &&
        matchesScore
      );
    });
  }, [
    candidates,
    search,
    skill,
    institution,
    batch,
    minimumScore,
    maximumScore,
  ]);

  const resetFilters = () => {
    setSearch("");
    setSkill("");
    setInstitution("all");
    setBatch("all");
    setMinimumScore("0");
    setMaximumScore("100");
  };

  return (
    <section
      className="content-card recruiter-candidate-section"
      id="advanced-candidate-filters"
    >
      <div className="card-heading">
        <div>
          <span className="eyebrow">TALENT DISCOVERY</span>
          <h2>Advanced candidate search</h2>
          <p>
            Find eligible public student profiles using technical skills,
            readiness scores, institution and graduation batch.
          </p>
        </div>

        <span className="tag">
          {filteredCandidates.length} matching
        </span>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="candidate-filter-grid">
        <div className="field">
          <label htmlFor="candidate-search">Name or keyword</label>
          <input
            id="candidate-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, headline, repository"
          />
        </div>

        <div className="field">
          <label htmlFor="candidate-skill">Technical skill</label>
          <input
            id="candidate-skill"
            value={skill}
            onChange={(event) => setSkill(event.target.value)}
            placeholder="e.g. React, Python, SQL"
          />
        </div>

        <div className="field">
          <label htmlFor="candidate-institution">Institution</label>
          <select
            id="candidate-institution"
            value={institution}
            onChange={(event) => setInstitution(event.target.value)}
          >
            <option value="all">All institutions</option>
            <option value="Independent / Not affiliated">
              Independent students
            </option>
            {institutions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="candidate-batch">Graduation batch</label>
          <select
            id="candidate-batch"
            value={batch}
            onChange={(event) => setBatch(event.target.value)}
          >
            <option value="all">All batches</option>
            {batches.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="candidate-min-score">
            Minimum readiness score
          </label>
          <input
            id="candidate-min-score"
            type="number"
            min="0"
            max="100"
            value={minimumScore}
            onChange={(event) => setMinimumScore(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="candidate-max-score">
            Maximum readiness score
          </label>
          <input
            id="candidate-max-score"
            type="number"
            min="0"
            max="100"
            value={maximumScore}
            onChange={(event) => setMaximumScore(event.target.value)}
          />
        </div>
      </div>

      <div className="candidate-results-line">
        <span>
          Showing {filteredCandidates.length} of {candidates.length} eligible
          candidates
        </span>

        <button
          type="button"
          className="button button-outline button-small"
          onClick={resetFilters}
        >
          Reset filters
        </button>
      </div>

      {loading ? (
        <div className="candidate-empty-state">
          Loading candidate directory...
        </div>
      ) : filteredCandidates.length === 0 ? (
        <div className="candidate-empty-state">
          No candidates match these filters. Try adjusting your search.
        </div>
      ) : (
        <div className="recruiter-candidate-grid">
          {filteredCandidates.map((candidate) => (
            <article
              className="recruiter-candidate-card"
              key={candidate.id}
            >
              <div className="candidate-card-header">
                <div style={{ display: "flex", gap: 12, minWidth: 0 }}>
                  <div className="candidate-avatar">
                    {candidate.name?.charAt(0).toUpperCase() || "S"}
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <h3 className="candidate-name">{candidate.name}</h3>
                    <p className="candidate-headline">
                      {candidate.headline || "Student profile"}
                    </p>
                  </div>
                </div>

                <span className="candidate-readiness">
                  {candidate.readinessScore}/100
                </span>
              </div>

              <div className="candidate-detail-list">
                <div className="candidate-detail">
                  <span>Institution</span>
                  <strong>{candidate.institutionName}</strong>
                </div>

                <div className="candidate-detail">
                  <span>Graduation batch</span>
                  <strong>{candidate.batchYear ?? "Not provided"}</strong>
                </div>

                {candidate.repository && (
                  <div className="candidate-detail">
                    <span>Latest repository</span>
                    <strong>{candidate.repository}</strong>
                  </div>
                )}
              </div>

              <small className="candidate-assessed-date">
                Assessed{" "}
                {candidate.assessedAt
                  ? new Date(candidate.assessedAt).toLocaleDateString(
                      "en-IN",
                      {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      }
                    )
                  : "Date unavailable"}
              </small>

              {candidate.skills?.length > 0 && (
                <div className="candidate-skill-list">
                  {candidate.skills.map((item, index) => (
                    <span key={`${candidate.id}-${item}-${index}`}>
                      {item}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
