# EB3 AI Cover Page Generator — Standalone POC

A standalone prototype demonstrating an **AI-assisted, structured, editable** employee-benefits
booklet cover-page generator, built without access to EB3's proprietary codebase. It is meant to
be evaluated, then reimplemented as native components inside EB3's existing React application.

## 1. What this POC demonstrates

```
EB3/company data + a natural-language design prompt
        → AI layout generation (structured JSON, not an image)
        → validation / business-data injection
        → editable 8.5×11 canvas (move, resize, retext, restyle, replace images, layers)
        → PDF export (deterministic, vector-drawn) + JSON export (for EB3's dev team)
```

The core idea under test: **an LLM can competently design a cover page's layout, style, and
composition — but it should never be trusted to hold or invent the actual company name, logo,
or plan year.** Those always come from the application, not the model. Section 10 below explains
exactly how that boundary is enforced.

## 2. Architecture

```
app/api/generate-layout/route.ts   Server-only endpoint. Picks a LayoutGenerationProvider,
                                    calls it, then ALWAYS runs the result through the
                                    normalization/validation layer before it reaches the browser.

lib/ai/                            Provider abstractions (LLM + image), swappable, mock-first.
  layoutProvider.ts                  interface LayoutGenerationProvider
  mockLayoutProvider.ts              Deterministic, zero-dependency (default)
  qwenLayoutProvider.ts              EB3's self-hosted Qwen2.5-VL via vLLM (opt-in via env var)
  imageProvider.ts                   interface ImageGenerationProvider
  mockImageProvider.ts               Inline SVG gradient (default, and only implementation) —
                                      decorative only

lib/design/
  styles.ts                        6 deterministic layout templates (the "design brain" behind
                                    the mock provider) + prompt→style inference
  defaults.ts                      Fallback elements for required roles
  labels.ts                        Friendly layer names

lib/validation/
  schema.ts                        Zod schemas — the single source of truth for the page JSON
                                    shape, both loose (AI input) and strict (everywhere else)
  normalize.ts                     THE boundary between "AI decides where/how" and "the app
                                    decides what" — see section 10
  qualityChecks.ts                 Bounds clamping, min font size, contrast, margin, overlap

lib/export/
  pdfExport.ts                     Structured, deterministic PDF rendering via pdf-lib
  jsonExport.ts                    Download / strict-validate-on-import

lib/store/editorStore.ts           Zustand store: design doc, selection, undo/redo history,
                                    dirty-tracking (see section 16)

lib/storage/savedDesigns.ts        localStorage CRUD for saved designs (no DB, no auth)

components/
  EditorShell.tsx                  Top-level orchestrator (layout, API calls, export wiring)
  Toolbar.tsx                      New / Save / Regenerate / Undo / Redo / Export / Import
  generator/CompanyForm.tsx        Left panel: company info, branding, content, AI prompt
  editor/Canvas.tsx                Responsive-scaled 8.5×11 page, hosts one <ElementView> per
                                    element
  editor/ElementView.tsx           react-rnd wrapper (drag/resize) around a type-specific view
  editor/{Text,Image,Shape}ElementView.tsx
  layers/LayersPanel.tsx           Reorder (↑/↓), select, delete
  properties/PropertiesPanel.tsx   Per-type property editor + Add Text/Image/Shape
  VariationsModal / SavedDesignsModal / SaveDesignModal
```

### Why a DOM-based editor, not Fabric.js / Konva

All three were considered:

