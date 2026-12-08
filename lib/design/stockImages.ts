/**
 * Local stock-image catalog for cover backgrounds/hero photos.
 *
 * This is the ONLY source of truth for which background images exist. The
 * layout AI (Qwen or the mock provider) never receives or invents a file
 * path/URL — it can only choose an `id` from getStockImageMetadata()'s
 * output, and lib/validation/normalize.ts resolves that id back to a real
 * `src` via resolveStockImage(). An id that isn't in this catalog can never
 * reach the rendered page (see normalize.ts).
 *
 * ASSETS: the photos are real stock photography downloaded from Pexels
 * (https://www.pexels.com/license/ — free for commercial use, no
 * attribution required, may be modified). `sourceUrl` records each original
 * so it can be re-checked or swapped. They are stored at 1600px wide under
 * public/cover-images/<category>/. `abstract-01` is the one generated SVG
 * texture (not a photograph). See README.md "Stock image library" for how
 * to add more.
 *
 * Tags are intentionally broad/synonym-heavy (not just a single category
 * word) — this is the vocabulary the layout AI actually searches against
 * when a prompt asks for "employees," "doctors and nurses," "seniors," etc.
 * A thin tag list is the main reason a reasonable-sounding request can fail
 * to match anything in the catalog even though a suitable image exists.
 * Tags starting with "space-" say where the photo has a quiet area (sky,
 * plain wall) that a title can sit on.
 */

export interface StockImage {
  id: string;
  src: string;
  title: string;
  category: string;
  tags: string[];
  orientation?: "portrait" | "landscape" | "square";
  focalPoint?: { x: number; y: number };
  /** Original page of the photo (Pexels). Never sent to the layout AI. */
  sourceUrl?: string;
}

const FAMILY_TAGS = ["family", "families", "parents", "parent", "children", "kids", "child", "dependents", "home", "warm", "happy", "caring", "people", "outdoors"];
const BUSINESS_TAGS = ["employees", "employee", "professional", "corporate", "team", "teams", "business", "office", "office workers", "workplace", "colleagues", "coworkers", "staff", "modern", "people", "diverse"];
const HEALTHCARE_TAGS = ["healthcare", "health", "healthcare professionals", "medical", "medical staff", "care", "clinical", "clinic", "hospital", "wellness", "professional", "people"];
const PEOPLE_TAGS = ["people", "portrait", "portraits", "individual", "employee", "professional", "faces", "smiling", "friendly", "diverse", "diversity"];
const LIFESTYLE_TAGS = ["lifestyle", "active", "activity", "wellness", "well-being", "health", "fitness", "balance", "outdoors", "energy", "vibrant"];
const SENIOR_TAGS = ["seniors", "senior", "elderly", "older adults", "retirees", "retirement", "couple", "people", "warm", "happy", "smiling"];

/** Look/feel words that also appear in ordinary style instructions ("warm,"
 * "modern," "white space") — see pickStockImageForPrompt. */
const MOOD_TAGS = new Set([
  "warm", "happy", "bright", "calm", "white", "elegant", "modern", "dark", "blue", "pink", "green",
  "vibrant", "energy", "friendly", "smiling", "joy", "love", "sky", "professional", "corporate",
  "confident", "golden hour", "sunset", "spring", "studio", "balance", "diverse", "diversity"
]);

const pexels = (id: number) => `https://www.pexels.com/photo/${id}/`;

