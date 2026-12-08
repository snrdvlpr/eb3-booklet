import { fitTextElements } from "@/lib/design/textFit";
import { v4 as uuid } from "uuid";
import {
  AiDesignDocument,
  DesignDocument,
  ElementRole,
  ElementType,
  ImageElement,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  PageElement,
  REQUIRED_ROLES,
  designDocumentSchema,
  elementRoleSchema,
  elementTypeSchema,
  hexColorSchema,
  imageFitSchema,
  shapeKindSchema,
  textAlignSchema
} from "@/lib/validation/schema";
import { CompanyData } from "@/types/company";
import {
  autoFixTextContrast,
  capDecorativeShapes,
  clampElementToPage,
  clampOverlayOpacity,
  ensurePhotoTextProtection,
  normalizeLogoElement,
  containTextInContainers,
  dropEmptyPills,
  dropHardEdgedTints,
  ensureLogoLegibility,
  keepPhotosUnobstructed,
  softenCards,
  sendAccentsBehindCards,
  preventDecorativeOcclusion,
  separateStackedContainers
} from "@/lib/validation/qualityChecks";
import { clampFontSizeForRole } from "@/lib/design/typography";
import { defaultBackgroundElement, defaultElementForRole } from "@/lib/design/defaults";
import { StockImage, pickStockImageForPrompt, resolveStockImage } from "@/lib/design/stockImages";
import { CoverPhoto } from "@/lib/photos/types";
import { PageType } from "@/lib/validation/schema";

const FALLBACK_COLOR = "#0A73E8";

function safeColor(value: unknown, fallback: string): string {
  if (typeof value === "string" && hexColorSchema.safeParse(value).success) return value;
  return fallback;
}

/** Largest opaque rectangular decorative block covering at least a quarter
 * of the page that doesn't hold the heading — the place a fallback photo
 * can go without being buried behind the layout. Null when the layout is
 * open enough for a full-bleed photo. */
function photoBlockFor(elements: PageElement[], pageW: number, pageH: number): PageElement | null {
  const heading = elements.find((e) => e.role === "heading");
  let best: PageElement | null = null;
  for (const el of elements) {
    if (el.type !== "shape" || el.role !== "decorative" || el.shape !== "rect" || el.opacity < 0.9) continue;
    if (el.width * el.height < 0.25 * pageW * pageH) continue;
    if (heading) {
      const cx = heading.x + heading.width / 2;
      const cy = heading.y + heading.height / 2;
      if (cx >= el.x && cx <= el.x + el.width && cy >= el.y && cy <= el.y + el.height) continue;
    }
    if (!best || el.width * el.height > best.width * best.height) best = el;
  }
  return best;
}

type RawElement = NonNullable<AiDesignDocument["elements"]>[number];

const TEXT_ONLY_ROLES = ["companyName", "heading", "planYear", "subtitle"] as const;

/**
 * Fixes a role mix-up seen in live Qwen output: the year pill (a SHAPE)
 * labelled role "planYear" and the actual "2027 Plan Year" TEXT labelled
 * "generic". The text then missed every plan-year rule (single line, stays
 * in its pill) and the app injected the year into a shape. A text role on a
 * non-text element is demoted to "decorative"; a generic text whose content
 * clearly is that field (contains the plan year / company name / heading /
 * subtitle) takes the role over.
 */
