import type { ShapeElement } from "@/lib/validation/schema";

/**
 * A shape can fade out instead of ending in a hard edge: solid from `edge` for
 * the first `solidUntil` of its height, then easing to transparent. This is
 * what lets text sit on a photo without a box around it. The stops are shared
 * by the CSS gradient (canvas, previews) and the PDF exporter's canvas
 * gradient, so both look the same.
 */
export interface FadeStop {
  offset: number;
  color: string;
}

function fullHex(hex: string): string {
  const c = hex.replace("#", "");
  return `#${c.length === 3 ? c.split("").map((ch) => ch + ch).join("") : c.slice(0, 6)}`;
}

/** Offsets run from the solid edge (0) to the transparent end (1). */
export function fadeStops(fill: string, solidUntil: number): FadeStop[] {
  const color = fullHex(fill);
  const rest = 1 - solidUntil;
  // Eased rather than linear: a straight ramp shows a visible line where the
  // fade starts.
  return [
    { offset: 0, color },
    { offset: solidUntil, color },
    { offset: solidUntil + rest * 0.35, color: `${color}B3` },
    { offset: solidUntil + rest * 0.7, color: `${color}40` },
    { offset: 1, color: `${color}00` }
  ];
}

export function fadeBackground(el: ShapeElement): string | undefined {
  if (!el.fade) return undefined;
  const stops = fadeStops(el.fill, el.fade.solidUntil)
    .map((s) => `${s.color} ${(s.offset * 100).toFixed(1)}%`)
    .join(", ");
  return `linear-gradient(to ${el.fade.edge === "bottom" ? "top" : "bottom"}, ${stops})`;
}
