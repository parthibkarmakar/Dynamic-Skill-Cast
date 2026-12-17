import Link from "next/link";
import TopNav from "@/components/TopNav";
const features = [
  {
    icon: "⌘",
    title: "Real project evidence",
    text: "Read repository structure, languages, dependencies and implementation signals—not just a list of self-reported skills.",
  },
  {
    icon: "✳",
    title: "AI-assisted capability",
    text: "Gemini turns observed project evidence into transparent skill signals, confidence levels and actionable improvement areas.",
  },
  {
    icon: "↗",
    title: "Better technical matching",
    text: "Give recruiters a clearer view of candidate capabilities and help students understand what their work demonstrates.",
  },
];
const steps = [
  {
    n: "01",
    title: "Connect GitHub",
    text: "Authorize your GitHub identity, then choose the repositories the app may read.",
  },
  {
    n: "02",
    title: "Review evidence",
    text: "Dynamic Skill-Cast collects selected repository metadata and relevant source context.",
  },
  {
    n: "03",
    title: "Understand skills",
    text: "Gemini creates an evidence-linked capability assessment and practical next steps.",
  },
  {
    n: "04",
    title: "Create opportunity",
    text: "Students share profiles, recruiters match skills, and colleges follow cohort progress.",
  },
];
export default function Home() {
  return (
    <>
      <TopNav />
      <main>
        <section className="hero">
          <div>
            <div className="hero-kicker">
              <i /> TECHNICAL CAPABILITY, MADE VISIBLE
            </div>
            <h1>
              Dynamic
              <br />
              <span>Skill-Cast</span>
            </h1>
            <p className="hero-subtitle">
              AI Assisted Technical Capability Platform
            </p>
            <p className="hero-copy">
              A more meaningful way to understand technical ability. Turn real
              GitHub project work into structured skill evidence—and connect
              that evidence to learning, hiring and placement decisions.
            </p>
            <div className="hero-actions">
              <Link href="/signup" className="button button-dark">
                Explore your workspace <span>↗</span>
              </Link>
              <a href="#workflow" className="text-link">
                See how it works <span>↓</span>
              </a>
            </div>
            <div className="hero-footnote">
              <b>GitHub evidence first.</b>
              <span>·</span>
              <span>AI-assisted, human-readable assessments.</span>
            </div>
          </div>
          <div className="hero-visual">
            <div className="visual-top">
              <span>CAPABILITY OVERVIEW</span>
              <div className="window-dots">
                <i />
                <i />
                <i />
              </div>
            </div>
            <div className="profile-preview">
              <span className="preview-overline">
                STUDENT TECHNICAL PROFILE
              </span>
              <div className="profile-head">
                <div className="profile-id">
                  <div className="profile-avatar">DS</div>
                  <div>
                    <b>Developer profile</b>
                    <small>Evidence-based assessment</small>
                  </div>
                </div>
                <div className="preview-score">
                  84<small> / 100</small>
                </div>
              </div>
              <div className="preview-overline">
                TECHNICAL READINESS INDICATOR
              </div>
              <div className="score-track">
                <span />
              </div>
              <div className="preview-skills">
                <div className="preview-skill">
                  <small>LANGUAGES & FRAMEWORKS</small>
                  <b>TypeScript · React</b>
                </div>
                <div className="preview-skill">
                  <small>ENGINEERING PRACTICE</small>
                  <b>APIs · Testing</b>
                </div>
              </div>
            </div>
            <div className="visual-bottom">
              <div className="visual-chip">
                <small>PROJECT SIGNALS</small>
                <b>README · Source · Dependencies</b>
              </div>
              <div className="visual-chip">
                <small>AI OUTPUT</small>
                <b>Skills · Confidence · Next steps</b>
              </div>
            </div>
            <div className="floating-note">
              <strong>✳ Evidence linked</strong>Every skill signal has context.
            </div>
          </div>
        </section>
        <section className="section" id="platform">
          <div className="section-intro">
            <span className="eyebrow">A BETTER SIGNAL</span>
            <h2>
              Move beyond what a profile says.
              <br />
              Understand what the work shows.
            </h2>
            <p>
              Dynamic Skill-Cast brings student project evidence, AI-assisted
              assessment and role-based insights into one considered workspace.
            </p>
          </div>
          <div className="feature-grid">
            {features.map((f) => (
              <article className="feature-card" key={f.title}>
                <div className="feature-icon">{f.icon}</div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="section" id="workflow">
          <div className="section-intro">
            <span className="eyebrow">HOW IT WORKS</span>
            <h2>
              From repository to
              <br />
              recognisable capability.
            </h2>
            <p>
              A transparent workflow that keeps source evidence at the centre of
              every assessment.
            </p>
          </div>
          <div className="workflow">
            {steps.map((s) => (
              <article className="workflow-step" key={s.n}>
                <span>{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="role-band" id="roles">
          <div>
            <span className="eyebrow">ONE PLATFORM, THREE PERSPECTIVES</span>
            <h2>Built for the people shaping technical careers.</h2>
            <p>Students · Recruiters · Colleges and TPO teams</p>
          </div>
          <Link href="/signup" className="button">
            Create your account <span>↗</span>
          </Link>
        </section>
      </main>
      <footer className="site-footer">
        <span>© 2026 Dynamic Skill-Cast</span>
        <span>AI Assisted Technical Capability Platform</span>

        <Link href="/admin/login" className="text-link">
          Administrator Login <span>↗</span>
        </Link>
      </footer>
    </>
  );
}
