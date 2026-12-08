/**
 * Zod schemas for the EB3 page design document.
 *
 * This is the single source of truth for the shape of a "page" — the JSON
 * structure produced by an AI layout provider, edited in the canvas, and
 * exported to PDF/JSON. TypeScript types are inferred from these schemas so
 * runtime validation and compile-time types never drift apart.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/** Loose hex color matcher. AI output is untrusted, so we validate strictly
 * and fall back to a safe default when it doesn't match (see normalize.ts). */
export const hexColorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "must be a hex color");

/** Roles identify *what business meaning* an element carries. The AI may
 * place/style an element, but for "required" roles the app — not the AI —
 * supplies the actual content (see lib/validation/normalize.ts). */
export const elementRoleSchema = z.enum([
  "companyLogo",
  "companyName",
  "heading",
  "planYear",
  "subtitle",
  "background",
  "backgroundImage",
  "overlay",
  "decorative",
  "generic"
]);
export type ElementRole = z.infer<typeof elementRoleSchema>;

/** Roles that MUST be present on every generated page and whose content is
 * always injected/overwritten from application state, never from the AI. */
export const REQUIRED_ROLES: ElementRole[] = [
  "companyLogo",
  "companyName",
  "heading",
  "planYear"
];

export const elementTypeSchema = z.enum(["text", "image", "shape", "line"]);
export type ElementType = z.infer<typeof elementTypeSchema>;

export const imageFitSchema = z.enum(["cover", "contain", "fill"]);
export const textAlignSchema = z.enum(["left", "center", "right"]);
export const shapeKindSchema = z.enum(["rect", "ellipse", "triangle"]);

// ---------------------------------------------------------------------------
// Elements
// ---------------------------------------------------------------------------

const baseElementSchema = z.object({
  id: z.string().min(1),
  type: elementTypeSchema,
  role: elementRoleSchema.default("generic"),
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
  rotation: z.number().default(0),
  opacity: z.number().min(0).max(1).default(1),
  zIndex: z.number().default(0),
  /** Whether the user is allowed to delete this element in the editor.
   * Required-role elements are locked (non-deletable) to protect business
   * data, but remain movable/resizable/restylable. */
  editable: z.boolean().default(true),
  locked: z.boolean().default(false)
});

export const textElementSchema = baseElementSchema.extend({
  type: z.literal("text"),
  value: z.string(),
  fontFamily: z.string().default("Inter"),
  fontSize: z.number().min(6).max(200).default(16),
  fontWeight: z.number().min(100).max(900).default(400),
  color: hexColorSchema.default("#111111"),
  align: textAlignSchema.default("left"),
  lineHeight: z.number().min(0.8).max(3).default(1.2)
});
export type TextElement = z.infer<typeof textElementSchema>;

export const focalPointSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1)
});
export type FocalPoint = z.infer<typeof focalPointSchema>;

export const imageElementSchema = baseElementSchema.extend({
  type: z.literal("image"),
  src: z.string(),
  fit: imageFitSchema.default("cover"),
  borderRadius: z.number().min(0).default(0),
  /** Set only when `src` was resolved from the local stock-image catalog
   * (lib/design/stockImages.ts) — null/absent for uploaded or logo images.
   * Never trust this as a path; always re-resolve through the catalog. */
  stockImageId: z.string().nullable().optional(),
  /** Normalized (0-1) point to keep visible when `fit: "cover"` crops the
   * image — keeps faces/subjects in frame instead of always center-cropping. */
  focalPoint: focalPointSchema.optional(),
  /** Where a photo that isn't from the local catalog came from. `providerId`
   * is what's needed to license a Shutterstock image later. */
  photoSource: z
    .object({
      provider: z.enum(["shutterstock", "wikimedia", "upload"]),
      providerId: z.string().optional(),
      title: z.string(),
      watermarked: z.boolean().optional()
    })
    .optional()
});
export type ImageElement = z.infer<typeof imageElementSchema>;

export const shapeElementSchema = baseElementSchema.extend({
  type: z.literal("shape"),
  shape: shapeKindSchema.default("rect"),
  fill: hexColorSchema.default("#0A73E8"),
  stroke: hexColorSchema.optional(),
  strokeWidth: z.number().min(0).default(0),
  borderRadius: z.number().min(0).default(0),
  /** Fades to transparent away from `edge` instead of ending in a hard edge
   * (see lib/design/shapeFade.ts). Only meaningful on rect shapes. */
  fade: z
    .object({
      edge: z.enum(["top", "bottom"]),
      solidUntil: z.number().min(0).max(1)
    })
    .optional()
});
export type ShapeElement = z.infer<typeof shapeElementSchema>;

