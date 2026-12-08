import { AiDesignDocument } from "@/lib/validation/schema";
import { CompanyData } from "@/types/company";
import { PAGE_HEIGHT, PAGE_WIDTH } from "@/lib/validation/schema";
import { mulberry32 } from "@/lib/design/rng";
import { StockImage, promptExplicitlyRequestsNoPhoto } from "@/lib/design/stockImages";

export const STYLE_KEYS = [
  "modern-corporate",
  "minimal",
  "professional-healthcare",
  "geometric",
  "photo-focused",
  "clean-business"
] as const;
export type StyleKey = (typeof STYLE_KEYS)[number];

export const STYLE_LABELS: Record<StyleKey, string> = {
  "modern-corporate": "Modern Corporate",
  minimal: "Minimal",
  "professional-healthcare": "Professional Healthcare",
  geometric: "Geometric",
  "photo-focused": "Photo Focused",
  "clean-business": "Clean Business"
};

export interface LayoutBuildParams {
  style: StyleKey;
  company: CompanyData;
  seed?: number;
  /** A stock image selected ahead of time (see lib/design/stockImages.ts).
   * Decorative only — never used for logo/text. `null`/absent falls back to
   * a shape-based gradient backdrop, so the mock provider never depends on
   * any image asset actually existing. Only `stockImage.id` is embedded in
   * the output (as `stockImageId`) — normalize.ts re-resolves it, exactly
   * like it would for a real Qwen response. */
  stockImage?: StockImage | null;
}

let counter = 0;
function id(prefix: string) {
  counter += 1;
  return `${prefix}-${counter}`;
}

/** Picks a style deterministically from free-text design instructions, so
 * the mock provider "reads" the prompt instead of ignoring it. The photo
 * trigger list mirrors the vocabulary in lib/design/stockImages.ts tags —
 * a prompt asking for "employees" or "doctors and nurses" should route to
 * the photo-capable style just as readily as one that says "photo." */
export function inferStyleFromPrompt(prompt: string, fallback: StyleKey): StyleKey {
  const p = prompt.toLowerCase();
  const explicitlyNoPhoto = promptExplicitlyRequestsNoPhoto(p);
  const photoTrigger =
    /(photo|imagery|picture|family|families|lifestyle|full[- ]?bleed|people|person|employee|staff|worker|team|colleague|doctor|nurse|senior|parent|children|kids)/;
  if (!explicitlyNoPhoto && photoTrigger.test(p)) return "photo-focused";
  if (/(minimal|elegant|simple|whitespace|clean lines)/.test(p)) return "minimal";
  if (/(health|care|wellness|medical)/.test(p)) return "professional-healthcare";
  if (/(geometric|angular|diagonal|bold shapes)/.test(p)) return "geometric";
  if (/(clean|business|classic|traditional|corporate)/.test(p)) return "clean-business";
  return fallback;
}

export function buildLayout(params: LayoutBuildParams): AiDesignDocument {
  const { style, company } = params;
  const rand = mulberry32(params.seed ?? 1);
  const jitter = (range: number) => Math.round((rand() - 0.5) * 2 * range);

  const primary = company.primaryColor;
  const secondary = company.secondaryColor;
  const builders: Record<StyleKey, () => AiDesignDocument> = {
    "modern-corporate": () => modernCorporate(company, primary, secondary, jitter),
    minimal: () => minimal(company, primary, secondary, jitter),
    "professional-healthcare": () => professionalHealthcare(company, primary, secondary, jitter),
    geometric: () => geometric(company, primary, secondary, jitter),
    "photo-focused": () => photoFocused(company, primary, secondary, jitter, params.stockImage),
    "clean-business": () => cleanBusiness(company, primary, secondary, jitter)
  };

  return builders[style]();
}

// ---------------------------------------------------------------------------
// Style templates. Coordinates are in the canonical 816x1056 page space.
// Every template returns loose AI-shaped JSON — normalize.ts is what
// guarantees required roles/business data before this reaches the editor.
// ---------------------------------------------------------------------------

