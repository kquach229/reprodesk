"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

export function UploadForm() {
  const router = useRouter();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const uploadFile = useCallback(
    async (file: File) => {
      setError(null);
      setLoading(true);
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/api/reports", {
          method: "POST",
          body: form,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error ?? "Upload failed");
        }
        router.push(data.url);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setLoading(false);
      }
    },
    [router],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) void uploadFile(file);
    },
    [uploadFile],
  );

  return (
    <div className="w-full max-w-xl">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed px-8 py-12 transition-colors ${
          dragging
            ? "border-cyan-400 bg-cyan-500/10"
            : "border-zinc-600 bg-zinc-900/50 hover:border-zinc-500"
        }`}
      >
        <input
          type="file"
          accept=".json,application/json"
          className="sr-only"
          disabled={loading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void uploadFile(file);
          }}
        />
        <span className="text-4xl" aria-hidden>
          📋
        </span>
        <span className="text-center text-lg font-medium text-zinc-100">
          {loading ? "Uploading…" : "Drop reprodesk-report.json here"}
        </span>
        <span className="text-sm text-zinc-400">or click to browse</span>
      </label>
      {error && (
        <p className="mt-3 text-center text-sm text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}



