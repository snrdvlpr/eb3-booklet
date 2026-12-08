import {
  BackgroundImageRequest,
  BackgroundImageResult,
  ImageGenerationProvider
} from "@/lib/ai/imageProvider";

/**
 * Generates a decorative gradient + soft shapes as an inline SVG data URL.
 * No network call, no API key — this is what keeps the whole app working
 * with zero external services configured. Only ever used for background
 * artwork, never for logo/text.
 */
export class MockImageProvider implements ImageGenerationProvider {
  readonly name = "mock";

  async generateBackground(request: BackgroundImageRequest): Promise<BackgroundImageResult> {
    const { primaryColor, secondaryColor } = request;
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="816" height="700" viewBox="0 0 816 700">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${secondaryColor}" />
      <stop offset="100%" stop-color="${primaryColor}" />
    </linearGradient>
  </defs>
  <rect width="816" height="700" fill="url(#g)" />
  <circle cx="680" cy="120" r="180" fill="#ffffff" opacity="0.08" />
  <circle cx="120" cy="560" r="220" fill="#ffffff" opacity="0.06" />
  <path d="M0 520 Q 408 420 816 540 L816 700 L0 700 Z" fill="#ffffff" opacity="0.10" />
</svg>`.trim();

    const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    return { src, provider: this.name };
  }
}
