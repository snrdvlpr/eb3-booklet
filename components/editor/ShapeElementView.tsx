import { ShapeElement, LineElement } from "@/lib/validation/schema";
import { fadeBackground } from "@/lib/design/shapeFade";

export function ShapeElementView({ el }: { el: ShapeElement }) {
  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    backgroundColor: el.fill,
    opacity: el.opacity,
    border: el.stroke ? `${el.strokeWidth}px solid ${el.stroke}` : undefined
  };

  if (el.shape === "ellipse") {
    return <div style={{ ...style, borderRadius: "50%" }} />;
  }
  if (el.shape === "triangle") {
    return (
      <div
        style={{
          ...style,
          backgroundColor: undefined,
          border: undefined,
          clipPath: "polygon(50% 0%, 100% 100%, 0% 100%)",
          background: el.fill
        }}
      />
    );
  }
  if (el.fade) {
    return <div style={{ ...style, backgroundColor: undefined, background: fadeBackground(el), borderRadius: el.borderRadius }} />;
  }
  return <div style={{ ...style, borderRadius: el.borderRadius }} />;
}

export function LineElementView({ el }: { el: LineElement }) {
  return (
    <div className="flex h-full w-full items-center">
      <div style={{ width: "100%", height: el.strokeWidth, backgroundColor: el.color, opacity: el.opacity }} />
    </div>
  );
}
