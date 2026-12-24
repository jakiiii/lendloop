"use client";
import Link from "next/link";
import { useQuery } from "convex/react";
import {
  ArrowRight,
  CalendarDays,
  ClipboardList,
  Inbox,
  Plus,
  Wrench,
} from "lucide-react";
import { Title, State, fmt } from "@/components/ViewKit";
import { api } from "../../../convex/_generated/api";

export function Dashboard() {
  const u = useQuery(api.users.getCurrentUser),
    tools = useQuery(api.tools.listMyTools),
    req = useQuery(api.requests.listMyRequests),
    incoming = useQuery(api.requests.listIncomingRequests),
    loans = useQuery(api.loans.listMyLoans),
    notifications = useQuery(api.notifications.listMine);
  const stats = [
    ["My listings", tools?.length, Wrench],
    [
      "Pending requests",
      req?.filter((r) => r.status === "pending").length,
      ClipboardList,
    ],
    [
      "Incoming requests",
      incoming?.filter((r) => r.status === "pending").length,
      Inbox,
    ],
    [
      "Active loans",
      loans?.filter((l) => l.status === "active").length,
      CalendarDays,
    ],
  ] as const;
  return (
    <>
      <Title
        title={"Hello, " + (u?.displayName || "neighbor")}
        desc="Here’s what’s happening in your lending community."
      >
        <Link href="/my-listings" className="btn">
          <Plus size={18} /> List a tool
        </Link>
      </Title>
      <div className="stat-grid">
        {stats.map(([label, value, Icon]) => (
          <div className="stat" key={label}>
            <div className="stat-top">
              <span>{label}</span>
              <Icon size={20} />
            </div>
            <strong>{value ?? "—"}</strong>
          </div>
        ))}
      </div>
      <div className="welcome-banner">
        <div>
          <h2>Something to share?</h2>
          <p>
            Put your unused tools to good use and help a neighbor finish their
            next project.
          </p>
          <Link className="btn light-btn" href="/tools">
            Browse community tools <ArrowRight size={16} />
          </Link>
        </div>
        <Wrench size={100} />
      </div>
      <section className="panel">
        <h2>Recent requests</h2>
        {req === undefined ? (
          <p>Loading…</p>
        ) : req.length === 0 ? (
          <p className="muted">No requests yet. Explore the community shelf.</p>
        ) : (
          req.slice(0, 5).map((r) => (
            <div className="list-row" key={r._id}>
              <div>
                <b>{r.toolName}</b>
                <small>
                  {fmt(r.startDate)} – {fmt(r.endDate)}
                </small>
              </div>
              <State>{r.status}</State>
            </div>
          ))
        )}
      </section>
      <section className="panel">
        <h2>Recent notifications</h2>
        {notifications === undefined ? (
          <p>Loading…</p>
        ) : notifications.length === 0 ? (
          <p className="muted">No notifications yet.</p>
        ) : (
          notifications.map((n) => (
            <div className="list-row" key={n._id}>
              <div>
                <b>{n.toolName}</b>
                <small>{n.type.replace("borrow_request.", "Request ")}</small>
              </div>
              <small>{fmt(n.createdAt)}</small>
            </div>
          ))
        )}
      </section>
    </>
  );
}
