"use client";

import { useRef } from "react";
import { useEditorStore } from "@/lib/store/editorStore";

interface Props {
  onNew: () => void;
  onRegenerate: () => void;
  onExportPdf: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onOpenSaved: () => void;
  onSave: () => void;
  isExportingPdf: boolean;
  hasDesign: boolean;
}

function ToolbarButton({
  onClick,
  disabled,
  children,
  title
}: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      className="rounded px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export function Toolbar({
  onNew,
  onRegenerate,
  onExportPdf,
  onExportJson,
  onImportJson,
  onOpenSaved,
  onSave,
  isExportingPdf,
  hasDesign
}: Props) {
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const importRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex h-12 items-center justify-between border-b border-gray-200 bg-white px-4">
      <div className="flex items-center gap-2">
        <span className="mr-2 text-sm font-bold text-blue-700">EB3 AI Cover Generator</span>
        <span className="text-[10px] rounded bg-gray-100 px-2 py-0.5 text-gray-500">Standalone POC</span>
      </div>
      <div className="flex items-center gap-1">
        <ToolbarButton onClick={onNew}>New</ToolbarButton>
        <ToolbarButton onClick={onSave} disabled={!hasDesign}>
          Save
        </ToolbarButton>
        <ToolbarButton onClick={onOpenSaved}>Saved Designs</ToolbarButton>
        <span className="mx-1 h-5 w-px bg-gray-200" />
        <ToolbarButton onClick={onRegenerate} disabled={!hasDesign}>
          Regenerate
        </ToolbarButton>
        <ToolbarButton onClick={undo} disabled={!canUndo} title="Undo">
          ↶ Undo
        </ToolbarButton>
        <ToolbarButton onClick={redo} disabled={!canRedo} title="Redo">
          ↷ Redo
        </ToolbarButton>
        <span className="mx-1 h-5 w-px bg-gray-200" />
        <ToolbarButton onClick={onExportJson} disabled={!hasDesign}>
          Export JSON
        </ToolbarButton>
        <ToolbarButton onClick={() => importRef.current?.click()}>Import JSON</ToolbarButton>
        <input
          ref={importRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportJson(file);
            e.target.value = "";
          }}
        />
        <ToolbarButton onClick={onExportPdf} disabled={!hasDesign || isExportingPdf}>
          {isExportingPdf ? "Exporting…" : "Export PDF"}
        </ToolbarButton>
      </div>
    </div>
  );
}
