import type { PageElement, TextElement } from "@/lib/validation/schema";
import { ROLE_FONT_BOUNDS } from "@/lib/design/typography";

/**
 * Deterministic text fitting. The layout AI picks box sizes by guesswork —
 * rendering real Qwen output showed "Employee Benefits Package" at 72px in a
 * 380×80 box (it needs three lines ≈ 260px), "2027 Plan Year" in a box that
 * fits "2027 Plan", and an accent bar drawn through a heading that had
 * wrapped. The canvas clips overflow, so the title literally disappeared.
 *
 * This estimates each text's wrapped size from approximate Inter glyph
 * widths (deliberately a few percent wide, so the estimate errs toward an
 * extra line rather than a clipped one), then:
 *  1. widens short single-line labels (plan year, company name) instead of
 *     letting them wrap;
 *  2. caps the heading at three lines by stepping its size down (never
 *     below the role minimum);
 *  3. grows every box to its content height;
 *  4. pushes whatever sat below a grown box (text, accent bars, year pills
 *     with their label) down so nothing overlaps, cascading.
 * Containers (cards/fields that hold the text) are not moved here — they
 * grow afterwards in qualityChecks.containTextInContainers.
 */

const MARGIN = 48;
const GAP = 12;
/** Space kept clear under the logo: its plate (see ensureLogoLegibility) plus
 * a margin, so a card or title never touches it. */
const LOGO_CLEARANCE = 26;
// Calibrated against canvas measureText of real Inter/Poppins/Georgia/Arial
// (2026-10-08): with these, estimates run ~1-2% wide — enough slack that a
// line never overflows, without reserving an extra empty line.
const SAFETY = 1.02;

function charWidthEm(ch: string): number {
  if (ch === " ") return 0.27;
  if ("ijlI.,:;'!|".includes(ch)) return 0.28;
  if ("frt()-".includes(ch)) return 0.38;
  if ("mwMW".includes(ch)) return 0.86;
  if (ch >= "0" && ch <= "9") return 0.6;
  if (ch >= "A" && ch <= "Z") return 0.68;
  return 0.56;
}

/** Average glyph width relative to Inter for the fonts in the picker
 * (types/company.ts FONT_CHOICES). Poppins runs noticeably wider; without
 * this a Poppins title was measured as fitting and then wrapped. */
const FONT_WIDTH_FACTOR: Record<string, number> = {
  inter: 1,
  arial: 0.98,
  helvetica: 0.98,
  poppins: 1.05,
  georgia: 1.04,
  "times new roman": 0.9
};

export function textWidth(text: string, fontSize: number, fontWeight: number, family = "Inter"): number {
  const weightFactor = 1 + (Math.max(0, fontWeight - 400) / 300) * 0.02;
  let em = 0;
  for (const ch of text) em += charWidthEm(ch);
  const fontFactor = FONT_WIDTH_FACTOR[family.trim().toLowerCase()] ?? 1.05;
  return em * fontSize * weightFactor * fontFactor * SAFETY;
}

/** Greedy word wrap, honoring explicit newlines (the renderer uses
 * white-space: pre-wrap). */
function lineCount(text: string, fontSize: number, fontWeight: number, boxWidth: number, family?: string): number {
  let lines = 0;
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines += 1;
      continue;
    }
    let current = "";
    lines += 1;
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      // 3% slack: estimates are ~1-2% wide on average but individual
      // strings vary, and a line that wraps in the browser but not in the
      // estimate gets clipped ("Employee Benefits" at 80px in 720px).
      if (current && textWidth(candidate, fontSize, fontWeight, family) > boxWidth * 0.97) {
        lines += 1;
        current = word;
      } else {
        current = candidate;
      }
    }
  }
  return lines;
}

function longestWordWidth(text: string, fontSize: number, fontWeight: number, family?: string): number {
  return Math.max(0, ...text.split(/\s+/).map((w) => textWidth(w, fontSize, fontWeight, family)));
}

function contentHeight(el: TextElement): number {
  const lines = lineCount(el.value, el.fontSize, el.fontWeight, el.width, el.fontFamily);
  return Math.ceil(lines * el.fontSize * el.lineHeight + el.fontSize * 0.15);
}

const SINGLE_LINE_ROLES = new Set(["planYear", "companyName"]);

function widenToFit(el: TextElement, pageW: number): TextElement {
  const needed = textWidth(el.value, el.fontSize, el.fontWeight, el.fontFamily) / 0.97;
  if (needed <= el.width) return el;
  const maxWidth = pageW - 2 * Math.min(MARGIN, Math.max(24, el.x));
  const width = Math.min(Math.ceil(needed), maxWidth);
  let x = el.x;
  if (el.align === "right") x = el.x + el.width - width;
  else if (el.align === "center") x = el.x + el.width / 2 - width / 2;
  x = Math.max(24, Math.min(x, pageW - 24 - width));
  return { ...el, x, width };
}