function repairRoleMixups(rawElements: RawElement[], company: CompanyData): RawElement[] {
  const els = rawElements.map((e) => ({ ...e }));
  const isText = (e: RawElement) => e.type === "text" || (e.type == null && typeof e.value === "string");
  for (const e of els) {
    if ((TEXT_ONLY_ROLES as readonly string[]).includes(String(e.role)) && !isText(e)) e.role = "decorative";
    // A "generic" shape is decoration by definition; labelled that way it
    // escaped every decorative rule (a leftover year pill ended up on top
    // of the title).
    if ((e.role == null || e.role === "generic") && e.type === "shape") e.role = "decorative";
  }
  const matches: Record<(typeof TEXT_ONLY_ROLES)[number], (v: string) => boolean> = {
    planYear: (v) => !!company.planYear && v.includes(company.planYear) && v.length <= company.planYear.length + 16,
    companyName: (v) => !!company.companyName && v.toLowerCase() === company.companyName.toLowerCase(),
    heading: (v) => !!company.heading && v.toLowerCase() === company.heading.toLowerCase(),
    subtitle: (v) => !!company.subtitle && v.toLowerCase() === company.subtitle.toLowerCase()
  };
  for (const role of TEXT_ONLY_ROLES) {
    if (els.some((e) => e.role === role && isText(e))) continue;
    const candidate = els.find(
      (e) => isText(e) && (e.role == null || e.role === "generic") && typeof e.value === "string" && matches[role](e.value.trim())
    );
    if (candidate) candidate.role = role;
  }
  return els;
}

/** Max opacity of a tint across a photo the user or the app specifically chose. */
const PINNED_PHOTO_MAX_TINT = 0.18;

/** Max opacity of an overlay covering half the page or more. */
const LARGE_OVERLAY_MAX_OPACITY = 0.35;

export interface NormalizeOptions {
  /** Photo to use on this cover instead of the AI's selection. */
  coverPhoto?: CoverPhoto | null;
  /** The user explicitly asked for no photo. */
  noPhoto?: boolean;
}

type PlacedPhoto = Pick<ImageElement, "src"> & Partial<Pick<ImageElement, "stockImageId" | "focalPoint" | "photoSource">>;

function placedFromStock(stock: StockImage | null | undefined): PlacedPhoto | null {
  return stock ? { src: stock.src, stockImageId: stock.id, focalPoint: stock.focalPoint } : null;
}

/** Turns a client-supplied cover photo into what goes on the page. Catalog
 * photos are re-resolved by id, and anything else must be our image proxy or
 * an uploaded data URL, so a request can't put an arbitrary URL on a cover. */
