"use client";
import Link from "next/link";
import { useQuery, useMutation, usePaginatedQuery } from "convex/react";
import { CheckCircle2 } from "lucide-react";
import {
  Title,
  Notice,
  Empty,
  State,
  useOperation,
  fmt,
} from "@/components/ViewKit";
import type { Id } from "../../../convex/_generated/dataModel";
import { api } from "../../../convex/_generated/api";

export function Loans({ admin = false }: { admin?: boolean }) {
  const personal = useQuery(api.loans.listMyLoans, admin ? "skip" : {});
  const all = usePaginatedQuery(
    api.loans.listAllLoansPage,
    admin ? {} : "skip",
    { initialNumItems: 20 },
  );
  const rows = admin
    ? all.status === "LoadingFirstPage"
      ? undefined
      : all.results
    : personal;
  const returned = useMutation(api.loans.markReturned),
    op = useOperation();
  return (
    <>
      <Title
        title={admin ? "All loans" : "My loans"}
        desc="See active and completed loans, including due dates."
      />
      <Notice message={op.message} />
      {rows === undefined ? (
        <p>Loading…</p>
      ) : rows.length === 0 ? (
        <Empty text="No loans yet." />
      ) : (
        <div className="panel">
          {rows.map((l) => (
            <div className="list-row" key={l._id}>
              <div>
                <Link href={"/loans/" + l._id}>
                  <b>{l.toolName}</b>
                </Link>
                <small>
                  {l.borrower} ↔ {l.lender}
                </small>
                <small>Due {fmt(l.dueDate)}</small>
              </div>
              <div className="row wrap">
                <State>{l.overdue ? "Overdue" : l.status}</State>
                {l.status === "active" && !admin && (
                  <button
                    className="btn small"
                    disabled={op.busy}
                    onClick={() =>
                      void op.run(
                        () => returned({ id: l._id }),
                        "Loan marked returned.",
                      )
                    }
                  >
                    Mark returned
                  </button>
                )}
                <Link href={"/loans/" + l._id} className="text-link">
                  Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
      {admin && all.status === "CanLoadMore" && (
        <button className="btn secondary" onClick={() => all.loadMore(20)}>
          Load more loans
        </button>
      )}
    </>
  );
}

export function LoanDetails({ id }: { id: Id<"loans"> }) {
  const l = useQuery(api.loans.getLoanDetails, { id });
  if (!l) return <p>Loading…</p>;
  return (
    <>
      <Title
        title={l.toolName}
        desc="Loan details and recent reminder activity."
      />
      <div className="panel">
        <State>{l.overdue ? "Overdue" : l.status}</State>
        <p>Borrower: {l.borrower}</p>
        <p>Lender: {l.lender}</p>
        <p>
          Loan period: {fmt(l.startDate)} – {fmt(l.dueDate)}
        </p>
      </div>
      <div className="panel">
        <h2>Automation activity</h2>
        {l.activity.length ? (
          l.activity.map((a, i) => (
            <div className="list-row" key={i}>
              <span>
                <CheckCircle2 size={16} /> Reminder {a.status}
              </span>
              <small>{fmt(a.updatedAt)}</small>
            </div>
          ))
        ) : (
          <p className="muted">No reminders yet.</p>
        )}
      </div>
    </>
  );
}
