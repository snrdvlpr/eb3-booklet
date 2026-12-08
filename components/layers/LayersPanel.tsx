"use client";

import { DesignDocument, REQUIRED_ROLES } from "@/lib/validation/schema";
import { useEditorStore } from "@/lib/store/editorStore";
import { elementLabel } from "@/lib/design/labels";

const ICONS: Record<string, string> = {
  text: "T",
  image: "🖼",
  shape: "▭",
  line: "—"
};

export function LayersPanel({ design }: { design: DesignDocument }) {
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const selectElement = useEditorStore((s) => s.selectElement);
  const moveLayer = useEditorStore((s) => s.moveLayer);
  const deleteElement = useEditorStore((s) => s.deleteElement);

  // Topmost layer (highest zIndex) shown first, matching how a designer reads a layer list.
  const ordered = [...design.elements].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <div className="flex h-full flex-col">
      <h2 className="border-b border-gray-200 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
        Layers
      </h2>
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {ordered.map((el) => {
          const isSelected = el.id === selectedElementId;
          const isRequired = REQUIRED_ROLES.includes(el.role);
          return (
            <div
              key={el.id}
              onClick={() => selectElement(el.id)}
              className={`flex cursor-pointer items-center gap-2 border-b border-gray-100 px-3 py-2 text-xs ${
                isSelected ? "bg-blue-50 text-blue-700" : "hover:bg-gray-50"
              }`}
            >
              <span className="w-4 text-center text-gray-400">{ICONS[el.type]}</span>
              <span className="flex-1 truncate">{elementLabel(el)}</span>
              {isRequired && (
                <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-500">
                  required
                </span>
              )}
              <div className="flex gap-0.5">
                <button
                  type="button"
                  title="Bring forward"
                  onClick={(e) => {
                    e.stopPropagation();
                    moveLayer(el.id, "up");
                  }}
                  className="rounded px-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700"
                >
                  ↑
                </button>
                <button
                  type="button"
                  title="Send backward"
                  onClick={(e) => {
                    e.stopPropagation();
                    moveLayer(el.id, "down");
                  }}
                  className="rounded px-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700"
                >
                  ↓
                </button>
                {!isRequired && (
                  <button
                    type="button"
                    title="Delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteElement(el.id);
                    }}
                    className="rounded px-1 text-gray-400 hover:bg-red-100 hover:text-red-600"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
