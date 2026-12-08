import { getIndustry } from "@/lib/design/industries";
import { hashStringToSeed } from "@/lib/design/rng";
import { LayoutGenerationProvider, LayoutGenerationRequest } from "@/lib/ai/layoutProvider";
import { AiDesignDocument, aiDesignDocumentSchema } from "@/lib/validation/schema";
import { PAGE_HEIGHT, PAGE_WIDTH } from "@/lib/validation/schema";
import { REQUIRED_ROLES } from "@/lib/validation/schema";
import { getStockImageMetadata } from "@/lib/design/stockImages";
import { STYLE_LABELS, StyleKey } from "@/lib/design/styles";

const SYSTEM_PROMPT = `You are a senior print/brand designer specializing in employee benefits
booklet covers for a design studio that produces polished, professional work — not an
open-ended creative sandbox. Consistency and restraint matter more than novelty.

Your job is to create a structured layout specification for a US Letter portrait employee
benefits cover page. You control visual presentation: positioning, hierarchy, typography,
colors, shapes, and composition. You do NOT control authoritative business content — the
application always owns and injects the real company name, logo, plan year, and heading text,
regardless of what you put in those fields. You never return HTML. You never return a
flattened/rasterized image. You ONLY return a single JSON object matching the schema below.

PAGE:
- US Letter portrait, exactly ${PAGE_WIDTH}x${PAGE_HEIGHT} px (8.5x11in at 96 DPI).
- Origin top-left, x increases right, y increases down. Use this exact coordinate system —
  every element's x/y/width/height must be a number in this space.

COMPOSITION FAMILIES — pick exactly ONE as your blueprint. Each is modeled on real, professionally
designed benefits booklet covers. Coordinates below are starting points on the 816x1056 page —
adjust sizes/positions to fit the content, but keep the overall structure. Use role "decorative"
for solid content panels/cards/color blocks (they may sit behind text — that is their purpose).

PHOTO FAMILIES (use when a matching stock photo is available and appropriate):

1. TITLE CARD OVER PHOTO — photo (backgroundImage) x0 y0 w816 h~800, with a brand-color overlay
   (role "overlay", same box, opacity 0.45-0.6) for a strong duotone look; the page background
   below the photo stays white. A solid dark or deep-brand card (role "decorative", opacity 1)
   about x110 y420 w440 h400 overlaps the bottom of the photo and the white band. Inside the card:
   heading in white, 64-84px, two lines, left-aligned with ~40px card padding; planYear as a pill
   badge beneath it (a brand-color rect ~w220 h52 role "decorative" with the planYear text white,
   centered on it). Logo top-left on the photo. companyName small in the white band or on the card.

2. PHOTO WITH TITLE BANNER — white page; photo inset with margin: x48 y48 w720 h~800 (no overlay,
   natural color). A white panel (role "decorative", fill #FFFFFF, opacity ~0.88) across the top of
   the photo about x128 y48 w560 h230 holds the title, centered: planYear as a large brand-color
   numeral-style line (28-40px, bold) above the heading in UPPERCASE (56-72px, letter-spaced feel,
   dark). Footer below the photo (y~870-1008): logo bottom-right, subtitle/companyName small left.

3. TEXT TOP / PHOTO BOTTOM — white page. Top ~45%: logo top-left (y48), heading left-aligned at
   x48 y~150, 60-80px dark or brand color, two lines; a short brand accent bar (role "decorative",
   ~w72 h6) under it; subtitle below. Bottom ~55%: photo x0 y~500 w816 h556 with a brand overlay
   (opacity 0.3-0.5). companyName and planYear in white near the bottom of the photo.

4. FULL-BLEED PHOTO, QUIET-AREA TITLE — photo x0 y0 w816 h1056 (natural color). Behind the title
   area put a soft light panel (role "overlay", fill #FFFFFF, opacity 0.35-0.45) across the top
   ~40% so dark title text stays readable. planYear as a small uppercase eyebrow line (18-22px,
   letter-spaced, e.g. "2027 OPEN ENROLLMENT"-style) above a two-line heading (60-80px, dark navy
   or brand, left-aligned at x48). Logo top-right on a white plate (role "decorative" white rect
   behind it).

5. COLOR BLOCK + OFFSET PHOTO — white page. Logo top-left small (y48). A solid brand-color block
   (role "decorative", opacity 1) x0 y~130 w~620 h~340 holds the heading in white (72-92px, two
   lines, x48), subtitle and planYear beneath it, also white. Photo offset to the bottom-right:
   x~176 y~500 w640 h556, natural color, no overlay. Lots of intentional white space bottom-left.

6. SPLIT PANEL — a solid panel (role "decorative") x0 y0 w~470 h1056 in a light neutral or the brand
   color; photo x470 y0 w346 h1056. In the panel: logo top (y48), heading big and left-aligned
   (60-80px, three lines is fine), subtitle, planYear near the bottom of the panel.

7. BRAND FIELD + FRAMED PHOTO — page backgroundColor = the brand color (dark enough for white
   text). Logo top-left white, planYear top-right white. Heading huge and UPPERCASE, white, 64-84px,
   three lines at x48 y~140. Subtitle white below. A large accent shape (role "decorative", ellipse
   or rounded rect, warm accent or secondary color) about x330 y560 w440 h440 sits BEHIND a framed
   photo x290 y600 w470 h360 (borderRadius ~16, natural color).

NO-PHOTO FAMILIES (use only when no photo is requested/available, or photography is excluded):

8. MINIMAL TYPOGRAPHIC — white or very light background. Whitespace must be BALANCED over the
   whole page, never "everything in the top third and an empty bottom half". Concretely:
   logo top-left (x48 y48). A thin brand accent bar (w72 h6) at x48 y~300. Heading 72-88px,
   2-3 lines, brand color or near-black, LEFT-aligned at x48 y~330 so it lines up with the accent
   bar (the title block sits around the vertical middle; "middle" means vertical position, not
   centered text). Subtitle (18-20px) right under the heading. A FOOTER BAND anchors the bottom: a
   full-width brand-color rect (role "decorative") x0 y936 w816 h120, with companyName (white,
   20-24px) at x48 y~976 and planYear (white, 20-24px, right-aligned) at x568 y~976 w200.
   Optionally ONE quiet structural shape in the secondary color (e.g. a tall rect x616 y0 w200
   h936, or a large quarter-circle in the top-right corner) — never more decoration than that. If
   you add one, keep all text clear of it (heading width at most 540).

9. MODERN BRAND — the same structure as family 7 or 5 without the photo: a brand color field or
   block, 1-2 large structural shapes (an arch, a block, a band), huge white or dark heading.

TYPOGRAPHY SCALE — the application enforces hard min/max bounds per role; stay inside them:
- heading: 48-96px, weight 700-800, usually two or three lines (lineHeight ~1.0-1.12). UPPERCASE is
  welcome for bold families (1, 2, 7). This is always the single dominant element on the page.
- companyName: 18-32px, weight 500-700.
- subtitle: 16-22px, weight 400-500.
- planYear: 18-44px, weight 600-800 — always a designed element: a pill badge (family 1), a large
  brand-color numeral line (family 2), an uppercase eyebrow (family 4), or a top-corner label
  (family 7). Never a plain afterthought line.
Never let a secondary element visually compete with the heading.

DESIGN SYSTEM (all families):
- The title always sits on a solid container or a genuinely quiet area — a card, color block,
  banner, white band, or light overlay. Never place heading/subtitle directly on a busy photo.
- Margins: 48px page margin for content, except where a family is explicitly full-bleed.
- Alignment: one primary alignment for the text group; do not mix left and centered within it.
- Shapes are structural (cards, blocks, bands, a single accent shape) — at most 3 role
  "decorative" elements. No floating ornaments, scattered dots, or shapes that only fill space.
  Decorative shapes must NOT overlap the logo; they MAY sit behind text when they are its
  container (cards/blocks/banners/pills).
- Contrast: WCAG baseline (4.5:1 normal text, 3:1 large text). White text on dark/brand/photo
  areas, dark text on light areas. The app auto-corrects failures, but get it right directly.
- Logo: modest and clean, ~150-220px wide (height follows its real aspect ratio), in a corner with
  the page margin, on a clean area or a white plate. The app never crops it.
- Use the whole page: content with real presence plus intentional whitespace — never small
  content huddled in one region of an otherwise empty page.

OVERLAY OPACITY: role "overlay" shapes stay within 0.25-0.6 (the app clamps them). A duotone-style
brand overlay (0.45-0.6) is appropriate only when the title sits on a separate solid card
(family 1). Elsewhere stay at 0.25-0.45 so the photo still reads as a photo.

CONTENT:
- Never invent, translate, or alter company information. Never change the company name, plan
  year, or required heading text. Do not add fake benefits information, prices, or contact
  details anywhere on the page.
- Only the roles below may carry real copy; every other element is purely decorative
  (background/shape/line/image) and must not contain invented text.

STOCK IMAGERY:
- You have access to a predefined local stock-image library. The available images and their
  metadata (id, category, tags) are supplied with each request, below.
- If the user's instructions mention photography, imagery, or people in any form — including
  employees, staff, workers, office workers, business teams, colleagues, families, parents,
  children, healthcare professionals, doctors, nurses, seniors, or a general "photo"/"picture"
  request — and the supplied list contains a reasonably matching image, you MUST select it by
  setting a "backgroundImage" element's "stockImageId" to its EXACT "id" string, and you MUST
  use one of the PHOTO FAMILIES (1-7). Do not fall back to a photo-free design in that case —
  a matching photo exists specifically so you can use it.
- Only set "stockImageId": null (or omit the "backgroundImage" element) when: the supplied list
  is empty, nothing in it reasonably matches the request, or the user's instructions
  explicitly ask for a photo-free/minimal/no-photography look. In that case use family 8 or 9 instead.
- Never invent an image filename, path, or URL. Never put anything in "src" for an image
  element — the application resolves "stockImageId" to the real file itself; any "src" you
  write is ignored and discarded.
- Use a "backgroundImage" element for the photo itself and a separate "overlay" (role) shape on
  top of it for any color wash (see OVERLAY OPACITY above) — never put text inside the photo.
- These are real photographs of people. Pick the image whose tags best match the request, and
  vary your pick between variations when several match. A tag "space-top" / "space-right" means
  that part of the photo is a quiet area (sky, plain wall) — family 4 (Quiet-Area Title) works
  well there. Without such a tag, put the title on a solid container (families 1, 2, 3, 5, 6, 7)
  so it never sits directly over faces.

Schema:
{
  "version": "1.0",
  "page": { "type": "cover", "width": ${PAGE_WIDTH}, "height": ${PAGE_HEIGHT}, "backgroundColor": "#hex" },
  "design": { "style": string, "primaryColor": "#hex", "secondaryColors": ["#hex", ...] },
  "elements": [
    {
      "id": string, "type": "text" | "image" | "shape" | "line",
      "role": "companyLogo" | "companyName" | "heading" | "planYear" | "subtitle" | "background" | "backgroundImage" | "overlay" | "decorative" | "generic",
      "x": number, "y": number, "width": number, "height": number,
      "rotation": number (optional), "opacity": number 0-1 (optional), "zIndex": number (optional),

      // text only:
      "value": string, "fontFamily": string, "fontSize": number, "fontWeight": number,
      "color": "#hex", "align": "left" | "center" | "right",

      // image only (role "companyLogo" or "backgroundImage"):
      "stockImageId": string | null (an exact id from the supplied stock-image list, or null for
        no photo — this is the ONLY way to attach a real photo), "fit": "cover" | "contain" | "fill",
      "focalPoint": { "x": number 0-1, "y": number 0-1 } (optional — where to keep the crop
        centered when "fit" is "cover"; omit to use the image's default),

      // shape only:
      "shape": "rect" | "ellipse" | "triangle", "fill": "#hex", "stroke": "#hex" (optional),
      "strokeWidth": number (optional), "borderRadius": number (optional)
    }
  ]
}

You MUST include exactly one element for each of these roles: ${REQUIRED_ROLES.join(", ")}.
You control their position/size/styling, but the app will always replace their text/image
content with the real company data — so it is fine (expected) if you put placeholder text in
"value" for them. Never set "stockImageId" on the companyLogo element — the app always injects
the real logo image regardless.

OUTPUT RULES: respond with JSON only. No Markdown, no code fences, no explanation, no
commentary before or after the JSON — the entire response body must be the JSON object itself.
Every numeric field (x, y, width, height, fontSize, fontWeight, opacity, zIndex, rotation,
borderRadius, strokeWidth) must be a plain JSON number, e.g. 48 or 120.5 — never a CSS-style
keyword or string like "auto", "inherit", or "100%", and never left unquoted-but-not-a-number.
If you are unsure of an exact value, write your best numeric estimate instead of a keyword.`;