function fitWordsAndLines(el: TextElement, maxRight: number): TextElement {
  let next = el;
  // A single word wider than the box would be broken mid-word or clipped:
  // widen the box within its bounds, then shrink if still needed.
  const word = longestWordWidth(next.value, next.fontSize, next.fontWeight, next.fontFamily);
  if (word > next.width) {
    const maxWidth = maxRight - next.x;
    next = { ...next, width: Math.min(Math.ceil(word), Math.max(next.width, maxWidth)) };
  }
  const bounds = ROLE_FONT_BOUNDS[next.role as keyof typeof ROLE_FONT_BOUNDS];
  const minSize = bounds?.min ?? 12;
  const maxLines = next.role === "heading" ? 3 : next.role === "subtitle" ? 3 : Infinity;
  while (
    next.fontSize - 2 >= minSize &&
    (lineCount(next.value, next.fontSize, next.fontWeight, next.width, next.fontFamily) > maxLines ||
      longestWordWidth(next.value, next.fontSize, next.fontWeight, next.fontFamily) > next.width)
  ) {
    next = { ...next, fontSize: next.fontSize - 2 };
  }
  return next;
}

function xOverlap(a: PageElement, b: PageElement): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x;
}

/** Intersection area of two boxes. A text "is in" a pill when at least half
 * of it is: a title whose last line merely clips the top of a pill doesn't
 * make the pill a two-text panel. */
function overlapArea(a: PageElement, b: PageElement): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function contains(outer: PageElement, inner: PageElement): boolean {
  const cx = inner.x + inner.width / 2;
  const cy = inner.y + inner.height / 2;
  return cx >= outer.x && cx <= outer.x + outer.width && cy >= outer.y && cy <= outer.y + outer.height;
}

/** Text boxes (with their pills) that still overlap after fitting. */
function textOverlaps(els: PageElement[]): boolean {
  const texts = els.filter((e) => e.type === "text");
  for (let i = 0; i < texts.length; i++)
    for (let j = i + 1; j < texts.length; j++) if (overlapArea(texts[i], texts[j]) > 4) return true;
  return false;
}

/**
 * Entry point. When the content simply doesn't fit where the AI put it
 * (e.g. title + year + name + subtitle in a card at the page bottom), the
 * stacking passes run out of room and texts still overlap. Then the title —
 * by far the biggest block — is stepped down 8px and the whole fit is
 * redone from the AI's original layout, up to 4 times (never below the
 * role minimum).
 */
export function fitTextElements(elements: PageElement[], pageW: number, pageH: number): PageElement[] {
  let input = elements;
  let out = fitTextElementsOnce(input, pageW, pageH);
  for (let attempt = 0; attempt < 4 && textOverlaps(out); attempt++) {
    const min = ROLE_FONT_BOUNDS.heading?.min ?? 48;
    const heading = out.find((e) => e.role === "heading" && e.type === "text") as TextElement | undefined;
    if (!heading || heading.fontSize - 8 < min) break;
    const size = heading.fontSize - 8;
    input = input.map((e) => (e.role === "heading" && e.type === "text" ? { ...e, fontSize: size } : e));
    out = fitTextElementsOnce(input, pageW, pageH);
  }
  return out;
}