export const STOCK_IMAGES: StockImage[] = [
  // ── family ──
  {
    id: "family-01",
    src: "/cover-images/family/family-01.jpg",
    title: "Family at sunset, child on shoulders",
    category: "family",
    tags: [...FAMILY_TAGS, "golden hour", "sunset", "bright", "space-top"],
    orientation: "portrait",
    focalPoint: { x: 0.6, y: 0.65 },
    sourceUrl: pexels(30660774)
  },
  {
    id: "family-02",
    src: "/cover-images/family/family-02.jpg",
    title: "Parents and daughter, close embrace",
    category: "family",
    tags: [...FAMILY_TAGS, "golden hour", "love", "bright", "space-top"],
    orientation: "portrait",
    focalPoint: { x: 0.55, y: 0.6 },
    sourceUrl: pexels(30660789)
  },
  {
    id: "family-03",
    src: "/cover-images/family/family-03.jpg",
    title: "Laughing family picnic in the park",
    category: "family",
    tags: [...FAMILY_TAGS, "picnic", "park", "diverse", "joy", "green"],
    orientation: "portrait",
    focalPoint: { x: 0.5, y: 0.6 },
    sourceUrl: pexels(8943588)
  },
  {
    id: "family-04",
    src: "/cover-images/family/family-04.jpg",
    title: "Family with young children in a blossoming orchard",
    category: "family",
    tags: [...FAMILY_TAGS, "spring", "park", "blossom", "young children"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.5 },
    sourceUrl: pexels(4543674)
  },
  {
    id: "family-05",
    src: "/cover-images/family/family-05.jpg",
    title: "Parents lifting toddler into the sky",
    category: "family",
    tags: [...FAMILY_TAGS, "sky", "joy", "baby", "toddler", "space-top", "space-right"],
    orientation: "portrait",
    focalPoint: { x: 0.45, y: 0.45 },
    sourceUrl: pexels(7790344)
  },
  // ── business / employees ──
  {
    id: "business-01",
    src: "/cover-images/business/business-01.jpg",
    title: "Diverse colleagues laughing in the office",
    category: "business",
    tags: [...BUSINESS_TAGS, "collaboration", "meeting", "happy", "group"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.35 },
    sourceUrl: pexels(7793667)
  },
  {
    id: "business-02",
    src: "/cover-images/business/business-02.jpg",
    title: "Three colleagues walking through a modern office",
    category: "business",
    tags: [...BUSINESS_TAGS, "women", "walking", "confident", "group"],
    orientation: "landscape",
    focalPoint: { x: 0.45, y: 0.35 },
    sourceUrl: pexels(6457579)
  },
  {
    id: "business-03",
    src: "/cover-images/business/business-03.jpg",
    title: "Team reviewing work together at a desk",
    category: "business",
    tags: [...BUSINESS_TAGS, "collaboration", "meeting", "bright", "technology", "space-top"],
    orientation: "portrait",
    focalPoint: { x: 0.6, y: 0.45 },
    sourceUrl: pexels(4623080)
  },
  {
    id: "business-04",
    src: "/cover-images/business/business-04.jpg",
    title: "Diverse business team group portrait",
    category: "business",
    tags: [...BUSINESS_TAGS, "group", "portrait", "team photo", "space-top"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.5 },
    sourceUrl: pexels(30004357)
  },
  {
    id: "business-05",
    src: "/cover-images/business/business-05.jpg",
    title: "Experienced leadership team portrait",
    category: "business",
    tags: [...BUSINESS_TAGS, "executives", "leadership", "enterprise", "experienced", "group", "portrait"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.4 },
    sourceUrl: pexels(7433918)
  },
  // ── healthcare ──
  {
    id: "healthcare-01",
    src: "/cover-images/healthcare/healthcare-01.jpg",
    title: "Doctor talking with a patient",
    category: "healthcare",
    tags: [...HEALTHCARE_TAGS, "doctor", "doctors", "physician", "physicians", "patient", "consultation", "bright"],
    orientation: "landscape",
    focalPoint: { x: 0.45, y: 0.4 },
    sourceUrl: pexels(7579831)
  },
  {
    id: "healthcare-02",
    src: "/cover-images/healthcare/healthcare-02.jpg",
    title: "Doctor and patient on a soft pink background",
    category: "healthcare",
    tags: [...HEALTHCARE_TAGS, "doctor", "doctors", "patient", "consultation", "pink", "womens health", "space-top", "space-right"],
    orientation: "landscape",
    focalPoint: { x: 0.45, y: 0.45 },
    sourceUrl: pexels(7659873)
  },
  {
    id: "healthcare-03",
    src: "/cover-images/healthcare/healthcare-03.jpg",
    title: "Nurse consulting with a patient in a bright clinic",
    category: "healthcare",
    tags: [...HEALTHCARE_TAGS, "nurse", "nurses", "caregiver", "patient", "consultation", "calm", "space-top"],
    orientation: "portrait",
    focalPoint: { x: 0.5, y: 0.7 },
    sourceUrl: pexels(4266939)
  },
  {
    id: "healthcare-04",
    src: "/cover-images/healthcare/healthcare-04.jpg",
    title: "Smiling nurse in blue scrubs",
    category: "healthcare",
    tags: [...HEALTHCARE_TAGS, "nurse", "nurses", "scrubs", "smiling", "friendly", "blue"],
    orientation: "landscape",
    focalPoint: { x: 0.6, y: 0.35 },
    sourceUrl: pexels(8460373)
  },
  {
    id: "healthcare-05",
    src: "/cover-images/healthcare/healthcare-05.jpg",
    title: "Hospital team of doctors and nurses",
    category: "healthcare",
    tags: [...HEALTHCARE_TAGS, "doctors", "nurses", "physicians", "team", "group", "diverse", "scrubs", "blue"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.35 },
    sourceUrl: pexels(6129507)
  },
  // ── people / portraits ──
  {
    id: "people-01",
    src: "/cover-images/people/people-01.jpg",
    title: "Confident professional woman, studio portrait",
    category: "people",
    tags: [...PEOPLE_TAGS, "woman", "studio", "dark", "elegant"],
    orientation: "portrait",
    focalPoint: { x: 0.5, y: 0.3 },
    sourceUrl: pexels(34381970)
  },
  {
    id: "people-02",
    src: "/cover-images/people/people-02.jpg",
    title: "Smiling professional at the office",
    category: "people",
    tags: [...PEOPLE_TAGS, "woman", "office", "workplace", "space-top"],
    orientation: "portrait",
    focalPoint: { x: 0.5, y: 0.4 },
    sourceUrl: pexels(1181686)
  },
  {
    id: "people-03",
    src: "/cover-images/people/people-03.jpg",
    title: "Happy employee at a bright desk",
    category: "people",
    tags: [...PEOPLE_TAGS, "woman", "office", "workplace", "bright", "white", "space-top"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.45 },
    sourceUrl: pexels(20209020)
  },
  {
    id: "people-04",
    src: "/cover-images/people/people-04.jpg",
    title: "Professional at a desk with laptop",
    category: "people",
    tags: [...PEOPLE_TAGS, "woman", "office", "workplace", "calm", "home office"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.5 },
    sourceUrl: pexels(3747444)
  },
  // ── lifestyle / wellness ──
  {
    id: "lifestyle-01",
    src: "/cover-images/lifestyle/lifestyle-01.jpg",
    title: "Group jogging on a forest path",
    category: "lifestyle",
    tags: [...LIFESTYLE_TAGS, "running", "jogging", "exercise", "group", "people"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.4 },
    sourceUrl: pexels(4148937)
  },
  {
    id: "lifestyle-02",
    src: "/cover-images/lifestyle/lifestyle-02.jpg",
    title: "Runner on a sunny park path",
    category: "lifestyle",
    tags: [...LIFESTYLE_TAGS, "running", "jogging", "exercise", "park", "green"],
    orientation: "landscape",
    focalPoint: { x: 0.6, y: 0.45 },
    sourceUrl: pexels(3601094)
  },
  {
    id: "lifestyle-03",
    src: "/cover-images/lifestyle/lifestyle-03.jpg",
    title: "Family walking hand in hand through a park",
    category: "lifestyle",
    tags: [...LIFESTYLE_TAGS, "walking", "park", "family", "multigenerational", "grandparents", "sky", "blue", "space-top"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.75 },
    sourceUrl: pexels(3042436)
  },
  // ── seniors / retirement ──
  {
    id: "seniors-01",
    src: "/cover-images/seniors/seniors-01.jpg",
    title: "Smiling older couple by the sea",
    category: "seniors",
    tags: [...SENIOR_TAGS, "beach", "outdoors", "sky", "space-top"],
    orientation: "landscape",
    focalPoint: { x: 0.55, y: 0.4 },
    sourceUrl: pexels(8631628)
  },
  {
    id: "seniors-02",
    src: "/cover-images/seniors/seniors-02.jpg",
    title: "Older couple relaxing at home",
    category: "seniors",
    tags: [...SENIOR_TAGS, "home", "calm", "bright", "space-top"],
    orientation: "portrait",
    focalPoint: { x: 0.45, y: 0.6 },
    sourceUrl: pexels(7477750)
  },
  {
    id: "seniors-03",
    src: "/cover-images/seniors/seniors-03.jpg",
    title: "Joyful elderly couple outdoors",
    category: "seniors",
    tags: [...SENIOR_TAGS, "outdoors", "mountains", "grandparents"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.4 },
    sourceUrl: pexels(21906852)
  },
  // ── abstract (generated texture, not a photograph) ──
  {
    id: "abstract-01",
    src: "/cover-images/abstract/abstract-01.svg",
    title: "Modern geometric abstract (generated)",
    category: "abstract",
    // No "minimal"/"no photo"/"corporate" tags: those made a minimal or
    // explicitly photo-free prompt match this image, putting an image layer
    // into designs that are meant to be typography-only.
    tags: ["abstract", "geometric", "gradient", "shapes", "texture"],
    orientation: "landscape",
    focalPoint: { x: 0.5, y: 0.5 }
  }
];