- **Fabric.js** — powerful, canvas-based, built-in transform handles. Downsides for this POC:
  text editing requires a separate HTML overlay anyway (canvas can't do native text input),
  and its object model is one more schema to keep in sync with our own JSON.
- **react-konva** — nicer React bindings than raw Fabric, same fundamental issue: rich text
  editing (multi-line, wrapping, IME) inside a `<canvas>` is a real project on its own.
- **DOM-based absolute positioning (chosen)** — every element is a plain `<div>`/`<img>`
  positioned with `x/y/width/height` from the same JSON that drives PDF export. Text is a
  real `<textarea>` on double-click (free wrapping, native editing, accessible). Drag/resize
  comes from `react-rnd`, a small, actively maintained library with an explicit `scale` prop
  for exactly our case (canvas rendered at a responsive zoom level).

  The tradeoff: no built-in free rotation handles (not in scope — see section 27) and manual
  z-index/layer management (implemented in `editorStore.moveLayer`). For a POC whose real
  hand-off artifact is the **JSON schema and validation boundary**, not a specific rendering
  engine, this kept the codebase small enough for EB3's team to read end-to-end in one sitting.

## 3. Setup

```bash
npm install
cp .env.example .env.local   # optional — see Environment Variables below
npm run dev
```

Open http://localhost:3000. No environment variables are required — everything works in mock
mode out of the box.

## 4. Environment variables

All AI configuration is **server-side only** — never prefixed with `NEXT_PUBLIC_`, never sent
to the browser. This app does not call Anthropic, OpenAI, Gemini, or any other external AI
vendor; the only LLM it can talk to is EB3's own self-hosted deployment.

| Variable | Required? | Effect |
|---|---|---|
| `LAYOUT_PROVIDER` | No | Set to `qwen` to enable `QwenLayoutProvider`. Any other value (or unset) → `MockLayoutProvider`. |
| `LLM_BASE_URL` | Only if `LAYOUT_PROVIDER=qwen` | Base URL of the self-hosted, OpenAI-compatible vLLM server, e.g. `http://129.212.178.134/v1`. `/chat/completions` is appended by the provider. |
| `LLM_MODEL` | Only if `LAYOUT_PROVIDER=qwen` | The exact model `id` as reported by `GET {LLM_BASE_URL}/models` (e.g. `Qwen/Qwen2.5-VL-32B-Instruct`) — never hard-code this from the model's friendly name, since vLLM reports the full repo-qualified id. |
| `LLM_API_KEY` | No | Bearer token, only if the vLLM deployment requires one. Leave blank for an unauthenticated internal server. |

All AI calls happen in `app/api/generate-layout/route.ts` (a Next.js Route Handler) and in
server-only provider modules — **the browser never talks to the vLLM server directly, and none
of these variables are ever sent to or read from client code.**

## 5. Mock mode (default)

- `MockLayoutProvider` infers one of 6 styles (Modern Corporate, Minimal, Professional
  Healthcare, Geometric, Photo Focused, Clean Business) from prompt keywords, then builds a
  deterministic layout from `lib/design/styles.ts`, seeded from the prompt + company name so
  repeated calls with the same input are repeatable, and different seeds ("Generate 3
  Variations") produce genuinely different-looking layouts.
- `MockImageProvider` renders an inline SVG gradient (no network call) for the "Photo Focused"
  style's background artwork.
- The entire workflow — generation, editing, PDF export, JSON export — works with zero
  configuration and zero external or internal services.

## 6. Self-hosted Qwen/vLLM mode

Set `LAYOUT_PROVIDER=qwen`, `LLM_BASE_URL`, and `LLM_MODEL`, then restart the dev server.
`app/api/generate-layout/route.ts` will use `QwenLayoutProvider` (`lib/ai/qwenLayoutProvider.ts`),
which POSTs to `${LLM_BASE_URL}/chat/completions` with a system prompt describing the exact JSON
schema and design rules, then parses/validates the model's JSON response (stripping ```json
fences if present — Qwen wraps its output in them even when told not to). If the call fails for
any reason (network, the GPU box being down, malformed JSON), the route **automatically falls
back to the mock provider** rather than failing the request — the `provider` field in the
response (shown in the app's footer) tells you which one actually ran, including
`"qwen (fallback after ... error)"` when that happens.

Verified against EB3's actual deployment during development: `GET {LLM_BASE_URL}/models`
returned model id `Qwen/Qwen2.5-VL-32B-Instruct`, and a test `POST {LLM_BASE_URL}/chat/completions`
with that id succeeded with no `Authorization` header required — hence `LLM_API_KEY` can stay
blank for this deployment.

The left panel's **style override** dropdown (Modern Corporate / Minimal / Professional
Healthcare / etc.) is passed to Qwen as an explicit steer ("lean into this named style as the
dominant direction, treat the free-text prompt as refinements on top of it") — it isn't just a
mock-provider-only setting.

**Schema robustness note learned from live testing:** Qwen frequently emits `null` (not just
omits the key) for fields it considers not applicable, e.g. `"stroke": null` on a shape with no
border. The loose `aiElementSchema` (`lib/validation/schema.ts`) uses `.nullish()` rather than
plain `.optional()` for exactly this reason — with `.optional()` alone, an explicit `null` on
one cosmetic field used to fail the *entire* response's validation and silently fall back to
mock, which was masking an otherwise-perfectly-good generation roughly a third of the time
during testing.

## 7. Design JSON schema

Defined with Zod in `lib/validation/schema.ts` (inferred TypeScript types travel with it).
Top-level shape:

```ts
{
  version: "1.0",
  page: { type: "cover" | "back", width: 816, height: 1056, backgroundColor: "#hex" },
  design: { style: string, primaryColor: "#hex", secondaryColors: ["#hex", ...] },
  elements: PageElement[]
}
```

`PageElement` is a discriminated union on `type`: `"text" | "image" | "shape" | "line"`, each
with `id, role, x, y, width, height, rotation, opacity, zIndex, editable, locked` plus
type-specific fields (`value/fontSize/color/...` for text, `src/fit` for image, `shape/fill`
for shapes). `role` is what carries business meaning — see section 10.

Coordinates are in a fixed **816×1056px canonical space** (US Letter portrait at 96 DPI). The
on-screen canvas renders this scaled responsively; stored/exported coordinates are always in
this canonical space, so a design JSON means the same thing regardless of what device produced
or renders it.

Export/import: **Export JSON** downloads the exact `DesignDocument` currently in the editor.
**Import JSON** re-validates the file against the strict schema before loading it — a malformed
or hand-edited file that doesn't match the schema is rejected with a specific error rather than
silently corrupting the editor state.

## 8. How generation works

1. User fills out company info, branding, content, and a free-text design prompt in the left
   panel, then clicks **Generate Cover with AI** (or **Generate 3 Variations**).
2. The browser POSTs `{ pageType, company, prompt, style?, variationCount }` to
   `/api/generate-layout`.
3. The route picks a `LayoutGenerationProvider` (Qwen if `LAYOUT_PROVIDER=qwen`, else Mock) and calls
   `generate()` / `generateVariations()`, which return **loose, untrusted JSON** matching
   `aiDesignDocumentSchema` (everything optional, nothing trusted yet).
4. `normalizeAiDesign()` (see section 10) turns that into a complete, strict `DesignDocument`.
5. `runQualityChecks()` runs a deterministic pass (bounds, min font size, contrast, margins,
   overlap) and returns any issues alongside the response for diagnostics.
6. The browser receives only fully-validated `DesignDocument`s and loads one into the editor.

## 9. Design-quality checks

`lib/validation/qualityChecks.ts` runs after every generation:

- **Bounds clamping** — every element is clamped to stay within the page (`clampElementToPage`,
  applied inside `normalize.ts` before the strict schema parse — this one auto-repairs rather
  than just warning).
- **Minimum font size** — text below 9px is bumped up automatically.
- **Contrast** — WCAG relative-luminance contrast ratio between text color and the page
  background is computed; low-contrast combinations are flagged.
- **Safe margins** — heading/companyName/planYear closer than 24px to a page edge are flagged.
- **Overlap** — pairwise bounding-box overlap between the required text roles is flagged.
- **Background always at the back** (`normalize.ts`) — a `role: "background"` element is forced
  to `zIndex: -1` unconditionally. Without this, a background shape listed *after* text in the
  AI's JSON with no explicit `zIndex` would inherit a higher fallback z-order than that text
  (the fallback is array position) and silently paint over it — found via live testing, not
  theoretical.
- **Decorative shapes never occlude critical content** (`preventDecorativeOcclusion`) — any
  `role: "decorative"` shape is pushed behind every heading/companyName/planYear/subtitle/logo
  element it overlaps. It must end up below the *lowest* z-index among everything it overlaps,
  not just the highest one — being below the highest overlapping element doesn't imply being
  below all of them, which was itself a bug caught during testing of this exact safeguard.
- **Contrast against the real effective background** (`autoFixTextContrast`) runs after the two
  z-order fixes above, using `effectiveBackgroundColor()` (the highest-zIndex shape actually
  behind a given text element, not just the bare page background) and flips to white/near-black
  when unreadable.
- **Logo bounds/fit** (`normalizeLogoElement`) — the companyLogo element always gets `fit:
  "contain"` forced (never trusts the AI's choice, and never trusts the schema's own `"cover"`
  default), size clamped to 40-240×40-160px, and position kept a full 24px inside every edge.
  Root cause this responds to: the AI frequently omits `fit` entirely, and the loose schema's
  fallback for a missing `fit` is `"cover"` — which crops whatever doesn't match the box's
  aspect ratio. `"contain"` never crops, regardless of the logo's actual aspect ratio.
- **Decorative shape cap** (`capDecorativeShapes`) — at most `MAX_DECORATIVE_SHAPES` (3)
  `role: "decorative"` elements survive per page, keeping the first ones in array order and
  dropping the rest, as a deterministic backstop against clutter beyond what prompting alone
  reliably holds.
- **Strongly prefer a matching stock photo** (`normalize.ts`) — if nothing the AI produced
  resolved to a real `backgroundImage`, but the prompt clearly asks for photography/people/
  employees/families/healthcare professionals/etc. (`pickStockImageForPrompt`, using the tag
  vocabulary in `lib/design/stockImages.ts`), a matching image is inserted as a full-bleed
  backdrop with a brand-color overlay rather than leaving the cover photo-free. Explicit
  "no photo"/"without photography"/"photo-free" phrasing always wins and suppresses this.

Flagged issues are returned from the API (`warnings` field) for diagnostics; hard geometric
problems (out-of-bounds, tiny fonts, z-order/contrast conflicts, logo cropping) are auto-repaired
so the user never sees a broken layout.

## 10. How business data is protected from AI hallucination

This is the central architectural constraint of the whole project (see the original spec's
section 8/9) and it's enforced in exactly one place: `lib/validation/normalize.ts`.

- The AI is free to choose **position, size, styling, and composition** for every element,
  including the required ones.
- For the four required roles — `companyLogo`, `companyName`, `heading`, `planYear` — the
  element's **content** (`value` for text, `src` for the logo image) is unconditionally
  overwritten from `CompanyData` (application state), regardless of what the AI put there.
  The AI's placeholder text (e.g. "ABC Company") is expected and simply discarded.
- If the AI omits a required role entirely, `defaultElementForRole()` (`lib/design/defaults.ts`)
  inserts a sensible default — the app can produce a **complete, correct cover with zero AI
  involvement at all**.
- If the AI emits a required role twice, the duplicate is demoted to `role: "generic"` rather
  than showing conflicting business data twice.
- All colors/enums/numbers are validated against strict Zod schemas with safe fallbacks; a
  malformed color or an out-of-range value never reaches the renderer.

**Important distinction:** this protection applies at **generation time**. Once a design is
loaded into the editor, a human user can still edit any element, including required ones — move
it, restyle it, fix a typo, replace the logo image — exactly like the layer-based editor shown in
the reference product screenshots. What a human user can never do is delete a required-role
element (enforced in `LayersPanel`/`PropertiesPanel` by checking `REQUIRED_ROLES.includes(role)`),
guaranteeing the booklet can never end up missing its company name, logo, heading, or plan year.
The AI, unlike the human, never gets a vote on what those fields *say* — full stop.

## 11. PDF export

`lib/export/pdfExport.ts` builds the PDF with `pdf-lib`, drawing every element **from the
structured data** (not a screenshot/rasterization of the DOM) — this is what guarantees exact
company text and crisp vector shapes. US Letter (612×792pt), portrait, converted from the
816×1056px canonical space at 72/96 DPI.

Known simplifications (acceptable for a POC, called out explicitly for the hand-off team):
- Element `rotation` is not applied in the PDF (only used by a couple of decorative shapes in
  the built-in templates; nothing user-facing depends on it).
- Image `fit: "cover"` is approximated (scaled to cover, no hard clip) rather than exactly
  matching the browser's CSS `object-fit: cover`.
- All images (including SVG logos) are rasterized via an offscreen `<canvas>` before
  embedding, since `pdf-lib` doesn't embed SVG directly — as PNG (keeps logo transparency),
  except JPEG photos, which are re-encoded as JPEG (quality 0.9) so a full-page photo doesn't
  add several MB to the PDF. A production implementation could
  embed vector logos more faithfully with an SVG-to-PDF path conversion step.

## 12. Stock image / background photo system

Background photography comes from exactly three sources, never from the AI directly:

1. **The local stock catalog** (`lib/design/stockImages.ts`) — a manually-curated
   `StockImage[]` array (id, src, title, category, tags, orientation, focalPoint) backed by
   real files under `public/cover-images/<category>/`.
2. **A user upload** (JPEG/PNG/WebP, ≤8MB — `lib/design/imageUpload.ts`), via the
   `StockImagePickerModal`.
3. **No photo** — a valid, intentional choice, not a fallback failure.

**The AI never sees or invents a file path.** Every layout request's prompt includes a compact
`{id, category, tags}[]` list (`getStockImageMetadata()` — no `src`), and the AI may only put an
exact catalog `id` in an image element's `stockImageId` field. `normalizeAiDesign()` is the only
place a `stockImageId` ever becomes a real `src`: it calls `resolveStockImage(id)` and discards
anything that isn't an exact catalog match — an invented/hallucinated/typo'd id silently becomes
"no photo" rather than a broken image. Any `src` the AI puts directly on an image element is
ignored outright (the only exceptions — companyLogo and a resolved stock/upload — are filled in
by the app, never trusted from the model). An image element that still has no `src` after this
is dropped entirely rather than rendered as an empty box (`normalize.ts`, "never render an empty
image box").

**Mock provider parity**: `MockLayoutProvider` demonstrates all three outcomes without calling
Qwen — `pickStockImageForPrompt()` does simple tag/category substring scoring against the free
text prompt (no embeddings), so a family-themed prompt selects a `family-*` photo, an
"employees" prompt a `business-*` photo, and a prompt with no subject match (or an explicit "no
photo"/"no photography") gets a photo-free composition instead. Only *subject* words (family,
employees, doctors, seniors, …) decide whether a photo is wanted; look/feel tags such as
"elegant", "white", "modern" or "warm" (`MOOD_TAGS`) only break ties, so "minimal and elegant…
lots of white space" stays photo-free.

**Strongly preferring a photo when requested**: Qwen's system prompt (`lib/ai/qwenLayoutProvider.ts`)
requires selecting a matching image whenever the prompt mentions photography, people, employees,
staff, business teams, families, parents/children, healthcare professionals, doctors/nurses, or
seniors — the tag vocabulary in the catalog is deliberately synonym-heavy for exactly this. As a
deterministic backstop (prompting alone is never 100% reliable), if the model still ends up with
no photo despite a clear request, `normalizeAiDesign()` calls `pickStockImageForPrompt()` itself
and inserts a matching image: into the AI's empty photo slot if it laid one out; otherwise into
the layout's largest solid color block (tinted with that block's color) when the layout is
block-heavy, so the photo isn't buried; otherwise as a full-bleed backdrop + overlay. An explicit
"no photography" request always suppresses all of these.

**Composition families**: rather than leaving layout fully open-ended, the system prompt defines
nine named families derived from real benefit-booklet covers (`screenshots/references`): Title
Card Over Photo, Photo With Title Banner, Text Top / Photo Bottom, Full-Bleed Photo with
Quiet-Area Title, Color Block + Offset Photo, Split Panel, Brand Field + Framed Photo, and two
photo-free ones (Minimal Typographic, Modern Brand) — each with concrete coordinates, a 70–95px
title scale and container rules — and asks the model to pick one as its blueprint and customize
colors/text/imagery on top of it — still emitting individual JSON
elements (full editability), not a flattened template.

**Contrast safety net**: because an AI-chosen overlay or background shape can sit behind text
with a color the AI also chose, `qualityChecks.autoFixTextContrast()` runs at the end of
`normalizeAiDesign()` and recolors any text to white/near-black if it doesn't meet a minimum
contrast ratio against **whatever shape is actually rendered behind it** (not just the bare page
background) — this is what stops e.g. a blue overlay from silently swallowing white-on-blue-ish
heading text. Translucent layers are composited (a 15% white accent over navy reads as navy),
and over a catalog photo the check uses the photo's **measured** tones under that text
(`lib/design/stockImageTones.ts`: a 4×4 grid of average colors per photo, sampled through the
same cover-crop/focal-point math the renderer uses). Where neither white nor near-black can reach
WCAG over a photo + light tint, `ensurePhotoTextProtection()` adds a protection panel behind that
text. The same effective-background logic backs the diagnostic `low-contrast` warning returned
from `/api/generate-layout`.

**Focal point**: `ImageElement.focalPoint` (0-1, 0-1) keeps a subject in frame when `fit:
"cover"` crops the image — honored via CSS `object-position` in the editor/thumbnails and via a
biased crop offset in `pdfExport.ts`'s `fitBox()` (which has to invert the Y axis, since PDF
coordinates increase upward while `focalPoint`/CSS `object-position` increase downward).

**Current stock assets**: 24 real photographs from [Pexels](https://www.pexels.com/license/)
(free for commercial use, no attribution required, may be modified), stored at 1600px wide
(~6MB total) under `public/cover-images/<category>/`:

| Category | Ids | Content |
|---|---|---|
| `family` | family-01…05 | parents & children outdoors (sunset field, picnic, orchard) |
| `business` | business-01…05 | diverse colleagues, office teams, leadership group |
| `healthcare` | healthcare-01…05 | doctors/nurses with patients, nurse in scrubs, hospital team |
| `people` | people-01…04 | individual professional portraits |
| `lifestyle` | lifestyle-01…03 | jogging/wellness, family walk in a park |
| `seniors` | seniors-01…03 | smiling older couples |
| `abstract` | abstract-01 | generated SVG texture (not a photograph) |

Each entry's `sourceUrl` links the original Pexels page. Tags starting with `space-` (e.g.
`space-top`) tell Qwen where a photo has a quiet area (sky, plain wall) a title can sit on. The
older generated SVG placeholders are still on disk so previously saved designs that reference
them keep rendering, but they're no longer in the catalog.

**To add a photo**: (1) put the file in `public/cover-images/<category>/` (≈1600px wide JPEG,
sRGB); (2) add a `STOCK_IMAGES` entry in `lib/design/stockImages.ts` (id, src, title, category,
synonym-heavy subject tags, orientation, focalPoint on the main subject, sourceUrl); (3) add its
measured size and 4×4 tone grid to `lib/design/stockImageTones.ts` — without it the photo still
works, but text over it gets the conservative "unknown photo" contrast handling. Check the
licence of every photo you add (Pexels/Unsplash licences allow commercial use; avoid photos with
visible brands or identifiable trademarks on a client-facing cover). Nothing else needs to
change — the picker UI (categories are derived from the catalog), Qwen's prompt, and the mock
provider all read from this one array.

**Sample companies (for demos/QA)**: the Company Information panel has a "Try a sample company
(fictional)" row (`SAMPLE_COMPANIES` in `types/company.ts`, logos in `public/samples/logos/`). One
click switches name, logo, brand colors and font — the user's heading/subtitle/plan year are kept.
They're chosen to stress the layout rules: a square icon (Northwind), a 5:1 wordmark with a very
long legal name (Bluepeak), a short name in a light brand color (Lumen), a tall crest with Poppins
(Orchid), a white-on-dark badge (Harbor & Pine), plus the original Acme. All are fictional; never
add real company logos here.

The sample logos were redrawn in a current style (simple mark + bold wordmark, lettering converted to
outlines so they look identical in the editor and PDF). Each has a `-white.svg` version. The generator
script is kept as `public/samples/logos/make-logos.js.txt` for reference.

**Logos on photos** (`ensureLogoLegibility` in `lib/validation/qualityChecks.ts`): when the company has a
white/light logo (`CompanyData.logoLightUrl`, the optional "Add white logo" upload), a logo on a dark
background uses it with no box, and near a photo's top or bottom the soft dark fade is extended to sit
behind it. Without a light version, a logo on a photo gets a small white plate. Uploading a new main logo
clears the light version so the two can't mismatch.

## 12a. Photo search, industry guess and prompt help

**Photo search.** The Imagery panel and the Cover Photo picker search for a photo by keyword
("tractor") and show a gallery. A photo can be chosen before or after generating. The choice is sent
with every generation, so Regenerate and Variations keep it. All searching runs on the server
(`lib/photos/search.ts`, `/api/photos/search`), and images are served through `/api/photos/image`, an
allow-listed proxy, so the browser never calls a photo provider and PDF export can draw the image.

| Source | When it's used | Notes |
|---|---|---|
| Our library | Always, listed first | Reviewed photos in `lib/design/stockImages.ts` |
| Shutterstock | When keys are set in `.env.local` (see `.env.example`) | Watermarked previews until licensed |
| Wikimedia Commons | When Shutterstock isn't configured or fails | CC0 only. Test stand-in: quality varies, and it is never auto-placed on a cover |

To connect Shutterstock, set `SHUTTERSTOCK_API_TOKEN` (or `SHUTTERSTOCK_CLIENT_ID` and
`SHUTTERSTOCK_CLIENT_SECRET`) and restart the server. No code changes or rebuild are needed. Free API
plans only search a limited library, and the key in use allows 100 search requests per rate-limit
window. Searches are cached for 10 minutes, and the images themselves don't count against the limit.

Previews carry Shutterstock's diagonal watermarks plus a dark footer strip with the image id. Both
are part of the preview file and only go away with the licensed image.

**Licensing is not implemented on purpose.** It costs money per image and the plan isn't chosen yet.
A chosen photo keeps its Shutterstock id (`photoSource.providerId` on the image element), which is
what `POST /v2/images/licenses` needs. That call requires an OAuth token with the `licenses.create`
and `purchases.view` scopes, and PDF export would need to swap in the licensed file. Until then,
Shutterstock covers carry a watermark and are for testing only.

**Industry.** EB3 doesn't store an industry for most groups, so it's guessed from the company name by
Qwen (`/api/suggest-industry`), with a keyword fallback, and the user can correct it in the dropdown.
A name that gives nothing away stays on "General / not sure". The industry seeds the photo search,
and when no photo was chosen, `autoPickCoverPhotos` picks one, using the company name to give
different companies different photos. That automatic pick uses Shutterstock when connected and
otherwise the reviewed library, which only covers some industries (see `lib/design/industries.ts`).
Other industries need Shutterstock or a manual search.

**Prompt help.** "Help me write this" sends the user's rough idea to Qwen (`/api/improve-prompt`) and
shows a suggested prompt they can accept or ignore. If Qwen is down, a simple template is offered and
labelled as such.

## 13. Integrating this into EB3's React application

The clean seam is `lib/validation/schema.ts` + `lib/validation/normalize.ts` +
`lib/export/pdfExport.ts` — none of them depend on Next.js, Zustand, or react-rnd, so they can
be copied into EB3's codebase largely as-is. Concretely, EB3's team would:

1. Adopt the `DesignDocument` schema (or map their existing cover-page element model to it —
   it's intentionally close to a typical Canva-style layer model).
2. Reuse `normalizeAiDesign()` as the boundary between any AI layout call and their existing
   editor state — this is the one piece of logic that must not be skipped.
3. Either port `components/editor/*` + `react-rnd` into their app, or — more likely — adapt
   their **existing** layer-based editor (visible in the reference screenshots) to read/write
   this same JSON shape, since the editor UI shown there already has the right primitives
   (layers list, per-element property panel, move/resize/restyle).
4. Call `/api/generate-layout`'s logic (or port the route handler) from their own backend so
   `LLM_BASE_URL`/`LLM_MODEL`/`LLM_API_KEY` stay server-side, exactly as here — the browser
   must never talk to the internal vLLM server directly.
5. Reuse `buildPdf()` as-is or as a reference for wiring their existing PDF pipeline to consume
   the same structured JSON instead of (or in addition to) their current cover-page renderer.

## 14. Extending to back pages

Nothing here is cover-specific except the *content* of `lib/design/styles.ts` and the
`CompanyForm` fields:

- `page.type` is already `"cover" | "back"` in the schema.
- `normalizeAiDesign(raw, company, pageType)` already threads `pageType` through.
- The editor, layers panel, properties panel, undo/redo, PDF export, and JSON export all
  operate on a generic `DesignDocument` — none of them branch on `page.type`.

A back-page generator would add: a `REQUIRED_ROLES`-equivalent set for back-page fields (e.g.
plan summary, contact info, disclaimers), a matching `defaultElementForRole` table, a
`lib/design/backStyles.ts` with its own templates, and a different AI system prompt/instructions
textarea copy. Everything downstream of "produce a validated `DesignDocument`" is already reusable.

## 15. Current limitations

- No authentication, database, or multi-user support (by design — see spec's out-of-scope list).
- `localStorage`-based save/load only; nothing is synced across browsers/devices.
- PDF export rasterizes all images (see section 11) and does not apply element rotation.
- PDF text uses the PDF standard fonts (Helvetica / Times), not Inter or Poppins, so letter
  shapes differ slightly from the editor; positions, sizes and line breaks match. The editor
  loads Inter and Poppins from Google Fonts (`app/layout.tsx`) with a sans/serif fallback stack
  (`lib/design/fonts.ts`), so it never falls back to a default serif.
- Text boxes are sized by `lib/design/textFit.ts` from estimated glyph widths (not real font
  metrics): it grows boxes to fit wrapped text, keeps text inside its panel/card, keeps a year
  pill with its label, and un-stacks overlapping text top-down then bottom-up. The estimate is
  deliberately a little wide, so occasionally a box has one line of spare room.
  Labels sharing a wide color band (e.g. the minimal layout's footer: company name left, plan
  year right) are put on one row with the same size/weight and centered vertically in the band.
- The mock layout provider's "AI" is deterministic template selection + keyword matching, not a
  real model — it demonstrates the *architecture*, not language understanding. Real language
  understanding is available by setting `LAYOUT_PROVIDER=qwen` against EB3's self-hosted model.
- No image-*generation* backend is wired in (Qwen2.5-VL is vision-*language*, i.e. it can read
  images but not generate them, and EB3 does not currently run a self-hosted image-gen service).
  Backgrounds come from the local stock-image catalog / user upload / no-photo instead — see
  section 12. The `ImageGenerationProvider` interface (`lib/ai/imageProvider.ts`) is kept so a
  future self-hosted image-generation backend could still be added without touching call sites.
- The stock catalog is 24 photos — enough for a demo, small for production; variations of the
  same prompt often reuse the same best-matching photo. Add more per section 12.
- `window.confirm()` is used for a couple of low-stakes guard rails (Regenerate-over-edits, New
  design). `window.prompt()` was deliberately avoided (replaced with `SaveDesignModal`) after
  testing showed it throws in some restricted/embedded browser contexts; if EB3 embeds this
  logic inside a host page with a similarly restrictive JS environment, replace the remaining
  `confirm()` calls with the host app's own modal system too.
- No automated test suite — validated manually against the workflow in section "Development
  process" of the original spec (generate → edit → regenerate → save/load → export/import →
  PDF).
- Margin/overlap checks are advisory only (returned as warnings, not auto-repaired). Text
  contrast against shapes and against catalog photos (via their measured 4×4 tone grid) *is*
  auto-repaired (see section 12). The grid is coarse — busy detail inside one cell isn't seen —
  and user-uploaded photos aren't measured, so text over an upload relies on its overlay and a
  white-text bias.
- Qwen occasionally emits invalid-JSON-syntax responses (observed: a bare CSS-style keyword like
  `auto` in place of a numeric field). `qwenLayoutProvider.ts` repairs the specific known cases
  it's seen (`repairJsonLikeText`) and the system prompt now explicitly forbids this, but a
  genuinely novel malformed response still falls back to the mock provider for that request
  rather than failing — by design, but worth knowing if `provider` shows an unexpected
  `"qwen (fallback after ... error)"` more often than expected.
