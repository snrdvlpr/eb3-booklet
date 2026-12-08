import { NextRequest, NextResponse } from "next/server";
import { isAllowedImageUrl } from "@/lib/photos/search";

export const dynamic = "force-dynamic";

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_REDIRECTS = 3;

/**
 * Serves search-result images from our own origin. The PDF exporter draws
 * images onto a canvas, and a cross-origin image would taint it and fail the
 * export. Only allow-listed photo hosts are fetched, and redirects are
 * followed by hand so each hop is checked against that list too.
 */
export async function GET(req: NextRequest) {
  let url = req.nextUrl.searchParams.get("url") ?? "";
  if (!isAllowedImageUrl(url)) {
    return NextResponse.json({ error: "Image host not allowed." }, { status: 400 });
  }

  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      res = await fetch(url, {
        redirect: "manual",
        headers: { "User-Agent": "EB3CoverGenerator/0.1 (employee benefits cover prototype)" },
        signal: AbortSignal.timeout(15000)
      });
      const location = res.headers.get("location");
      if (res.status < 300 || res.status >= 400 || !location) break;
      url = new URL(location, url).toString();
      if (!isAllowedImageUrl(url)) {
        return NextResponse.json({ error: "Image host not allowed." }, { status: 400 });
      }
    }

    const type = res?.headers.get("content-type") ?? "";
    if (!res?.ok || !type.startsWith("image/")) {
      return NextResponse.json({ error: "Image could not be loaded." }, { status: 502 });
    }
    const body = await res.arrayBuffer();
    if (body.byteLength > MAX_BYTES) {
      return NextResponse.json({ error: "Image is too large." }, { status: 502 });
    }
    return new NextResponse(body, {
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400" }
    });
  } catch (err) {
    console.error("[photos] image proxy failed:", err);
    return NextResponse.json({ error: "Image could not be loaded." }, { status: 502 });
  }
}
