import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { qwenChat } from "@/lib/ai/qwenChat";
import { GENERAL_INDUSTRY_ID, INDUSTRIES, getIndustry, guessIndustryFromName } from "@/lib/design/industries";

const requestSchema = z.object({ companyName: z.string().trim().min(1).max(200) });

const SYSTEM_PROMPT = `You classify US employers by industry, using only the company name.
Reply with exactly one id from the list and nothing else.
Reply "${GENERAL_INDUSTRY_ID}" if the name does not clearly point to one industry. Do not guess from a
name that could be anything, such as a surname or an invented word.

${INDUSTRIES.map((i) => `${i.id}: ${i.label}`).join("\n")}`;

export async function POST(req: NextRequest) {
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "A company name is required." }, { status: 400 });
  }
  const { companyName } = parsed.data;

  try {
    const answer = await qwenChat(SYSTEM_PROMPT, `Company name: ${companyName}`, {
      temperature: 0,
      maxTokens: 12,
      timeoutMs: 10000
    });
    const id = answer.toLowerCase().replace(/[^a-z-]/g, "");
    if (getIndustry(id)) return NextResponse.json({ industry: id, source: "ai" });
    console.error("[suggest-industry] unexpected answer:", answer);
  } catch (err) {
    console.error("[suggest-industry] Qwen unavailable, using name keywords:", err);
  }
  return NextResponse.json({ industry: guessIndustryFromName(companyName), source: "keywords" });
}
