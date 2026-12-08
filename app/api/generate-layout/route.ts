import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getLayoutProvider, getMockLayoutProvider } from "@/lib/ai/getLayoutProvider";
import { LayoutGenerationProvider, LayoutGenerationRequest } from "@/lib/ai/layoutProvider";
import { getIndustry } from "@/lib/design/industries";
import { pickStockImageForPrompt, promptExplicitlyRequestsNoPhoto } from "@/lib/design/stockImages";
import { autoPickCoverPhotos } from "@/lib/photos/search";
import { CoverPhoto } from "@/lib/photos/types";
import { normalizeAiDesign } from "@/lib/validation/normalize";
import { runQualityChecks } from "@/lib/validation/qualityChecks";
import { pageTypeSchema } from "@/lib/validation/schema";

const companySchema = z.object({
  companyName: z.string().min(1),
  logoUrl: z.string().min(1),
  logoAspectRatio: z.number().positive().optional(),
  logoLightUrl: z.string().min(1).optional(),
  industry: z.string().optional(),
  planYear: z.string().min(1),
  primaryColor: z.string(),
  secondaryColor: z.string(),
  fontFamily: z.string(),
  heading: z.string(),
  subtitle: z.string()
});

const coverPhotoSchema = z.object({
  src: z.string().min(1),
  title: z.string().max(500),
  provider: z.enum(["library", "shutterstock", "wikimedia", "upload"]),
  providerId: z.string().optional(),
  stockImageId: z.string().nullish(),
  focalPoint: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  watermarked: z.boolean().optional()
});

const requestSchema = z.object({
  pageType: pageTypeSchema.default("cover"),
  company: companySchema,
  prompt: z.string().default(""),
  style: z.string().optional(),
  variationCount: z.number().min(1).max(6).default(1),
  coverPhoto: coverPhotoSchema.nullish(),
  noPhoto: z.boolean().default(false)
});

function orientationOf(photo: CoverPhoto): "landscape" | "portrait" | "unknown" {
  if (!photo.width || !photo.height) return "unknown";
  return photo.width >= photo.height ? "landscape" : "portrait";
}

/**
 * Decides each layout's photo before the AI runs. A photo the user chose wins.
 * Otherwise each company gets its own pick for its industry, unless the prompt
 * rules that out: it asks for no photo, or names a different subject (a
 * hospital's "family picnic" cover should show families).
 */
async function decideCoverPhotos(
  chosen: CoverPhoto | null | undefined,
  noPhoto: boolean,
  company: z.infer<typeof companySchema>,
  prompt: string,
  count: number
): Promise<CoverPhoto[]> {
  if (noPhoto) return [];
  if (chosen) return Array.from({ length: count }, () => chosen);
  if (promptExplicitlyRequestsNoPhoto(prompt)) return [];

  const industry = getIndustry(company.industry);
  if (!industry) return [];
  const promptSubject = pickStockImageForPrompt(prompt);
  if (promptSubject && !industry.libraryCategories.includes(promptSubject.category)) return [];
  return autoPickCoverPhotos(industry.id, company.companyName, count);
}

/**
 * The ONLY place layout AI is invoked from. Keeping this server-side means
 * LLM_BASE_URL/LLM_MODEL/LLM_API_KEY never reach the browser (see
 * lib/ai/qwenLayoutProvider.ts) — the client never talks to the self-hosted
 * vLLM server directly.
 *
 * Every raw provider result is passed through normalizeAiDesign before
 * leaving this route — the browser never sees un-normalized AI output.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { pageType, company, prompt, style, variationCount, coverPhoto, noPhoto } = parsed.data;

  const photos = await decideCoverPhotos(coverPhoto, noPhoto, company, prompt, variationCount);
  const request: LayoutGenerationRequest = {
    pageType,
    company,
    prompt,
    style,
    photoBrief: noPhoto
      ? "none"
      : photos[0]
        ? { title: photos[0].title, orientation: orientationOf(photos[0]) }
        : undefined
  };

  const run = (p: LayoutGenerationProvider) =>
    variationCount > 1 ? p.generateVariations(request, variationCount) : p.generate(request).then((doc) => [doc]);

  let provider = await getLayoutProvider();
  let usedProvider = provider.name;

  let rawDocs;
  try {
    // One retry: the model's occasional malformed JSON rarely repeats, and a
    // real AI layout is worth a few more seconds over the plain fallback.
    rawDocs = await run(provider).catch((err) => {
      console.error(`[generate-layout] ${provider.name} failed, retrying:`, (err as Error).message);
      return run(provider);
    });
  } catch (err) {
    // Real AI provider failed (network/parse/rate-limit) — fall back to the
    // deterministic mock provider so the user always gets a result.
    console.error(`[generate-layout] ${provider.name} provider failed, falling back to mock:`, err);
    provider = getMockLayoutProvider();
    usedProvider = `${provider.name} (fallback after ${usedProvider} error)`;
    rawDocs = await run(provider);
  }

  const documents = rawDocs.map((raw, i) =>
    normalizeAiDesign(raw, company, pageType, prompt, { coverPhoto: photos[i], noPhoto })
  );
  const warnings = documents.map((doc) =>
    runQualityChecks(doc.elements, doc.page.backgroundColor, doc.page.width, doc.page.height)
  );

  return NextResponse.json({ provider: usedProvider, documents, warnings });
}
