import { NextRequest, NextResponse } from "next/server";
import { searchPhotos } from "@/lib/photos/search";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const query = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(50, Number(req.nextUrl.searchParams.get("page")) || 1));
  if (!query) {
    return NextResponse.json({ error: "Enter something to search for." }, { status: 400 });
  }
  return NextResponse.json(await searchPhotos(query, page));
}