function fitTextElementsOnce(elements: PageElement[], pageW: number, pageH: number): PageElement[] {
  // Text containers are rounded rectangles. An oval holding a title showed
  // only the middle of it: the corners of the text box fall outside the
  // ellipse, so white text there landed on the white page and vanished.
  const els = elements.map((e) => {
    if (e.type !== "shape" || e.role !== "decorative" || e.shape !== "ellipse") return { ...e };
    const holds = elements.some((t) => {
      if (t.type !== "text") return false;
      const cx = t.x + t.width / 2;
      const cy = t.y + t.height / 2;
      return cx >= e.x && cx <= e.x + e.width && cy >= e.y && cy <= e.y + e.height;
    });
    return holds ? { ...e, shape: "rect" as const, borderRadius: Math.min(32, e.height / 2) } : { ...e };
  }) as PageElement[];
  const pageArea = pageW * pageH;

  // Small shapes that travel with the text they hold (year pills, badges).
  // z-order is NOT checked here: Qwen sometimes lists a pill above its
  // label; preventDecorativeOcclusion (normalize.ts, later) puts it under.
  // A badge holds exactly ONE text: a banner holding the year AND the title
  // is a layout surface, and treating it as the title's badge pushed the
  // year out from under it onto the photo.
  const badgeFor = (text: PageElement) =>
    els.find(
      (s) =>
        s.type === "shape" &&
        s.role === "decorative" &&
        s.width * s.height <= 4 * Math.max(1, text.width * text.height) &&
        s.height <= text.height * 2.5 + 40 &&
        contains(s, text) &&
        els.filter((t) => t.type === "text" && overlapArea(s, t) >= 0.5 * t.width * t.height).length === 1
    );

  // Things that can be pushed down: text other than the logo, plus small
  // decorative shapes (accent bars, pills). Big cards/fields, photos,
  // overlays and the background are layout surfaces, not stacked content.
  // A shape holding text (a title card, a pill) never moves on its own:
  // a small red title card was pushed down away from the title it held.
  // Pills travel with their label as one unit (see badgeOf below).
  const holdsAnyText = (sh: PageElement) =>
    els.some((t) => t.type === "text" && contains(sh, t));
  const movable = (e: PageElement) =>
    e.type === "text" ||
    e.type === "line" ||
    (e.type === "shape" && e.role === "decorative" && e.width * e.height < 0.08 * pageArea && !holdsAnyText(e));

  // The colored panel/card/field a text starts in (the opaque decorative
  // shape under its first line), if any. Text is kept inside it: in a
  // split-panel layout the AI's 720px title box ran past the panel's edge
  // onto the photo, and widening labels must not do the same.
  const panelFor = (t: TextElement) => {
    const px = t.x + 8;
    const py = t.y + Math.min(t.height, t.fontSize * t.lineHeight) / 2;
    let best: PageElement | undefined;
    for (const s of els) {
      if (s.type !== "shape" || s.role !== "decorative" || s.opacity < 0.6) continue;
      if (s.shape !== "rect") continue; // ellipse corners are empty — not a text surface
      if (px < s.x || px > s.x + s.width || py < s.y || py > s.y + s.height) continue;
      // A badge (year pill) travels with its text instead — see badgeFor.
      if (s.width * s.height <= 4 * t.width * t.height && s.height <= t.height * 2.5 + 40) continue;
      if (!best || s.zIndex > best.zIndex) best = s;
    }
    return best;
  };
  const panelOf = new Map<string, string>();

  // Pair each label with its pill/badge NOW, on the AI's original geometry.
  // Fitting can widen a label (e.g. "2027 Plan Year" past a 220px pill);
  // matching afterwards then failed, the pill stayed behind empty and the
  // stacking pass pushed a different text into it.
  const badgeOf = new Map<string, string>();
  for (const t of els) {
    if (t.type !== "text") continue;
    const b = badgeFor(t);
    if (b && !Array.from(badgeOf.values()).includes(b.id)) badgeOf.set(t.id, b.id);
  }

  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    if (el.type !== "text") continue;
    const panel = panelFor(el);
    const maxRight = panel ? Math.min(pageW - 24, panel.x + panel.width - 24) : pageW - 24;
    let next: TextElement = el;
    if (SINGLE_LINE_ROLES.has(next.role) && !next.value.includes("\n")) next = widenToFit(next, pageW);
    if (panel) {
      panelOf.set(el.id, panel.id);
      // Overflowing the panel's right edge: slide left first (a year label
      // pinned to the card's right edge wrapped to "2027 Plan / Year"),
      // and only narrow if it still doesn't fit.
      if (next.x + next.width > maxRight) next = { ...next, x: Math.max(panel.x + 24, maxRight - next.width) };
      if (next.x + next.width > maxRight) next = { ...next, width: Math.max(120, maxRight - next.x) };
    }
    next = fitWordsAndLines(next, maxRight);
    // A word that can't fit its panel even at the role's minimum size
    // ("Employee" in a 240px title card) would be cut off mid-word. Let the
    // box run past the panel instead; containTextInContainers then grows
    // the panel around it.
    if (longestWordWidth(next.value, next.fontSize, next.fontWeight, next.fontFamily) > next.width) {
      next = fitWordsAndLines(next, pageW - 24);
    }
    const needed = contentHeight(next);
    if (needed > next.height) next = { ...next, height: needed };
    // A box that grew past the page bottom gets cut off by the page edge;
    // keep it inside (the stacking passes below resolve any new overlap).
    if (next.y + next.height > pageH - 24) next = { ...next, y: Math.max(24, pageH - 24 - next.height) };
    els[i] = next;
  }

  // Text that starts beside a photo but runs into it (a long company name
  // on the plain half of a split layout) is narrowed to stop short of the
  // photo's left edge, so it wraps instead of crossing onto the picture.
  // Runs before stacking so the stacking passes see the final sizes.
  const photos = els.filter((e) => e.type === "image" && e.role === "backgroundImage");
  for (let k = 0; k < els.length; k++) {
    const t = els[k];
    if (t.type !== "text") continue;
    for (const photo of photos) {
      const vOverlap = t.y < photo.y + photo.height && t.y + t.height > photo.y;
      if (!vOverlap || !(t.x < photo.x && t.x + t.width > photo.x)) continue;
      const width = photo.x - GAP * 2 - t.x;
      // Never squeeze a box below half its width: a title narrowed to 130px
      // was clipped to "Emp / Ben / Pac". Re-fit words/size after narrowing.
      if (width < 120 || width < t.width / 2) continue;
      const narrowed = fitWordsAndLines({ ...t, width }, photo.x - GAP);
      if (longestWordWidth(narrowed.value, narrowed.fontSize, narrowed.fontWeight, narrowed.fontFamily) > narrowed.width) continue;
      const height = Math.max(narrowed.height, contentHeight(narrowed));
      els[k] = { ...narrowed, height, y: Math.min(t.y, pageH - 24 - height) };
    }
  }

  // Re-fit each pill around its (possibly resized) label, keeping the AI's
  // padding but never less than 12px across / 6px down, and shrinking a
  // single-line label's box to its text so the pill hugs the words.
  badgeOf.forEach((badgeId, textId) => {
    const ti = els.findIndex((e) => e.id === textId);
    const bi = els.findIndex((e) => e.id === badgeId);
    const orig = elements.find((e) => e.id === textId);
    const origBadge = elements.find((e) => e.id === badgeId);
    if (ti === -1 || bi === -1 || !orig || !origBadge) return;
    let t = els[ti] as TextElement;
    if (!t.value.includes("\n") && lineCount(t.value, t.fontSize, t.fontWeight, t.width, t.fontFamily) === 1) {
      const w = Math.min(t.width, Math.ceil(textWidth(t.value, t.fontSize, t.fontWeight, t.fontFamily) / 0.97) + 4);
      const x = t.align === "right" ? t.x + t.width - w : t.align === "center" ? t.x + (t.width - w) / 2 : t.x;
      t = { ...t, x, width: w, height: contentHeight({ ...t, width: w }) };
      els[ti] = t;
    }
    const padL = Math.max(12, orig.x - origBadge.x);
    const padR = Math.max(12, origBadge.x + origBadge.width - (orig.x + orig.width));
    const padT = Math.max(6, orig.y - origBadge.y);
    const padB = Math.max(6, origBadge.y + origBadge.height - (orig.y + orig.height));
    const padX = Math.min(padL, padR, 32);
    const padY = Math.min(padT, padB, 20);
    els[bi] = {
      ...els[bi],
      x: Math.max(0, t.x - padX),
      y: Math.max(0, t.y - padY),
      width: t.width + padX * 2,
      height: t.height + padY * 2
    };
  });

  // Text the AI dropped on top of the logo (e.g. the company name at the
  // logo's exact position) goes just below it; same for a thin accent bar
  // drawn through the logo. Done before stacking so the stacking pass
  // resolves anything this move collides with.
  const logo = els.find((e) => e.role === "companyLogo");
  if (logo) {
    for (let i = 0; i < els.length; i++) {
      const e = els[i];
      const isText = e.type === "text" && e.role !== "heading";
      const isBar = e.type === "shape" && e.role === "decorative" && e.height <= 12;
      if (!isText && !isBar) continue;
      const overlaps = xOverlap(e, logo) && e.y < logo.y + logo.height && e.y + e.height > logo.y;
      if (overlaps && (isBar || e.y >= logo.y - e.height / 2)) els[i] = { ...e, y: logo.y + logo.height + GAP };
    }
  }

  // Stacking. Each text is one unit together with its badge (year pill),
  // so a label and its pill always move by the same amount; small
  // decorative shapes that hold no text (accent bars) are units of their
  // own. Units are placed top-to-bottom in a single pass: a unit that
  // starts below another unit's top, in the same column, but before that
  // unit's bottom + GAP, moves down to clear it. Earlier units are already
  // final when later ones are placed, so this cascades without loops. It
  // also untangles overlaps that were already in the AI's own layout.
  interface Unit {
    ids: string[];
    x: number;
    y: number;
    width: number;
    height: number;
    /** The logo: an obstacle that is never moved itself. */
    fixed?: boolean;
  }
  const byId = new Map(els.map((e) => [e.id, e]));
  const claimed = new Set<string>();
  const units: Unit[] = [];
  const unionOf = (members: PageElement[]): Unit => {
    const x0 = Math.min(...members.map((m) => m.x));
    const y0 = Math.min(...members.map((m) => m.y));
    const x1 = Math.max(...members.map((m) => m.x + m.width));
    const y1 = Math.max(...members.map((m) => m.y + m.height));
    return { ids: members.map((m) => m.id), x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  };
  for (const t of els) {
    if (t.type !== "text") continue;
    const badgeId = badgeOf.get(t.id);
    const badge = badgeId ? els.find((e) => e.id === badgeId) : undefined;
    const members: PageElement[] = [t];
    if (badge && !claimed.has(badge.id)) {
      members.push(badge);
      claimed.add(badge.id);
    }
    claimed.add(t.id);
    units.push(unionOf(members));
  }
  for (const e of els) {
    if (claimed.has(e.id) || !movable(e)) continue;
    units.push(unionOf([e]));
  }
  const logoEl = els.find((e) => e.role === "companyLogo");
  if (logoEl) units.push({ ...unionOf([logoEl]), height: logoEl.height + LOGO_CLEARANCE, fixed: true });
  // Original reading order (stable for ties) — every later unit in the
  // same column must end up below every earlier one it would collide with.
  units.sort((a, b) => a.y - b.y || (a.fixed ? -1 : b.fixed ? 1 : 0));

  const asBox = (u: Unit) => ({ x: u.x, y: u.y, width: u.width, height: u.height }) as PageElement;
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.fixed) continue;
    let target = u.y;
    for (let j = 0; j < i; j++) {
      const p = units[j];
      if (!xOverlap(asBox(u), asBox(p))) continue;
      // A unit whose center sits inside another (a big shape holding it)
      // isn't a collision; neither is one that started above p's top.
      if (contains(asBox(p), asBox(u)) && p.ids.length === 1 && byId.get(p.ids[0])?.type === "shape") continue;
      // Compared at CURRENT positions: when two units were both pushed
      // below the same grown title they land on the same y, and an
      // "only if it starts lower" test let a subtitle and year overlap.
      if (u.y < p.y + p.height + GAP) target = Math.max(target, p.y + p.height + GAP);
    }
    const dy = Math.max(0, Math.min(target, pageH - 24 - u.height) - u.y);
    if (dy === 0) continue;
    u.y += dy;
    for (const id of u.ids) {
      const k = els.findIndex((e) => e.id === id);
      els[k] = { ...els[k], y: els[k].y + dy };
    }
  }

  // Bottom-up pass. Pushing down stops at the page bottom, and two units
  // both clamped there overlapped (a plan year printed over the company
  // name in the footer). Walking upward from the bottom, a unit that still
  // collides with one below it moves UP to clear it instead.
  for (let i = units.length - 1; i >= 0; i--) {
    const u = units[i];
    if (u.fixed) continue;
    let target = u.y;
    for (let j = 0; j < units.length; j++) {
      const p = units[j];
      if (j === i || !xOverlap(asBox(u), asBox(p))) continue;
      if (contains(asBox(p), asBox(u)) && p.ids.length === 1 && byId.get(p.ids[0])?.type === "shape") continue;
      if (contains(asBox(u), asBox(p)) && u.ids.length === 1 && byId.get(u.ids[0])?.type === "shape") continue;
      const collides = u.y < p.y + p.height && u.y + u.height + GAP > p.y;
      if (collides && (u.y < p.y || (u.y === p.y && j > i))) target = Math.min(target, p.y - GAP - u.height);
    }
    const dy = Math.max(24, target) - u.y;
    if (dy >= 0) continue;
    u.y += dy;
    for (const id of u.ids) {
      const k = els.findIndex((e) => e.id === id);
      els[k] = { ...els[k], y: els[k].y + dy };
    }
  }

  // Text straddling the TOP edge of a photo that doesn't start at the page
  // top (e.g. "text top / photo bottom") reads as cut in half — a subtitle
  // pushed down below a grown title ended up half on white, half on the
  // photo. The photo yields: its top edge (and any overlay tinting exactly
  // that photo) moves down to clear the text, at most a quarter of its
  // height. Moving the text up instead would cascade into the title/logo.
  for (const photo of els.filter((e) => e.type === "image" && e.role === "backgroundImage" && e.y > 0)) {
    let newTop = photo.y;
    for (const t of els) {
      if (t.type !== "text" || !xOverlap(t, photo)) continue;
      const bottom = t.y + t.height;
      if (t.y < photo.y && bottom > photo.y) newTop = Math.max(newTop, bottom + GAP);
    }
    const shift = newTop - photo.y;
    if (shift <= 0 || shift > photo.height / 4) continue;
    const near = (a: number, b: number) => Math.abs(a - b) <= 2;
    for (let k = 0; k < els.length; k++) {
      const e = els[k];
      const isPhoto = e.id === photo.id;
      const isItsOverlay =
        e.role === "overlay" && near(e.x, photo.x) && near(e.y, photo.y) && near(e.width, photo.width) && near(e.height, photo.height);
      if (isPhoto || isItsOverlay) els[k] = { ...e, y: e.y + shift, height: e.height - shift };
    }
  }

  // A large panel/card whose top edge runs into the logo (title card drawn
  // from y=120 under a 90px logo at y=48) starts just below the logo
  // instead; its bottom stays put. Stacking already moved the text in it.
  const logoBox = els.find((e) => e.role === "companyLogo");
  if (logoBox) {
    const logoBottom = logoBox.y + logoBox.height + LOGO_CLEARANCE;
    for (let k = 0; k < els.length; k++) {
      const p = els[k];
      if (p.type !== "shape" || p.role !== "decorative" || p.shape !== "rect" || movable(p)) continue;
      if (!xOverlap(p, logoBox) || p.y <= logoBox.y || p.y >= logoBottom + GAP) continue;
      const shift = logoBottom + GAP - p.y;
      if (shift < p.height / 3) els[k] = { ...p, y: p.y + shift, height: p.height - shift };
    }
  }

  // A text whose top is inside an opaque card but whose bottom hangs out of
  // it (a subtitle half on a navy card, half on white) — grow the card.
  for (const t of els) {
    if (t.type !== "text") continue;
    for (let k = 0; k < els.length; k++) {
      const p = els[k];
      if (p.type !== "shape" || p.role !== "decorative" || p.shape !== "rect" || p.opacity < 0.6) continue;
      if (p.width * p.height < 4 * t.width * t.height) continue; // pills are handled with their label
      const topInside = t.y >= p.y && t.y < p.y + p.height && t.x >= p.x - 4 && t.x + t.width <= p.x + p.width + 4;
      const bottom = t.y + t.height + 16;
      if (topInside && bottom > p.y + p.height) els[k] = { ...p, height: Math.min(pageH, bottom) - p.y };
    }
  }

  // A panel grows downward to keep holding text that was pushed down out
  // of it (a subtitle pushed below a grown title ended up on the photo).
  panelOf.forEach((panelId, textId) => {
    const t = els.find((e) => e.id === textId);
    const k = els.findIndex((e) => e.id === panelId);
    if (!t || k === -1) return;
    const panel = els[k];
    const needBottom = Math.min(pageH, t.y + t.height + 24);
    if (needBottom > panel.y + panel.height) els[k] = { ...panel, height: needBottom - panel.y };
  });

  return clearLabelsOffLogo(
    alignBandLabels(settleLabelsOnPhotoEdges(enlargeSmallPhoto(els, pageW, pageH), badgeOf, pageW, pageH), pageW)
  );
}

