/**
 * CSS font stack for a design's font choice. Text elements store a single
 * family name ("Inter"); used bare, a viewer without that font installed
 * fell back to the browser default — a serif — so a clean sans-serif cover
 * rendered in Times. Inter and Poppins are loaded as webfonts in
 * app/layout.tsx; this stack is the safety net behind them.
 */
const SERIF_FAMILIES = new Set(["georgia", "times new roman", "times", "garamond", "serif"]);

export function fontStack(family: string): string {
  const name = family.trim();
  const generic = SERIF_FAMILIES.has(name.toLowerCase())
    ? 'Georgia, "Times New Roman", serif'
    : 'Inter, "Helvetica Neue", Helvetica, Arial, sans-serif';
  const quoted = /[\s,]/.test(name) ? `"${name}"` : name;
  return `${quoted}, ${generic}`;
}
