import { AiDesignDocument, PageType } from "@/lib/validation/schema";
import { CompanyData } from "@/types/company";

export interface LayoutGenerationRequest {
  pageType: PageType;
  company: CompanyData;
  prompt: string;
  /** Optional explicit style key (from lib/design/styles.ts StyleKey). When
   * absent, the provider infers a style from the prompt. */
  style?: string;
  /** Changes the deterministic variation without changing the style. */
  seed?: number;
  /** Set when the cover photo is already decided (by the user or the
   * per-company pick), or the user asked for none. The AI then only designs
   * around it; it never receives a file path or URL. */
  photoBrief?: { title: string; orientation: "landscape" | "portrait" | "unknown" } | "none";
}

/**
 * Abstraction over "something that turns company data + a design prompt
 * into a structured page layout." Implementations MUST return raw,
 * untrusted JSON matching the loose AiDesignDocument shape — never HTML,
 * and never a flattened image. Callers are required to run the result
 * through lib/validation/normalize.ts before using it anywhere.
 */
export interface LayoutGenerationProvider {
  readonly name: string;
  generate(request: LayoutGenerationRequest): Promise<AiDesignDocument>;
  generateVariations(request: LayoutGenerationRequest, count: number): Promise<AiDesignDocument[]>;
}
