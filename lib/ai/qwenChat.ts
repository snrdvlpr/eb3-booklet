/**
 * Small helper for one-off text questions to the self-hosted Qwen model (the
 * prompt helper and the industry guess). Server-side only. Throws when Qwen
 * isn't configured or doesn't answer; callers fall back to a non-AI result.
 */
export async function qwenChat(
  system: string,
  user: string,
  options: { temperature?: number; maxTokens?: number; timeoutMs?: number } = {}
): Promise<string> {
  const baseUrl = process.env.LLM_BASE_URL;
  const model = process.env.LLM_MODEL;
  if (process.env.LAYOUT_PROVIDER !== "qwen" || !baseUrl || !model) {
    throw new Error("Qwen is not configured");
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.LLM_API_KEY) headers.Authorization = `Bearer ${process.env.LLM_API_KEY}`;

  const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/chat/completions`, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(options.timeoutMs ?? 20000),
    body: JSON.stringify({
      model,
      temperature: options.temperature ?? 0.4,
      max_tokens: options.maxTokens ?? 200,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user }
      ]
    })
  });
  if (!res.ok) throw new Error(`vLLM chat/completions returned ${res.status}`);

  const json = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("Qwen response contained no message content");
  return content;
}
