/**
 * Controlled typography scale for an 816×1056 (US Letter @ 96dpi) cover.
 *
 * The named tokens are descriptive guidance surfaced to the layout AI's
 * system prompt (lib/ai/qwenLayoutProvider.ts) — they're deliberately
 * ranges, not fixed values, since the right size still depends on the
 * composition. ROLE_FONT_BOUNDS is the part that's actually *enforced*:
 * normalize.ts clamps every text element's fontSize to its role's bounds
 * unconditionally, so the AI can't produce a heading that reads as a small
 * annotation on a large page regardless of what it proposes.
 */

export interface SizeRange {
  min: number;
  max: number;
}

export const TYPOGRAPHY_SCALE: Record<string, SizeRange> = {
  "display-xl": { min: 58, max: 76 },
  "display-lg": { min: 44, max: 60 },
  heading: { min: 32, max: 44 },
  subheading: { min: 22, max: 30 },
  body: { min: 16, max: 22 },
  caption: { min: 12, max: 16 }
};

/**
 * Enforcement bounds keyed by schema ROLE (not the named tokens above —
 * the "heading" role is intentionally pushed toward the display-lg/xl
 * range, not just the "heading" token range, since it must read as the
 * single strongest element on the page, not merely "a heading"). Only
 * roles listed here are clamped; decorative/generic text is left alone
 * beyond the existing global MIN_FONT_SIZE floor in qualityChecks.ts.
 */
// Calibrated against the reference covers in screenshots/references: their
// titles run roughly 70-95px on an 816px-wide page, and the plan year is
// often a large designed numeral (e.g. a big "2024" above the title), not
// just a small label.
export const ROLE_FONT_BOUNDS: Record<string, SizeRange> = {
  heading: { min: 48, max: 96 },
  companyName: { min: 18, max: 32 },
  subtitle: { min: 16, max: 22 },
  planYear: { min: 18, max: 44 }
};

export function clampFontSizeForRole(role: string, fontSize: number): number {
  const bounds = ROLE_FONT_BOUNDS[role];
  if (!bounds) return fontSize;
  return Math.min(Math.max(fontSize, bounds.min), bounds.max);
}
