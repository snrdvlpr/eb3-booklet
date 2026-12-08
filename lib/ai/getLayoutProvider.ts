import { LayoutGenerationProvider } from "@/lib/ai/layoutProvider";
import { MockLayoutProvider } from "@/lib/ai/mockLayoutProvider";

const mock = new MockLayoutProvider();

/**
 * Server-side-only factory. Returns QwenLayoutProvider (EB3's self-hosted
 * Qwen2.5-VL model, served via vLLM's OpenAI-compatible API) when
 * LAYOUT_PROVIDER=qwen, otherwise MockLayoutProvider — the app must work
 * end-to-end with no LLM configured at all. No external AI vendor
 * (Anthropic/OpenAI/Gemini/etc.) is ever used at runtime.
 *
 * Call sites should still be prepared for the Qwen call to fail (network,
 * malformed JSON, the GPU box being down) and fall back to the mock
 * provider rather than breaking the generation flow — see
 * app/api/generate-layout/route.ts.
 */
export async function getLayoutProvider(): Promise<LayoutGenerationProvider> {
  if (process.env.LAYOUT_PROVIDER === "qwen") {
    try {
      const { QwenLayoutProvider } = await import("@/lib/ai/qwenLayoutProvider");
      return new QwenLayoutProvider();
    } catch (err) {
      // Misconfiguration (missing LLM_BASE_URL/LLM_MODEL) — fall back to mock
      // immediately rather than throwing before route.ts's own try/catch
      // (which only guards the generate() call, not provider construction).
      console.error("[getLayoutProvider] failed to construct QwenLayoutProvider, using mock:", err);
      return mock;
    }
  }
  return mock;
}

export function getMockLayoutProvider(): LayoutGenerationProvider {
  return mock;
}