export function getAllStockImages(): StockImage[] {
  return STOCK_IMAGES;
}

export function getStockImageCategories(): string[] {
  return Array.from(new Set(STOCK_IMAGES.map((img) => img.category)));
}

export function getStockImagesByCategory(category: string): StockImage[] {
  if (category === "all") return STOCK_IMAGES;
  return STOCK_IMAGES.filter((img) => img.category === category);
}

/** The ONLY valid way to turn an id into a real asset. Returns undefined for
 * any id not in the catalog — callers must treat that as "no image", never
 * as a broken/guessed path. */
export function resolveStockImage(id: string): StockImage | undefined {
  return STOCK_IMAGES.find((img) => img.id === id);
}

export function isValidStockImageId(id: string): boolean {
  return STOCK_IMAGES.some((img) => img.id === id);
}

/** Compact metadata sent to the layout AI — id/category/tags only. Never the
 * `src` path, so the model has no way to reference or construct a URL. */
export interface StockImageMetadata {
  id: string;
  category: string;
  tags: string[];
}

export function getStockImageMetadata(): StockImageMetadata[] {
  return STOCK_IMAGES.map(({ id, category, tags }) => ({ id, category, tags }));
}

/** True when the prompt explicitly opts OUT of photography ("no photo",
 * "without photography", "photo-free"). Checked before any tag-matching
 * fallback so a phrase like "no photography, keep it corporate" can't get
 * a photo injected just because "corporate" happens to also be a tag. */