function resolveCoverPhoto(photo: CoverPhoto | null | undefined): PlacedPhoto | null {
  if (!photo) return null;
  if (photo.provider === "library") return placedFromStock(resolveStockImage(photo.stockImageId ?? ""));
  if (!/^(\/api\/photos\/image\?|data:image\/)/.test(photo.src)) return null;
  return {
    src: photo.src,
    stockImageId: null,
    focalPoint: photo.focalPoint,
    photoSource: {
      provider: photo.provider,
      providerId: photo.providerId,
      title: photo.title,
      watermarked: photo.watermarked
    }
  };
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

function safeEnum<T extends string>(
  value: unknown,
  schema: { safeParse: (v: unknown) => { success: boolean } },
  fallback: T
): T {
  return schema.safeParse(value).success ? (value as T) : fallback;
}

/**
 * This is THE boundary between "AI decides where/how" and "the app decides
 * what." Raw AI JSON is parsed loosely (aiDesignDocumentSchema — everything
 * optional), then:
 *
 *   1. Every element is coerced into a valid, fully-populated PageElement
 *      (missing fields get sane defaults, invalid enums/colors fall back).
 *   2. For REQUIRED_ROLES (companyLogo, companyName, heading, planYear):
 *      the *content* fields (value/src) are overwritten with real
 *      CompanyData, regardless of what the AI proposed. The AI's chosen
 *      position/size/styling is preserved (then clamped for safety).
 *   3. Any required role the AI omitted entirely is inserted using a
 *      template default (lib/design/defaults.ts).
 *   4. Duplicate ids are de-duplicated.
 *   5. Every element is clamped to stay within page bounds and above the
 *      minimum readable font size.
 *   6. Image `src` is NEVER taken from the AI directly — it is only ever
 *      set by resolving `stockImageId` against the local catalog
 *      (lib/design/stockImages.ts) or by business-data injection
 *      (companyLogo). An unresolvable/omitted image ends up with no `src`
 *      and is dropped rather than rendered as an empty box.
 *   7. A `role: "background"` shape is always forced to the bottom of the
 *      stack (zIndex -1), regardless of what the AI gave it — otherwise an
 *      opaque full-page background listed after text in the AI's JSON (with
 *      no explicit zIndex) would inherit a higher fallback zIndex than that
 *      text and silently paint over it.
 *   8. Decorative accent shapes AND the backgroundImage photo itself are
 *      pushed behind any required/critical content (logo/heading/
 *      companyName/planYear/subtitle) they overlap — see
 *      qualityChecks.preventDecorativeOcclusion. Without the
 *      backgroundImage half of this, a full-page photo with no explicit
 *      zIndex could render on top of the logo and all text, hiding them
 *      completely — found via live testing, not theoretical.
 *   9. Text elements are checked against whatever shape actually renders
 *      behind them (not just the bare page background) and recolored to
 *      white/near-black if the AI's chosen color would be unreadable —
 *      see qualityChecks.autoFixTextContrast.
 *  10. The companyLogo element gets three unconditional corrections, not
 *      just its `src`: `fit` is forced to "contain" (never crops), size is
 *      clamped to a sane range, and position is kept a full safe margin
 *      inside every edge — see qualityChecks.normalizeLogoElement.
 *  11. If the prompt clearly asks for photography/imagery but nothing the
 *      AI produced resolved to a real stock photo, one is selected
 *      deterministically (lib/design/stockImages.ts) and inserted as a
 *      full-bleed backdrop rather than leaving the cover photo-free.
 *  12. At most MAX_DECORATIVE_SHAPES `role: "decorative"` elements survive
 *      — see qualityChecks.capDecorativeShapes.
 *  13. Text fontSize is clamped per-role to lib/design/typography.ts's
 *      ROLE_FONT_BOUNDS unconditionally — the heading can never shrink to
 *      a small annotation regardless of what the AI proposes.
 *  14. companyLogo sizing uses the logo's real aspect ratio when known
 *      (CompanyData.logoAspectRatio, captured at upload time) rather than
 *      independently clamping width/height, so it gets a visually
 *      substantial, correctly-proportioned size instead of merely
 *      "somewhere inside the min/max bounds."
 *  15. `role: "overlay"` shape opacity is clamped to [0.15, 0.45] — an
 *      overlay near-opaque over a same-hue photo visually collapses the
 *      whole composition into a flat color block (qualityChecks.
 *      clampOverlayOpacity).
 *  16. Any critical text sitting directly over a photo with no shape
 *      between them gets a protective panel inserted automatically
 *      (qualityChecks.ensurePhotoTextProtection) before the contrast fix
 *      in step 9 runs — text over photography is never left unprotected.
 *
 * The result is passed through the STRICT zod schema before being trusted
 * anywhere else in the app.
 */
export function normalizeAiDesign(
  raw: AiDesignDocument,
  company: CompanyData,
  pageType: PageType,
  /** The user's original free-text design prompt. Used only for the
   * "strongly prefer a matching photo" safety net below — never for
   * anything business-data-related. Optional/defaulted so existing call
   * sites and tests that don't care about that safety net keep compiling. */
  prompt: string = "",
  options: NormalizeOptions = {}
): DesignDocument {
  const width = raw.page?.width && raw.page.width > 0 ? raw.page.width : PAGE_WIDTH;
  const height = raw.page?.height && raw.page.height > 0 ? raw.page.height : PAGE_HEIGHT;
  const backgroundColor = safeColor(raw.page?.backgroundColor, "#ffffff");

  const primaryColor = safeColor(raw.design?.primaryColor, company.primaryColor || FALLBACK_COLOR);
  const secondaryColors = Array.isArray(raw.design?.secondaryColors)
    ? raw.design!.secondaryColors!.filter((c) => hexColorSchema.safeParse(c).success)
    : [];

  const seenIds = new Set<string>();
  const seenRoles = new Set<ElementRole>();
  const elements: PageElement[] = [];

  for (const rawEl of repairRoleMixups(raw.elements ?? [], company)) {
    const role = safeEnum<ElementRole>(rawEl.role, elementRoleSchema, "generic");
    // A "backgroundImage" is a photo slot by definition. Live testing caught
    // the AI emitting it as `type: "shape"` (a solid placeholder rectangle
    // where the photo should go), which rendered as exactly the "empty
    // colored rectangle" the client reported. Coercing it to an image means
    // it either resolves to a real stock photo, gets filled by the fallback
    // below, or is dropped — never rendered as a flat color block.
    const type: ElementType =
      role === "backgroundImage" ? "image" : safeEnum<ElementType>(rawEl.type, elementTypeSchema, "shape");

    let id = typeof rawEl.id === "string" && rawEl.id.length > 0 ? rawEl.id : uuid();
    if (seenIds.has(id)) id = uuid();
    seenIds.add(id);

    const base = {
      id,
      role,
      x: typeof rawEl.x === "number" ? rawEl.x : 48,
      y: typeof rawEl.y === "number" ? rawEl.y : 48,
      width: typeof rawEl.width === "number" && rawEl.width > 0 ? rawEl.width : 200,
      height: typeof rawEl.height === "number" && rawEl.height > 0 ? rawEl.height : 60,
      rotation: typeof rawEl.rotation === "number" ? rawEl.rotation : 0,
      opacity:
        typeof rawEl.opacity === "number" ? Math.min(Math.max(rawEl.opacity, 0), 1) : 1,
      // A full-page "background" shape must always render at the very
      // bottom, regardless of where the AI happened to list it in its JSON
      // or what zIndex it gave. Without this, a background element listed
      // AFTER text elements (with no explicit zIndex) would inherit a
      // higher fallback zIndex than that text — via `elements.length` below
      // — and silently paint over the heading/plan-year/company-name text
      // that's still correctly present underneath. Every other role keeps
      // the AI's explicit zIndex, or falls back to array position.
      zIndex: role === "background" ? -1 : typeof rawEl.zIndex === "number" ? rawEl.zIndex : elements.length,
      // "editable" gates move/resize/restyle/retext/replace in the canvas —
      // required-role elements stay editable (a user can still fix a typo
      // or restyle the plan-year badge). Deletion of required roles is
      // blocked separately, by role membership, so the booklet can never
      // end up missing a mandatory field. See REQUIRED_ROLES usage in
      // components/layers/LayersPanel.tsx and PropertiesPanel.tsx.
      editable: rawEl.editable ?? true,
      locked: false
    };

    let element: PageElement;
    if (type === "text") {
      const defaultFontSizeByRole: Partial<Record<ElementRole, number>> = {
        heading: 48,
        companyName: 24,
        subtitle: 18,
        planYear: 20
      };
      const rawFontSize =
        typeof rawEl.fontSize === "number" ? rawEl.fontSize : defaultFontSizeByRole[role] ?? 16;
      element = {
        ...base,
        type: "text",
        value: typeof rawEl.value === "string" ? rawEl.value : "",
        fontFamily: typeof rawEl.fontFamily === "string" ? rawEl.fontFamily : company.fontFamily,
        // Role-based bounds are enforced unconditionally here — see
        // lib/design/typography.ts. This is what stops the AI from
        // producing a heading that reads as a small annotation on a large
        // page: "font size appropriate for this role" is never left to the
        // model's judgment alone, same as every other business-critical
        // sizing decision in this file.
        fontSize: clampFontSizeForRole(role, rawFontSize),
        fontWeight: typeof rawEl.fontWeight === "number" ? rawEl.fontWeight : 400,
        color: safeColor(rawEl.color, "#111111"),
        align: safeEnum(rawEl.align, textAlignSchema, "left" as const),
        lineHeight: typeof rawEl.lineHeight === "number" ? rawEl.lineHeight : 1.2
      };
    } else if (type === "image") {
      // The AI's `src` is NEVER trusted — it could be an invented/external
      // URL. The only legitimate sources of a real `src` are: (a) the
      // companyLogo injection below, or (b) resolving `stockImageId`
      // against the local catalog, right here. Anything else stays empty
      // and gets dropped by the "no empty image boxes" pass at the end of
      // this function.
      let resolvedSrc = "";
      let resolvedStockImageId: string | null = null;
      let resolvedFocalPoint: { x: number; y: number } | undefined;

      const requestedStockId =
        typeof rawEl.stockImageId === "string" && rawEl.stockImageId.length > 0 ? rawEl.stockImageId : null;
      if (requestedStockId) {
        const stock = resolveStockImage(requestedStockId);
        if (stock) {
          resolvedSrc = stock.src;
          resolvedStockImageId = stock.id;
          resolvedFocalPoint = stock.focalPoint;
        }
        // else: id doesn't exist in the catalog — silently drop it rather
        // than rendering a broken image. Never invent a fallback path.
      }

      const rawFocal = rawEl.focalPoint as { x?: number; y?: number } | undefined;
      if (rawFocal && typeof rawFocal.x === "number" && typeof rawFocal.y === "number") {
        resolvedFocalPoint = { x: clamp01(rawFocal.x), y: clamp01(rawFocal.y) };
      }

      element = {
        ...base,
        type: "image",
        src: resolvedSrc,
        // A photo slot always fills its frame: "contain" left a portrait
        // photo as a thin strip in a landscape slot. (Logos are forced to
        // "contain" separately — see normalizeLogoElement.)
        fit: role === "backgroundImage" ? "cover" : safeEnum(rawEl.fit, imageFitSchema, "cover" as const),
        borderRadius: typeof rawEl.borderRadius === "number" ? rawEl.borderRadius : 0,
        stockImageId: resolvedStockImageId,
        focalPoint: resolvedFocalPoint
      };
    } else if (type === "line") {
      element = {
        ...base,
        type: "line",
        color: safeColor(rawEl.color, primaryColor),
        strokeWidth: typeof rawEl.strokeWidth === "number" ? rawEl.strokeWidth : 4
      };
    } else {
      element = {
        ...base,
        type: "shape",
        shape: safeEnum(rawEl.shape, shapeKindSchema, "rect" as const),
        fill: safeColor(rawEl.fill, primaryColor),
        stroke: rawEl.stroke && hexColorSchema.safeParse(rawEl.stroke).success ? rawEl.stroke : undefined,
        strokeWidth: typeof rawEl.strokeWidth === "number" ? rawEl.strokeWidth : 0,
        borderRadius: typeof rawEl.borderRadius === "number" ? rawEl.borderRadius : 0
      };
      // An overlay near-opaque over a photo visually collapses the whole
      // composition into a flat color block — see clampOverlayOpacity's
      // docstring; this was the root cause of "the hero image looks like
      // an empty colored rectangle" reported from live testing.
      if (role === "overlay") {
        element = clampOverlayOpacity(element);
        // A wash over most of the page is capped lower still: at 0.5 brand
        // blue over a whole photo the cover read as one flat blue sheet.
        // Text no longer depends on it — small labels and titles over a
        // photo get their own panels (ensurePhotoTextProtection).
        if (element.width * element.height >= 0.5 * width * height) {
          element = { ...element, opacity: Math.min(element.opacity, LARGE_OVERLAY_MAX_OPACITY) };
        }
      }
    }

    // --- Business-data injection: the AI never gets the last word here.
    // Content is overwritten from CompanyData; the element stays editable
    // afterwards so a human can still tweak it in the canvas. ---
    if (role === "companyLogo" && element.type === "image") {
      // Bounds/fit are corrected here too, not just content — see
      // normalizeLogoElement's docstring for why "cover" (the AI's most
      // common omission-default) crops the logo and "contain" never does.
      element = normalizeLogoElement({ ...element, src: company.logoUrl }, width, height, company.logoAspectRatio);
    }
    if (role === "companyName" && element.type === "text") {
      element = { ...element, value: company.companyName };
    }
    if (role === "heading" && element.type === "text") {
      element = { ...element, value: company.heading };
    }
    if (role === "planYear" && element.type === "text") {
      element = { ...element, value: `${company.planYear} Plan Year` };
    }
    if (role === "subtitle" && element.type === "text") {
      // Business data, like the others: the app's subtitle, never the AI's
      // own text (Qwen has returned an empty subtitle, leaving a blank gap).
      // No subtitle entered → no subtitle element.
      if (!company.subtitle?.trim()) continue;
      element = { ...element, value: company.subtitle };
    }

    if (REQUIRED_ROLES.includes(role)) {
      if (seenRoles.has(role)) {
        // AI produced a duplicate required role (e.g. a second "footer"
        // logo). Business data appears exactly once, so the extra copy is
        // dropped — demoting it to "generic" kept the injected logo/text and
        // printed it twice.
        continue;
      } else {
        seenRoles.add(role);
      }
    }

    elements.push(clampElementToPage(element, width, height));
  }

  // Insert any required role the AI dropped entirely.
  for (const role of REQUIRED_ROLES) {
    if (!seenRoles.has(role)) {
      elements.push(defaultElementForRole(role, company));
      seenRoles.add(role);
    }
  }

  // Guarantee at least a plain white background shape so the page never
  // renders as literally blank if the AI returned zero decorative elements.
  if (elements.every((e) => e.role !== "background")) {
    elements.unshift(defaultBackgroundElement(company));
  }

  // Strongly prefer a matching stock photo when the prompt clearly asks for
  // imagery (people/employees/family/healthcare professionals/etc. — see
  // lib/design/stockImages.ts tags) but the AI's own response ended up with
  // no photo anyway — whether it omitted the element entirely or explicitly
  // set stockImageId: null. Qwen remains the primary selector: this only
  // fires when nothing it produced resolved to a real image. Inserted as a
  // full-bleed backdrop at a very low zIndex (just above the base
  // background) so it never disturbs whatever the AI already positioned —
  // autoFixTextContrast (below) then re-checks any text against this new
  // effective background, exactly as it would for an AI-placed photo.
  // A photo the user chose (or the per-company pick) outranks whatever the AI
  // selected, and "no photo" removes the AI's photo and its tint. Only the
  // AI's first photo slot is kept, to be filled below.
  const pinnedPhoto = resolveCoverPhoto(options.coverPhoto);
  if (options.noPhoto || pinnedPhoto) {
    let slotKept = false;
    for (let i = 0; i < elements.length; i++) {
      const e = elements[i];
      if (options.noPhoto && e.role === "overlay") {
        elements.splice(i--, 1);
      } else if (e.type === "image" && e.role === "backgroundImage") {
        if (options.noPhoto || slotKept) elements.splice(i--, 1);
        else elements[i] = { ...e, src: "", stockImageId: null };
        slotKept = true;
      }
    }
  }

  const hasResolvedPhoto = elements.some((e) => e.type === "image" && e.role === "backgroundImage" && e.src);
  const emptyPhotoSlotIndex = elements.findIndex(
    (e) => e.type === "image" && e.role === "backgroundImage" && !e.src
  );
  if (!hasResolvedPhoto && !options.noPhoto) {
    const fallbackImage = pinnedPhoto ?? placedFromStock(pickStockImageForPrompt(prompt));
    if (fallbackImage && emptyPhotoSlotIndex !== -1) {
      // The AI laid out a photo slot (e.g. a framed photo in the "brand
      // field + framed photo" family) but didn't attach a valid stock id.
      // Fill that slot in place rather than adding a full-page photo, so
      // the composition it designed is kept.
      const slot = elements[emptyPhotoSlotIndex];
      if (slot.type === "image") {
        elements[emptyPhotoSlotIndex] = {
          ...slot,
          src: fallbackImage.src,
          fit: "cover",
          stockImageId: fallbackImage.stockImageId,
          focalPoint: fallbackImage.focalPoint,
          photoSource: fallbackImage.photoSource
        };
      }
    } else if (fallbackImage && photoBlockFor(elements, width, height)) {
      // A full-bleed photo behind a block-heavy layout would be almost
      // entirely hidden by the opaque blocks (seen in testing: ~80% covered).
      // Put the photo INTO the largest block instead, tinted with that
      // block's own color — the "color block + photo" look from the
      // reference covers. preventDecorativeOcclusion (below) still keeps it
      // under any text the block holds.
      const block = photoBlockFor(elements, width, height)!;
      const { x, y, width: w, height: h, zIndex } = block;
      elements.push({
        id: uuid(),
        type: "image",
        role: "backgroundImage",
        x,
        y,
        width: w,
        height: h,
        rotation: 0,
        opacity: 1,
        zIndex: zIndex + 0.01,
        editable: true,
        locked: false,
        src: fallbackImage.src,
        fit: "cover",
        borderRadius: 0,
        stockImageId: fallbackImage.stockImageId,
        focalPoint: fallbackImage.focalPoint,
        photoSource: fallbackImage.photoSource
      });
      elements.push({
        id: uuid(),
        type: "shape",
        role: "overlay",
        x,
        y,
        width: w,
        height: h,
        rotation: 0,
        opacity: 0.45,
        zIndex: zIndex + 0.02,
        editable: true,
        locked: false,
        shape: "rect",
        fill: block.type === "shape" ? block.fill : primaryColor,
        strokeWidth: 0,
        borderRadius: 0
      });
    } else if (fallbackImage) {
      elements.push({
        id: uuid(),
        type: "image",
        role: "backgroundImage",
        x: 0,
        y: 0,
        width,
        height,
        rotation: 0,
        opacity: 1,
        zIndex: -0.5,
        editable: true,
        locked: false,
        src: fallbackImage.src,
        fit: "cover",
        borderRadius: 0,
        stockImageId: fallbackImage.stockImageId,
        focalPoint: fallbackImage.focalPoint,
        photoSource: fallbackImage.photoSource
      });
      elements.push({
        id: uuid(),
        type: "shape",
        role: "overlay",
        x: 0,
        y: 0,
        width,
        height,
        rotation: 0,
        opacity: 0.3,
        zIndex: -0.25,
        editable: true,
        locked: false,
        shape: "rect",
        fill: primaryColor,
        strokeWidth: 0,
        borderRadius: 0
      });
    }
  }

  // Several page-size tints stacked over the same photo (Qwen's own
  // "gradientOverlay" plus another wash) multiply into one heavy color
  // sheet. Keep only the strongest of them.
  const largeOverlays = elements.filter(
    (e) => e.type === "shape" && e.role === "overlay" && e.width * e.height >= 0.5 * width * height
  );
  if (largeOverlays.length > 1) {
    const keep = largeOverlays.reduce((a, b) => (b.opacity > a.opacity ? b : a));
    for (let i = elements.length - 1; i >= 0; i--) {
      if (largeOverlays.includes(elements[i]) && elements[i] !== keep) elements.splice(i, 1);
    }
  }

  // A "generic" shape is decoration, whatever made it one (an element with no
  // type comes through as a shape), so every decorative rule applies to it.
  for (let i = 0; i < elements.length; i++) {
    const e = elements[i];
    if (e.type === "shape" && e.role === "generic") elements[i] = { ...e, role: "decorative" };
  }

  // A photo someone picked should look like that photo: a heavy tint across
  // it (a gold wash in testing) defeats the choice. Text keeps its own panels.
  if (pinnedPhoto) {
    for (let i = 0; i < elements.length; i++) {
      const e = elements[i];
      if (e.role === "overlay" && e.width * e.height >= 0.25 * width * height) {
        elements[i] = { ...e, opacity: Math.min(e.opacity, PINNED_PHOTO_MAX_TINT) };
      }
    }
  }

  // The subtitle is business data, so an AI layout that left it out doesn't
  // get to drop it. It goes under the title; text fitting spaces it and the
  // title's card grows around it.
  const titleEl = elements.find((e) => e.role === "heading");
  if (company.subtitle?.trim() && titleEl?.type === "text" && !elements.some((e) => e.role === "subtitle")) {
    elements.push({
      id: uuid(),
      type: "text",
      role: "subtitle",
      x: titleEl.x,
      y: titleEl.y + titleEl.height + 8,
      width: titleEl.width,
      height: 30,
      rotation: 0,
      opacity: 1,
      zIndex: titleEl.zIndex + 0.01,
      editable: true,
      locked: false,
      value: company.subtitle,
      fontFamily: titleEl.fontFamily,
      fontSize: 18,
      fontWeight: 400,
      color: titleEl.color,
      align: titleEl.align,
      lineHeight: 1.3
    });
  }

  // Cover text comes from the app's business data only. A "generic" text is
  // something the AI wrote itself ("More Info", "Open Enrollment Now", a
  // repeated plan year) — invented content that the client never entered —
  // so it's dropped, together with the small pill/button shape holding it.
  const aiTexts = elements.filter((e) => e.type === "text" && e.role === "generic");
  const holdsOnly = (s: PageElement, t: PageElement) => {
    const cx = t.x + t.width / 2;
    const cy = t.y + t.height / 2;
    return (
      s.type === "shape" &&
      s.role === "decorative" &&
      cx >= s.x && cx <= s.x + s.width && cy >= s.y && cy <= s.y + s.height &&
      s.width * s.height <= 4 * Math.max(1, t.width * t.height)
    );
  };
  const dedupedElements = elements.filter(
    (e) => !aiTexts.includes(e) && !aiTexts.some((t) => holdsOnly(e, t))
  );

  // Cap decorative clutter before computing occlusion, so we're not doing
  // z-order work for shapes that are about to be dropped anyway.
  const cappedElements = capDecorativeShapes(dedupedElements);

  // Never render an empty image box. A decorative/background image element
  // that ended up with no resolvable src (invalid/omitted stockImageId, no
  // upload) is worse than not having the element at all — drop it. Required
  // roles (companyLogo) always have a src injected above, so this can never
  // remove business-critical content.
  const withoutEmptyImages = cappedElements.filter(
    (el) => !(el.type === "image" && !el.src && !REQUIRED_ROLES.includes(el.role))
  );

  // Never let a decorative accent shape render on top of the logo/heading/
  // company name/plan year/subtitle it happens to overlap — an oversized or
  // misplaced decorative shape should sit behind that content, not obscure
  // it. Runs before the contrast fix below so that pass sees the corrected
  // z-order when deciding what's actually behind each piece of text.
  // Size every text box to its actual wrapped content and push what sits
  // below a grown box out of the way — the AI's box sizes are guesses, and
  // the canvas clips overflow. See lib/design/textFit.ts.
  const withFittedText = dropEmptyPills(fitTextElements(withoutEmptyImages, width, height));

  const withCorrectedOcclusion = sendAccentsBehindCards(keepPhotosUnobstructed(preventDecorativeOcclusion(withFittedText)));

  // Guarantee a protective panel exists wherever critical text sits
  // directly over a photo with nothing between them — a photo's actual
  // pixel content can't be cheaply analyzed server-side, so this inserts
  // the layer rather than guessing a text color. See
  // qualityChecks.ensurePhotoTextProtection.
  // Make sure a text container (card/block/pill) reads as a distinct
  // surface from what's directly beneath it, before text contrast is
  // evaluated against it. See qualityChecks.separateStackedContainers.
  const withSeparatedContainers = separateStackedContainers(
    containTextInContainers(withCorrectedOcclusion, width, height),
    backgroundColor
  );

  const withPhotoProtection = ensurePhotoTextProtection(dropHardEdgedTints(withSeparatedContainers), primaryColor, width, height);

  // Auto-fix text that would otherwise be unreadable against an AI-chosen
  // overlay/background shape color (e.g. black heading text on a same-family
  // blue overlay) — including the protective panel just inserted above.
  // Runs last, once every shape's final fill and z-order is known.
  const finalElements = autoFixTextContrast(
    softenCards(ensureLogoLegibility(withPhotoProtection, primaryColor, backgroundColor, company.logoLightUrl), width, height),
    backgroundColor
  );

  const candidate = {
    version: "1.0",
    page: { type: pageType, width, height, backgroundColor },
    design: {
      style: typeof raw.design?.style === "string" ? raw.design.style : "modern corporate",
      primaryColor,
      secondaryColors: secondaryColors.length > 0 ? secondaryColors : [company.secondaryColor, "#ffffff"]
    },
    elements: finalElements
  };

  // Final strict pass — throws if something is still structurally invalid,
  // which should be unreachable given the coercion above, but guarantees
  // nothing downstream ever receives an untrusted shape.
  return designDocumentSchema.parse(candidate);
}
