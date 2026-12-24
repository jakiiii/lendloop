import Link from "next/link";
export default function NotFound() {
  return (
    <main className="center">
      <div className="panel">
        <h1>Page not found</h1>
        <Link className="btn" href="/">
          Back to LendLoop
        </Link>
      </div>
    </main>
  );
}