function modernCorporate(
  company: CompanyData,
  primary: string,
  secondary: string,
  jitter: (r: number) => number
): AiDesignDocument {
  return {
    version: "1.0",
    page: { type: "cover", width: PAGE_WIDTH, height: PAGE_HEIGHT, backgroundColor: "#ffffff" },
    design: { style: "modern corporate", primaryColor: primary, secondaryColors: [secondary, "#ffffff"] },
    elements: [
      {
        id: id("bg"),
        type: "shape",
        role: "background",
        x: 0,
        y: 0,
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
        shape: "rect",
        fill: "#ffffff"
      },
      {
        id: id("accent"),
        type: "shape",
        role: "decorative",
        x: 0,
        y: 700 + jitter(20),
        width: PAGE_WIDTH,
        height: 356 - jitter(20),
        shape: "rect",
        fill: primary
      },
      {
        id: id("circle"),
        type: "shape",
        role: "decorative",
        x: PAGE_WIDTH - 260,
        y: 640 + jitter(30),
        width: 260,
        height: 260,
        shape: "ellipse",
        fill: secondary,
        opacity: 0.35
      },
      {
        id: id("logo"),
        type: "image",
        role: "companyLogo",
        x: 50,
        y: 46,
        width: 170,
        height: 84,
        fit: "contain"
      },
      {
        id: id("planyear"),
        type: "text",
        role: "planYear",
        x: PAGE_WIDTH - 236,
        y: 60,
        width: 188,
        height: 40,
        value: `${company.planYear} Plan Year`,
        fontSize: 18,
        fontWeight: 700,
        color: primary,
        align: "right"
      },
      {
        id: id("heading"),
        type: "text",
        role: "heading",
        x: 55,
        y: 760 + jitter(10),
        width: 620,
        height: 96,
        value: company.heading,
        fontSize: 40,
        fontWeight: 700,
        color: "#ffffff",
        align: "left"
      },
      {
        id: id("sub"),
        type: "text",
        role: "subtitle",
        x: 55,
        y: 862 + jitter(6),
        width: 620,
        height: 44,
        value: company.subtitle,
        fontSize: 16,
        fontWeight: 400,
        color: "#ffffff",
        align: "left"
      },
      {
        id: id("name"),
        type: "text",
        role: "companyName",
        x: 55,
        y: 960 + jitter(6),
        width: 620,
        height: 30,
        value: company.companyName,
        fontSize: 20,
        fontWeight: 600,
        color: "#ffffff",
        align: "left"
      }
    ]
  };
}

function minimal(
  company: CompanyData,
  primary: string,
  secondary: string,
  jitter: (r: number) => number
): AiDesignDocument {
  return {
    version: "1.0",
    page: { type: "cover", width: PAGE_WIDTH, height: PAGE_HEIGHT, backgroundColor: "#ffffff" },
    design: { style: "minimal", primaryColor: primary, secondaryColors: [secondary, "#ffffff"] },
    elements: [
      {
        id: id("bg"),
        type: "shape",
        role: "background",
        x: 0,
        y: 0,
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
        shape: "rect",
        fill: "#ffffff"
      },
      {
        id: id("bar"),
        type: "shape",
        role: "decorative",
        x: 0,
        y: 0,
        width: 14,
        height: PAGE_HEIGHT,
        shape: "rect",
        fill: primary
      },
      {
        id: id("logo"),
        type: "image",
        role: "companyLogo",
        x: 70,
        y: 70,
        width: 140,
        height: 70,
        fit: "contain"
      },
      {
        id: id("rule"),
        type: "line",
        role: "decorative",
        x: 70,
        y: 520 + jitter(20),
        width: 120,
        height: 4,
        color: primary,
        strokeWidth: 4
      },
      {
        id: id("heading"),
        type: "text",
        role: "heading",
        x: 70,
        y: 540 + jitter(10),
        width: 600,
        height: 90,
        value: company.heading,
        fontSize: 34,
        fontWeight: 600,
        color: "#1a1a1a",
        align: "left"
      },
      {
        id: id("sub"),
        type: "text",
        role: "subtitle",
        x: 70,
        y: 630 + jitter(8),
        width: 560,
        height: 40,
        value: company.subtitle,
        fontSize: 15,
        fontWeight: 400,
        color: "#555555",
        align: "left"
      },
      {
        id: id("name"),
        type: "text",
        role: "companyName",
        x: 70,
        y: 960,
        width: 500,
        height: 28,
        value: company.companyName,
        fontSize: 16,
        fontWeight: 500,
        color: "#333333",
        align: "left"
      },
      {
        id: id("planyear"),
        type: "text",
        role: "planYear",
        x: PAGE_WIDTH - 260,
        y: 960,
        width: 190,
        height: 28,
        value: `${company.planYear} Plan Year`,
        fontSize: 14,
        fontWeight: 600,
        color: primary,
        align: "right"
      }
    ]
  };
}

