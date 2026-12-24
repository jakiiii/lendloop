"use client";
import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import {
  Title,
  Notice,
  Empty,
  State,
  useOperation,
} from "@/components/ViewKit";
import { Loans } from "../loans/Views";
import { api } from "../../../convex/_generated/api";

export function AdminGate({ panel }: { panel: string }) {
  const u = useQuery(api.users.getCurrentUser);
  if (u === undefined) return <p>Loading…</p>;
  if (u?.role !== "admin")
    return <Empty text="Administrator access required." />;
  return (
    <>
      <Title
        title="Administration"
        desc="Manage community trust, listings, loans, and delivery status."
      />
      <div className="filters">
        {["overview", "tools", "loans", "users", "automation"].map((p) => (
          <Link
            key={p}
            href={p === "overview" ? "/admin" : "/admin/" + p}
            className={"btn " + (panel === p ? "" : "secondary")}
          >
            {p[0].toUpperCase() + p.slice(1)}
          </Link>
        ))}
      </div>
      {panel === "loans" ? (
        <Loans admin />
      ) : panel === "tools" ? (
        <AdminTools />
      ) : panel === "users" ? (
        <AdminUsers />
      ) : (
        <Delivery />
      )}
    </>
  );
}

function AdminTools() {
  const rows = useQuery(api.admin.listAllTools),
    remove = useMutation(api.tools.removeListing),
    op = useOperation();
  return (
    <div className="panel">
      <h2>Listings</h2>
      <Notice message={op.message} />
      {rows?.map((t) => (
        <div key={t._id} className="list-row">
          <div>
            <b>{t.name}</b>
            <small>{t.category}</small>
          </div>
          <div className="row">
            <State>{t.status}</State>
            {t.status === "active" && (
              <button
                className="btn danger small"
                onClick={() => {
                  if (confirm("Archive this listing?"))
                    void op.run(
                      () => remove({ id: t._id }),
                      "Listing archived.",
                    );
                }}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function AdminUsers() {
  const users = useQuery(api.admin.listUsers),
    trust = useMutation(api.admin.setTrustedLender),
    op = useOperation();
  return (
    <div className="panel">
      <h2>Community members</h2>
      <Notice message={op.message} />
      {users?.map((u) => (
        <div key={u._id} className="list-row">
          <div>
            <b>{u.displayName}</b>
            <small>{u.role}</small>
          </div>
          <button
            className={"btn small " + (u.isTrustedLender ? "secondary" : "")}
            onClick={() =>
              void op.run(
                () => trust({ id: u._id, trusted: !u.isTrustedLender }),
                "Trusted lender status updated.",
              )
            }
          >
            {u.isTrustedLender ? "Remove trusted" : "Mark trusted"}
          </button>
        </div>
      ))}
    </div>
  );
}

function Delivery() {
  const rows = useQuery(api.admin.listAutomation);
  return (
    <div className="panel">
      <h2>Automation delivery activity</h2>
      {rows?.length ? (
        rows.map((e) => (
          <div key={e._id} className="list-row">
            <div>
              <b>{e.toolName}</b>
              <small>
                {e.type} · {e.attempts} attempt(s)
              </small>
              {e.error && <small>{e.error}</small>}
            </div>
            <State>{e.status}</State>
          </div>
        ))
      ) : (
        <p className="muted">No events yet.</p>
      )}
    </div>
  );
}