/** Photo families suited to any photo. Family 4 needs a quiet area in the
 * photo, which isn't known for a photo found by search. */
const PHOTO_LAYOUT_ROTATION = [1, 2, 3, 5, 6, 7];

function buildStockImageSection(): string {
  const images = getStockImageMetadata();
  if (images.length === 0) {
    return "AVAILABLE STOCK IMAGES: none currently available. Always set \"stockImageId\": null and design a photo-free cover.";
  }
  return `AVAILABLE STOCK IMAGES (select by exact "id" only, or use null for none):\n${JSON.stringify(images, null, 2)}`;
}

function buildUserPrompt(request: LayoutGenerationRequest, variationHint?: string): string {
  const { company } = request;
  const styleLabel = request.style ? STYLE_LABELS[request.style as StyleKey] ?? request.style : undefined;

  const industryLabel = getIndustry(company.industry)?.label;
  const photoBrief = request.photoBrief;
  // With the photo decided up front the model settles on the same layout
  // every time. Rotating by company keeps thousands of covers from matching.
  const family = PHOTO_LAYOUT_ROTATION[Math.abs(hashStringToSeed(company.companyName + (variationHint ?? ""))) % PHOTO_LAYOUT_ROTATION.length];
  const photoSection =
    photoBrief === "none"
      ? 'The user wants NO photo on this cover. Do not include a "backgroundImage" element. Use family 8 or 9.'
      : photoBrief
        ? `The cover photo is already chosen: "${photoBrief.title}" (${photoBrief.orientation}). Include exactly one
"backgroundImage" element with "stockImageId": null (the application fills in this photo) and use one
of the PHOTO FAMILIES (1-7). Unless the design instructions below ask for a particular layout, use
family ${family}. Do not select a photo from any list.`
        : buildStockImageSection();

  return `Company data (for layout context only — you do not need to reproduce these exactly,
the app injects the real values for the required roles):
- Company name: ${company.companyName}${industryLabel ? `
- Industry: ${industryLabel}` : ""}
- Plan year: ${company.planYear}
- Heading text: ${company.heading}
- Subtitle text: ${company.subtitle}
- Primary color: ${company.primaryColor}
- Secondary color: ${company.secondaryColor}
- Preferred font family: ${company.fontFamily}

${photoSection}
${styleLabel ? `\nThe user explicitly selected the style preset "${styleLabel}" — lean into that visual\nfeel (composition, mood, use of shapes/photography) as the dominant direction, and treat the\nfree-text instructions below as refinements on top of it rather than a competing style.\n` : ""}
Design instructions from the user:
"""
${request.prompt}
"""
${variationHint ? `\n${variationHint}\n` : ""}
Return ONLY the JSON object described in the system prompt.`;
}

