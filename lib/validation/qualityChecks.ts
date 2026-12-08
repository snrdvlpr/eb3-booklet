import { sampleStockImageTone, sampleStockImageTones } from "@/lib/design/stockImageTones";
import { textWidth } from "@/lib/design/textFit";
import { ElementRole, ImageElement, PageElement, TextElement } from "@/lib/validation/schema";

export const MIN_FONT_SIZE = 9;
export const SAFE_MARGIN = 24;
/** Legacy flat threshold — kept for any call site that doesn't know font
 * size/weight. Prefer requiredContrastRatio() wherever those are available. */
export const LOW_CONTRAST_THRESHOLD = 2.5;
export const MAX_DECORATIVE_SHAPES = 3;
/** Overlay shapes sitting on top of a photo must stay translucent enough
 * that the photo underneath remains visibly a photo, not a flat color
 * block — found via live testing where a same-hue, high-opacity overlay
 * over a stock image collapsed into what read as an empty colored
 * rectangle. 0.15 floor keeps it from being pointlessly invisible. */
// Raised from 0.45 to allow the duotone treatment seen in the reference
// covers (a strong brand wash with the title on a separate solid card).
// Still well short of the near-opaque values that made photos read as flat
// rectangles; the prompt keeps non-card families at 0.25-0.45.
export const MAX_OVERLAY_OPACITY = 0.6;
export const MIN_OVERLAY_OPACITY = 0.15;

// Logo sizing bounds. A logo should have real visual presence (not shrink to
// a barely-legible 40px chip) without ever dominating the page. These are
// the fallback bounds used when the logo's actual aspect ratio is unknown;
// see normalizeLogoElement for the aspect-ratio-aware path, which is used
// whenever CompanyData.logoAspectRatio was captured at upload time.
const MIN_LOGO_WIDTH = 100;
const MIN_LOGO_HEIGHT = 48;
const MAX_LOGO_WIDTH = 260;
const MAX_LOGO_HEIGHT = 170;
const IDEAL_LOGO_HEIGHT = 90;

export interface QualityIssue {
  elementId: string;
  code: string;
  message: string;
  severity: "info" | "warning";
}

/** Clamp an element's box so it stays fully inside the page, and enforce a
 * minimum readable font size. Mutating validated-but-unreasonable AI output
 * this way is preferable to rejecting the whole page outright. */
export function clampElementToPage(
  el: PageElement,
  pageWidth: number,
  pageHeight: number
): PageElement {
  const width = Math.min(el.width, pageWidth);
  const height = Math.min(el.height, pageHeight);
  const x = Math.min(Math.max(el.x, 0), pageWidth - width);
  const y = Math.min(Math.max(el.y, 0), pageHeight - height);

  const clamped: PageElement = { ...el, x, y, width, height };
  if (clamped.type === "text") {
    clamped.fontSize = Math.max(clamped.fontSize, MIN_FONT_SIZE);
  }
  return clamped;
}

/**
 * The company logo must never be cropped — that's a business-critical
 * brand asset, not a decorative image, so it doesn't get the same "AI can
 * do whatever it wants" latitude as a stock photo. Unconditional
 * corrections (the AI's choices are never trusted alone here, matching
 * this app's normalize-everything philosophy):
 *
 *  1. `fit` is always forced to "contain." This is what actually fixes
 *     cropping: "cover" (the schema default when the AI omits `fit`
 *     entirely, which is common) fills the box by cropping whatever
 *     doesn't fit. "contain" always shows the whole image, letterboxed if
 *     the box's aspect ratio doesn't match the logo's.
 *  2. Width/height are sized from the logo's *actual* aspect ratio when
 *     known (captured client-side at upload time — see CompanyData.
 *     logoAspectRatio and CompanyForm.tsx's upload handler), targeting a
 *     visually substantial ~90px display height and only then clamping
 *     into the min/max bounds. This is what fixes "logos can become too
 *     small": contain-fit alone preserves ratio but says nothing about
 *     size, so a box that's merely inside [min,max] could still end up
 *     barely above the floor. When the ratio isn't known (default sample
 *     logo predates this field, or an older saved design), falls back to
 *     clamping whatever box the AI proposed, as before.
 *  3. Position is clamped to stay a full SAFE_MARGIN inside every edge,
 *     not just inside the page bounds like every other element.
 */
export function normalizeLogoElement(
  el: ImageElement,
  pageWidth: number,
  pageHeight: number,
  logoAspectRatio?: number
): ImageElement {
  const maxW = Math.min(MAX_LOGO_WIDTH, pageWidth - 2 * SAFE_MARGIN);
  const maxH = Math.min(MAX_LOGO_HEIGHT, pageHeight - 2 * SAFE_MARGIN);

  let width: number;
  let height: number;

  if (logoAspectRatio && logoAspectRatio > 0) {
    height = IDEAL_LOGO_HEIGHT;
    width = height * logoAspectRatio;
    if (width > maxW) {
      width = maxW;
      height = width / logoAspectRatio;
    }
    if (height > maxH) {
      height = maxH;
      width = height * logoAspectRatio;
    }
    // The width floor only applies to wide logos. For a square or tall
    // mark it inflated the HEIGHT past the ~90px slot every layout plans
    // for (a 0.8:1 logo became 100x125) and ran into the title below it;
    // at the ideal height those marks are already clearly visible.
    if (width < MIN_LOGO_WIDTH && logoAspectRatio >= 1.2) {
      width = MIN_LOGO_WIDTH;
      height = width / logoAspectRatio;
    }
    if (height < MIN_LOGO_HEIGHT) {
      height = MIN_LOGO_HEIGHT;
      width = height * logoAspectRatio;
    }
    // A pathological ratio (e.g. an extremely tall/narrow logo) could still
    // overshoot the opposite dimension after the corrections above — do a
    // final hard clamp so the box can never exceed the page regardless.
    width = Math.min(width, maxW);
    height = Math.min(height, maxH);
  } else {
    width = Math.min(Math.max(el.width, MIN_LOGO_WIDTH), maxW);
    height = Math.min(Math.max(el.height, MIN_LOGO_HEIGHT), maxH);
  }

  const x = Math.min(Math.max(el.x, SAFE_MARGIN), pageWidth - SAFE_MARGIN - width);
  const y = Math.min(Math.max(el.y, SAFE_MARGIN), pageHeight - SAFE_MARGIN - height);
  return { ...el, x, y, width, height, fit: "contain" };
}

/** Caps (and floors) how opaque a `role: "overlay"` shape is allowed to be.
 * An overlay exists to protect text contrast over a photo, not to replace
 * the photo — an AI-chosen opacity near 1 over a same-hue image visually
 * collapses the whole composition into a flat color block, which is
 * indistinguishable from the photo having failed to load at all. */
export function clampOverlayOpacity<T extends { opacity: number }>(el: T): T {
  return { ...el, opacity: Math.min(Math.max(el.opacity, MIN_OVERLAY_OPACITY), MAX_OVERLAY_OPACITY) };
}

