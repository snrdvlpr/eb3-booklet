"use client";

import { DesignDocument } from "@/lib/validation/schema";
import { StaticPreview } from "@/components/editor/StaticPreview";

export function VariationsModal({
  docs,
  onPick,
  onClose
}: {
  docs: DesignDocument[];
  onPick: (doc: DesignDocument) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6">
      <div className="max-h-full w-full max-w-4xl overflow-y-auto rounded-lg bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Choose a variation</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
            ✕
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {docs.map((doc, i) => (
            <button
              key={i}
              onClick={() => onPick(doc)}
              className="group flex flex-col items-center gap-2 rounded border border-transparent p-2 hover:border-blue-400"
            >
              <StaticPreview design={doc} width={220} />
              <span className="text-xs font-medium capitalize text-gray-600 group-hover:text-blue-600">
                {doc.design.style}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
