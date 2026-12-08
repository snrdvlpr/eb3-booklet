"use client";

import { useRef } from "react";
import { ImageElement } from "@/lib/validation/schema";
import { useEditorStore } from "@/lib/store/editorStore";
import { fileToDataUrl } from "@/lib/design/imageUpload";

export function ImageElementView({ el, isSelected }: { el: ImageElement; isSelected: boolean }) {
  const updateElement = useEditorStore((s) => s.updateElement);
  const openImagePicker = useEditorStore((s) => s.openImagePicker);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleLogoReplace(e: React.ChangeEvent<HTMLInputElement>) {
    // Logos are validated more leniently than background photos (SVG vector
    // logos are common and desirable) — see StockImagePickerModal for the
    // stricter JPEG/PNG/WebP validation applied to background uploads.
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    const dataUrl = await fileToDataUrl(file);
    updateElement(el.id, { src: dataUrl, stockImageId: null } as Partial<ImageElement>);
  }

  const objectFit = el.fit === "fill" ? "fill" : el.fit;
  const objectPosition = el.focalPoint ? `${el.focalPoint.x * 100}% ${el.focalPoint.y * 100}%` : undefined;
  const isLogo = el.role === "companyLogo";

  return (
    <div className="relative h-full w-full overflow-hidden" style={{ borderRadius: el.borderRadius }}>
      {el.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={el.src}
          alt=""
          className="h-full w-full"
          style={{ objectFit, objectPosition }}
          draggable={false}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gray-100 text-xs text-gray-400">
          No image
        </div>
      )}
      {isSelected && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (isLogo) {
              inputRef.current?.click();
            } else {
              openImagePicker(el.id);
            }
          }}
          className="absolute bottom-1 right-1 rounded bg-black/70 px-2 py-1 text-[10px] font-medium text-white hover:bg-black/90"
        >
          Replace
        </button>
      )}
      {isLogo && (
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/svg+xml"
          className="hidden"
          onChange={handleLogoReplace}
        />
      )}
    </div>
  );
}
