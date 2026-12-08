"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { COVER_PHOTO_TARGET, useEditorStore } from "@/lib/store/editorStore";
import { getAllStockImages, getStockImageCategories, getStockImagesByCategory } from "@/lib/design/stockImages";
import { GENERAL_INDUSTRY_ID, getIndustry } from "@/lib/design/industries";
import { fileToDataUrl, validateImageUpload } from "@/lib/design/imageUpload";
import { CoverPhoto, PhotoSearchResponse, PhotoSearchResult } from "@/lib/photos/types";
import { ImageElement } from "@/lib/validation/schema";

const CATEGORY_LABELS: Record<string, string> = {
  all: "All",
  family: "Family",
  business: "Business",
  healthcare: "Healthcare",
  people: "People",
  lifestyle: "Lifestyle",
  seniors: "Seniors",
  abstract: "Abstract"
};

const PAGE_RATIO = "816 / 1056";

function sourceNote(provider: PhotoSearchResponse["provider"]): string | null {
  return provider === "shutterstock" ? "Shutterstock previews are watermarked until a photo is licensed." : null;
}

function resultBadge(photo: PhotoSearchResult): string | null {
  if (photo.provider === "shutterstock") return "Preview";
  if (photo.provider === "wikimedia") return "Test image";
  return null;
}

/**
 * Cover photo picker: search (Shutterstock when connected, plus our own
 * library), category browse of the library, upload, or "No Photo." Reads and
 * writes the editor store directly like the app's other modals. It can open
 * before any cover exists (COVER_PHOTO_TARGET): the choice is then kept for
 * the next generation. With an existing photo element, only
 * src/stockImageId/focalPoint/photoSource change, so swapping the photo never
 * moves or resizes it.
 */
