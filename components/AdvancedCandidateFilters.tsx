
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

    const loadCandidates = async () => {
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
    };

    loadCandidates();

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredCandidates = useMemo(() => {
    const query = search.trim().toLowerCase();
    const skillQuery = skill.trim().toLowerCase();

    const min = Math.max(
      0,
      Math.min(100, Number(minimumScore) || 0)
    );

    const max = Math.max(
      0,
      Math.min(100, Number(maximumScore) || 100)
    );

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
        batch === "all" ||
        String(candidate.batchYear) === batch;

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
    <section className="content-card" id="advanced-candidate-filters">
      <div className="card-heading">
        <div>
          <span className="eyebrow">TALENT DISCOVERY</span>
          <h2>Advanced candidate search</h2>
          <p>
            Find eligible public student profiles using technical
            skills, readiness scores, institution and graduation batch.
          </p>
        </div>

        <span className="tag">
          {filteredCandidates.length} matching
        </span>
      </div>

      {error && (
        <p role="alert" style={{ color: "#ef4444" }}>
          {error}
        </p>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 14,
          marginBottom: 22,
        }}
      >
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

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 18,
        }}
      >
        <p style={{ margin: 0, fontSize: 13, opacity: 0.7 }}>
          Showing {filteredCandidates.length} of {candidates.length} eligible candidates
        </p>

        <button
          type="button"
          className="button button-outline button-small"
          onClick={resetFilters}
        >
          Reset filters
        </button>
      </div>

      {loading ? (
        <div className="empty-state">Loading candidate directory...</div>
      ) : filteredCandidates.length === 0 ? (
        <div className="empty-state">
          No candidates match these filters. Try adjusting your search.
        </div>
      ) : (
        <div className="network-grid">
          {filteredCandidates.map((candidate) => (
            <article className="network-card" key={candidate.id}>
              <div className="network-card-icon">♧</div>

              <div>
                <h3>{candidate.name}</h3>

                {candidate.headline && <p>{candidate.headline}</p>}

                <p>
                  <strong>Institution:</strong>{" "}
                  {candidate.institutionName}
                </p>

                <p>
                  <strong>Graduation batch:</strong>{" "}
                  {candidate.batchYear ?? "Not provided"}
                </p>

                <p>
                  <strong>Readiness:</strong>{" "}
                  {candidate.readinessScore}/100
                </p>

                {candidate.repository && (
                  <p>
                    <strong>Latest repository:</strong>{" "}
                    {candidate.repository}
                  </p>
                )}

                <p style={{ fontSize: 12, opacity: 0.65 }}>
                  Assessed{" "}
                  {new Date(candidate.assessedAt).toLocaleDateString()}
                </p>
              </div>

              {candidate.skills.length > 0 && (
                <div className="skill-chips">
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
