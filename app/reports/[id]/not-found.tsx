import Link from "next/link";

export default function ReportNotFound() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-bold text-zinc-100">Report not found</h1>
      <p className="text-zinc-400">
        This snapshot may have expired or the link is incorrect.
      </p>
      <Link
        href="/"
        className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500"
      >
        Back to home
      </Link>
    </div>
  );
}