function professionalHealthcare(
  company: CompanyData,
  primary: string,
  secondary: string,
  jitter: (r: number) => number
): AiDesignDocument {
  return {
    version: "1.0",
    page: { type: "cover", width: PAGE_WIDTH, height: PAGE_HEIGHT, backgroundColor: "#ffffff" },
    design: { style: "professional healthcare", primaryColor: primary, secondaryColors: [secondary, "#ffffff"] },
    elements: [
      {
        id: id("bg"),
        type: "shape",
        role: "background",
        x: 0,
        y: 0,
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
        shape: "rect",
        fill: secondary
      },
      {
        id: id("topblock"),
        type: "shape",
        role: "decorative",
        x: 0,
        y: 0,
        width: PAGE_WIDTH,
        height: 420 + jitter(20),
        shape: "rect",
        fill: primary
      },
      {
        id: id("dot1"),
        type: "shape",
        role: "decorative",
        x: 620 + jitter(20),
        y: 60,
        width: 160,
        height: 160,
        shape: "ellipse",
        fill: "#ffffff",
        opacity: 0.15
      },
      {
        id: id("card"),
        type: "shape",
        role: "decorative",
        x: 48,
        y: 470,
        width: PAGE_WIDTH - 96,
        height: 500,
        shape: "rect",
        fill: "#ffffff",
        borderRadius: 18
      },
      {
        id: id("logo"),
        type: "image",
        role: "companyLogo",
        x: 50,
        y: 44,
        width: 160,
        height: 78,
        fit: "contain"
      },
      {
        id: id("planyear"),
        type: "text",
        role: "planYear",
        x: PAGE_WIDTH - 240,
        y: 60,
        width: 190,
        height: 40,
        value: `${company.planYear} Plan Year`,
        fontSize: 18,
        fontWeight: 700,
        color: "#ffffff",
        align: "right"
      },
      {
        id: id("heading"),
        type: "text",
        role: "heading",
        x: 88,
        y: 520 + jitter(10),
        width: PAGE_WIDTH - 176,
        height: 90,
        value: company.heading,
        fontSize: 34,
        fontWeight: 700,
        color: primary,
        align: "left"
      },
      {
        id: id("sub"),
        type: "text",
        role: "subtitle",
        x: 88,
        y: 610,
        width: PAGE_WIDTH - 176,
        height: 60,
        value: company.subtitle,
        fontSize: 15,
        fontWeight: 400,
        color: "#555555",
        align: "left"
      },
      {
        id: id("name"),
        type: "text",
        role: "companyName",
        x: 88,
        y: 880,
        width: PAGE_WIDTH - 176,
        height: 30,
        value: company.companyName,
        fontSize: 18,
        fontWeight: 600,
        color: "#333333",
        align: "left"
      }
    ]
  };
}