/**
 * Last check for a label under the logo or its plate, which stacking can't
 * always prevent when the logo sits at the bottom of the page: the label
 * moves beside the logo if it fits there, otherwise just above it.
 */
function clearLabelsOffLogo(elements: PageElement[]): PageElement[] {
  const logo = elements.find((e) => e.role === "companyLogo");
  if (!logo) return elements;
  const left = logo.x - LOGO_CLEARANCE;
  const top = logo.y - LOGO_CLEARANCE;
  const right = logo.x + logo.width + LOGO_CLEARANCE;
  const bottom = logo.y + logo.height + LOGO_CLEARANCE;
  return elements.map((t) => {
    if (t.type !== "text" || t.role === "heading") return t;
    const width = Math.ceil(textWidth(t.value, t.fontSize, t.fontWeight, t.fontFamily) / 0.97) + 4;
    const x0 = t.align === "right" ? t.x + t.width - width : t.align === "center" ? t.x + (t.width - width) / 2 : t.x;
    if (x0 >= right || x0 + width <= left || t.y >= bottom || t.y + t.height <= top) return t;
    if (left - width >= 24) return { ...t, x: left - width, width, align: "right" as const };
    return { ...t, y: Math.max(24, top - t.height) };
  });
}

/**
 * Labels sharing a color band (e.g. the footer band of the minimal layout:
 * company name left, plan year right) are tidied into one row: same font
 * size and weight, each vertically centered in the band. Qwen often gave
 * them different sizes and y positions, so the row looked accidental.
 * Only bands — opaque decorative rects at least 60% of the page wide and at
 * most 240px tall — holding 2+ single-line labels side by side (no
 * horizontal overlap) are touched; stacked labels are left alone.
 */
