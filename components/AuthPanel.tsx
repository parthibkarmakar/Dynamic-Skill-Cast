import type { ReactNode } from "react";
import Brand from "@/components/Brand";

export default function AuthPanel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <main className="auth-page"><div className="auth-aside"><Brand light /><div className="auth-aside-copy"><span className="eyebrow eyebrow-light">Evidence-led capability</span><h1>Let your work<br /><em>speak for itself.</em></h1><p>Connect real projects. Understand your strengths. Make better technical opportunities visible.</p><div className="auth-proof"><div className="proof-orbit">✳</div><div><b>Proof over promises.</b><small>Technical capability, grounded in repository evidence.</small></div></div></div><div className="auth-aside-footer">© 2026 Dynamic Skill-Cast</div></div><div className="auth-main"><div className="auth-card"><div className="auth-heading"><span className="eyebrow">WELCOME TO DSC</span><h2>{title}</h2><p>{description}</p></div>{children}</div></div></main>;
}
