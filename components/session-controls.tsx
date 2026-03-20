"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type SessionControlsProps = {
  name: string;
  title: string;
  role: string;
  unreadCount?: number;
  workspaceHref?: string;
};

export function SessionControls({ name, title, role, unreadCount = 0, workspaceHref }: SessionControlsProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await fetch("/api/session", { method: "DELETE" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="session-controls">
      <div className="session-meta">
        <strong>{name}</strong>
        <span>
          {title} · {role.replaceAll("_", " ")}
        </span>
      </div>
      <Link href="/following" className="button button-secondary button-small">
        Following
      </Link>
      <Link href="/collections?mine=true" className="button button-secondary button-small">
        My collections
      </Link>
      <Link href="/notifications" className="button button-secondary button-small">
        Notifications{unreadCount > 0 ? ` (${unreadCount})` : ""}
      </Link>
      {workspaceHref ? (
        <Link href={workspaceHref} className="button button-secondary button-small">
          Workspace
        </Link>
      ) : null}
      <button type="button" className="button button-secondary button-small" onClick={signOut} disabled={pending}>
        {pending ? "Signing out..." : "Sign out"}
      </button>
    </div>
  );
}
