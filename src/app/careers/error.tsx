"use client";

export default function CareersError({ reset }: { reset: () => void }) {
  return (
    <div role="alert">
      <h1>Something Went Wrong</h1>
      <p className="lead">Our careers page is not responding right now.</p>
      <button type="button" className="apply" onClick={reset}>
        Try Again
      </button>
    </div>
  );
}
