import Link from "next/link";
import Brand from "@/components/Brand";

export default function TopNav() {
  return <header className="site-nav"><div className="nav-inner"><Brand /><nav className="nav-links"><a href="#platform">Platform</a><a href="#workflow">How it works</a><a href="#roles">For teams</a></nav><div className="nav-actions"><Link href="/login" className="nav-login">Log in</Link><Link href="/signup" className="button button-dark button-small">Get started <span>↗</span></Link></div></div></header>;
}