export function StockImagePickerModal() {
  const targetId = useEditorStore((s) => s.imagePickerTargetId);
  const initialQuery = useEditorStore((s) => s.imagePickerQuery);
  const closeImagePicker = useEditorStore((s) => s.closeImagePicker);
  const design = useEditorStore((s) => s.design);
  const industryId = useEditorStore((s) => s.company.industry);
  const updateElement = useEditorStore((s) => s.updateElement);
  const coverPhotoChoice = useEditorStore((s) => s.coverPhotoChoice);
  const setCoverPhotoChoice = useEditorStore((s) => s.setCoverPhotoChoice);

  const [category, setCategory] = useState("all");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [results, setResults] = useState<PhotoSearchResult[]>([]);
  const [response, setResponse] = useState<PhotoSearchResponse | null>(null);
  const [page, setPage] = useState(1);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchRun = useRef(0);

  const runSearch = useCallback(async (text: string, nextPage: number) => {
    const q = text.trim();
    const run = ++searchRun.current;
    setActiveQuery(q);
    setSearchError(null);
    if (!q) {
      setResults([]);
      setResponse(null);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    try {
      const res = await fetch(`/api/photos/search?q=${encodeURIComponent(q)}&page=${nextPage}`);
      if (!res.ok) throw new Error(`Search failed (${res.status})`);
      const json = (await res.json()) as PhotoSearchResponse;
      if (run !== searchRun.current) return;
      setResponse(json);
      setPage(nextPage);
      setResults((prev) => (nextPage === 1 ? json.results : [...prev, ...json.results]));
    } catch {
      if (run === searchRun.current) setSearchError("Search didn't work. Please try again.");
    } finally {
      if (run === searchRun.current) setIsSearching(false);
    }
  }, []);

  // Each time the picker opens, start from what was typed in the Imagery
  // panel, or from the company's industry.
  useEffect(() => {
    if (!targetId) return;
    const industry = getIndustry(industryId);
    const start = initialQuery || (industry && industry.id !== GENERAL_INDUSTRY_ID ? industry.searchTerm : "");
    setUploadError(null);
    setQuery(start);
    setResults([]);
    setResponse(null);
    runSearch(start, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId]);

  if (!targetId) return null;
  const isPending = targetId === COVER_PHOTO_TARGET;
  const target = design?.elements.find((e) => e.id === targetId && e.type === "image") as ImageElement | undefined;
  if (!isPending && !target) return null;

  const categories = ["all", ...getStockImageCategories()];
  const images = getStockImagesByCategory(category);
  const totalCount = getAllStockImages().length;
  const isCoverPhoto = isPending || target?.role === "backgroundImage";
  const note = sourceNote(response?.provider ?? null);

  function choose(photo: CoverPhoto) {
    if (isCoverPhoto) setCoverPhotoChoice(photo);
    if (target) {
      const fromLibrary = photo.provider === "library";
      updateElement(target.id, {
        src: photo.src,
        stockImageId: fromLibrary ? photo.stockImageId : null,
        focalPoint: photo.focalPoint,
        photoSource: fromLibrary
          ? undefined
          : {
              provider: photo.provider,
              providerId: photo.providerId,
              title: photo.title,
              watermarked: photo.watermarked
            }
      } as Partial<ImageElement>);
    }
    closeImagePicker();
  }

  function chooseFromLibrary(img: ReturnType<typeof getAllStockImages>[number]) {
    choose({ src: img.src, title: img.title, provider: "library", stockImageId: img.id, focalPoint: img.focalPoint });
  }

  function selectNoPhoto() {
    if (isCoverPhoto) setCoverPhotoChoice("none");
    if (target) {
      updateElement(target.id, { src: "", stockImageId: null, focalPoint: undefined, photoSource: undefined } as Partial<ImageElement>);
    }
    closeImagePicker();
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const error = validateImageUpload(file);
    if (error) {
      setUploadError(error);
      return;
    }
    setUploadError(null);
    choose({ src: await fileToDataUrl(file), title: file.name, provider: "upload" });
  }

  function isCurrent(src: string, stockImageId?: string | null) {
    if (stockImageId && target?.stockImageId === stockImageId) return true;
    if (target) return target.src === src;
    return coverPhotoChoice !== "none" && coverPhotoChoice?.src === src;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
          <h2 className="text-sm font-semibold">Cover Photo</h2>
          <button onClick={closeImagePicker} aria-label="Close" className="text-gray-400 hover:text-gray-700">
            ✕
          </button>
        </div>

        <div className="border-b border-gray-100 px-5 py-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query, 1);
            }}
          >
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search photos, e.g. tractor, nurses, warehouse"
              className="min-w-0 flex-1 rounded border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSearching && page === 1}
              className="rounded bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Search
            </button>
            {activeQuery && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  runSearch("", 1);
                }}
                className="rounded border border-gray-300 px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
              >
                Browse library
              </button>
            )}
          </form>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded border border-gray-300 px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
            >
              Upload Image
            </button>
            <button
              type="button"
              onClick={selectNoPhoto}
              className="rounded border border-gray-300 px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
            >
              No Photo
            </button>
            <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleUpload} />
          </div>
          {uploadError && <p className="mt-2 text-xs text-red-600">{uploadError}</p>}
        </div>

        {activeQuery ? (
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin p-5">
            {(response?.notice || note) && (
              <p className="mb-3 rounded bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{response?.notice ?? note}</p>
            )}
            {searchError && <p className="mb-3 text-xs text-red-600">{searchError}</p>}
            {!isSearching && !searchError && response && results.length === 0 && (
              <p className="py-8 text-center text-xs text-gray-500">
                No photos found for &ldquo;{activeQuery}&rdquo;. Try a simpler word.
              </p>
            )}
            <div className="grid auto-rows-max grid-cols-3 gap-3 sm:grid-cols-4">
              {results.map((photo) => {
                const badge = resultBadge(photo);
                return (
                  <button
                    key={`${photo.provider}-${photo.providerId ?? photo.stockImageId}`}
                    type="button"
                    onClick={() => choose(photo)}
                    title={photo.title}
                    className={`group relative overflow-hidden rounded border text-left ${
                      isCurrent(photo.src, photo.stockImageId)
                        ? "border-blue-500 ring-2 ring-blue-200"
                        : "border-gray-200 hover:border-blue-300"
                    }`}
                  >
                    <div className="w-full overflow-hidden bg-gray-100" style={{ aspectRatio: PAGE_RATIO }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.thumbSrc}
                        alt={photo.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                        style={{
                          objectPosition: photo.focalPoint
                            ? `${photo.focalPoint.x * 100}% ${photo.focalPoint.y * 100}%`
                            : undefined
                        }}
                      />
                    </div>
                    {badge && (
                      <span className="absolute left-1 top-1 rounded bg-black/60 px-1 py-0.5 text-[9px] text-white">{badge}</span>
                    )}
                    <div className="truncate px-1.5 py-1 text-[10px] text-gray-500">{photo.title}</div>
                  </button>
                );
              })}
            </div>
            {isSearching && <p className="py-6 text-center text-xs text-gray-500">Searching…</p>}
            {!isSearching && response?.hasMore && results.length > 0 && (
              <div className="pt-4 text-center">
                <button
                  type="button"
                  onClick={() => runSearch(activeQuery, page + 1)}
                  className="rounded border border-gray-300 px-4 py-1.5 text-xs font-medium hover:bg-gray-50"
                >
                  Show more
                </button>
              </div>
            )}
          </div>
        ) : totalCount === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-gray-400">
            No stock images are available yet. Upload your own image, or choose "No Photo" to use a
            typography/shape-only design.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5 px-5 pt-3">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize ${
                    category === c
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-gray-300 text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {CATEGORY_LABELS[c] ?? c}
                </button>
              ))}
            </div>

            {/* auto-rows-max + content-start: without them the height-capped
                modal shrinks the grid rows and every thumbnail collapses
                into a thin strip. */}
            <div className="grid min-h-0 flex-1 auto-rows-max content-start grid-cols-3 gap-3 overflow-y-auto scrollbar-thin p-5 sm:grid-cols-4">
              {images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => chooseFromLibrary(img)}
                  className={`group overflow-hidden rounded border text-left ${
                    isCurrent(img.src, img.id) ? "border-blue-500 ring-2 ring-blue-200" : "border-gray-200 hover:border-blue-300"
                  }`}
                  title={img.title}
                >
                  {/* Page-shaped (8.5x11) preview, cropped around the photo's
                      focal point — the same crop the cover itself uses. */}
                  <div className="w-full overflow-hidden bg-gray-100" style={{ aspectRatio: PAGE_RATIO }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.src}
                      alt={img.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                      style={{
                        objectPosition: img.focalPoint
                          ? `${img.focalPoint.x * 100}% ${img.focalPoint.y * 100}%`
                          : undefined
                      }}
                    />
                  </div>
                  <div className="truncate px-1.5 py-1 text-[10px] text-gray-500">{img.title}</div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