function alignBandLabels(elements: PageElement[], pageW: number): PageElement[] {
  const els = [...elements];
  const bands = els.filter(
    (b) => b.type === "shape" && b.role === "decorative" && b.shape === "rect" && b.opacity >= 0.6 &&
      b.width >= 0.6 * pageW && b.height <= 240
  );
  for (const band of bands) {
    const idx = els
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => {
        if (t.type !== "text" || t.role === "heading" || t.value.includes("\n")) return false;
        const cx = t.x + t.width / 2;
        const cy = t.y + t.height / 2;
        return cx >= band.x && cx <= band.x + band.width && cy >= band.y && cy <= band.y + band.height;
      })
      .map(({ i }) => i);
    if (idx.length < 2) continue;
    // Where the words actually are (Qwen often gives a left-aligned label a
    // full-band-width box, which would look like an overlap).
    const inkOf = (l: TextElement, size = l.fontSize, weight = l.fontWeight) => {
      const w = Math.min(l.width, textWidth(l.value, size, weight, l.fontFamily) / 0.97);
      const x0 = l.align === "right" ? l.x + l.width - w : l.align === "center" ? l.x + (l.width - w) / 2 : l.x;
      return { x0, x1: x0 + w };
    };
    idx.sort((a, b) => inkOf(els[a] as TextElement).x0 - inkOf(els[b] as TextElement).x0);
    const labels = idx.map((i) => els[i] as TextElement);
    // Side by side only: overlapping ink means a stack, not a row.
    if (labels.some((l, k) => k > 0 && inkOf(l).x0 < inkOf(labels[k - 1]).x1 + GAP)) continue;

    // One size and weight for the row: the larger size if every label still
    // fits on one line in its own slot, otherwise the smaller one.
    const weight = Math.max(...labels.map((l) => l.fontWeight));
    const fits = (size: number) =>
      labels.every((l, k) => {
        const need = textWidth(l.value, size, weight, l.fontFamily) / 0.97;
        const ink = inkOf(l);
        const anchorRight = l.align === "right";
        const left = anchorRight ? ink.x1 - need : ink.x0;
        const right = anchorRight ? ink.x1 : ink.x0 + need;
        const prevRight = k > 0 ? inkOf(labels[k - 1]).x1 + GAP : band.x + 24;
        const nextLeft = k < labels.length - 1 ? inkOf(labels[k + 1]).x0 - GAP : band.x + band.width - 24;
        return left >= prevRight - 1 && right <= nextLeft + 1;
      });
    const sizes = labels.map((l) => l.fontSize);
    const size = fits(Math.max(...sizes)) ? Math.max(...sizes) : Math.min(...sizes);

    idx.forEach((i) => {
      const l = els[i] as TextElement;
      const ink = inkOf(l);
      // Box shrunk to the words, anchored on the side the label is aligned to.
      const width = Math.ceil(textWidth(l.value, size, weight, l.fontFamily) / 0.97) + 4;
      const x =
        l.align === "right" ? ink.x1 - width : l.align === "center" ? (ink.x0 + ink.x1) / 2 - width / 2 : ink.x0;
      const height = Math.ceil(size * l.lineHeight + size * 0.15);
      els[i] = { ...l, fontSize: size, fontWeight: weight, x, width, height, y: band.y + (band.height - height) / 2 };
    });
  }
  return els;
}

