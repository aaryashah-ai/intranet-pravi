import Link from "next/link";

export default function NotFound() {
  return (
    <div>
      <h1>Page Not Found</h1>
      <p className="mt-2 mb-4 text-foreground/55">This page does not exist, or it has moved.</p>
      <Link href="/" className="pv-back">
        ← Home
      </Link>
    </div>
  );
}
