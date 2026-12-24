"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery, useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import {
  PackageOpen,
  LayoutDashboard,
  Search,
  Wrench,
  Inbox,
  ArrowDownUp,
  CalendarDays,
  UserRound,
  ShieldCheck,
  Menu,
  X,
} from "lucide-react";
const links = [
  ["Dashboard", "/dashboard", LayoutDashboard],
  ["Browse tools", "/tools", Search],
  ["My listings", "/my-listings", Wrench],
  ["My requests", "/my-requests", ArrowDownUp],
  ["Incoming requests", "/incoming-requests", Inbox],
  ["My loans", "/loans", CalendarDays],
  ["Profile", "/profile", UserRound],
] as const;
export function Workspace({ children }: { children: React.ReactNode }) {
  const auth = useConvexAuth(),
    user = useQuery(
      api.users.getCurrentUser,
      auth.isAuthenticated ? {} : "skip",
    ),
    ensure = useMutation(api.users.ensureCurrentUser),
    [error, setError] = useState(""),
    [menu, setMenu] = useState(false),
    path = usePathname();
  useEffect(() => {
    if (auth.isAuthenticated && user === null)
      void ensure({}).catch(() =>
        setError("Could not initialize profile. Refresh to retry."),
      );
  }, [auth.isAuthenticated, user, ensure]);
  if (auth.isLoading || user === undefined || user === null)
    return (
      <main className="center">
        <div className="panel">
          {error ||
            (!auth.isLoading && !auth.isAuthenticated
              ? "Authentication with the data service is pending. Please sign in again."
              : "Connecting to your workspace…")}
        </div>
      </main>
    );
  return (
    <div className="shell">
      <aside className={"sidebar " + (menu ? "open" : "")}>
        <Link href="/" className="brand">
          <span className="brand-mark">
            <PackageOpen size={23} />
          </span>
          LendLoop<span className="dot">.</span>
        </Link>
        <div className="side-label">WORKSPACE</div>
        <nav>
          {links.map(([label, href, Icon]) => (
            <Link
              onClick={() => setMenu(false)}
              href={href}
              key={href}
              className={
                path === href || path.startsWith(href + "/") ? "selected" : ""
              }
            >
              <Icon size={19} />
              {label}
            </Link>
          ))}
          {user.role === "admin" && (
            <Link
              onClick={() => setMenu(false)}
              href="/admin"
              className={path.startsWith("/admin") ? "selected" : ""}
            >
              <ShieldCheck size={19} /> Administration
            </Link>
          )}
        </nav>
        <div className="side-bottom">
          <div className="avatar">
            {user.displayName.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <b>{user.displayName}</b>
            <small>
              {user.role === "admin" ? "Administrator" : "Community member"}
            </small>
          </div>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <button
            aria-label={menu ? "Close menu" : "Open menu"}
            className="icon-button mobile-menu"
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <span className="muted">Your community workspace</span>
          <div className="row">
            <span className="online-dot" />
            <span className="muted desktop-only">Connected</span>
            <UserButton />
          </div>
        </header>
        <main className="workspace-content">{children}</main>
      </div>
    </div>
  );
}