/** Relative luminance per WCAG, used for a lightweight contrast check. */
function luminance(hex: string): number {
  const c = hex.replace("#", "");
  const full =
    c.length === 3
      ? c
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : c;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const [l1, l2] = [luminance(hexA), luminance(hexB)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** WCAG 2.x practical baseline: normal text needs 4.5:1, "large" text (per
 * WCAG's own definition — 24px+, or 19px+ when bold) only needs 3:1. Using
 * a single flat threshold for every font size either over-corrects large
 * display headings or under-corrects small body text; this is what the
 * client-feedback pass asked to use instead of the old flat 2.5 minimum. */
export function requiredContrastRatio(fontSize: number, fontWeight: number): number {
  const isLargeText = fontSize >= 24 || (fontSize >= 18.5 && fontWeight >= 700);
  return isLargeText ? 3 : 4.5;
}

/** Deterministic, best-effort quality pass. Returns issues found (for
 * diagnostics/telemetry) — the caller is responsible for deciding whether to
 * auto-repair (normalize.ts does) or just warn. */
export function runQualityChecks(
  elements: PageElement[],
  pageBackground: string,
  pageWidth: number,
  pageHeight: number
): QualityIssue[] {
  const issues: QualityIssue[] = [];

  for (const el of elements) {
    if (el.x < 0 || el.y < 0 || el.x + el.width > pageWidth || el.y + el.height > pageHeight) {
      issues.push({
        elementId: el.id,
        code: "out-of-bounds",
        message: "Element extends outside the page bounds.",
        severity: "warning"
      });
    }

    if (
      (el.role === "heading" || el.role === "companyName" || el.role === "planYear") &&
      (el.x < SAFE_MARGIN ||
        el.y < SAFE_MARGIN ||
        el.x + el.width > pageWidth - SAFE_MARGIN ||
        el.y + el.height > pageHeight - SAFE_MARGIN)
    ) {
      issues.push({
        elementId: el.id,
        code: "unsafe-margin",
        message: "Critical text is closer than the safe margin to the page edge.",
        severity: "info"
      });
    }

    if (el.type === "text") {
      if (el.fontSize < MIN_FONT_SIZE) {
        issues.push({
          elementId: el.id,
          code: "font-too-small",
          message: `Font size ${el.fontSize} is below the ${MIN_FONT_SIZE}px minimum.`,
          severity: "warning"
        });
      }
      const ratio = contrastRatio(el.color, effectiveBackgroundColor(el, elements, pageBackground));
      const required = requiredContrastRatio(el.fontSize, el.fontWeight);
      if (ratio < required) {
        issues.push({
          elementId: el.id,
          code: "low-contrast",
          message: `Text/background contrast ratio ${ratio.toFixed(2)} is below the ${required}:1 WCAG baseline for this text size.`,
          severity: "warning"
        });
      }
    }
  }

  // Overlap check for the required text roles only — decorative overlap is fine.
  const critical = elements.filter((e) =>
    ["heading", "companyName", "planYear"].includes(e.role)
  );
  for (let i = 0; i < critical.length; i++) {
    for (let j = i + 1; j < critical.length; j++) {
      if (boxesOverlap(critical[i], critical[j])) {
        issues.push({
          elementId: critical[i].id,
          code: "overlap",
          message: `Overlaps with element ${critical[j].id}.`,
          severity: "warning"
        });
      }
    }
  }

  return issues;
}

export function boxesOverlap(a: PageElement, b: PageElement): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/**
 * Caps clutter deterministically: "avoid excessive decorative elements" is
 * in the system prompt, but prompting alone doesn't reliably hold — this
 * guarantees it regardless of what the model produces. Keeps the first
 * MAX_DECORATIVE_SHAPES `role: "decorative"` elements in array order (the
 * AI's own ordering is the closest signal we have to its intent) and drops
 * the rest; every other role is untouched.
 */
export function capDecorativeShapes(elements: PageElement[]): PageElement[] {
  let kept = 0;
  return elements.filter((el) => {
    if (el.role !== "decorative") return true;
    kept += 1;
    return kept <= MAX_DECORATIVE_SHAPES;
  });
}

const CRITICAL_CONTENT_ROLES: ElementRole[] = ["companyLogo", "companyName", "heading", "planYear", "subtitle"];

/** Roles that must never render on top of critical content they overlap.
 * `backgroundImage` was added after live testing surfaced a real bug: a
 * full-page photo with no explicit zIndex (common — the AI's fallback for
 * a missing zIndex is array position) could end up listed *after* the
 * logo/text in the AI's JSON and therefore render ON TOP of all of it,
 * hiding the logo and every text element completely. `overlay` is also
 * included for the same reason: an overlay's job is to sit BETWEEN a photo
 * and the text above it, which means it must ALSO stay below any critical
 * text it overlaps — testing found an AI-placed overlay with a higher
 * zIndex than the text it was meant to protect, which tints the text
 * instead of sitting behind it. `role: "background"` is handled separately
 * and unconditionally in normalize.ts (always -1). */
const OCCLUDABLE_ROLES: ElementRole[] = ["decorative", "backgroundImage", "overlay"];

/**
 * A decorative accent shape, a background photo, or a color overlay has no
 * business being drawn ON TOP of the logo/heading/company name/plan-year/
 * subtitle it happens to overlap — that's a composition mistake (an
 * oversized shape, or an element with no explicit z-order), not a
 * deliberate design choice, since those elements always need to stay
 * legible. This forces any OCCLUDABLE_ROLES element below the *lowest*
 * zIndex among the critical elements it overlaps, without touching its
 * size or position (left to design-quality warnings — see
 * runQualityChecks). For `overlay` specifically, it's also kept above any
 * backgroundImage it overlaps, preserving the photo → overlay → text
 * stacking order an overlay exists to provide.
 */
export function preventDecorativeOcclusion(elements: PageElement[]): PageElement[] {
  return elements.map((el) => {
    if (!OCCLUDABLE_ROLES.includes(el.role)) return el;

    // Must end up below EVERY overlapping critical element, which means
    // below the LOWEST of their z-indices — being below just the highest
    // one (a bug caught in testing) still leaves it able to sit above a
    // lower-zIndex critical element it also overlaps.
    let minCriticalZ: number | null = null;
    let maxImageZ: number | null = null;
    for (const other of elements) {
      if (other.id === el.id || !boxesOverlap(el, other)) continue;
      if (CRITICAL_CONTENT_ROLES.includes(other.role)) {
        if (minCriticalZ === null || other.zIndex < minCriticalZ) minCriticalZ = other.zIndex;
      }
      if (el.role === "overlay" && other.type === "image" && other.role === "backgroundImage") {
        if (maxImageZ === null || other.zIndex > maxImageZ) maxImageZ = other.zIndex;
      }
    }

    let zIndex = el.zIndex;
    // Distinct per-role offsets so that when several misordered elements
    // are all pushed below the same text, they still land in the intended
    // stack — photo, then overlay, then a decorative card/panel, then text —
    // instead of tying and leaving their order to array position. That
    // stack is what the "title card over photo" composition depends on.
    const belowTextOffset = el.role === "backgroundImage" ? 0.3 : el.role === "overlay" ? 0.2 : 0.1;
    // Order matters: push above the photo first, then re-check against
    // text — if both constraints can't be satisfied at once (the photo and
    // text are at near-identical z-values), staying below the text wins,
    // since unreadable text is the worse failure of the two.
    if (maxImageZ !== null && zIndex <= maxImageZ) zIndex = maxImageZ + 0.05;
    if (minCriticalZ !== null && zIndex >= minCriticalZ) zIndex = minCriticalZ - belowTextOffset;

    return zIndex === el.zIndex ? el : { ...el, zIndex };
  });
}

/** Fraction of a photo's area an opaque, text-free decorative shape may
 * cover from above before it's treated as hiding the photo. */
const MAX_PHOTO_COVERAGE_BY_DECORATION = 0.15;

function intersectionArea(a: PageElement, b: PageElement): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * Translucent shapes from the AI that end partway across a photo leave a hard
 * line through the picture (a tint over only its top half, a faint box beside
 * the logo). They're removed; a tint covering the whole photo has no such
 * edge, and text that needed the backing gets a fade from
 * ensurePhotoTextProtection instead. Translucent shapes holding text stay.
 */
export function dropHardEdgedTints(elements: PageElement[]): PageElement[] {
  const photos = elements.filter((e) => e.type === "image" && e.role === "backgroundImage" && e.src);
  const texts = elements.filter((e) => e.type === "text");
  return elements.filter((e) => {
    if (e.type !== "shape" || e.shape !== "rect" || e.fade || e.opacity >= 0.6) return true;
    if (e.role !== "overlay" && e.role !== "decorative") return true;
    if (e.role === "decorative" && texts.some((t) => intersectionArea(t, e) >= 0.5 * t.width * t.height)) return true;
    return !photos.some((p) => {
      const coversWholePhoto = e.x <= p.x + 1 && e.y <= p.y + 1 && e.x + e.width >= p.x + p.width - 1 && e.y + e.height >= p.y + p.height - 1;
      return boxesOverlap(e, p) && e.zIndex > p.zIndex && !coversWholePhoto;
    });
  });
}

/**
 * Text cards the AI drew over a photo get rounded corners: a square-cornered
 * box reads as pasted on. Panels running to the page edge (a split layout's
 * side panel, a footer band) are structure, not cards, so they stay square.
 */
export function softenCards(elements: PageElement[], pageW: number, pageH: number): PageElement[] {
  const photos = elements.filter((e) => e.type === "image" && e.role === "backgroundImage" && e.src);
  const texts = elements.filter((e) => e.type === "text");
  return elements.map((e) => {
    if (e.type !== "shape" || e.role !== "decorative" || e.shape !== "rect" || e.borderRadius > 0 || e.height <= 12) return e;
    const atPageEdge = e.x <= 4 || e.y <= 4 || e.x + e.width >= pageW - 4 || e.y + e.height >= pageH - 4;
    if (atPageEdge || !photos.some((p) => boxesOverlap(p, e))) return e;
    const holdsText = texts.some((t) => intersectionArea(t, e) >= 0.5 * t.width * t.height);
    return holdsText ? { ...e, borderRadius: Math.min(16, e.height / 2) } : e;
  });
}

/**
 * Makes the logo read cleanly wherever it lands, in this order of preference:
 *  1. On a dark background (a dark fade, a dark card, a dark photo region)
 *     and a light logo version exists: use that, with no box around it, the
 *     way printed brochures do it.
 *  2. On a photo with a light logo available and the logo near the photo's
 *     top or bottom edge: extend (or add) the soft dark fade there, then 1.
 *  3. Otherwise, on a photo or on its own brand color: a small white plate.
 * A plate the AI drew for the logo is fitted to it, or removed when the white
 * logo is used (white on white would vanish).
 */
const LOGO_PLATE_PADDING = 10;
const LOGO_PLATE_RADIUS = 12;
/** A fade covering the logo needs this much room past the logo's far edge. */
const LOGO_SCRIM_MARGIN = 24;
/** Logo graphics need 3:1 against their background (WCAG non-text contrast). */
const LOGO_CONTRAST = 3;

function isLogoPlate(e: PageElement, logo: PageElement, elements: PageElement[]): boolean {
  if (e.type !== "shape" || (e.role !== "decorative" && e.role !== "generic") || e.zIndex >= logo.zIndex) return false;
  if (e.id.startsWith("logo-plate-")) return true;
  const area = e.width * e.height;
  const lcx = logo.x + logo.width / 2;
  const lcy = logo.y + logo.height / 2;
  const aroundLogo = lcx >= e.x && lcx <= e.x + e.width && lcy >= e.y && lcy <= e.y + e.height;
  if (area > 6 * logo.width * logo.height || !(aroundLogo || intersectionArea(e, logo) >= 0.4 * area)) return false;
  return !elements.some((t) => t.type === "text" && boxesOverlap(t, e));
}

/** The color behind the logo, or null when it's an unmeasured photo with
 * nothing solid enough in front of it to know. */
function colorBehindLogo(logo: PageElement, elements: PageElement[], pageBackground: string): string | null {
  const cx = logo.x + logo.width / 2;
  const cy = logo.y + logo.height / 2;
  const layers = elements
    .filter((o) => o.id !== logo.id && (o.type === "shape" || o.type === "image") && o.zIndex < logo.zIndex &&
      cx >= o.x && cx <= o.x + o.width && cy >= o.y && cy <= o.y + o.height)
    .sort((a, b) => a.zIndex - b.zIndex);
  let color: string | null = pageBackground;
  for (const layer of layers) {
    if (layer.type === "image") {
      if (layer.src && layer.role === "backgroundImage") color = sampleStockImageTone(layer, logo);
      continue;
    }
    if (layer.type !== "shape") continue;
    const coversSolidly = !layer.fade || fadeSolidlyCovers(layer, logo);
    if (!coversSolidly) continue;
    if (layer.opacity >= 0.85) color = color === null ? layer.fill : mixHex(color, layer.fill, layer.opacity);
    else if (color !== null) color = mixHex(color, layer.fill, layer.opacity);
  }
  return color;
}

function fadeSolidlyCovers(shape: PageElement, el: PageElement): boolean {
  if (shape.type !== "shape" || !shape.fade) return false;
  const solid = shape.height * shape.fade.solidUntil;
  return shape.fade.edge === "top"
    ? el.y + el.height <= shape.y + solid
    : el.y >= shape.y + shape.height - solid;
}

export function ensureLogoLegibility(
  elements: PageElement[],
  brandColor?: string,
  pageBackground = "#FFFFFF",
  lightLogoSrc?: string
): PageElement[] {
  const found = elements.find((e) => e.role === "companyLogo" && e.type === "image");
  if (!found || found.type !== "image") return elements;
  const logo = found;
  const aiPlates = elements.filter((e) => isLogoPlate(e, logo, elements));
  const withoutPlates = elements.filter((e) => !aiPlates.includes(e));
  const photo = withoutPlates.find(
    (e) => e.type === "image" && e.role === "backgroundImage" && !!e.src && e.zIndex < logo.zIndex && boxesOverlap(e, logo)
  );

  const useLightLogo = (els: PageElement[]) =>
    els.map((e) => (e.id === logo.id ? ({ ...logo, src: lightLogoSrc } as PageElement) : e));
  const readsWhite = (c: string | null) => c !== null && contrastRatio("#FFFFFF", c) >= LOGO_CONTRAST;

  if (lightLogoSrc) {
    // 1. Already dark behind the logo.
    if (readsWhite(colorBehindLogo(logo, withoutPlates, pageBackground))) return useLightLogo(withoutPlates);

    // 2. Near the top or bottom of a photo: carry the soft fade up to it.
    if (photo) {
      const fromTop = logo.y + logo.height - photo.y + LOGO_SCRIM_MARGIN;
      const fromBottom = photo.y + photo.height - logo.y + LOGO_SCRIM_MARGIN;
      const edge: "top" | "bottom" = fromTop <= fromBottom ? "top" : "bottom";
      const solid = Math.min(fromTop, fromBottom);
      if (solid <= photo.height * SCRIM_MAX_SHARE) {
        const scrimId = `photo-protection-${photo.id}-${edge}`;
        const existing = withoutPlates.find((e) => e.id === scrimId);
        const existingSolid = existing?.type === "shape" && existing.fade ? existing.height * existing.fade.solidUntil : 0;
        const solidPx = Math.max(solid, existingSolid);
        const height = Math.min(photo.height, solidPx + SCRIM_FADE_LENGTH);
        const scrim: PageElement = {
          id: scrimId,
          type: "shape",
          role: "overlay",
          x: photo.x,
          y: edge === "bottom" ? photo.y + photo.height - height : photo.y,
          width: photo.width,
          height,
          rotation: 0,
          opacity: SCRIM_OPACITY,
          zIndex: photo.zIndex + 0.01,
          editable: true,
          locked: false,
          shape: "rect",
          fill: mixHex(brandColor ?? "#0B1220", "#0B1220", 0.75),
          strokeWidth: 0,
          borderRadius: 0,
          fade: { edge, solidUntil: solidPx / height }
        };
        const next = existing
          ? withoutPlates.map((e) => (e.id === scrimId ? scrim : e))
          : [...withoutPlates, scrim];
        if (readsWhite(colorBehindLogo(logo, next, pageBackground))) return useLightLogo(next);
      }
    }
  }

  // 3. Plate, when the background is a photo or the logo's own brand color.
  const behind = colorBehindLogo(logo, withoutPlates, pageBackground);
  const onBrandColor = !photo && !!brandColor && behind !== null && contrastRatio(behind, brandColor) < 1.6;
  if (!photo && !onBrandColor) return withoutPlates;

  const plate: PageElement = {
    id: aiPlates[0]?.id ?? `logo-plate-${logo.id}`,
    type: "shape",
    role: "decorative",
    x: logo.x - LOGO_PLATE_PADDING,
    y: logo.y - LOGO_PLATE_PADDING,
    width: logo.width + 2 * LOGO_PLATE_PADDING,
    height: logo.height + 2 * LOGO_PLATE_PADDING,
    rotation: 0,
    opacity: 0.92,
    zIndex: logo.zIndex - 0.01,
    editable: true,
    locked: false,
    shape: "rect",
    fill: "#FFFFFF",
    strokeWidth: 0,
    borderRadius: LOGO_PLATE_RADIUS
  };
  return [...withoutPlates, plate];
}

/**
 * A label pill (a wide, button-like rectangle 30–90px tall) that ends up
 * holding no text — its label was placed elsewhere — shows up as an odd
 * empty tab sticking out of the layout. Dropped. Thin accent bars (≤12px)
 * and small dots aren't pill-shaped and are kept.
 */
export function dropEmptyPills(elements: PageElement[]): PageElement[] {
  const texts = elements.filter((e) => e.type === "text");
  return elements.filter((e) => {
    if (e.type !== "shape" || e.role !== "decorative" || e.shape !== "rect") return true;
    const pillShaped = e.height >= 30 && e.height <= 90 && e.width >= 2.5 * e.height && e.width <= 420;
    if (!pillShaped) return true;
    // "Holding" means most of the text is on it: a leftover pill that a big
    // title merely runs across is still empty, and shows as a bar behind it.
    return texts.some((t) => intersectionArea(t, e) >= 0.5 * t.width * t.height);
  });
}

/**
 * A decorative accent (a "rounded shapes" circle, a dot) drawn ON TOP of a
 * text card's edge looks like a rendering glitch rather than design — seen
 * on healthcare covers, a light circle sat over the title card's corner.
 * Accents that hold no text and overlap a text-holding card are moved just
 * behind that card, so they peek out from under it instead.
 */
export function sendAccentsBehindCards(elements: PageElement[]): PageElement[] {
  const texts = elements.filter((e) => e.type === "text");
  const holds = (s: PageElement) =>
    texts.some((t) => {
      const cx = t.x + t.width / 2;
      const cy = t.y + t.height / 2;
      return cx >= s.x && cx <= s.x + s.width && cy >= s.y && cy <= s.y + s.height;
    });
  const cards = elements.filter((e) => e.type === "shape" && e.role === "decorative" && e.opacity >= 0.6 && holds(e));
  return elements.map((el) => {
    if (el.type !== "shape" || el.role !== "decorative" || holds(el)) return el;
    const covering = cards.filter((c) => c.id !== el.id && c.zIndex < el.zIndex && boxesOverlap(c, el));
    if (covering.length === 0) return el;
    return { ...el, zIndex: Math.min(...covering.map((c) => c.zIndex)) - 0.02 };
  });
}

/**
 * Live testing with real photos surfaced a "Brand Field + Framed Photo"
 * layout where the AI's offset "photoFrame" (meant to peek out from BEHIND
 * the photo) was stacked ABOVE it — a solid brand-color slab covering half
 * of the people in the picture. A decorative shape that isn't holding any
 * text has no reason to sit over a photo, so any opaque one covering more
 * than MAX_PHOTO_COVERAGE_BY_DECORATION of a photo is moved just below it;
 * if it's entirely inside the photo it would then be invisible, so it's
 * dropped instead. Shapes that DO hold text (title cards, year pills —
 * the "Title Card Over Photo" family) are deliberate and left alone.
 */
export function keepPhotosUnobstructed(elements: PageElement[]): PageElement[] {
  const photos = elements.filter((e) => e.type === "image" && e.role === "backgroundImage");
  if (photos.length === 0) return elements;
  const texts = elements.filter((e) => e.type === "text");

  const result: PageElement[] = [];
  const pageArea = Math.max(...elements.map((e) => (e.x + e.width) * (e.y + e.height)), 1);
  for (const el of elements) {
    // Small text-free accents (dots, little circles) lying on a photo read
    // as specks on the people in it, not as design — they're dropped.
    const smallAccentOnPhoto =
      el.type === "shape" &&
      el.role === "decorative" &&
      el.width * el.height < 0.04 * pageArea &&
      !texts.some((t) => boxesOverlap(t, el)) &&
      photos.some((p) => intersectionArea(el, p) >= 0.8 * el.width * el.height);
    // Same for a big round "rounded shape" drawn ON TOP of the photo: over
    // people it reads as a smudge, not design (behind the photo is fine).
    const accentOnPhotoOverText =
      el.type === "shape" &&
      el.role === "decorative" &&
      !texts.some((t) => {
        const cx = t.x + t.width / 2;
        const cy = t.y + t.height / 2;
        return cx >= el.x && cx <= el.x + el.width && cy >= el.y && cy <= el.y + el.height && el.shape === "rect";
      }) &&
      el.shape !== "rect" &&
      photos.some((p) => p.zIndex < el.zIndex && intersectionArea(el, p) >= 0.6 * el.width * el.height);
    if (smallAccentOnPhoto || accentOnPhotoOverText) continue;
    if (el.type !== "shape" || el.role !== "decorative" || el.opacity < 0.9) {
      result.push(el);
      continue;
    }
    const holdsText = texts.some((t) => {
      const cx = t.x + t.width / 2;
      const cy = t.y + t.height / 2;
      return t.zIndex > el.zIndex && cx >= el.x && cx <= el.x + el.width && cy >= el.y && cy <= el.y + el.height;
    });
    const covered = photos.find(
      (p) => p.zIndex < el.zIndex && intersectionArea(el, p) > MAX_PHOTO_COVERAGE_BY_DECORATION * p.width * p.height
    );
    if (holdsText && covered && intersectionArea(el, covered) > 0.6 * covered.width * covered.height) {
      // A text card hiding most of the photo (a white card over ~90% of a
      // full-page photo — the photo simply vanished). Shrink it to the
      // first group of text it holds, top-down, plus padding; any text left
      // outside gets its own panel later (ensurePhotoTextProtection).
      const held = texts
        .filter((t) => {
          const cx = t.x + t.width / 2;
          const cy = t.y + t.height / 2;
          return cx >= el.x && cx <= el.x + el.width && cy >= el.y && cy <= el.y + el.height;
        })
        .sort((a, b) => a.y - b.y);
      const group = [held[0]];
      for (const t of held.slice(1)) {
        const bottom = Math.max(...group.map((g) => g.y + g.height));
        if (t.y - bottom > 80) break;
        group.push(t);
      }
      const pad = 32;
      const x0 = Math.max(el.x, Math.min(...group.map((g) => g.x)) - pad);
      const y0 = Math.max(el.y, Math.min(...group.map((g) => g.y)) - pad);
      const x1 = Math.min(el.x + el.width, Math.max(...group.map((g) => g.x + g.width)) + pad);
      const y1 = Math.min(el.y + el.height, Math.max(...group.map((g) => g.y + g.height)) + pad);
      const shrunk = { ...el, x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
      result.push(intersectionArea(shrunk, covered) < intersectionArea(el, covered) * 0.85 ? shrunk : el);
      continue;
    }
    if (holdsText || !covered) {
      result.push(el);
      continue;
    }
    const fullyInside = intersectionArea(el, covered) >= el.width * el.height - 1;
    if (!fullyInside) result.push({ ...el, zIndex: covered.zIndex - 0.05 });
  }
  return result;
}

const CONTAINER_PADDING = 24;

/**
 * A text container (brand field, title card, year pill) must actually
 * enclose the text it holds. Testing found a heading box 720px wide on a
 * 620px brand field: the white title's last words ran off the field onto a
 * white page and vanished. Contrast is judged at the text's CENTER, so it
 * can't catch this. For each opaque decorative shape that is the topmost
 * shape under a text element's center, the shape grows (never shrinks) to
 * cover that text box plus CONTAINER_PADDING, clamped to the page. Growing
 * the container rather than narrowing the text keeps the AI's line breaks
 * and vertical rhythm intact.
 */
export function containTextInContainers(elements: PageElement[], pageW: number, pageH: number): PageElement[] {
  const grown = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();

  for (const text of elements) {
    if (text.type !== "text") continue;
    const cx = text.x + text.width / 2;
    const cy = text.y + text.height / 2;
    let container: PageElement | null = null;
    for (const s of elements) {
      if (s.type !== "shape" || s.zIndex >= text.zIndex) continue;
      if (cx < s.x || cx > s.x + s.width || cy < s.y || cy > s.y + s.height) continue;
      if (!container || s.zIndex > container.zIndex) container = s;
    }
    // 0.6, not 0.9: a white banner at 88% opacity over a photo is still
    // plainly the surface the title sits on.
    if (!container || container.role !== "decorative" || container.opacity < 0.6) continue;
    // Only rectangles are surfaces: an ellipse/triangle's bounding box has
    // empty corners, so growing one "around" text doesn't put text on it.
    if (container.type !== "shape" || container.shape !== "rect") continue;
    // Pills/badges sized to one label are already fitted (with their own
    // padding) and stacked by lib/design/textFit.ts; regrowing them here
    // with 24px padding after stacking pushed them into the next line.
    const isPill = container.width * container.height <= 4 * text.width * text.height && container.height <= text.height * 2.5 + 40;
    const padX = isPill ? 12 : CONTAINER_PADDING;
    const padY = isPill ? 6 : CONTAINER_PADDING;
    // Only text the container mostly holds. A pill that merely clips the
    // edge of a neighbouring line is a collision, not a container — growing
    // it would turn a small year badge into a band across the whole page.
    // Measured on the text's FIRST line: a heading that wrapped to three
    // lines can hang mostly outside a banner sized for one line, and that is
    // exactly the case where the banner most needs to grow.
    const firstLine = { ...text, height: Math.min(text.height, text.fontSize * text.lineHeight) };
    if (intersectionArea(firstLine, container) < 0.5 * firstLine.width * firstLine.height) continue;

    const box = grown.get(container.id) ?? {
      x0: container.x,
      y0: container.y,
      x1: container.x + container.width,
      y1: container.y + container.height
    };
    box.x0 = Math.min(box.x0, text.x - padX);
    box.y0 = Math.min(box.y0, text.y - padY);
    box.x1 = Math.max(box.x1, text.x + text.width + padX);
    box.y1 = Math.max(box.y1, text.y + text.height + padY);
    grown.set(container.id, box);
  }

  if (grown.size === 0) return elements;
  return elements.map((el) => {
    const box = grown.get(el.id);
    if (!box) return el;
    const x = Math.max(0, box.x0);
    const y = Math.max(0, box.y0);
    const width = Math.min(pageW, box.x1) - x;
    const height = Math.min(pageH, box.y1) - y;
    if (x === el.x && y === el.y && width === el.width && height === el.height) return el;
    return { ...el, x, y, width, height };
  }).map((el, _, all) => {
    // A card that grew can reach text it wasn't holding (the company name
    // under a title card ended up half behind it). That text moves below.
    if (el.type !== "text") return el;
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    for (const id of Array.from(grown.keys())) {
      const card = all.find((c) => c.id === id);
      if (!card || !boxesOverlap(card, el)) continue;
      const holds = cx >= card.x && cx <= card.x + card.width && cy >= card.y && cy <= card.y + card.height;
      if (!holds && el.y > card.y) return { ...el, y: Math.min(pageH - 24 - el.height, card.y + card.height + 12) };
    }
    return el;
  });
}

/** Finds the color of whatever solid shape sits directly beneath an
 * element's center point (the highest-zIndex shape below it whose bounds
 * contain that point), falling back to the page background. Only shapes
 * are considered — an image's dominant color can't be cheaply determined
 * server-side, so text over a photo is left to `runQualityChecks`'s
 * page-background-only check rather than guessed at. */
export function effectiveBackgroundColor(
  target: PageElement,
  elements: PageElement[],
  pageBackground: string
): string {
  const cx = target.x + target.width / 2;
  const cy = target.y + target.height / 2;
  const layers = elements
    .filter(
      (o) =>
        o.id !== target.id &&
        (o.type === "shape" || o.type === "image") &&
        o.zIndex < target.zIndex &&
        cx >= o.x &&
        cx <= o.x + o.width &&
        cy >= o.y &&
        cy <= o.y + o.height &&
        // An ellipse only covers its inscribed area, not its corners.
        !(o.type === "shape" && o.shape === "ellipse" &&
          ((cx - o.x - o.width / 2) / (o.width / 2)) ** 2 + ((cy - o.y - o.height / 2) / (o.height / 2)) ** 2 > 1)
    )
    .sort((a, b) => a.zIndex - b.zIndex);

  // Composite bottom-up, so a faint translucent accent (e.g. a 15% white
  // dot) over a navy block reads as navy rather than white — treating the
  // topmost shape as solid picked dark text on a dark block in testing.
  // A catalog photo contributes its measured tone under this text (see
  // stockImageTones.ts); an uploaded photo's pixels are unknown, so the
  // first shape above it is taken at face value (its own color).
  let color: string | null = pageBackground;
  for (const layer of layers) {
    if (layer.type === "image") {
      if (layer.src) color = layer.role === "backgroundImage" ? sampleStockImageTone(layer, target) : null;
      continue;
    }
    if (layer.type !== "shape") continue;
    color = color === null || layer.opacity >= 0.99 ? layer.fill : mixHex(color, layer.fill, layer.opacity);
  }
  if (color !== null) return color;
  const topShape = [...layers].reverse().find((l) => l.type === "shape");
  return topShape && topShape.type === "shape" ? topShape.fill : pageBackground;
}

/**
 * Auto-repairs text elements whose color is unreadable against whatever is
 * actually rendered behind them (an overlay/background shape, not just the
 * bare page background) by flipping to whichever of white/near-black
 * contrasts better. This is what stops an AI-chosen overlay color from
 * silently swallowing heading/plan-year text — see normalize.ts, which
 * calls this after every element (including overlays) has its final fill.
 */
/** Minimum contrast for any text whose background is a photo — see
 * autoFixTextContrast. */
const PHOTO_TEXT_CONTRAST = 4.5;
/** Below this size, text sitting on a photo always gets a backing panel —
 * see ensurePhotoTextProtection. */
const SMALL_PHOTO_TEXT = 28;
/** Backing panels sit on unknown pixels on an unmeasured photo, so they need
 * to carry the contrast on their own. */
const UNMEASURED_PHOTO_PANEL_OPACITY = 0.85;
const TITLE_PANEL_OPACITY = 0.97;
/** Clear space between text and where the fade starts. */
const SCRIM_TEXT_MARGIN = 28;
const SCRIM_FADE_LENGTH = 170;
const SCRIM_OPACITY = 0.88;
/** A fade may be solid across at most this much of the photo; beyond that it
 * would bury the picture, so the text gets a card instead. */
const SCRIM_MAX_SHARE = 0.5;
/** Lightest/darkest tone ratio under a title above which the photo area
 * counts as busy — see ensurePhotoTextProtection. */
const BUSY_PHOTO_SPREAD = 2;

export function autoFixTextContrast(elements: PageElement[], pageBackground: string): PageElement[] {
  return elements.map((el) => {
    if (el.type !== "text") return el;
    const background = effectiveBackgroundColor(el, elements, pageBackground);
    let required = requiredContrastRatio(el.fontSize, el.fontWeight);
    // Over a photo (only translucent tints between it and the text) the
    // computed background is just the tint; the pixels under it vary and
    // are usually darker than the tint alone. So there, "just passes against
    // the tint" isn't enough: text is set to white unless near-black is
    // clearly better — white-on-tinted-photo is the reference-cover norm.
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const under = elements
      .filter(
        (o) =>
          o.id !== el.id &&
          (o.type === "shape" || o.type === "image") &&
          o.zIndex < el.zIndex &&
          cx >= o.x && cx <= o.x + o.width && cy >= o.y && cy <= o.y + o.height
      )
      .sort((a, b) => b.zIndex - a.zIndex);
    const firstSolid = under.find((o) => o.type === "image" ? !!o.src : o.opacity >= 0.9);
    // Only an UNMEASURED photo (an upload) needs the conservative bias; a
    // catalog photo's real tone is already in `background`.
    const overPhoto = firstSolid?.type === "image" && sampleStockImageTone(firstSolid, el) === null;
    // Text straight on a photo needs the normal-text 4.5:1 even when it is
    // "large": photo texture costs legibility that a flat color doesn't. A
    // 24px company name at 3.2:1 on a sunlit photo passed the large-text
    // rule and was still hard to read.
    // Also on a card over a photo: dark title text that "passes" 3:1 on a
    // blue card looks muddy next to the white text around it.
    if (under.some((o) => o.type === "image" && !!o.src)) required = Math.max(required, PHOTO_TEXT_CONTRAST);
    if (!overPhoto && contrastRatio(el.color, background) >= required) return el;

    // Choose whichever of white/near-black contrasts better, not just
    // whichever first clears the bar — "nearest appropriate readable
    // color," not an arbitrary one that happens to pass.
    const whiteRatio = contrastRatio("#FFFFFF", background);
    const blackRatio = contrastRatio("#111111", background);
    const preferWhite = overPhoto ? blackRatio < whiteRatio * 1.5 : whiteRatio >= blackRatio;
    const color = preferWhite ? "#FFFFFF" : "#111111";
    return color === el.color ? el : { ...el, color };
  });
}

function mixHex(hex: string, target: string, amount: number): string {
  const parse = (h: string) => {
    const c = h.replace("#", "");
    const f = c.length === 3 ? c.split("").map((ch) => ch + ch).join("") : c;
    return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16));
  };
  const a = parse(hex);
  const b = parse(target);
  return (
    "#" +
    a
      .map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

/**
 * A text container (card, color block, pill badge) only works if it reads
 * as a distinct surface. Testing the "title card over photo" family found
 * the AI filling the overlay, the card and the year pill with the identical
 * brand color — the pill vanished into the card and the card blended into
 * the tinted photo. For any decorative shape that holds text, if the shape
 * directly beneath it is near-identical in color, the container is shifted
 * to a deeper shade of itself (or a lighter one, if it's already dark) so
 * it separates while staying on-palette. Processed bottom-up so a pill is
 * compared against its already-adjusted card. Skipped when the thing
 * directly beneath is a photo — a white banner over a photo is intended.
 */
export function separateStackedContainers(elements: PageElement[], pageBackground: string): PageElement[] {
  const result = [...elements];
  const order = result.map((_, i) => i).sort((i, j) => result[i].zIndex - result[j].zIndex);

  for (const idx of order) {
    const el = result[idx];
    if (el.type !== "shape" || el.role !== "decorative") continue;
    const holdsText = result.some(
      (t) =>
        t.type === "text" &&
        t.zIndex > el.zIndex &&
        t.x + t.width / 2 >= el.x &&
        t.x + t.width / 2 <= el.x + el.width &&
        t.y + t.height / 2 >= el.y &&
        t.y + t.height / 2 <= el.y + el.height
    );
    if (!holdsText) continue;

    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    let beneath: PageElement | null = null;
    for (const other of result) {
      if (other.id === el.id || other.zIndex >= el.zIndex) continue;
      if (other.type !== "shape" && other.type !== "image") continue;
      // See through tints: a card over a brand-tinted photo sits on the photo,
      // and lightening it to differ from the tint washed brand cards out.
      if (other.type === "shape" && other.opacity < 0.6) continue;
      if (!(cx >= other.x && cx <= other.x + other.width && cy >= other.y && cy <= other.y + other.height)) continue;
      if (!beneath || other.zIndex > beneath.zIndex) beneath = other;
    }
    if (beneath?.type === "image") continue;
    // White/near-white cards on a pale tint are a deliberate, standard
    // surface; darkening them only turns a clean card muddy grey.
    if (luminance(el.fill) > 0.75) continue;
    const beneathColor = beneath?.type === "shape" ? beneath.fill : pageBackground;
    if (contrastRatio(el.fill, beneathColor) >= 1.4) continue;

    const fill = luminance(el.fill) > 0.18 ? mixHex(el.fill, "#0B1220", 0.6) : mixHex(el.fill, "#FFFFFF", 0.35);
    result[idx] = { ...el, fill };
  }
  return result;
}

const CRITICAL_TEXT_ROLES: ElementRole[] = ["heading", "companyName", "subtitle", "planYear"];

/**
 * Contrast against a *shape* is covered by autoFixTextContrast above, but a
 * shape-only check has nothing to say about text sitting directly on a
 * photo with no overlay between them — a photo's actual pixel content
 * can't be cheaply analyzed server-side. Rather than guess at a color, this
 * guarantees a *protective layer exists* wherever one is missing: for any
 * critical text element overlapping a backgroundImage with no shape already
 * between them, it inserts one translucent panel sized to the union of all
 * such unprotected text (not one per element, to avoid stacking redundant
 * panels) at a zIndex between the photo and the text. autoFixTextContrast
 * then recolors that text against the new panel exactly as it would for any
 * AI-placed overlay — this function only has to guarantee the panel exists,
 * not pick the text color itself.
 */
export function ensurePhotoTextProtection(
  elements: PageElement[],
  primaryColor: string,
  pageWidth: number,
  pageHeight: number
): PageElement[] {
  const images = elements.filter((e) => e.type === "image" && e.role === "backgroundImage" && e.src);
  if (images.length === 0) return elements;

  const result = [...elements];

  for (const image of images) {
    const unprotected = result.filter((el) => {
      if (el.type !== "text" || !CRITICAL_TEXT_ROLES.includes(el.role)) return false;
      if (el.zIndex <= image.zIndex || !boxesOverlap(el, image)) return false;
      // Already protected if some shape sits between the image and this text
      // and covers its position — reuse the same lookup autoFixTextContrast
      // relies on, just checking presence rather than reading a color.
      // Only a shape actually BEHIND the text (covering its center)
      // protects it — an accent circle merely clipping the title's box
      // counted as protection and left a title printed across a face.
      const tcx = el.x + el.width / 2;
      const tcy = el.y + el.height / 2;
      const between = result.filter(
        (other) =>
          other.type === "shape" &&
          other.id !== image.id &&
          other.zIndex > image.zIndex &&
          other.zIndex < el.zIndex &&
          tcx >= other.x && tcx <= other.x + other.width && tcy >= other.y && tcy <= other.y + other.height &&
          // ...and covering most of it: a 6px accent bar through the middle
          // of a title is not a backing.
          intersectionArea(other, el) >= 0.6 * el.width * el.height
      );
      if (between.length === 0) return true;
      // For a catalog photo the result is measurable: a light tint over a
      // bright region can leave NEITHER white nor near-black readable (seen
      // in testing: 4.41:1 at best on a 30% tint). Only count it as
      // protected when one of them actually passes. Opaque cards and
      // unmeasured (uploaded) photos keep the presence-only rule.
      if (between.some((s) => s.opacity >= 0.9 || s.id.startsWith("photo-protection-"))) return false;
      // Text laid over the photo's SUBJECT (the catalog focal point — faces,
      // usually) gets a panel too: a title printed across a couple's faces
      // passed every contrast check and still looked wrong. With a cover
      // crop, focal point (fx, fy) lands at (x + fx·w, y + fy·h) on the page.
      const img = image as ImageElement;
      if (img.stockImageId && img.focalPoint) {
        const fx = img.x + img.focalPoint.x * img.width;
        const fy = img.y + img.focalPoint.y * img.height;
        const rx = img.width * 0.18;
        // Faces sit ABOVE a group's focal center (bodies below), so the
        // subject zone reaches further up than down.
        const up = img.height * 0.35;
        const down = img.height * 0.15;
        const onSubject = el.x < fx + rx && el.x + el.width > fx - rx && el.y < fy + down && el.y + el.height > fy - up;
        if (onSubject) return true;
      }
      // Small labels (company name, plan year, subtitle) directly on a
      // photo always get a backing panel, as on the reference covers: even
      // when they pass on the measured average tone, at 20-24px they get
      // lost in busy detail (people's legs, foliage) under the letters.
      // Labels (year, company name, subtitle) touching a photo always get
      // a panel, whatever their size — a 32px "2027 Plan Year" on the
      // photo's top edge looked misplaced. The title may sit on a quiet area.
      if (el.role !== "heading" || el.fontSize < SMALL_PHOTO_TEXT) return true;
      // A title over a BUSY part of a catalog photo (lightest vs darkest
      // sample under it differ by more than 2:1) gets a panel; on a quiet
      // area (sky, wall) it may sit directly on the photo.
      const tones = sampleStockImageTones(image as ImageElement, el);
      if (tones.length >= 3) {
        const lum = tones.map((t) => contrastRatio(t, "#000000"));
        if (Math.max(...lum) / Math.min(...lum) > BUSY_PHOTO_SPREAD) return true;
      }
      // A photo we haven't measured (search result or upload): its pixels are
      // unknown, so a tint alone can't be trusted behind a title.
      if (!sampleStockImageTone(image as ImageElement, el)) return true;
      const background = effectiveBackgroundColor(el, result, "#FFFFFF");
      const best = Math.max(contrastRatio("#FFFFFF", background), contrastRatio("#111111", background));
      return best < Math.max(requiredContrastRatio(el.fontSize, el.fontWeight), PHOTO_TEXT_CONTRAST);
    });

    if (unprotected.length === 0) continue;

    // One panel per cluster of adjacent texts, sized to the text itself.
    // A single panel around ALL unprotected texts spanned from a year near
    // the top to a company name near the bottom — a giant tinted block
    // that washed out most of the photo.
    const padding = 16;
    const boxOf = (e: PageElement) => {
      if (e.type !== "text") return { x0: e.x, y0: e.y, x1: e.x + e.width, y1: e.y + e.height };
      const lines = e.value.split("\n");
      const w = Math.min(e.width, Math.max(...lines.map((l) => textWidth(l, e.fontSize, e.fontWeight, e.fontFamily))));
      const x0 = e.align === "right" ? e.x + e.width - w : e.align === "center" ? e.x + (e.width - w) / 2 : e.x;
      return { x0, y0: e.y, x1: x0 + w, y1: e.y + e.height };
    };
    const clusters: { x0: number; y0: number; x1: number; y1: number; minZ: number; hasTitle: boolean }[] = [];
    for (const t of [...unprotected].sort((a, b) => a.y - b.y)) {
      const b = boxOf(t);
      const near = clusters.find((c) => b.y0 <= c.y1 + 24 && b.x0 < c.x1 + 24 && b.x1 > c.x0 - 24);
      if (near) {
        near.x0 = Math.min(near.x0, b.x0);
        near.y0 = Math.min(near.y0, b.y0);
        near.x1 = Math.max(near.x1, b.x1);
        near.y1 = Math.max(near.y1, b.y1);
        near.minZ = Math.min(near.minZ, t.zIndex);
        near.hasTitle = near.hasTitle || t.role === "heading";
      } else {
        clusters.push({ ...b, minZ: t.zIndex, hasTitle: t.role === "heading" });
      }
    }

    // Text near the top or bottom of the photo sits on a soft dark fade that
    // melts into the picture, rather than on a box stuck onto it. One fade per
    // edge, however many labels share it. Whatever can't use one (text in the
    // middle of the photo, or hanging off it) gets a rounded card instead.
    const photoTop = image.y;
    const photoBottom = image.y + image.height;
    const solidByEdge: { top?: number; bottom?: number } = {};
    const cards = clusters.filter((c) => {
      const inside =
        c.x0 >= image.x - 1 && c.x1 <= image.x + image.width + 1 && c.y0 >= photoTop && c.y1 <= photoBottom;
      const fromTop = c.y1 - photoTop + SCRIM_TEXT_MARGIN;
      const fromBottom = photoBottom - c.y0 + SCRIM_TEXT_MARGIN;
      const edge = fromBottom <= fromTop ? "bottom" : "top";
      const solid = Math.min(fromTop, fromBottom);
      if (!inside || solid > image.height * SCRIM_MAX_SHARE) return true;
      solidByEdge[edge] = Math.max(solidByEdge[edge] ?? 0, solid);
      return false;
    });

    (["top", "bottom"] as const).forEach((edge) => {
      const solid = solidByEdge[edge];
      if (!solid) return;
      const height = Math.min(image.height, solid + SCRIM_FADE_LENGTH);
      result.push({
        id: `photo-protection-${image.id}-${edge}`,
        type: "shape",
        role: "overlay",
        x: image.x,
        y: edge === "bottom" ? photoBottom - height : photoTop,
        width: image.width,
        height,
        rotation: 0,
        opacity: SCRIM_OPACITY,
        // Right above the photo, so it never dims the logo or anything else.
        zIndex: image.zIndex + 0.01,
        editable: true,
        locked: false,
        shape: "rect",
        fill: mixHex(primaryColor, "#0B1220", 0.75),
        strokeWidth: 0,
        borderRadius: 0,
        fade: { edge, solidUntil: solid / height }
      });
    });

    cards.forEach((c, i) => {
      const x = Math.max(0, c.x0 - (c.hasTitle ? 28 : padding));
      const y = Math.max(0, c.y0 - (c.hasTitle ? 24 : padding / 2));
      result.push({
        id: `photo-protection-${image.id}-card-${i}`,
        type: "shape",
        role: "overlay",
        x,
        y,
        width: Math.max(Math.min(pageWidth, c.x1 + (c.hasTitle ? 28 : padding)) - x, 1),
        height: Math.max(Math.min(pageHeight, c.y1 + (c.hasTitle ? 24 : padding / 2)) - y, 1),
        rotation: 0,
        // A title's panel is its card, so it's solid like the reference
        // covers; a see-through one reads as washed out.
        opacity: c.hasTitle
          ? TITLE_PANEL_OPACITY
          : (image as ImageElement).stockImageId
            ? MAX_OVERLAY_OPACITY
            : UNMEASURED_PHOTO_PANEL_OPACITY,
        zIndex: (image.zIndex + c.minZ) / 2,
        editable: true,
        locked: false,
        shape: "rect",
        // Mid-tone brand colors go a shade deeper so white text is crisp.
        fill: luminance(primaryColor) > 0.35 ? primaryColor : mixHex(primaryColor, "#0B1220", 0.3),
        strokeWidth: 0,
        borderRadius: c.hasTitle ? 16 : 8
      });
    });
  }

  // A label panel only helps if the label then actually reads. Over a bright
  // photo region (or with a faint white accent above it) 60% brand color
  // left the best text color at 4.4:1, so a panel is made more opaque, in
  // steps up to 0.9, until white or near-black clears the bar.
  for (let i = 0; i < result.length; i++) {
    const panel = result[i];
    if (!panel.id.startsWith("photo-protection-") || panel.type !== "shape") continue;
    const covered = result.filter(
      (t) => t.type === "text" && t.zIndex > panel.zIndex && boxesOverlap(t, panel)
    ) as TextElement[];
    let opacity = panel.opacity;
    const readable = () => {
      const trial = result.map((e, k) => (k === i ? { ...panel, opacity } : e));
      return covered.every((t) => {
        const bg = effectiveBackgroundColor(t, trial, "#FFFFFF");
        const best = Math.max(contrastRatio("#FFFFFF", bg), contrastRatio("#111111", bg));
        // +0.1 margin: the photo tone is a sampled average, so aim a hair above the bar.
        return best >= Math.max(requiredContrastRatio(t.fontSize, t.fontWeight), PHOTO_TEXT_CONTRAST) + 0.1;
      });
    };
    while (opacity < 0.9 && !readable()) opacity = Math.min(0.9, opacity + 0.1);
    // A mid-tone brand color (Acme blue gives white only 4.54:1 even when
    // solid) can't get there on opacity alone — deepen the panel's color
    // toward navy in small steps until it reads.
    let fill = panel.fill;
    const readableWith = (f: string) => {
      const trial = result.map((e, k) => (k === i ? { ...panel, opacity, fill: f } : e));
      return covered.every((t) => {
        const bg = effectiveBackgroundColor(t, trial, "#FFFFFF");
        const best = Math.max(contrastRatio("#FFFFFF", bg), contrastRatio("#111111", bg));
        return best >= Math.max(requiredContrastRatio(t.fontSize, t.fontWeight), PHOTO_TEXT_CONTRAST) + 0.1;
      });
    };
    for (let step = 1; step <= 4 && !readableWith(fill); step++) fill = mixHex(panel.fill, "#0B1220", step * 0.15);
    if (opacity !== panel.opacity || fill !== panel.fill) result[i] = { ...panel, opacity, fill };
  }

  return result;
}