function geometric(
  company: CompanyData,
  primary: string,
  secondary: string,
  jitter: (r: number) => number
): AiDesignDocument {
  return {
    version: "1.0",
    page: { type: "cover", width: PAGE_WIDTH, height: PAGE_HEIGHT, backgroundColor: "#ffffff" },
    design: { style: "geometric", primaryColor: primary, secondaryColors: [secondary, "#ffffff"] },
    elements: [
      {
        id: id("bg"),
        type: "shape",
        role: "background",
        x: 0,
        y: 0,
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
        shape: "rect",
        fill: "#ffffff"
      },
      {
        id: id("tri1"),
        type: "shape",
        role: "decorative",
        x: -120 + jitter(20),
        y: -120,
        width: 420,
        height: 420,
        shape: "triangle",
        fill: primary,
        rotation: 20
      },
      {
        id: id("tri2"),
        type: "shape",
        role: "decorative",
        x: PAGE_WIDTH - 260,
        y: 780 + jitter(20),
        width: 340,
        height: 340,
        shape: "triangle",
        fill: secondary,
        rotation: -15
      },
      {
        id: id("block"),
        type: "shape",
        role: "decorative",
        x: 0,
        y: 900,
        width: PAGE_WIDTH,
        height: 156,
        shape: "rect",
        fill: primary
      },
      {
        id: id("logobg"),
        type: "shape",
        role: "decorative",
        x: 48,
        y: 40,
        width: 96,
        height: 96,
        shape: "ellipse",
        fill: "#ffffff",
        stroke: primary,
        strokeWidth: 2
      },
      {
        id: id("logo"),
        type: "image",
        role: "companyLogo",
        x: 60,
        y: 58,
        width: 72,
        height: 60,
        fit: "contain"
      },
      {
        id: id("planyear"),
        type: "text",
        role: "planYear",
        x: PAGE_WIDTH - 236,
        y: 70,
        width: 190,
        height: 40,
        value: `${company.planYear} Plan Year`,
        fontSize: 18,
        fontWeight: 700,
        color: primary,
        align: "right"
      },
      {
        id: id("heading"),
        type: "text",
        role: "heading",
        x: 55,
        y: 560 + jitter(20),
        width: 640,
        height: 200,
        value: company.heading,
        fontSize: 46,
        fontWeight: 800,
        color: "#161616",
        align: "left"
      },
      {
        id: id("sub"),
        type: "text",
        role: "subtitle",
        x: 55,
        y: 780,
        width: 600,
        height: 40,
        value: company.subtitle,
        fontSize: 15,
        color: "#444444",
        align: "left"
      },
      {
        id: id("name"),
        type: "text",
        role: "companyName",
        x: 55,
        y: 950,
        width: 600,
        height: 34,
        value: company.companyName,
        fontSize: 20,
        fontWeight: 700,
        color: "#ffffff",
        align: "left"
      }
    ]
  };
}

