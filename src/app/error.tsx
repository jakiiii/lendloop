"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <main className="center">
      <div className="panel">
        <h2>Something went wrong</h2>
        <p>Please try again. No sensitive information has been displayed.</p>
        <button className="btn" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