/**
 * Last pass, after everything has moved: a label (with its pill) left
 * straddling a photo's edge — half on the card, half on the picture —
 * reads as misplaced. If at least 40% of it is already on the photo it is
 * moved fully onto the photo (16px inside); ensurePhotoTextProtection later
 * gives it a backing panel. The title is left alone (it sits on cards).
 */
function settleLabelsOnPhotoEdges(
  elements: PageElement[],
  badgeOf: Map<string, string>,
  pageW: number,
  pageH: number
): PageElement[] {
  const els = [...elements];
  const photos = els.filter((e) => e.type === "image" && e.role === "backgroundImage");
  for (const t of els.filter((e) => e.type === "text" && e.role !== "heading")) {
    const badgeId = badgeOf.get(t.id);
    const members = [t.id, ...(badgeId ? [badgeId] : [])];
    const parts = els.filter((e) => members.includes(e.id));
    const x0 = Math.min(...parts.map((p) => p.x));
    const y0 = Math.min(...parts.map((p) => p.y));
    const x1 = Math.max(...parts.map((p) => p.x + p.width));
    const y1 = Math.max(...parts.map((p) => p.y + p.height));
    const unit = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } as PageElement;
    for (const photo of photos) {
      const share = overlapArea(unit, photo) / Math.max(1, unit.width * unit.height);
      if (share <= 0.4 || share >= 1) continue;
      if (unit.width > photo.width - 32 || unit.height > photo.height - 32) continue;
      const nx = Math.min(Math.max(unit.x, photo.x + 16), photo.x + photo.width - 16 - unit.width);
      const ny = Math.min(Math.max(unit.y, photo.y + 16), photo.y + photo.height - 16 - unit.height);
      const dx = Math.min(Math.max(nx, 24), pageW - 24 - unit.width) - unit.x;
      const dy = Math.min(Math.max(ny, 24), pageH - 24 - unit.height) - unit.y;
      // Don't move it onto another label (the year and company name were
      // both pulled onto the same photo corner and overlapped).
      const moved = { ...unit, x: unit.x + dx, y: unit.y + dy } as PageElement;
      const collides = els.some(
        (o) => !members.includes(o.id) && (o.type === "text" || Array.from(badgeOf.values()).includes(o.id)) &&
          overlapArea({ ...o, x: o.x - GAP / 2, y: o.y - GAP / 2, width: o.width + GAP, height: o.height + GAP } as PageElement, moved) > 0
      );
      if (collides) break;
      for (let k = 0; k < els.length; k++) {
        if (members.includes(els[k].id)) els[k] = { ...els[k], x: els[k].x + dx, y: els[k].y + dy };
      }
      break;
    }
  }
  return els;
}

