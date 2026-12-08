import { v4 as uuid } from "uuid";
import { ElementRole, ImageElement, PAGE_HEIGHT, PAGE_WIDTH, PageElement } from "@/lib/validation/schema";
import { CompanyData } from "@/types/company";
import { normalizeLogoElement } from "@/lib/validation/qualityChecks";

/**
 * Fallback element for a required role, used when the AI omits it entirely
 * or when its normalized output fails validation beyond repair. Keeping this
 * table separate from the AI path means the app can ALWAYS produce a
 * complete, correct page even with zero AI involvement (mock mode with no
 * providers, or a malformed AI response).
 *
 * Only ever called for roles in REQUIRED_ROLES (schema.ts) — the default
 * branch is unreachable but keeps this exhaustive/type-safe against the
 * broader ElementRole type.
 */
export function defaultElementForRole(role: ElementRole, company: CompanyData): PageElement {
  switch (role) {
    case "companyLogo": {
      const base: ImageElement = {
        id: uuid(),
        type: "image",
        role: "companyLogo",
        x: 48,
        y: 48,
        width: 160,
        height: 80,
        rotation: 0,
        opacity: 1,
        zIndex: 50,
        editable: true,
        locked: false,
        src: company.logoUrl,
        fit: "contain",
        borderRadius: 0
      };
      // Size from the logo's real aspect ratio when known, same as the
      // AI-provided path in normalize.ts — otherwise this fallback (used
      // whenever the AI omits companyLogo entirely) would letterbox a
      // custom-uploaded logo inside a generic 160x80 box regardless of its
      // actual proportions.
      return normalizeLogoElement(base, PAGE_WIDTH, PAGE_HEIGHT, company.logoAspectRatio);
    }
    case "companyName":
      return {
        id: uuid(),
        type: "text",
        role: "companyName",
        x: 48,
        y: PAGE_HEIGHT - 160,
        width: PAGE_WIDTH - 96,
        height: 32,
        rotation: 0,
        opacity: 1,
        zIndex: 51,
        editable: true,
        locked: false,
        value: company.companyName,
        fontFamily: company.fontFamily,
        fontSize: 20,
        fontWeight: 600,
        color: "#333333",
        align: "left",
        lineHeight: 1.2
      };
    case "heading":
      return {
        id: uuid(),
        type: "text",
        role: "heading",
        x: 48,
        y: PAGE_HEIGHT - 210,
        width: PAGE_WIDTH - 96,
        height: 60,
        rotation: 0,
        opacity: 1,
        zIndex: 51,
        editable: true,
        locked: false,
        value: company.heading,
        fontFamily: company.fontFamily,
        fontSize: 56,
        fontWeight: 700,
        color: company.primaryColor,
        align: "left",
        lineHeight: 1.1
      };
    case "planYear":
      return {
        id: uuid(),
        type: "text",
        role: "planYear",
        x: PAGE_WIDTH - 220,
        y: 48,
        width: 172,
        height: 40,
        rotation: 0,
        opacity: 1,
        zIndex: 51,
        editable: true,
        locked: false,
        value: `${company.planYear} Plan Year`,
        fontFamily: company.fontFamily,
        fontSize: 18,
        fontWeight: 700,
        color: company.primaryColor,
        align: "right",
        lineHeight: 1.2
      };
    default:
      throw new Error(`defaultElementForRole called with non-required role: ${role}`);
  }
}

export function defaultBackgroundElement(company: CompanyData): PageElement {
  return {
    id: uuid(),
    type: "shape",
    role: "background",
    x: 0,
    y: 0,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    rotation: 0,
    opacity: 1,
    // -1, matching the unconditional rule for AI-supplied backgrounds in
    // normalize.ts. At 0 it sat above the fallback stock photo (inserted at
    // -0.5) and hid it completely behind a white page.
    zIndex: -1,
    editable: true,
    locked: false,
    shape: "rect",
    fill: "#ffffff",
    strokeWidth: 0,
    borderRadius: 0
  };
}
