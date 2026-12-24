"use client";
import Link from "next/link";
import { usePaginatedQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  ArrowRight,
  CircleCheck,
  Leaf,
  PackageOpen,
  ShieldCheck,
  Wrench,
  UsersRound,
} from "lucide-react";
export default function Home() {
  const {
    results: tools,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.tools.listPublicToolsPage,
    {},
    { initialNumItems: 20 },
  );
  return (
    <div className="landing">
      <header className="public-nav">
        <Link href="/" className="brand">
          <span className="brand-mark">
            <PackageOpen size={23} />
          </span>
          LendLoop<span className="dot">.</span>
        </Link>
        <div className="row">
          <Link className="text-link" href="/sign-in">
            Sign in
          </Link>
          <Link className="btn" href="/sign-up">
            Join the loop <ArrowRight size={17} />
          </Link>
        </div>
      </header>
      <main className="landing-content">
        <section className="hero">
          <div>
            <div className="eyebrow">
              <Leaf size={15} /> A little less buying. A lot more sharing.
            </div>
            <h1>
              Good neighbors.
              <br />
              <em>Great tools.</em>
            </h1>
            <p>
              Borrow what you need. Lend what you don’t. Make the most of what’s
              already in your neighborhood.
            </p>
            <Link href="/sign-in" className="btn big">
              Sign in to lend or borrow <ArrowRight size={19} />
            </Link>
            <div className="hero-note">
              <ShieldCheck size={16} /> Private by design. Share only what
              matters.
            </div>
          </div>
          <div className="hero-visual">
            <div className="visual-top">
              <span className="brand-mark light">
                <Wrench size={32} />
              </span>
              <span className="pill">● Available nearby</span>
            </div>
            <div className="visual-title">
              Make something
              <br />
              together.
            </div>
            <div className="visual-card">
              <PackageOpen size={26} />
              <div>
                <strong>Share a tool</strong>
                <small>Make room for the good stuff.</small>
              </div>
              <CircleCheck size={23} />
            </div>
            <div className="visual-card">
              <UsersRound size={26} />
              <div>
                <strong>Meet a neighbor</strong>
                <small>One request at a time.</small>
              </div>
              <ArrowRight size={22} />
            </div>
          </div>
        </section>
        <section className="public-catalog">
          <div className="section-heading">
            <div>
              <div className="eyebrow">THE COMMUNITY SHELF</div>
              <h2>Ready to borrow</h2>
              <p>Explore the tools available in the community.</p>
            </div>
            <Link href="/sign-in" className="text-link">
              View tools <ArrowRight size={16} />
            </Link>
          </div>
          {status === "LoadingFirstPage" ? (
            <div className="panel">Loading tools…</div>
          ) : tools.length === 0 ? (
            <div className="panel empty">
              <Wrench size={32} />
              <h3>The shelf is ready.</h3>
              <p>Be the first neighbor to list a tool.</p>
            </div>
          ) : (
            <div className="grid">
              {tools.map((t, i) => (
                <article className="tool-card" key={i}>
                  <div className="tool-icon">
                    <Wrench />
                  </div>
                  <h3>{t.name}</h3>
                  <span className="badge">{t.category}</span>
                </article>
              ))}
            </div>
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
        </section>
      </main>
      <footer>
        <span>© {new Date().getFullYear()} LendLoop</span>
        <span>Built around trust and community.</span>
      </footer>
    </div>
  );
}
