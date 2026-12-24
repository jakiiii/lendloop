"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery, useMutation, usePaginatedQuery } from "convex/react";
import { ArrowRight, Plus, Search, Wrench } from "lucide-react";
import {
  Title,
  Notice,
  Empty,
  State,
  useOperation,
  cats,
  conditions,
  dateISO,
  type Cat,
  type Condition,
} from "@/components/ViewKit";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { api } from "../../../convex/_generated/api";

export function Browse() {
  const [category, setCategory] = useState<Cat | "">(""),
    [search, setSearch] = useState("");
  const {
    results: list,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.tools.listToolsPage,
    {
      ...(category ? { category } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
    },
    { initialNumItems: 20 },
  );
  return (
    <>
      <Title
        title="Browse tools"
        desc="Find what you need from neighbors who are ready to share."
      />
      <div className="filters">
        <label className="search">
          <Search size={18} />
          <input
            placeholder="Search tools…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter category"
          value={category}
          onChange={(e) => setCategory(e.target.value as Cat | "")}
        >
          <option value="">All categories</option>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {status === "LoadingFirstPage" ? (
        <p>Loading tools…</p>
      ) : (
        <div className="grid">
          {list.map((t) => (
            <article className="tool-card" key={t._id}>
              <div className="tool-header">
                <div className="tool-icon">
                  <Wrench />
                </div>
                <State>{t.available ? "Available" : "Reserved"}</State>
              </div>
              <h3>{t.name}</h3>
              <span className="badge">{t.category}</span>
              <p>{t.description}</p>
              <small>
                {t.condition} · {t.isMine ? "Your listing" : t.lender}
                {t.trusted ? " · Trusted lender" : ""}
              </small>
              <Link href={"/tools/" + t._id} className="btn secondary full">
                View details <ArrowRight size={16} />
              </Link>
            </article>
          ))}
        </div>
      )}
      {status === "Exhausted" && list.length === 0 && (
        <Empty text="No tools found in this category." />
      )}
      {status === "CanLoadMore" && (
        <button
          className="btn secondary"
          style={{ marginTop: 16 }}
          onClick={() => loadMore(20)}
        >
          Load more tools
        </button>
      )}
    </>
  );
}

export function ToolDetails({ id }: { id: Id<"tools"> }) {
  const t = useQuery(api.tools.getToolDetails, { id }),
    create = useMutation(api.requests.createRequest),
    op = useOperation(),
    [start, setStart] = useState(dateISO()),
    [end, setEnd] = useState(dateISO());
  if (t === undefined) return <p>Loading tool…</p>;
  if (!t) return <Empty text="This listing is unavailable." />;
  return (
    <>
      <Title title={t.name} desc={t.category + " · " + t.condition} />
      <div className="panel detail">
        <div className="tool-icon large">
          <Wrench size={36} />
        </div>
        <div>
          <State>{t.available ? "Available" : "Reserved"}</State>
          <p>{t.description}</p>
          <p className="muted">
            Lender: {t.lender} {t.trusted ? " · Trusted lender" : ""}
          </p>
        </div>
      </div>
      {!t.isMine && (
        <form
          className="panel form"
          onSubmit={(e) => {
            e.preventDefault();
            void op.run(
              () =>
                create({
                  toolId: id,
                  startDate: Date.parse(start),
                  endDate: Date.parse(end),
                }),
              "Request sent to the lender.",
            );
          }}
        >
          <h2>Request to borrow</h2>
          <div className="form-grid">
            <label>
              From
              <input
                type="date"
                required
                min={dateISO()}
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              Until
              <input
                type="date"
                required
                min={start}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>
          <button className="btn" disabled={op.busy}>
            Send request <ArrowRight size={17} />
          </button>
          <Notice message={op.message} />
        </form>
      )}
    </>
  );
}

export function Listings() {
  const rows = useQuery(api.tools.listMyTools),
    create = useMutation(api.tools.createTool),
    update = useMutation(api.tools.updateTool),
    remove = useMutation(api.tools.deleteTool),
    op = useOperation();
  const [editing, setEditing] = useState<Doc<"tools"> | null>(null),
    [show, setShow] = useState(false),
    [name, setName] = useState(""),
    [category, setCategory] = useState<Cat>("Hand tools"),
    [condition, setCondition] = useState<Condition>("Good"),
    [description, setDescription] = useState("");
  function open(t?: Doc<"tools">) {
    setEditing(t ?? null);
    setName(t?.name ?? "");
    setCategory(t?.category ?? "Hand tools");
    setCondition(t?.condition ?? "Good");
    setDescription(t?.description ?? "");
    setShow(true);
  }
  return (
    <>
      <Title
        title="My listings"
        desc="Manage your tools and keep the community shelf up to date."
      >
        <button className="btn" onClick={() => open()}>
          <Plus size={18} /> Add listing
        </button>
      </Title>
      <Notice message={op.message} />
      {show && (
        <form
          className="panel form"
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = { name, category, condition, description };
            if (
              await op.run(
                () =>
                  editing
                    ? update({ id: editing._id, ...fields })
                    : create(fields),
                editing ? "Listing updated." : "Tool listed.",
              )
            )
              setShow(false);
          }}
        >
          <h2>{editing ? "Edit listing" : "List a tool"}</h2>
          <label>
            Tool name
            <input
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="form-grid">
            <label>
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Cat)}
              >
                {cats.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Condition
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as Condition)}
              >
                {conditions.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Description
            <textarea
              required
              minLength={5}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="row">
            <button className="btn" disabled={op.busy}>
              Save listing
            </button>
            <button
              type="button"
              className="btn secondary"
              onClick={() => setShow(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {rows === undefined ? (
        <p>Loading…</p>
      ) : rows.length === 0 ? (
        <Empty text="You haven’t listed anything yet." />
      ) : (
        <div className="panel">
          {rows.map((t) => (
            <div className="list-row" key={t._id}>
              <div>
                <b>{t.name}</b>
                <small>
                  {t.category} · {t.condition}
                </small>
              </div>
              <div className="row">
                <button className="btn small secondary" onClick={() => open(t)}>
                  Edit
                </button>
                <button
                  className="btn small danger"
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
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
