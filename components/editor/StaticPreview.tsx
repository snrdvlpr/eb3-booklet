import { DesignDocument, PageElement } from "@/lib/validation/schema";
import { fontStack } from "@/lib/design/fonts";
import { fadeBackground } from "@/lib/design/shapeFade";

/** Non-interactive, read-only render of a design at an arbitrary thumbnail
 * width. Used for variation pickers and saved-design thumbnails — shares no
 * state with the editable Canvas so it can never accidentally mutate a
 * design just by being displayed. */
export function StaticPreview({ design, width }: { design: DesignDocument; width: number }) {
  const scale = width / design.page.width;
  const height = design.page.height * scale;
  const sorted = [...design.elements].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div
      style={{ width, height, backgroundColor: design.page.backgroundColor }}
      className="relative overflow-hidden rounded border border-gray-200 shadow-sm"
    >
      {sorted.map((el) => (
        <StaticElement key={el.id} el={el} scale={scale} />
      ))}
    </div>
  );
}

function StaticElement({ el, scale }: { el: PageElement; scale: number }) {
  const style: React.CSSProperties = {
    position: "absolute",
    left: el.x * scale,
    top: el.y * scale,
    width: el.width * scale,
    height: el.height * scale,
    opacity: el.opacity,
    overflow: "hidden"
  };

  if (el.type === "text") {
    return (
      <div
        style={{
          ...style,
          fontFamily: fontStack(el.fontFamily),
          fontSize: el.fontSize * scale,
          fontWeight: el.fontWeight,
          color: el.color,
          textAlign: el.align,
          lineHeight: el.lineHeight,
          whiteSpace: "pre-wrap"
        }}
      >
        {el.value}
      </div>
    );
  }

  if (el.type === "image") {
    return (
      <div style={{ ...style, borderRadius: el.borderRadius * scale }}>
        {el.src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={el.src}
            alt=""
            className="h-full w-full"
            style={{
              objectFit: el.fit === "fill" ? "fill" : el.fit,
              objectPosition: el.focalPoint ? `${el.focalPoint.x * 100}% ${el.focalPoint.y * 100}%` : undefined
            }}
          />
        )}
      </div>
    );
  }

  if (el.type === "line") {
    return (
      <div style={{ ...style, display: "flex", alignItems: "center" }}>
        <div style={{ width: "100%", height: Math.max(el.strokeWidth * scale, 1), backgroundColor: el.color }} />
      </div>
    );
  }

  // shape
  if (el.shape === "ellipse") {
    return <div style={{ ...style, backgroundColor: el.fill, borderRadius: "50%" }} />;
  }
  if (el.shape === "triangle") {
    return <div style={{ ...style, background: el.fill, clipPath: "polygon(50% 0%, 100% 100%, 0% 100%)" }} />;
  }
  if (el.fade) {
    return <div style={{ ...style, background: fadeBackground(el), borderRadius: el.borderRadius * scale }} />;
  }
  return <div style={{ ...style, backgroundColor: el.fill, borderRadius: el.borderRadius * scale }} />;
}
