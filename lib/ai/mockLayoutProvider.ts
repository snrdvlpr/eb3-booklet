import { LayoutGenerationProvider, LayoutGenerationRequest } from "@/lib/ai/layoutProvider";
import { AiDesignDocument } from "@/lib/validation/schema";
import { STYLE_KEYS, StyleKey, buildLayout, inferStyleFromPrompt } from "@/lib/design/styles";
import { pickStockImageForPrompt } from "@/lib/design/stockImages";
import { hashStringToSeed } from "@/lib/design/rng";

/**
 * Deterministic, zero-dependency layout generator. This is what runs when
 * LAYOUT_PROVIDER is not set to "qwen" (or the self-hosted vLLM server is
 * unreachable), so the whole workflow — including "AI design generation" —
 * is demoable with no external services or internal GPU server at all.
 *
 * "Reading" the prompt is intentionally simple keyword matching (see
 * inferStyleFromPrompt / pickStockImageForPrompt) rather than a real
 * language model, but the output shape is identical to what a real provider
 * returns, so swapping providers requires no changes anywhere else in the
 * app. This also demonstrates all three stock-image outcomes without
 * needing Qwen: a prompt matching a cataloged category/tag selects that
 * image, a photo-focused prompt with no tag match falls back to a photo-free
 * gradient composition, and non-photo styles never reference an image at all.
 */
export class MockLayoutProvider implements LayoutGenerationProvider {
  readonly name = "mock";

  async generate(request: LayoutGenerationRequest): Promise<AiDesignDocument> {
    const style = (request.style as StyleKey) ?? inferStyleFromPrompt(request.prompt, "modern-corporate");
    const seed = request.seed ?? hashStringToSeed(request.prompt + request.company.companyName);

    const stockImage = style === "photo-focused" ? pickStockImageForPrompt(request.prompt) : null;

    return buildLayout({ style, company: request.company, seed, stockImage });
  }

  async generateVariations(request: LayoutGenerationRequest, count: number): Promise<AiDesignDocument[]> {
    const baseSeed = hashStringToSeed(request.prompt + request.company.companyName);
    const preferredStyle = (request.style as StyleKey) ?? inferStyleFromPrompt(request.prompt, "modern-corporate");

    // Vary style across variations (starting with the inferred/preferred
    // one) so "Generate 3 Variations" shows meaningfully different designs
    // rather than three near-identical jitters of the same template.
    const otherStyles = STYLE_KEYS.filter((s) => s !== preferredStyle);
    const styleOrder: StyleKey[] = [preferredStyle, ...otherStyles];

    const docs: AiDesignDocument[] = [];
    for (let i = 0; i < count; i++) {
      const style = styleOrder[i % styleOrder.length];
      docs.push(
        await this.generate({
          ...request,
          style,
          seed: baseSeed + i * 7919
        })
      );
    }
    return docs;
  }
}
