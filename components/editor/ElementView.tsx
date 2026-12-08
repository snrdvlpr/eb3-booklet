"use client";

import { Rnd } from "react-rnd";
import { PageElement } from "@/lib/validation/schema";
import { useEditorStore } from "@/lib/store/editorStore";
import { TextElementView } from "@/components/editor/TextElementView";
import { ImageElementView } from "@/components/editor/ImageElementView";
import { ShapeElementView, LineElementView } from "@/components/editor/ShapeElementView";

export function ElementView({ el, scale }: { el: PageElement; scale: number }) {
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const selectElement = useEditorStore((s) => s.selectElement);
  const updateElement = useEditorStore((s) => s.updateElement);
  const isSelected = selectedElementId === el.id;

  return (
    <Rnd
      size={{ width: el.width, height: el.height }}
      position={{ x: el.x, y: el.y }}
      scale={scale}
      bounds="parent"
      style={{ zIndex: el.zIndex }}
      onDragStart={() => selectElement(el.id)}
      onDragStop={(_e, d) => updateElement(el.id, { x: Math.round(d.x), y: Math.round(d.y) })}
      onResizeStop={(_e, _dir, ref, _delta, pos) =>
        updateElement(el.id, {
          width: Math.round(parseFloat(ref.style.width)),
          height: Math.round(parseFloat(ref.style.height)),
          x: Math.round(pos.x),
          y: Math.round(pos.y)
        })
      }
      onMouseDown={(e: MouseEvent) => {
        e.stopPropagation();
        selectElement(el.id);
      }}
      className={isSelected ? "ring-2 ring-blue-500" : "hover:ring-1 hover:ring-blue-300"}
    >
      {el.type === "text" && <TextElementView el={el} />}
      {el.type === "image" && <ImageElementView el={el} isSelected={isSelected} />}
      {el.type === "shape" && <ShapeElementView el={el} />}
      {el.type === "line" && <LineElementView el={el} />}
    </Rnd>
  );
}