/**
 * The "framed photo" compositions often came back with a postage-stamp
 * photo (~240x180 on an 816x1056 page) and the whole lower half of the
 * page empty — the cover looked unfinished. When a photo covers less than
 * MIN_PHOTO_SHARE of the page and the area around it is free, it grows to
 * fill the open band between the content above and below it (within the
 * page margins). Things that belong to the photo move with it: shapes that
 * frame it or tint it are scaled; labels and pills sitting on it keep their
 * offset from the photo corner they were nearest to.
 */
const MIN_PHOTO_SHARE = 0.3;

function enlargeSmallPhoto(elements: PageElement[], pageW: number, pageH: number): PageElement[] {
  const photo = elements.find((e) => e.type === "image" && e.role === "backgroundImage");
  if (!photo || photo.width * photo.height >= MIN_PHOTO_SHARE * pageW * pageH) return elements;

  const old = { x: photo.x, y: photo.y, w: photo.width, h: photo.height };
  const oldCy = old.y + old.h / 2;
  const centerIn = (e: PageElement) => {
    const cx = e.x + e.width / 2;
    const cy = e.y + e.height / 2;
    // A label hanging just off the photo's edge (a year pill on its
    // corner) belongs to it too — hence the 24px slack.
    return cx >= old.x - 24 && cx <= old.x + old.w + 24 && cy >= old.y - 24 && cy <= old.y + old.h + 24;
  };
  const isFrame = (e: PageElement) =>
    e.type === "shape" &&
    (e.role === "decorative" || e.role === "overlay") &&
    (overlapArea(e, photo) >= 0.5 * old.w * old.h || overlapArea(e, photo) >= 0.5 * e.width * e.height) &&
    !elements.some((t) => t.type === "text" && !centerIn(t) && overlapArea(t, e) >= 0.5 * t.width * t.height);
  const belongs = (e: PageElement) => e.id === photo.id || isFrame(e) || (e.role !== "background" && centerIn(e));

  // Page-size washes (a full-page tint shape) are backdrop, not content.
  const others = elements.filter(
    (e) => e.role !== "background" && e.width * e.height < 0.8 * pageW * pageH && !belongs(e)
  );
  const above = others.filter((e) => e.y + e.height / 2 < oldCy);
  const below = others.filter((e) => e.y + e.height / 2 >= oldCy);
  const top = Math.max(MARGIN, ...above.map((e) => e.y + e.height + 32));
  const bottom = Math.min(pageH - MARGIN, ...below.map((e) => e.y - 24));
  const next = { x: MARGIN, y: top, w: pageW - 2 * MARGIN, h: bottom - top };
  if (next.h < 260 || next.w * next.h < 1.25 * old.w * old.h) return elements;
  // The band must really be free (e.g. not the tall half-page panel of a
  // split layout).
  const nextBox = { x: next.x, y: next.y, width: next.w, height: next.h } as PageElement;
  if (others.some((e) => overlapArea(e, nextBox) > 0)) return elements;

  const sx = next.w / old.w;
  const sy = next.h / old.h;
  return elements.map((e) => {
    if (!belongs(e)) return e;
    if (e.id === photo.id || isFrame(e)) {
      return {
        ...e,
        x: next.x + (e.x - old.x) * sx,
        y: next.y + (e.y - old.y) * sy,
        width: e.width * sx,
        height: e.height * sy
      };
    }
    // Labels/pills on the photo: same offset from their nearest photo corner.
    const left = e.x - old.x <= old.x + old.w - (e.x + e.width);
    const upper = e.y - old.y <= old.y + old.h - (e.y + e.height);
    const x = left ? next.x + (e.x - old.x) : next.x + next.w - (old.x + old.w - e.x);
    const y = upper ? next.y + (e.y - old.y) : next.y + next.h - (old.y + old.h - e.y);
    // Stay on the page (a label left of the old photo was carried past x=0).
    return {
      ...e,
      x: Math.min(Math.max(24, x), pageW - 24 - e.width),
      y: Math.min(Math.max(24, y), pageH - 24 - e.height)
    };
  });
}
