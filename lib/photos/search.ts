import { STOCK_IMAGES, StockImage, searchStockImages } from "@/lib/design/stockImages";
import { GENERAL_INDUSTRY_ID, getIndustry } from "@/lib/design/industries";
import { hashStringToSeed } from "@/lib/design/rng";
import { CoverPhoto, PhotoSearchResponse, PhotoSearchResult } from "@/lib/photos/types";

/**
 * Server-side photo search. Credentials stay here and the browser only ever
 * calls our own /api/photos routes.
 *
 * Providers:
 *  - Shutterstock, once SHUTTERSTOCK_API_TOKEN (or SHUTTERSTOCK_CLIENT_ID and
 *    SHUTTERSTOCK_CLIENT_SECRET) is set. Results are watermarked previews;
 *    `providerId` keeps the image id needed to license one later. Licensing
 *    costs money per image, so it is deliberately not automated here.
 *  - Wikimedia Commons as a keyless stand-in for testing the search flow.
 *    Only CC0 files are requested, so no attribution is owed, but quality is
 *    uneven, so these are never placed on a cover automatically.
 *
 * Results from our reviewed local library are always listed first.
 */

const USER_AGENT = "EB3CoverGenerator/0.1 (employee benefits cover prototype)";
const PER_PAGE = 24;
const TIMEOUT_MS = 12000;

const ALLOWED_IMAGE_HOSTS = ["image.shutterstock.com", "ak.picdn.net", "upload.wikimedia.org", "thumb.wikimedia.org"];

/** Hosts /api/photos/image may fetch from: https only, no other host, so the
 * proxy can't be used to reach internal addresses. */
export function isAllowedImageUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return false;
    return ALLOWED_IMAGE_HOSTS.includes(url.hostname) || url.hostname.endsWith(".shutterstock.com");
  } catch {
    return false;
  }
}

export function proxiedImageSrc(url: string): string {
  return `/api/photos/image?url=${encodeURIComponent(url)}`;
}

