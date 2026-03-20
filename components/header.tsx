"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { SessionControls } from "@/components/session-controls";

const navigation = [
  { href: "/models", label: "Models" },
  { href: "/datasets", label: "Datasets" },
  { href: "/skills", label: "Skills" },
  { href: "/deploy", label: "Deploy" },
  { href: "/organizations", label: "Organizations" },
  { href: "/collections", label: "Collections" },
  { href: "/discussions", label: "Discussions" },
  { href: "/benchmarks", label: "Benchmarks" },
  { href: "/reports", label: "Reports" }
];

type HeaderSessionUser = {
  id: string;
  email: string;
  name: string;
  role: "reviewer" | "org_admin";
  title: string;
  organization: {
    id: string;
    slug: string;
    name: string;
  } | null;
};

type SessionPayload = {
  user: HeaderSessionUser | null;
  unreadNotificationCount?: number;
};

function getDefaultRouteForUser(user: HeaderSessionUser) {
  if (user.role === "reviewer") {
    return "/dashboard";
  }

  return user.organization?.slug ? `/workspaces/${user.organization.slug}` : "/";
}

export function Header() {
  const pathname = usePathname();
  const [session, setSession] = useState<SessionPayload>({
    user: null,
    unreadNotificationCount: 0
  });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadSession() {
      try {
        const response = await fetch("/api/session", {
          cache: "no-store"
        });
        const payload = (await response.json()) as SessionPayload & { error?: string };

        if (!active) {
          return;
        }

        if (!response.ok) {
          throw new Error(payload.error || "Unable to load session");
        }

        setSession({
          user: payload.user ?? null,
          unreadNotificationCount: payload.unreadNotificationCount ?? 0
        });
      } catch {
        if (!active) {
          return;
        }

        setSession({ user: null, unreadNotificationCount: 0 });
      } finally {
        if (active) {
          setLoaded(true);
        }
      }
    }

    setLoaded(false);
    void loadSession();

    return () => {
      active = false;
    };
  }, [pathname]);

  const user = session.user;
  const unreadCount = session.unreadNotificationCount ?? 0;

  return (
    <header className="site-header">
      <div className="container nav-shell">
        <Link href="/" className="brand-mark">
          <span className="brand-badge">L3</span>
          <span>
            <strong>Open Model Hub</strong>
            <small>Fully open model infrastructure</small>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Primary">
          {navigation.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
          <Link href="/submit">Submit</Link>
          {user ? (
            <Link href="/notifications">
              Notifications{unreadCount > 0 ? ` (${unreadCount})` : ""}
            </Link>
          ) : null}
          {user?.role === "reviewer" ? <Link href="/dashboard">Dashboard</Link> : null}
          {user?.role === "reviewer" ? <Link href="/audit">Audit</Link> : null}
          {user?.role === "reviewer" ? <Link href="/jobs">Jobs</Link> : null}
          {user?.role === "reviewer" ? <Link href="/workers">Workers</Link> : null}
          {user?.role === "reviewer" ? <Link href="/identity">Identity</Link> : null}
          {user?.role === "org_admin" ? <Link href="/destinations">Destinations</Link> : null}
          {user?.role === "org_admin" ? <Link href="/deployments">Deployments</Link> : null}
          {user?.role === "org_admin" ? <Link href={getDefaultRouteForUser(user)}>Workspace</Link> : null}
        </nav>

        <div className="nav-actions">
          {!loaded ? (
            <span className="button button-secondary" aria-hidden="true">
              Loading session…
            </span>
          ) : user ? (
            <SessionControls
              name={user.name}
              title={user.title}
              role={user.role}
              unreadCount={unreadCount}
              workspaceHref={user.role === "org_admin" ? getDefaultRouteForUser(user) : undefined}
            />
          ) : (
            <Link href="/login" className="button button-secondary">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
