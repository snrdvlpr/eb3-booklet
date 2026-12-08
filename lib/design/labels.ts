import { PageElement } from "@/lib/validation/schema";

const ROLE_LABELS: Record<string, string> = {
  companyLogo: "Company Logo",
  companyName: "Company Name",
  heading: "Heading",
  planYear: "Plan Year",
  subtitle: "Subtitle",
  background: "Background",
  backgroundImage: "Hero Image",
  overlay: "Color Overlay",
  generic: ""
};

export function elementLabel(el: PageElement): string {
  const roleLabel = ROLE_LABELS[el.role];
  if (roleLabel) return roleLabel;
  if (el.role === "decorative") return el.type === "image" ? "Decorative Image" : "Decorative Shape";
  if (el.type === "text") return el.value ? `Text: ${el.value.slice(0, 24)}` : "Text";
  if (el.type === "image") return "Image";
  if (el.type === "line") return "Line";
  return `Shape (${el.shape})`;
}
