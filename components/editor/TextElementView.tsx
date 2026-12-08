"use client";

import { useState } from "react";
import { TextElement } from "@/lib/validation/schema";
import { useEditorStore } from "@/lib/store/editorStore";
import { fontStack } from "@/lib/design/fonts";

export function TextElementView({ el }: { el: TextElement }) {
  const updateElement = useEditorStore((s) => s.updateElement);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(el.value);

  function commit() {
    setIsEditing(false);
    if (draft !== el.value) updateElement(el.id, { value: draft } as Partial<TextElement>);
  }

  const fontStyle: React.CSSProperties = {
    fontFamily: fontStack(el.fontFamily),
    fontSize: el.fontSize,
    fontWeight: el.fontWeight,
    color: el.color,
    textAlign: el.align,
    lineHeight: el.lineHeight,
    width: "100%",
    height: "100%"
  };

  if (isEditing) {
    return (
      <textarea
        autoFocus
        className="resize-none border-2 border-blue-500 bg-white/90 outline-none"
        style={fontStyle}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setDraft(el.value);
            setIsEditing(false);
          }
        }}
      />
    );
  }

  return (
    <div
      style={{ ...fontStyle, whiteSpace: "pre-wrap", overflow: "hidden" }}
      onDoubleClick={() => {
        setDraft(el.value);
        setIsEditing(true);
      }}
    >
      {el.value || <span className="text-gray-300">Double-click to edit</span>}
    </div>
  );
}
