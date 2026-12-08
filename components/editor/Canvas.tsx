"use client";

import { useEffect, useRef, useState } from "react";
import { DesignDocument } from "@/lib/validation/schema";
import { useEditorStore } from "@/lib/store/editorStore";
import { ElementView } from "@/components/editor/ElementView";

export function Canvas({ design }: { design: DesignDocument }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.75);
  const selectElement = useEditorStore((s) => s.selectElement);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const compute = () => {
      const availableWidth = el.clientWidth - 32;
      const availableHeight = el.clientHeight - 32;
      const scaleByWidth = availableWidth / design.page.width;
      const scaleByHeight = availableHeight / design.page.height;
      setScale(Math.max(0.2, Math.min(scaleByWidth, scaleByHeight, 1)));
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(el);
    return () => observer.disconnect();
  }, [design.page.width, design.page.height]);

  const sorted = [...design.elements].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div
      ref={containerRef}
      className="checker-bg flex h-full w-full items-center justify-center overflow-auto p-4"
      onMouseDown={() => selectElement(null)}
    >
      <div
        style={{ width: design.page.width * scale, height: design.page.height * scale }}
        className="relative shrink-0"
      >
        <div
          id="cover-page-canvas"
          style={{
            width: design.page.width,
            height: design.page.height,
            transform: `scale(${scale})`,
            transformOrigin: "0 0",
            backgroundColor: design.page.backgroundColor
          }}
          className="absolute left-0 top-0 origin-top-left shadow-lg"
        >
          {sorted.map((el) => (
            <ElementView key={el.id} el={el} scale={scale} />
          ))}
        </div>
      </div>
    </div>
  );
}
