"use client";

import { useState } from "react";
import { COVER_PHOTO_TARGET, useEditorStore, newElementId } from "@/lib/store/editorStore";
import { resolveStockImage } from "@/lib/design/stockImages";
import { GENERAL_INDUSTRY_ID, getIndustry } from "@/lib/design/industries";
import { ImageElement, PAGE_HEIGHT, PAGE_WIDTH } from "@/lib/validation/schema";

interface PhotoStatus {
  src: string;
  title: string;
  detail: string;
}

/**
 * Left-panel entry point for the cover's hero/background photo. Works before
 * a cover exists: a search here opens the picker, and the chosen photo is
 * used when the cover is generated. The picking UI itself lives in
 * StockImagePickerModal. Once a cover exists this also creates a
 * `backgroundImage` element when none is present, so a photo can be added to
 * a design the AI generated photo-free.
 */
export function ImageryPanel() {
  const design = useEditorStore((s) => s.design);
  const updateElement = useEditorStore((s) => s.updateElement);
  const addElement = useEditorStore((s) => s.addElement);
  const openImagePicker = useEditorStore((s) => s.openImagePicker);
  const choice = useEditorStore((s) => s.coverPhotoChoice);
  const setChoice = useEditorStore((s) => s.setCoverPhotoChoice);
  const industry = useEditorStore((s) => getIndustry(s.company.industry));
  const [query, setQuery] = useState("");

  const bgImage = design?.elements.find((e) => e.type === "image" && e.role === "backgroundImage") as
    | ImageElement
    | undefined;
  const chosen = choice && choice !== "none" ? choice : null;
  const status = design ? statusFromElement(bgImage, chosen?.src) : chosen && statusFromChoice(chosen);

  function openPicker(searchFor?: string) {
    if (!design) {
      openImagePicker(COVER_PHOTO_TARGET, searchFor);
      return;
    }
    if (bgImage) {
      openImagePicker(bgImage.id, searchFor);
      return;
    }
    // No hero/background image element exists yet (e.g. a photo-free
    // composition) — create one with a sensible full-bleed default, positioned
    // just above the base background so it never covers text the AI already
    // placed, then open the picker on it immediately.
    const id = newElementId("image");
    const newImage: ImageElement = {
      id,
      type: "image",
      role: "backgroundImage",
      x: 0,
      y: 0,
      width: PAGE_WIDTH,
      height: PAGE_HEIGHT,
      rotation: 0,
      opacity: 1,
      zIndex: -0.5,
      editable: true,
      locked: false,
      src: "",
      fit: "cover",
      borderRadius: 0,
      stockImageId: null
    };
    addElement(newImage);
    openImagePicker(id, searchFor);
  }

  function removePhoto() {
    setChoice(design ? "none" : null);
    if (bgImage) {
      updateElement(bgImage.id, { src: "", stockImageId: null, focalPoint: undefined, photoSource: undefined } as Partial<ImageElement>);
    }
  }

  const helpText =
    choice === "none"
      ? "This cover will have no photo."
      : industry && industry.id !== GENERAL_INDUSTRY_ID
        ? `Search for a photo, or leave this and we'll choose one for ${industry.label}.`
        : "Search for a photo, or leave this and we'll choose one.";

  return (
    <section>
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Imagery</h2>

      <form
        className="mb-2 flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          openPicker(query.trim());
        }}
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. tractor"
          aria-label="Search cover photos"
          className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
        />
        <button type="submit" className="rounded border border-gray-300 px-2.5 py-1.5 text-xs font-medium hover:bg-gray-50">
          Search
        </button>
      </form>

      {status ? (
        <>
          <div className="mb-2 flex items-center gap-2 rounded border border-gray-200 p-2">
            <div className="h-12 w-16 shrink-0 overflow-hidden rounded bg-gray-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={status.src} alt="" className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-gray-700" title={status.title}>
                {status.title}
              </p>
              <p className="text-[10px] text-gray-400">{status.detail}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => openPicker()}
              className="flex-1 rounded border border-gray-300 px-2.5 py-1.5 text-xs font-medium hover:bg-gray-50"
            >
              Replace…
            </button>
            <button
              type="button"
              onClick={removePhoto}
              className="rounded border border-red-300 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              Remove
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mb-2 text-[11px] text-gray-500">{helpText}</p>
          <button
            type="button"
            onClick={() => openPicker()}
            className="w-full rounded border border-gray-300 px-2.5 py-1.5 text-xs font-medium hover:bg-gray-50"
          >
            Browse Photos…
          </button>
          {choice === "none" && (
            <button type="button" onClick={() => setChoice(null)} className="mt-1 w-full text-[11px] text-blue-600 hover:underline">
              Let the app choose a photo again
            </button>
          )}
        </>
      )}
    </section>
  );
}

function statusFromChoice(photo: { src: string; title: string; provider: string; stockImageId?: string | null; watermarked?: boolean }): PhotoStatus {
  const stock = photo.stockImageId ? resolveStockImage(photo.stockImageId) : undefined;
  return { src: photo.src, title: photo.title, detail: stock ? `Your pick · ${stock.category}` : sourceLabel(photo.provider, photo.watermarked) };
}

function statusFromElement(el: ImageElement | undefined, chosenSrc: string | undefined): PhotoStatus | null {
  if (!el?.src) return null;
  const stock = el.stockImageId ? resolveStockImage(el.stockImageId) : undefined;
  if (stock) {
    return { src: el.src, title: stock.title, detail: `${el.src === chosenSrc ? "Your pick" : "Auto-selected"} · ${stock.category}` };
  }
  return {
    src: el.src,
    title: el.photoSource?.title ?? "Uploaded image",
    detail: sourceLabel(el.photoSource?.provider ?? "upload", el.photoSource?.watermarked)
  };
}

function sourceLabel(provider: string, watermarked?: boolean): string {
  if (provider === "shutterstock") return watermarked ? "Shutterstock · watermarked preview" : "Shutterstock";
  if (provider === "wikimedia") return "Test image · Wikimedia Commons";
  return "Uploaded image";
}
