"use client";

export default function CareersError({ reset }: { reset: () => void }) {
  return (
    <div role="alert">
      <h1>Something went wrong</h1>
      <p className="lead">Our careers page is not responding right now.</p>
      <button type="button" className="apply" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