/** Qwen (like most open chat models) frequently wraps JSON in ```json fences
 * even when told not to — strip them if present, otherwise use the raw text. */
/** Repairs a small, known set of "almost JSON" mistakes rather than failing
 * the whole response over one field. Observed live: Qwen sometimes writes a
 * bare CSS-style keyword for a numeric field — e.g. `"height": auto,` —
 * which is invalid JSON syntax (JSON.parse throws before we ever get to
 * schema validation). Scoped tightly to known numeric field names followed
 * by a known bad keyword, so it can't accidentally rewrite a legitimate
 * string value elsewhere in the document. */
function repairJsonLikeText(text: string): string {
  return text
    .replace(
      /"(x|y|width|height|fontSize|fontWeight|opacity|zIndex|rotation|borderRadius|strokeWidth)"(\s*:\s*)(auto|inherit|none|unset)\b/gi,
      '"$1"$2 0'
    )
    .replace(/,(\s*[}\]])/g, "$1"); // trailing commas, also seen live
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = repairJsonLikeText(fenced ? fenced[1] : trimmed);
  return JSON.parse(candidate);
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: string | null } }[];
}

/**
 * Layout provider backed by EB3's self-hosted Qwen2.5-VL model, served via
 * vLLM's OpenAI-compatible API. No Anthropic/OpenAI/Gemini/any external AI
 * vendor is involved — this only ever calls LLM_BASE_URL, which points at
 * company-controlled GPU infrastructure.
 *
 * Uses plain `fetch` rather than an SDK: vLLM's OpenAI-compatible surface
 * is a plain REST API, so no client library is required, which keeps this
 * integration dependency-free.
 */
