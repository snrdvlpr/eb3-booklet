const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 8 * 1024 * 1024; // 8MB — generous for a POC, small enough to keep localStorage usable.

/** Returns an error message if the file is unsuitable as a background
 * upload, or null if it's fine. Kept intentionally simple (type + size) —
 * this is a POC, not a full upload pipeline. */
export function validateImageUpload(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return "Please upload a JPEG, PNG, or WebP image.";
  }
  if (file.size > MAX_BYTES) {
    return `Image is too large (${(file.size / (1024 * 1024)).toFixed(1)}MB) — please use a file under 8MB.`;
  }
  return null;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
