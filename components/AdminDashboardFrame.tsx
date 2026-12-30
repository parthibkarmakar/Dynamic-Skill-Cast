
"use client";

import Link from "next/link";
import Brand from "@/components/Brand";
import LogoutButton from "@/components/LogoutButton";
import type { ReactNode } from "react";

export default function AdminDashboardFrame({
  name,
  email,
  pendingCount = 0,
  children,
}: {
  name: string;
  email?: string;
  pendingCount?: number;
  children: ReactNode;
}) {
  const implementedFeatures = [
    {
      href: "/admin",
      label: "Overview",
      icon: "◫",
    },
    {
      href: "/admin#approvals",
      label: "Account approvals",
      icon: "✓",
      count: pendingCount,
    },
    {
      href: "/admin#profile-change-requests",
      label: "Profile change requests",
      icon: "✎",
    },
    {
      href: "/admin#users",
      label: "User management",
      icon: "♧",
    },
    {
      href: "/admin#network",
      label: "Platform network",
      icon: "◎",
    },
    {
      href: "/admin#audit-logs",
      label: "Activity logs",
      icon: "◷",
    },
  ];

  const upcomingFeatures = [
    {
      label: "Admin job management",
      icon: "▤",
    },
    {
      label: "Repository monitoring",
      icon: "⌘",
    },
    {
      label: "Platform settings",
      icon: "⚙",
    },
    {
      label: "System health",
      icon: "◇",
    },
  ];

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Brand />
        </div>

        <div className="workspace-switch">
          <span className="workspace-avatar">A</span>

          <div>
            <strong>DSC Administration</strong>
            <small>Platform administrator</small>
          </div>

          <span className="workspace-chevron">⌄</span>
        </div>

        {/* IMPLEMENTED FEATURES */}
        <div className="sidebar-label">
          IMPLEMENTED FEATURES
        </div>

        <nav className="sidebar-nav">
          {implementedFeatures.map((item) => (
            <Link href={item.href} key={item.href}>
              <span className="side-icon">{item.icon}</span>

              {item.label}

              {item.count ? (
                <span className="sidebar-count">
                  {item.count}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>

        {/* UPCOMING FEATURES */}
        <div className="admin-sidebar-upcoming">
          <div className="sidebar-label">
            UPCOMING FEATURES
          </div>

          <div className="admin-sidebar-upcoming-list">
            {upcomingFeatures.map((item) => (
              <div
                className="admin-sidebar-upcoming-item"
                key={item.label}
                title="Coming soon"
              >
                <span className="side-icon">
                  {item.icon}
                </span>

                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span>✦</span>

            <div>
              <b>Platform control center</b>
              <small>Manage Dynamic Skill-Cast.</small>
            </div>
          </div>

          <div className="user-mini">
            <div className="avatar">
              {name.slice(0, 1).toUpperCase()}
            </div>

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
