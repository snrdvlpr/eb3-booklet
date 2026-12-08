export interface BackgroundImageRequest {
  style: string;
  primaryColor: string;
  secondaryColor: string;
  prompt: string;
}

export interface BackgroundImageResult {
  /** A `src` usable directly in an <img>/CSS background — a data URL for
   * the mock provider, or a hosted/base64 URL for a real image API. */
  src: string;
  provider: string;
}

/**
 * Abstraction over "something that produces decorative background artwork."
 * Implementations MUST NOT be asked to render company name, logo, plan
 * year, or any other business-critical text — see README section on
 * protecting business data from AI hallucination. Only style/color-derived
 * decorative imagery is in scope.
 */
export interface ImageGenerationProvider {
  readonly name: string;
  generateBackground(request: BackgroundImageRequest): Promise<BackgroundImageResult>;
}

let cachedProvider: ImageGenerationProvider | null = null;

/**
 * No external image-generation vendor is wired in — Qwen2.5-VL is a
 * vision-*language* model (it can read/describe images, not generate them),
 * and EB3 does not currently run a self-hosted image-generation service.
 * MockImageProvider (an inline SVG gradient, no network call) is the only
 * implementation in use. The ImageGenerationProvider interface is kept so a
 * future self-hosted image-generation backend can be dropped in here
 * without touching any call sites.
 */
export async function getImageProvider(): Promise<ImageGenerationProvider> {
  if (cachedProvider) return cachedProvider;
  const { MockImageProvider } = await import("@/lib/ai/mockImageProvider");
  cachedProvider = new MockImageProvider();
  return cachedProvider;
}