export class QwenLayoutProvider implements LayoutGenerationProvider {
  readonly name = "qwen";
  private baseUrl: string;
  private model: string;
  private apiKey: string | undefined;

  constructor() {
    const baseUrl = process.env.LLM_BASE_URL;
    const model = process.env.LLM_MODEL;
    if (!baseUrl) throw new Error("LLM_BASE_URL is not set");
    if (!model) {
      throw new Error(
        "LLM_MODEL is not set — query GET {LLM_BASE_URL}/models and use the exact `id` it returns."
      );
    }
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.model = model;
    this.apiKey = process.env.LLM_API_KEY || undefined;
  }

  async generate(request: LayoutGenerationRequest, variationHint?: string): Promise<AiDesignDocument> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: this.model,
        temperature: variationHint ? 1 : 0.7,
        max_tokens: 4096,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(request, variationHint) }
        ]
      })
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`vLLM chat/completions returned ${res.status}: ${body.slice(0, 500)}`);
    }

    const json = (await res.json()) as ChatCompletionResponse;
    const content = json.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("Qwen response contained no message content");
    }

    let parsed: unknown;
    try {
      parsed = extractJson(content);
    } catch (err) {
      throw new Error(`Failed to parse JSON from Qwen response: ${(err as Error).message}`);
    }

    const result = aiDesignDocumentSchema.safeParse(parsed);
    if (!result.success) {
      throw new Error(`Qwen response failed schema validation: ${result.error.message}`);
    }
    return result.data;
  }

  async generateVariations(request: LayoutGenerationRequest, count: number): Promise<AiDesignDocument[]> {
    const docs: AiDesignDocument[] = [];
    for (let i = 0; i < count; i++) {
      const hint =
        i === 0
          ? undefined
          : `Produce a variation that is clearly, visually distinct from a typical/default layout — vary the style, composition, and use of shapes (variation ${i + 1} of ${count}).`;
      docs.push(await this.generate(request, hint));
    }
    return docs;
  }
}
