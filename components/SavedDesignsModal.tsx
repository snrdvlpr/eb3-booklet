"use client";

import { useEffect, useState } from "react";
import { SavedDesign, deleteSavedDesign, duplicateDesign, listSavedDesigns } from "@/lib/storage/savedDesigns";
import { StaticPreview } from "@/components/editor/StaticPreview";

export function SavedDesignsModal({
  onLoad,
  onClose
}: {
  onLoad: (saved: SavedDesign) => void;
  onClose: () => void;
}) {
  const [designs, setDesigns] = useState<SavedDesign[]>([]);

  useEffect(() => {
    setDesigns(listSavedDesigns());
  }, []);

  function refresh() {
    setDesigns(listSavedDesigns());
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6">
      <div className="max-h-full w-full max-w-3xl overflow-y-auto rounded-lg bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Saved Designs</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
            ✕
          </button>
        </div>
        {designs.length === 0 && <p className="text-xs text-gray-400">No saved designs yet.</p>}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {designs.map((d) => (
            <div key={d.id} className="flex flex-col items-center gap-1.5">
              <button onClick={() => onLoad(d)} className="rounded border border-transparent hover:border-blue-400">
                <StaticPreview design={d.design} width={140} />
              </button>
              <span className="w-full truncate text-center text-[11px] font-medium text-gray-700" title={d.name}>
                {d.name}
              </span>
              <span className="text-[10px] text-gray-400">{new Date(d.savedAt).toLocaleString()}</span>
              <div className="flex gap-1">
                <button
                  onClick={() => {
                    duplicateDesign(d.id);
                    refresh();
                  }}
                  className="rounded border border-gray-300 px-1.5 py-0.5 text-[10px] hover:bg-gray-50"
                >
                  Duplicate
                </button>
                <button
                  onClick={() => {
                    deleteSavedDesign(d.id);
                    refresh();
                  }}
                  className="rounded border border-red-300 px-1.5 py-0.5 text-[10px] text-red-600 hover:bg-red-50"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