export function promptExplicitlyRequestsNoPhoto(prompt: string): boolean {
  return /\bno[\s-]?photo|without[\s-]?photo|photo[\s-]?free/i.test(prompt);
}

/**
 * Deterministic, dependency-free "smart selection" (no embeddings, just
 * tag/category substring matching against the free-text prompt). Two call
 * sites:
 *  - MockLayoutProvider, which has no real model to make this judgment call
 *    at all — this IS its selection logic.
 *  - normalize.ts, as a safety net for the Qwen path: if the model's own
 *    response ends up with no photo despite the prompt clearly asking for
 *    one, this is what backs the "strongly prefer a matching photo" rule
 *    from the client-feedback pass. Qwen remains the primary selector when
 *    it does choose an image — this only fires when it chose none at all.
 * Returns null when nothing scores above zero, or when the prompt
 * explicitly opts out of photography — callers should treat that as
 * "design photo-free," not as an error.
 */
export function pickStockImageForPrompt(prompt: string): StockImage | null {
  if (promptExplicitlyRequestsNoPhoto(prompt)) return null;

  const p = prompt.toLowerCase();
  let best: StockImage | null = null;
  let bestScore = 0;

  for (const img of STOCK_IMAGES) {
    // Subject matches (category, people/setting tags) decide WHETHER a photo
    // is wanted; mood/style tags only break ties between subject matches.
    // Otherwise "minimal and elegant… lots of white space" injects a photo
    // just because "elegant"/"white" describe one of the photos.
    let subject = 0;
    let mood = 0;
    if (p.includes(img.category)) subject += 2;
    for (const tag of img.tags) {
      if (!p.includes(tag)) continue;
      if (MOOD_TAGS.has(tag) || tag.startsWith("space-")) mood += 0.5;
      else subject += 1;
    }
    const score = subject > 0 ? subject + mood : 0;
    if (score > bestScore) {
      bestScore = score;
      best = img;
    }
  }

  return bestScore > 0 ? best : null;
}

/** Word search over the catalog for the photo picker, best matches first.
 * Exact tag or category hits count double; mood tags ("warm", "modern")
 * don't count, so a search only returns photos actually about the subject. */
export function searchStockImages(query: string): StockImage[] {
  const words = query.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length > 2);
  const scored = STOCK_IMAGES.map((img) => {
    const title = img.title.toLowerCase();
    let score = 0;
    for (const word of words) {
      if (MOOD_TAGS.has(word)) continue;
      if (img.category === word || img.tags.includes(word)) score += 2;
      else if (title.includes(word)) score += 1;
    }
    return { img, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.img);
}
