/**
 * Shared (browser + server) shapes for the cover photo chosen or found for a
 * design. `src` is always same-origin — a catalog path, a data URL from an
 * upload, or our /api/photos/image proxy — so the PDF exporter can draw it to
 * a canvas without CORS tainting it, and the browser never talks to a photo
 * provider directly.
 */
export type PhotoProviderId = "library" | "shutterstock" | "wikimedia" | "upload";

export interface CoverPhoto {
  src: string;
  title: string;
  provider: PhotoProviderId;
  /** The provider's own image id. Licensing a Shutterstock image needs this. */
  providerId?: string;
  /** Only for provider "library"; re-resolved through the catalog on the server. */
  stockImageId?: string | null;
  focalPoint?: { x: number; y: number };
  width?: number;
  height?: number;
  /** True for Shutterstock previews, which are watermarked until licensed. */
  watermarked?: boolean;
}

export interface PhotoSearchResult extends CoverPhoto {
  thumbSrc: string;
}

export interface PhotoSearchResponse {
  results: PhotoSearchResult[];
  /** Which outside source answered, or null if only our library was used. */
  provider: "shutterstock" | "wikimedia" | null;
  notice?: string;
  hasMore: boolean;
}

/** The user's choice for the next generation: a specific photo, explicitly no
 * photo, or null to let the app choose. */
export type CoverPhotoChoice = CoverPhoto | "none" | null;
