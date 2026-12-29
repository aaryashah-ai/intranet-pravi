import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1>This role is closed</h1>
      <p className="lead">It has been filled, or the link has changed.</p>
      <p>
        <Link href="/careers" className="pv-back">
          See open roles
        </Link>
      </p>
    </>
  );
}
