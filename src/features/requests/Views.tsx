"use client";
import { useQuery, useMutation } from "convex/react";
import { Check } from "lucide-react";
import {
  Title,
  Notice,
  Empty,
  State,
  useOperation,
  fmt,
} from "@/components/ViewKit";
import { api } from "../../../convex/_generated/api";

export function Requests({ incoming = false }: { incoming?: boolean }) {
  const rows = useQuery(
      incoming
        ? api.requests.listIncomingRequests
        : api.requests.listMyRequests,
    ),
    approve = useMutation(api.requests.approveRequest),
    decline = useMutation(api.requests.declineRequest),
    cancel = useMutation(api.requests.cancelRequest),
    op = useOperation();
  return (
    <>
      <Title
        title={incoming ? "Incoming requests" : "My requests"}
        desc={
          incoming
            ? "Review requests from neighbors for your tools."
            : "Track the tools you’ve requested to borrow."
        }
      />
      <Notice message={op.message} />
      {rows === undefined ? (
        <p>Loading…</p>
      ) : rows.length === 0 ? (
        <Empty text="No requests to show." />
      ) : (
        <div className="panel">
          {rows.map((r) => (
            <div className="list-row" key={r._id}>
              <div>
                <b>{r.toolName}</b>
                <small>
                  {incoming ? "Borrower: " + r.borrower : "Lender: " + r.lender}
                </small>
                <small>
                  {fmt(r.startDate)} – {fmt(r.endDate)}
                </small>
              </div>
              <div className="row wrap">
                <State>{r.status}</State>
                {r.status === "pending" &&
                  (incoming ? (
                    <>
                      <button
                        disabled={op.busy}
                        className="btn small"
                        onClick={() =>
                          void op.run(
                            () => approve({ id: r._id }),
                            "Request approved.",
                          )
                        }
                      >
                        <Check size={16} /> Approve
                      </button>
                      <button
                        disabled={op.busy}
                        className="btn small secondary"
                        onClick={() =>
                          void op.run(
                            () => decline({ id: r._id }),
                            "Request declined.",
                          )
                        }
                      >
                        Decline
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={op.busy}
                      className="btn small secondary"
                      onClick={() =>
                        void op.run(
                          () => cancel({ id: r._id }),
                          "Request cancelled.",
                        )
                      }
                    >
                      Cancel
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
