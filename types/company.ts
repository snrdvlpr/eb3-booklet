/**
 * Application-owned business data. This is the data EB3 already stores per
 * client (company/branding config). It never comes from the AI — the AI only
 * ever sees it as read-only context and decides layout/style around it.
 */
export interface CompanyData {
  companyName: string;
  logoUrl: string; // data URL (uploaded) or path to a sample logo
  /** width/height of the logo image, captured client-side at upload time
   * (CompanyForm.tsx) via a natural-size Image() load. Lets normalize.ts
   * size the logo box from its real proportions instead of independently
   * clamping width/height, which could otherwise letterbox awkwardly far
   * from the logo's actual shape. Undefined for designs saved before this
   * field existed, or if the browser couldn't read the image's dimensions
   * — normalize.ts falls back to its previous clamp-only behavior then. */
  logoAspectRatio?: number;
  /** Optional white/light version of the logo, used instead of a plate when
   * the logo sits on a dark photo or dark color. Cleared when a new main
   * logo is uploaded, so the two can't go out of step. */
  logoLightUrl?: string;
  /** Id from lib/design/industries.ts. Guessed from the company name unless
   * the user picked one; decides which photos are suggested. */
  industry?: string;
  planYear: string;
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
  heading: string;
  subtitle: string;
}

export const DEFAULT_COMPANY_DATA: CompanyData = {
  companyName: "Acme Enterprises",
  industry: "general",
  logoUrl: "/samples/logos/acme.svg",
  logoLightUrl: "/samples/logos/acme-white.svg",
  logoAspectRatio: 3.94,
  planYear: "2027",
  primaryColor: "#0A73E8",
  secondaryColor: "#DCEEFF",
  fontFamily: "Inter",
  heading: "Employee Benefits Package",
  subtitle: "A comprehensive guide to your 2027 benefits"
};

/**
 * One-click test brands for demos and QA — all fictional (logos are local
 * SVGs in public/samples/logos, each <title> says "fictional sample logo").
 * Each has a white version for dark backgrounds. Chosen to stress the
 * layout rules: two very wide wordmarks, a light
 * brand color, a two-line name, and a long company name. Only brand identity is switched; the
 * user's heading/subtitle/plan year are left as typed.
 */
export interface SampleCompany {
  label: string;
  company: Pick<CompanyData, "companyName" | "industry" | "logoUrl" | "logoLightUrl" | "logoAspectRatio" | "primaryColor" | "secondaryColor" | "fontFamily">;
}

export const SAMPLE_COMPANIES: SampleCompany[] = [
  {
    label: "Acme",
    company: { companyName: "Acme Enterprises", industry: "general", logoUrl: "/samples/logos/acme.svg", logoLightUrl: "/samples/logos/acme-white.svg", logoAspectRatio: 3.94, primaryColor: "#0A73E8", secondaryColor: "#DCEEFF", fontFamily: "Inter" }
  },
  {
    label: "Northwind",
    company: { companyName: "Northwind Regional Health Partners", industry: "healthcare", logoUrl: "/samples/logos/northwind.svg", logoLightUrl: "/samples/logos/northwind-white.svg", logoAspectRatio: 6.07, primaryColor: "#1E7F4F", secondaryColor: "#E6F4EC", fontFamily: "Inter" }
  },
  {
    label: "Bluepeak",
    company: { companyName: "Bluepeak Logistics & Transportation Services, Inc.", industry: "transportation", logoUrl: "/samples/logos/bluepeak.svg", logoLightUrl: "/samples/logos/bluepeak-white.svg", logoAspectRatio: 6.57, primaryColor: "#9B1C1C", secondaryColor: "#FBEAEA", fontFamily: "Arial" }
  },
  {
    label: "Lumen",
    company: { companyName: "Lumen", industry: "general", logoUrl: "/samples/logos/lumen.svg", logoLightUrl: "/samples/logos/lumen-white.svg", logoAspectRatio: 4.5, primaryColor: "#F2C94C", secondaryColor: "#FFF8E1", fontFamily: "Georgia" }
  },
  {
    label: "Orchid",
    company: { companyName: "Orchid Senior Living", industry: "senior-care", logoUrl: "/samples/logos/orchid.svg", logoLightUrl: "/samples/logos/orchid-white.svg", logoAspectRatio: 4.47, primaryColor: "#6B3FA0", secondaryColor: "#F1EAF8", fontFamily: "Poppins" }
  },
  {
    label: "Harbor & Pine",
    company: { companyName: "Harbor & Pine Credit Union", industry: "finance", logoUrl: "/samples/logos/harbor.svg", logoLightUrl: "/samples/logos/harbor-white.svg", logoAspectRatio: 3.21, primaryColor: "#13294B", secondaryColor: "#E8EEF6", fontFamily: "Helvetica" }
  }
];

export interface SamplePrompt {
  label: string;
  prompt: string;
}

/**
 * Curated demo prompts shown as quick-pick buttons in the AI Design
 * Instructions panel (CompanyForm.tsx renders one labeled button per entry,
 * purely from array order/length — nothing else in the app assumes a fixed
 * count or the old generic "Sample prompt N" labels, so this list can be
 * edited freely).
 *
 * Two prompts that previously lived here ("clean modern corporate... use
 * geometric shapes..." and "Bold geometric design with angular shapes...")
 * were removed after testing showed they consistently produced weaker,
 * less professional results as *sample prompts* — this does not restrict
 * geometric designs in the AI generation system itself (see
 * lib/design/styles.ts "geometric" style and the "Modern Brand"
 * composition pattern in lib/ai/qwenLayoutProvider.ts, both untouched),
 * only which examples are surfaced to a first-time user.
 */
export const SAMPLE_PROMPTS: SamplePrompt[] = [
  {
    label: "Minimal & Elegant",
    prompt:
      "Minimal and elegant typographic cover with no photo: a large, confident left-aligned title in the brand color in the middle of the page, balanced white space, a thin accent line, and a slim brand-color band along the bottom holding the company name and plan year."
  },
  {
    label: "Healthcare",
    prompt: "Professional healthcare feel with a soft gradient background, rounded shapes, and a friendly but corporate tone."
  },
  {
    label: "Photo Focused",
    prompt: "Photo-focused cover with a full-bleed background image area and a translucent color overlay so the text stays readable."
  }
];

export const DESIGN_STYLES = [
  "Modern Corporate",
  "Minimal",
  "Professional Healthcare",
  "Geometric",
  "Photo Focused",
  "Clean Business"
] as const;
export type DesignStyleName = (typeof DESIGN_STYLES)[number];

export const FONT_CHOICES = [
  "Inter",
  "Arial",
  "Georgia",
  "Helvetica",
  "Times New Roman",
  "Poppins"
] as const;