function shutterstockAuthHeader(): string | null {
  const token = process.env.SHUTTERSTOCK_API_TOKEN;
  if (token) return `Bearer ${token}`;
  const id = process.env.SHUTTERSTOCK_CLIENT_ID;
  const secret = process.env.SHUTTERSTOCK_CLIENT_SECRET;
  if (id && secret) return `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
  return null;
}

interface ShutterstockAsset {
  url?: string;
  width?: number;
  height?: number;
}

interface ShutterstockSearchResponse {
  total_count?: number;
  data?: { id: string; description?: string; assets?: Record<string, ShutterstockAsset | undefined> }[];
}

async function searchShutterstock(query: string, page: number, auth: string): Promise<PhotoSearchResponse> {
  const base = (process.env.SHUTTERSTOCK_API_BASE || "https://api.shutterstock.com").replace(/\/+$/, "");
  const params = new URLSearchParams({
    query,
    page: String(page),
    per_page: String(PER_PAGE),
    image_type: "photo",
    sort: "relevance"
  });
  const res = await fetch(`${base}/v2/images/search?${params}`, {
    headers: { Authorization: auth, "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!res.ok) throw new Error(`Shutterstock returned ${res.status}`);
  const json = (await res.json()) as ShutterstockSearchResponse;

  const results: PhotoSearchResult[] = [];
  for (const item of json.data ?? []) {
    const a = item.assets ?? {};
    // Which sizes are present depends on the Shutterstock plan.
    const large = a.preview_1500 ?? a.preview_1000 ?? a.preview ?? a.huge_thumb;
    const thumb = a.huge_thumb ?? a.preview ?? a.large_thumb ?? large;
    if (!large?.url || !thumb?.url) continue;
    results.push({
      src: proxiedImageSrc(large.url),
      thumbSrc: proxiedImageSrc(thumb.url),
      title: item.description?.trim() || `Shutterstock photo ${item.id}`,
      provider: "shutterstock",
      providerId: item.id,
      width: large.width,
      height: large.height,
      watermarked: true
    });
  }
  return {
    results,
    provider: "shutterstock",
    hasMore: (json.total_count ?? 0) > page * PER_PAGE
  };
}

interface WikimediaResponse {
  continue?: unknown;
  query?: {
    pages?: Record<
      string,
      {
        pageid: number;
        index?: number;
        title: string;
        imageinfo?: {
          width?: number;
          height?: number;
          thumburl?: string;
          extmetadata?: { LicenseShortName?: { value?: string } };
        }[];
      }
    >;
  };
}

const FREE_LICENSE = /\bcc0\b/i;
/** Commons has no safe-search switch, so obvious mismatches for a benefits
 * cover are dropped by file name. */
const UNSUITABLE_TITLE = /\b(nude|naked|nudity|erotic|porn|sex|sexual|genital|penis|vagina|breast|corpse|dead|autopsy|gore|wound|surgery|execution|war|nazi|logo|map|diagram|poster|stamp|coat of arms)\b/i;

async function searchWikimedia(query: string, page: number): Promise<PhotoSearchResponse> {
  const batch = 50;
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrnamespace: "6",
    gsrsearch: `${query} filemime:image/jpeg filew:>1300 hastemplate:"Cc-zero"`,
    gsrlimit: String(batch),
    gsroffset: String((page - 1) * batch),
    prop: "imageinfo",
    iiprop: "url|size|extmetadata",
    iiextmetadatafilter: "LicenseShortName",
    iiurlwidth: "500"
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!res.ok) throw new Error(`Wikimedia returned ${res.status}`);
  // When throttled, Commons answers 200 with a plain-text message.
  const json = JSON.parse(await res.text()) as WikimediaResponse;

  const pages = Object.values(json.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const results: PhotoSearchResult[] = [];
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    const title = p.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, "");
    if (!info?.thumburl || !FREE_LICENSE.test(info.extmetadata?.LicenseShortName?.value ?? "")) continue;
    if (UNSUITABLE_TITLE.test(title)) continue;
    results.push({
      src: proxiedImageSrc(info.thumburl.replace(/\/\d+px-/, "/1280px-")),
      thumbSrc: proxiedImageSrc(info.thumburl),
      title,
      provider: "wikimedia",
      providerId: String(p.pageid),
      width: info.width,
      height: info.height
    });
  }
  return { results, provider: "wikimedia", hasMore: !!json.continue };
}

function libraryResult(img: StockImage): PhotoSearchResult {
  return {
    src: img.src,
    thumbSrc: img.src,
    title: img.title,
    provider: "library",
    stockImageId: img.id,
    focalPoint: img.focalPoint
  };
}

// Paid plans count requests, and users often repeat a search while choosing.
const cache = new Map<string, { expires: number; value: PhotoSearchResponse }>();
const CACHE_MS = 10 * 60 * 1000;

async function searchRemote(query: string, page: number): Promise<PhotoSearchResponse> {
  const key = `${query.toLowerCase()}|${page}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;

  const auth = shutterstockAuthHeader();
  let value: PhotoSearchResponse;
  if (auth) {
    try {
      value = await searchShutterstock(query, page, auth);
    } catch (err) {
      console.error("[photos] Shutterstock search failed, using test source:", err);
      value = { ...(await searchWikimedia(query, page)), notice: "Shutterstock search is unavailable right now, so these are free test images." };
    }
  } else {
    value = await searchWikimedia(query, page);
  }

  if (value.results.length > 0) {
    if (cache.size >= 200) cache.clear();
    cache.set(key, { expires: Date.now() + CACHE_MS, value });
  }
  return value;
}

export async function searchPhotos(query: string, page: number): Promise<PhotoSearchResponse> {
  const library = page === 1 ? searchStockImages(query).map(libraryResult) : [];
  try {
    const remote = await searchRemote(query, page);
    return { ...remote, results: [...library, ...remote.results] };
  } catch (err) {
    console.error("[photos] outside photo search failed:", err);
    return {
      results: library,
      provider: null,
      hasMore: false,
      notice: "Outside photo search is unavailable right now, so only our own library is shown."
    };
  }
}

function rotated<T>(items: T[], seedText: string, count: number): T[] {
  if (items.length === 0) return [];
  const start = Math.abs(hashStringToSeed(seedText)) % items.length;
  return Array.from({ length: count }, (_, i) => items[(start + i) % items.length]);
}

/**
 * Photos for a company nobody hand-picked one for: one per requested layout,
 * different from company to company because the starting point comes from the
 * company name. Uses Shutterstock when connected, otherwise the reviewed
 * library. Wikimedia results are never auto-placed. Empty when the library
 * has nothing fitting, which leaves the choice to the layout AI.
 */
export async function autoPickCoverPhotos(
  industryId: string,
  companyName: string,
  count: number
): Promise<CoverPhoto[]> {
  const industry = getIndustry(industryId);
  if (!industry) return [];

  const auth = shutterstockAuthHeader();
  if (auth && industryId !== GENERAL_INDUSTRY_ID) {
    try {
      const { results } = await searchRemote(industry.searchTerm, 1);
      const paid = results.filter((r) => r.provider === "shutterstock");
      if (paid.length > 0) return rotated(paid, companyName, count);
    } catch (err) {
      console.error("[photos] automatic Shutterstock pick failed, using library:", err);
    }
  }

  const pool = STOCK_IMAGES.filter((img) => industry.libraryCategories.includes(img.category));
  return rotated(pool, companyName, count).map(libraryResult);
}
