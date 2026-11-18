import Link from "next/link";

export default function Brand({ light = false }: { light?: boolean }) {
  return <Link href="/" className={`brand ${light ? "brand-light" : ""}`} aria-label="Dynamic Skill-Cast home">
    <span className="brand-mark"><span /><span /><span /></span>
    <span>Dynamic Skill-Cast</span>
  </Link>;
}