function photoFocused(
  company: CompanyData,
  primary: string,
  secondary: string,
  jitter: (r: number) => number,
  stockImage?: StockImage | null
): AiDesignDocument {
  const photoHeight = 680 + jitter(20);
  const elements: AiDesignDocument["elements"] = [
    {
      id: id("bg"),
      type: "shape",
      role: "background",
      x: 0,
      y: 0,
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
      shape: "rect",
      fill: "#ffffff"
    }
  ];

  if (stockImage) {
    // Only the catalog id is embedded — normalize.ts resolves it to a real
    // `src` the exact same way it would for a Qwen-selected image.
    elements.push({
      id: id("hero-image"),
      type: "image",
      role: "backgroundImage",
      x: 0,
      y: 0,
      width: PAGE_WIDTH,
      height: photoHeight,
      stockImageId: stockImage.id,
      fit: "cover"
    });
  } else {
    // No stock image matched the prompt — a two-tone gradient stand-in
    // keeps the layout intentional-looking without any photography.
    elements.push(
      {
        id: id("photog1"),
        type: "shape",
        role: "decorative",
        x: 0,
        y: 0,
        width: PAGE_WIDTH,
        height: photoHeight,
        shape: "rect",
        fill: secondary
      },
      {
        id: id("photog2"),
        type: "shape",
        role: "decorative",
        x: 0,
        y: photoHeight / 2,
        width: PAGE_WIDTH,
        height: photoHeight / 2,
        shape: "rect",
        fill: primary,
        opacity: 0.55
      }
    );
  }

  elements.push(
    {
      id: id("overlay"),
      type: "shape",
      role: "overlay",
      x: 0,
      y: photoHeight - 40,
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT - photoHeight + 40,
      shape: "rect",
      fill: primary
    },
    {
      id: id("logo"),
      type: "image",
      role: "companyLogo",
      x: 50,
      y: 40,
      width: 150,
      height: 76,
      fit: "contain"
    },
    {
      id: id("planyear"),
      type: "text",
      role: "planYear",
      x: PAGE_WIDTH - 236,
      y: 56,
      width: 190,
      height: 40,
      value: `${company.planYear} Plan Year`,
      fontSize: 18,
      fontWeight: 700,
      color: "#ffffff",
      align: "right"
    },
    {
      id: id("heading"),
      type: "text",
      role: "heading",
      x: 55,
      y: photoHeight,
      width: 620,
      height: 90,
      value: company.heading,
      fontSize: 36,
      fontWeight: 700,
      color: "#ffffff",
      align: "left"
    },
    {
      id: id("name"),
      type: "text",
      role: "companyName",
      x: 55,
      y: photoHeight + 96,
      width: 620,
      height: 30,
      value: company.companyName,
      fontSize: 18,
      fontWeight: 600,
      color: "#ffffff",
      align: "left"
    }
  );

  return {
    version: "1.0",
    page: { type: "cover", width: PAGE_WIDTH, height: PAGE_HEIGHT, backgroundColor: "#ffffff" },
    design: { style: "photo focused", primaryColor: primary, secondaryColors: [secondary, "#ffffff"] },
    elements
  };
}

function cleanBusiness(
  company: CompanyData,
  primary: string,
  secondary: string,
  jitter: (r: number) => number
): AiDesignDocument {
  return {
    version: "1.0",
    page: { type: "cover", width: PAGE_WIDTH, height: PAGE_HEIGHT, backgroundColor: "#ffffff" },
    design: { style: "clean business", primaryColor: primary, secondaryColors: [secondary, "#ffffff"] },
    elements: [
      {
        id: id("bg"),
        type: "shape",
        role: "background",
        x: 0,
        y: 0,
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
        shape: "rect",
        fill: "#ffffff"
      },
      {
        id: id("top"),
        type: "shape",
        role: "decorative",
        x: 0,
        y: 0,
        width: PAGE_WIDTH,
        height: 260 + jitter(10),
        shape: "rect",
        fill: primary
      },
      {
        id: id("logo"),
        type: "image",
        role: "companyLogo",
        x: 50,
        y: 80,
        width: 160,
        height: 80,
        fit: "contain"
      },
      {
        id: id("planyear"),
        type: "text",
        role: "planYear",
        x: PAGE_WIDTH - 236,
        y: 100,
        width: 190,
        height: 40,
        value: `${company.planYear} Plan Year`,
        fontSize: 18,
        fontWeight: 700,
        color: "#ffffff",
        align: "right"
      },
      {
        id: id("rule"),
        type: "line",
        role: "decorative",
        x: 55,
        y: 330,
        width: 100,
        height: 4,
        color: primary,
        strokeWidth: 4
      },
      {
        id: id("heading"),
        type: "text",
        role: "heading",
        x: 55,
        y: 360 + jitter(10),
        width: 640,
        height: 90,
        value: company.heading,
        fontSize: 36,
        fontWeight: 700,
        color: "#161616",
        align: "left"
      },
      {
        id: id("sub"),
        type: "text",
        role: "subtitle",
        x: 55,
        y: 450,
        width: 620,
        height: 44,
        value: company.subtitle,
        fontSize: 15,
        color: "#444444",
        align: "left"
      },
      {
        id: id("name"),
        type: "text",
        role: "companyName",
        x: 55,
        y: 980,
        width: 500,
        height: 30,
        value: company.companyName,
        fontSize: 18,
        fontWeight: 600,
        color: "#333333",
        align: "left"
      }
    ]
  };
}
