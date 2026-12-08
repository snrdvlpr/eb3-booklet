import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { qwenChat } from "@/lib/ai/qwenChat";
import { getIndustry } from "@/lib/design/industries";

const requestSchema = z.object({
  idea: z.string().trim().min(1).max(1000),
  industry: z.string().optional()
});

const SYSTEM_PROMPT = `You help HR and benefits staff describe the cover of an employee benefits booklet.
Turn their rough idea into a clear design brief for a layout AI.

Write 2 or 3 plain sentences, 60 words at most, covering:
- the overall mood
- whether to use a photo, and what it should show, or that no photo is wanted
- how the title should sit on the page (for example on a solid card over the photo)
- how to use the company's brand colors (say "brand colors"; never name a color, texture or material
  yourself unless the user did)

Keep what the user asked for and do not contradict it. Do not name the company, a year, a font, or
exact sizes, and do not invent facts about the company. Reply with the brief only: no heading, no
quotes, no list.`;

function templatePrompt(idea: string): string {
  const cleaned = idea.replace(/[.!\s]+$/, "");
  return `Professional employee benefits cover: ${cleaned}. Use the company's brand colors, a large and clear title, and a clean, balanced layout.`;
}

/** Trims the things models add even when told not to. */
function cleanBrief(text: string): string {
  return text
    .replace(/^["'\s]+|["'\s]+$/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 600);
}

export async function POST(req: NextRequest) {
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Type your idea first." }, { status: 400 });
  }
  const { idea, industry } = parsed.data;
  const industryLabel = getIndustry(industry)?.label;

  try {
    const context = industryLabel ? `Company industry: ${industryLabel}\n` : "";
    const brief = cleanBrief(await qwenChat(SYSTEM_PROMPT, `${context}Rough idea: ${idea}`, { temperature: 0.5 }));
    if (brief) return NextResponse.json({ prompt: brief, source: "ai" });
  } catch (err) {
    console.error("[improve-prompt] Qwen unavailable, using template:", err);
  }
  return NextResponse.json({ prompt: templatePrompt(idea), source: "template" });
}
