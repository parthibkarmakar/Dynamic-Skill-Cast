import Link from "next/link";
import Brand from "@/components/Brand";
import LogoutButton from "@/components/LogoutButton";
import type { ReactNode } from "react";

const nav = {
  student: [
    { href: "/student/dashboard", label: "Overview", icon: "◫" },
    {
      href: "/student/dashboard#repositories",
      label: "GitHub evidence",
      icon: "⌘",
    },
    { href: "/student/dashboard#skills", label: "Skill profile", icon: "◈" },
    { href: "/student/dashboard#institution", label: "Institution", icon: "▦" },
    { href: "/student/profile", label: "My Profile", icon: "◎" },
  ],

  recruiter: [
    { href: "/recruiter/dashboard", label: "Overview", icon: "◫" },
    { href: "/recruiter/dashboard#roles", label: "Job openings", icon: "▤" },
    {
      href: "/recruiter/dashboard#talent",
      label: "Talent discovery",
      icon: "⌕",
    },
    { href: "/recruiter/dashboard#network", label: "DSC Network", icon: "◎" },
    {
      href: "/organization-profile",
      label: "Organization Profile",
      icon: "◎",
    },
  ],

  college: [
    { href: "/college/dashboard", label: "Overview", icon: "◫" },
    { href: "/college/dashboard#students", label: "Students", icon: "♧" },
    { href: "/college/dashboard#insights", label: "Insights", icon: "◈" },
    {
      href: "/college/dashboard#recruiters",
      label: "Recruiters on DSC",
      icon: "▤",
    },
    {
      href: "/organization-profile",
      label: "Organization Profile",
      icon: "◎",
    },
  ],
};

export default function DashboardFrame({
  role,
  name,
  email,
  children,
}: {
  role: "student" | "recruiter" | "college";
  name: string;
  email?: string;
  children: ReactNode;
}) {
  const links = nav[role];

  const roleName =
    role === "college"
      ? "College / TPO"
      : role.charAt(0).toUpperCase() + role.slice(1);

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Brand />
        </div>

        <div className="workspace-switch">
          <span className="workspace-avatar">D</span>
          <div>
            <strong>DSC Workspace</strong>
            <small>{roleName} portal</small>
          </div>
          <span className="workspace-chevron">⌄</span>
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        <nav className="sidebar-nav">
          {links.map((item) => (
            <Link href={item.href} key={item.href}>
              <span className="side-icon">{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span>✦</span>
            <div>
              <b>Built on real evidence</b>
              <small>Skills, not just claims.</small>
            </div>
          </div>

          <div className="user-mini">
            <div className="avatar">{name.slice(0, 1).toUpperCase()}</div>
            <div className="user-mini-copy">
              <b>{name}</b>
              <small>{email}</small>
            </div>
            <LogoutButton compact />
          </div>
        </div>
      </aside>

      <main className="dashboard-main">
        <div className="mobile-top">
          <Brand />
          <LogoutButton compact />
        </div>
        {children}
      </main>
    </div>
  );
}
