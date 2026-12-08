import { PDFDocument, PDFFont, StandardFonts, rgb } from "pdf-lib";
import { DesignDocument, FocalPoint, PageElement, ShapeElement } from "@/lib/validation/schema";
import { fadeStops } from "@/lib/design/shapeFade";

/** Canonical page space is 96 DPI px; PDF points are 72 DPI. */
const PX_TO_PT = 72 / 96;

function hexToRgb(hex: string) {
  const c = hex.replace("#", "");
  const full = c.length === 3 ? c.split("").map((ch) => ch + ch).join("") : c;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

/** True for sources that are JPEG photos (catalog .jpg files or uploaded
 * JPEG data URLs). These are re-encoded as JPEG rather than PNG: a
 * full-resolution photo as lossless PNG adds several MB per page. */
function isJpegSource(src: string): boolean {
  return /^data:image\/jpe?g/i.test(src) || /\.jpe?g(\?|#|$)/i.test(src) || src.startsWith("/api/photos/image?");
}

/** Rasterizes any browser-loadable image src (data URL, SVG, PNG, JPG,
 * same-origin path) via canvas — PNG bytes by default (keeps logo
 * transparency), JPEG bytes for photo sources (see isJpegSource). The
 * cost is vector crispness for SVG logos (documented limitation in README). */
async function loadImageBytes(
  src: string,
  format: "png" | "jpeg"
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 1;
      canvas.height = img.naturalHeight || 1;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      ctx.drawImage(img, 0, 0);
      const dataUrl = format === "jpeg" ? canvas.toDataURL("image/jpeg", 0.9) : canvas.toDataURL("image/png");
      const base64 = dataUrl.split(",")[1];
      const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
      resolve({ bytes, width: canvas.width, height: canvas.height });
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** pdf-lib has no gradients, so a fading shape is embedded as a small
 * transparent PNG stretched over its box. */
async function embedFade(pdfDoc: PDFDocument, el: ShapeElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx || !el.fade) return null;
  const fromBottom = el.fade.edge === "bottom";
  const gradient = ctx.createLinearGradient(0, fromBottom ? canvas.height : 0, 0, fromBottom ? 0 : canvas.height);
  for (const stop of fadeStops(el.fill, el.fade.solidUntil)) gradient.addColorStop(stop.offset, stop.color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const bytes = Uint8Array.from(atob(canvas.toDataURL("image/png").split(",")[1]), (ch) => ch.charCodeAt(0));
  return pdfDoc.embedPng(bytes);
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (const word of words.slice(1)) {
    const test = `${current} ${word}`;
    if (font.widthOfTextAtSize(test, size) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  lines.push(current);
  return lines;
}

interface FontSet {
  sans: PDFFont;
  sansBold: PDFFont;
  serif: PDFFont;
  serifBold: PDFFont;
}

function pickFont(fontFamily: string, fontWeight: number, fonts: FontSet): PDFFont {
  const isSerif = /times|georgia|serif/i.test(fontFamily);
  const isBold = fontWeight >= 600;
  if (isSerif) return isBold ? fonts.serifBold : fonts.serif;
  return isBold ? fonts.sansBold : fonts.sans;
}

function fitBox(
  fit: "cover" | "contain" | "fill",
  boxW: number,
  boxH: number,
  imgW: number,
  imgH: number,
  focalPoint?: FocalPoint
) {
  if (fit === "fill" || imgW === 0 || imgH === 0) {
    return { drawW: boxW, drawH: boxH, offsetX: 0, offsetY: 0 };
  }
  const scale = fit === "contain" ? Math.min(boxW / imgW, boxH / imgH) : Math.max(boxW / imgW, boxH / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  // For "cover" (the crop actually overflows the box), bias the crop toward
  // the focal point instead of always centering — mirrors the browser's
  // `object-position` behavior (see ImageElementView.tsx) so faces/subjects
  // registered in the stock catalog aren't cut off in the exported PDF.
  // "contain" never crops, so centering regardless of focal point is correct.
  const fx = fit === "cover" ? (focalPoint?.x ?? 0.5) : 0.5;
  const fy = fit === "cover" ? (focalPoint?.y ?? 0.5) : 0.5;
  // X: PDF x increases rightward, same as CSS object-position — no flip.
  // Y: PDF y increases UPWARD (origin bottom-left) while focalPoint.y (like
  // CSS object-position-y) is measured DOWNWARD from the image's top, so the
  // fraction is inverted here to land on the same visual crop.
  return { drawW, drawH, offsetX: (boxW - drawW) * fx, offsetY: (boxH - drawH) * (1 - fy) };
}

/**
 * Renders a DesignDocument to a US Letter PDF, drawing every element
 * deterministically from the structured data (never a screenshot). This is
 * what guarantees exact company text and crisp vector shapes in the export.
 *
 * Known simplifications (documented in README "Current limitations"):
 *  - Element rotation is not applied in the PDF (decorative shapes only).
 *  - "cover" image fit is approximated without hard clipping (though the
 *    crop IS biased toward `focalPoint` when set — see fitBox()).
 *  - All raster images (including SVG logos/stock images) are flattened to PNG.
 */
export async function buildPdf(doc: DesignDocument): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const pageWidthPt = doc.page.width * PX_TO_PT;
  const pageHeightPt = doc.page.height * PX_TO_PT;
  const page = pdfDoc.addPage([pageWidthPt, pageHeightPt]);

  const fonts: FontSet = {
    sans: await pdfDoc.embedFont(StandardFonts.Helvetica),
    sansBold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    serif: await pdfDoc.embedFont(StandardFonts.TimesRoman),
    serifBold: await pdfDoc.embedFont(StandardFonts.TimesRomanBold)
  };

  page.drawRectangle({
    x: 0,
    y: 0,
    width: pageWidthPt,
    height: pageHeightPt,
    color: hexToRgb(doc.page.backgroundColor)
  });

  const sorted = [...doc.elements].sort((a, b) => a.zIndex - b.zIndex);

  for (const el of sorted) {
    await drawElement(page, pdfDoc, el, pageHeightPt, fonts);
  }

  return pdfDoc.save();
}

async function drawElement(
  page: import("pdf-lib").PDFPage,
  pdfDoc: PDFDocument,
  el: PageElement,
  pageHeightPt: number,
  fonts: FontSet
) {
  const x = el.x * PX_TO_PT;
  const yTop = el.y * PX_TO_PT;
  const w = el.width * PX_TO_PT;
  const h = el.height * PX_TO_PT;
  const yBottom = pageHeightPt - yTop - h;

  if (el.type === "shape") {
    if (el.fade) {
      const image = await embedFade(pdfDoc, el);
      if (image) page.drawImage(image, { x, y: yBottom, width: w, height: h, opacity: el.opacity });
      return;
    }
    if (el.shape === "ellipse") {
      page.drawEllipse({
        x: x + w / 2,
        y: yBottom + h / 2,
        xScale: w / 2,
        yScale: h / 2,
        color: hexToRgb(el.fill),
        opacity: el.opacity
      });
    } else if (el.shape === "triangle") {
      page.drawSvgPath(`M ${w / 2} 0 L ${w} ${h} L 0 ${h} Z`, {
        x,
        y: yBottom + h,
        color: hexToRgb(el.fill),
        opacity: el.opacity
      });
    } else {
      page.drawRectangle({
        x,
        y: yBottom,
        width: w,
        height: h,
        color: hexToRgb(el.fill),
        opacity: el.opacity,
        borderColor: el.stroke ? hexToRgb(el.stroke) : undefined,
        borderWidth: el.stroke ? el.strokeWidth * PX_TO_PT : 0
      });
    }
    return;
  }

  if (el.type === "line") {
    const midY = yBottom + h / 2;
    page.drawLine({
      start: { x, y: midY },
      end: { x: x + w, y: midY },
      thickness: Math.max(el.strokeWidth * PX_TO_PT, 1),
      color: hexToRgb(el.color),
      opacity: el.opacity
    });
    return;
  }

  if (el.type === "image") {
    if (!el.src) return;
    const jpeg = isJpegSource(el.src);
    const loaded = await loadImageBytes(el.src, jpeg ? "jpeg" : "png");
    if (!loaded) return;
    const embedded = jpeg ? await pdfDoc.embedJpg(loaded.bytes) : await pdfDoc.embedPng(loaded.bytes);
    const { drawW, drawH, offsetX, offsetY } = fitBox(el.fit, w, h, loaded.width, loaded.height, el.focalPoint);
    page.drawImage(embedded, {
      x: x + offsetX,
      y: yBottom + offsetY,
      width: drawW,
      height: drawH,
      opacity: el.opacity
    });
    return;
  }

  if (el.type === "text") {
    const font = pickFont(el.fontFamily, el.fontWeight, fonts);
    const fontSize = el.fontSize * PX_TO_PT;
    const lines = wrapText(el.value, font, fontSize, w);
    let cursorY = yTop;
    const lineHeightPt = fontSize * el.lineHeight;
    for (const line of lines) {
      if (cursorY + lineHeightPt > el.y * PX_TO_PT + h + lineHeightPt) break;
      const lineWidth = font.widthOfTextAtSize(line, fontSize);
      let drawX = x;
      if (el.align === "center") drawX = x + (w - lineWidth) / 2;
      if (el.align === "right") drawX = x + (w - lineWidth);
      const lineY = pageHeightPt - cursorY - fontSize;
      page.drawText(line, {
        x: drawX,
        y: lineY,
        size: fontSize,
        font,
        color: hexToRgb(el.color),
        opacity: el.opacity
      });
      cursorY += lineHeightPt;
    }
  }
}