export const lineElementSchema = baseElementSchema.extend({
  type: z.literal("line"),
  color: hexColorSchema.default("#0A73E8"),
  strokeWidth: z.number().min(1).max(40).default(4)
});
export type LineElement = z.infer<typeof lineElementSchema>;

export const pageElementSchema = z.discriminatedUnion("type", [
  textElementSchema,
  imageElementSchema,
  shapeElementSchema,
  lineElementSchema
]);
export type PageElement = z.infer<typeof pageElementSchema>;

// ---------------------------------------------------------------------------
// Page + design document
// ---------------------------------------------------------------------------

export const pageTypeSchema = z.enum(["cover", "back"]);
export type PageType = z.infer<typeof pageTypeSchema>;

/** US Letter portrait at 96 DPI. Fixed canonical coordinate system — the
 * editor may render this scaled to fit the screen, but stored coordinates
 * always refer to this space. */
export const PAGE_WIDTH = 816;
export const PAGE_HEIGHT = 1056;

export const pageMetaSchema = z.object({
  type: pageTypeSchema,
  width: z.number().default(PAGE_WIDTH),
  height: z.number().default(PAGE_HEIGHT),
  backgroundColor: hexColorSchema.default("#ffffff")
});

export const designMetaSchema = z.object({
  style: z.string().default("modern corporate"),
  primaryColor: hexColorSchema.default("#0A73E8"),
  secondaryColors: z.array(hexColorSchema).default(["#ffffff", "#DCEEFF"])
});

export const designDocumentSchema = z.object({
  version: z.string().default("1.0"),
  page: pageMetaSchema,
  design: designMetaSchema,
  elements: z.array(pageElementSchema)
});
export type DesignDocument = z.infer<typeof designDocumentSchema>;

/** Loose schema used ONLY to parse raw AI output. Every field is `.nullish()`
 * (optional AND nullable) and unknown keys are stripped/passed through —
 * this schema intentionally accepts more than the strict one so we can
 * normalize/clamp/repair before the value ever reaches strict validation.
 *
 * `.nullish()` (not just `.optional()`) matters in practice: models
 * routinely emit `"stroke": null` / `"strokeWidth": null` etc. for a field
 * they consider "not applicable" rather than omitting the key entirely —
 * that's a perfectly reasonable way to express "no value," but a plain
 * `.optional()` field rejects an explicit `null`, which previously threw
 * out an otherwise-valid response over one cosmetic field. normalize.ts's
 * `typeof rawEl.x === "..."` checks already treat `null` the same as
 * "absent" and fall back to a default, so relaxing this here is safe. */
export const aiElementSchema = z
  .object({
    id: z.string().nullish(),
    type: z.string().nullish(),
    role: z.string().nullish(),
    x: z.number().nullish(),
    y: z.number().nullish(),
    width: z.number().nullish(),
    height: z.number().nullish(),
    rotation: z.number().nullish(),
    opacity: z.number().nullish(),
    zIndex: z.number().nullish(),
    editable: z.boolean().nullish(),
    value: z.string().nullish(),
    fontFamily: z.string().nullish(),
    fontSize: z.number().nullish(),
    fontWeight: z.number().nullish(),
    color: z.string().nullish(),
    align: z.string().nullish(),
    lineHeight: z.number().nullish(),
    src: z.string().nullish(),
    fit: z.string().nullish(),
    borderRadius: z.number().nullish(),
    /** Only a catalog id is ever trusted (see lib/design/stockImages.ts) —
     * `null` explicitly means "no photography for this element." */
    stockImageId: z.string().nullish(),
    focalPoint: z.object({ x: z.number().nullish(), y: z.number().nullish() }).nullish(),
    shape: z.string().nullish(),
    fill: z.string().nullish(),
    stroke: z.string().nullish(),
    strokeWidth: z.number().nullish()
  })
  .passthrough();

export const aiDesignDocumentSchema = z.object({
  version: z.string().nullish(),
  page: z
    .object({
      type: z.string().nullish(),
      width: z.number().nullish(),
      height: z.number().nullish(),
      backgroundColor: z.string().nullish()
    })
    .nullish(),
  design: z
    .object({
      style: z.string().nullish(),
      primaryColor: z.string().nullish(),
      secondaryColors: z.array(z.string()).nullish()
    })
    .nullish(),
  elements: z.array(aiElementSchema).nullish()
});
export type AiDesignDocument = z.infer<typeof aiDesignDocumentSchema>;
