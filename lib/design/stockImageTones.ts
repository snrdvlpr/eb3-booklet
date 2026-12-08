import type { ImageElement } from "@/lib/validation/schema";

/**
 * Measured tone data for the catalog photos (lib/design/stockImages.ts):
 * pixel size plus a 4x4 grid of average colors (rows top→bottom, columns
 * left→right). Measured once from the actual files with System.Drawing, not
 * guessed — regenerate when a photo is added or replaced (README "Stock
 * image library").
 *
 * Why: contrast checks can't see a photo's pixels at runtime on the server,
 * and the tint above a photo says little about what's under it — white text
 * on a 45% blue tint reads fine over a dark office but not over the bright
 * sky at the top of family-01. With this grid, text over a catalog photo is
 * judged against the photo region it actually sits on. Uploaded images have
 * no entry and fall back to the conservative "unknown photo" handling.
 */
interface StockImageTone {
  width: number;
  height: number;
  tones: string[][];
}

const STOCK_IMAGE_TONES: Record<string, StockImageTone> = {
  "business-01": { width: 1600, height: 1067, tones: [["#94877E", "#998B82", "#7A736B", "#695C4C"], ["#9A8177", "#857D78", "#7B6D67", "#A48C7D"], ["#8D7973", "#372D29", "#574639", "#9F9392"], ["#726969", "#5F5553", "#81756C", "#393736"]] },
  "business-02": { width: 1600, height: 1067, tones: [["#A28A73", "#625B56", "#9B9B98", "#A9ACAA"], ["#766E54", "#814C49", "#AB756E", "#CDCCCB"], ["#968165", "#75544F", "#A57868", "#BEBCB7"], ["#9C7F66", "#5A4B40", "#A78B72", "#A79580"]] },
  "business-03": { width: 1600, height: 2288, tones: [["#A1A09C", "#F3F2EE", "#D8D5CF", "#B3B1AC"], ["#F0F1F2", "#DFDCDA", "#C5BDBB", "#46313A"], ["#999692", "#AA9183", "#81756E", "#6F6061"], ["#ABA696", "#A89883", "#524B45", "#5E6A71"]] },
  "business-04": { width: 1600, height: 1067, tones: [["#B39278", "#C7A58C", "#C9A78E", "#C09E84"], ["#B0876C", "#B6937D", "#C5A28C", "#BFA390"], ["#39291C", "#927562", "#826D5E", "#554336"], ["#33291E", "#7D6E63", "#847B73", "#1E1B16"]] },
  "business-05": { width: 1600, height: 1067, tones: [["#55483B", "#40382D", "#413C31", "#635D51"], ["#71695F", "#857263", "#817061", "#514C45"], ["#616362", "#7D7C78", "#686661", "#403F3A"], ["#535654", "#7C7974", "#7A7975", "#2F2E2A"]] },
  "family-01": { width: 1600, height: 2298, tones: [["#F7F7F9", "#F6F6F8", "#F4F4F5", "#F1F1F1"], ["#F4F0EC", "#ECE6E0", "#C9B8A6", "#B7AA9B"], ["#A2783B", "#986F42", "#8E6D49", "#5F4C30"], ["#6F5430", "#98805F", "#453A28", "#382E1B"]] },
  "family-02": { width: 1600, height: 2400, tones: [["#F7F7F9", "#F7F7F9", "#F6F6F8", "#F4F4F6"], ["#F7F7F9", "#F7F6F6", "#CCB7A0", "#ECE6E1"], ["#E0D0B7", "#C9A983", "#AB845F", "#C2B2A0"], ["#B28C49", "#D0B595", "#B6956F", "#A89075"]] },
  "family-03": { width: 1600, height: 2400, tones: [["#A8B8A6", "#A2AF98", "#5D7342", "#677C4E"], ["#6A7560", "#7E8459", "#676C44", "#849480"], ["#9E856C", "#6F7C5A", "#50684A", "#948B86"], ["#9F9690", "#A37B55", "#978675", "#82634A"]] },
  "family-04": { width: 1600, height: 1067, tones: [["#91958F", "#D9DBDA", "#D6DCDA", "#8C9085"], ["#858D79", "#A7AA99", "#9B9F8C", "#706F62"], ["#616B5B", "#8B8B7C", "#596257", "#605E5D"], ["#465839", "#737863", "#6B725D", "#404841"]] },
  "family-05": { width: 1600, height: 2000, tones: [["#ECEBE9", "#CFCBC7", "#E5E1DF", "#E0DBD7"], ["#E2DED9", "#B1A599", "#DDD9D5", "#E6E0DB"], ["#ABA295", "#7D796E", "#CCC4B7", "#CFC3B3"], ["#464629", "#3A3D22", "#404229", "#2B311B"]] },
  "healthcare-01": { width: 1600, height: 1067, tones: [["#C9C5C3", "#D4D0CD", "#D8D2D0", "#A79E99"], ["#C8C8C8", "#B1A19D", "#DAD4D1", "#63544D"], ["#B3B4B5", "#AEB0BA", "#D0CDCA", "#4F6564"], ["#B4B8BF", "#94939A", "#C0C2C5", "#314241"]] },
  "healthcare-02": { width: 1600, height: 1067, tones: [["#F8C5D6", "#EBAEBD", "#AB7A82", "#DF9BAA"], ["#D8AAB4", "#D99DA8", "#BC98A1", "#D88E9B"], ["#DEB9C5", "#C38D9A", "#B9ADBC", "#CE7781"], ["#DEBBC6", "#D89FAC", "#C6ACBB", "#CE6F77"]] },
  "healthcare-03": { width: 1600, height: 2400, tones: [["#D3DBDD", "#D8E0E2", "#DEE6E7", "#DDE5E6"], ["#B7BEBE", "#D6DDDF", "#C3C6C6", "#D3DCDE"], ["#667178", "#8D9599", "#7E8588", "#8D9293"], ["#A4A9A5", "#AFB3B1", "#8F9A9A", "#BFC3BF"]] },
  "healthcare-04": { width: 1600, height: 1067, tones: [["#757484", "#B8BFCB", "#9B9BA5", "#8E93BD"], ["#787789", "#868998", "#9C8EAD", "#9196C0"], ["#737287", "#898399", "#6E75F3", "#9599C3"], ["#716E82", "#787A9A", "#8081E3", "#8C8DB0"]] },
  "healthcare-05": { width: 1600, height: 1067, tones: [["#A9B7C3", "#B5BABE", "#A4ABAF", "#B0C0CE"], ["#B3BFCA", "#85A7CC", "#8698AE", "#A5B8CD"], ["#919EAB", "#6D7B9B", "#5A6B8B", "#718193"], ["#8796A4", "#41609D", "#4264A1", "#495159"]] },
  "lifestyle-01": { width: 1600, height: 1067, tones: [["#B49D82", "#BFB0A0", "#C8BBB2", "#947B5E"], ["#796E62", "#B09789", "#BF9E91", "#9F856E"], ["#847969", "#9E8F7E", "#A49689", "#6D6651"], ["#928768", "#A0978E", "#A0978F", "#8F8168"]] },
  "lifestyle-02": { width: 1600, height: 1067, tones: [["#304126", "#3F4B37", "#435D6E", "#8CAEC5"], ["#363229", "#4E503D", "#4E5A4F", "#4E5B3B"], ["#857461", "#958575", "#938577", "#9D9185"], ["#6A5744", "#786858", "#917E6D", "#9A8A7A"]] },
  "lifestyle-03": { width: 1600, height: 1067, tones: [["#556919", "#85A589", "#8CB7D5", "#81ABCC"], ["#506312", "#9AB2A7", "#9FBBC1", "#8CA25F"], ["#556219", "#85955C", "#96A35A", "#90942D"], ["#89887A", "#8F9192", "#9C9891", "#B2A691"]] },
  "people-01": { width: 1600, height: 2240, tones: [["#5F5F5F", "#59504D", "#5E5451", "#535353"], ["#575757", "#43332D", "#74584D", "#4E4E4E"], ["#2C2A29", "#6C605C", "#76716F", "#232323"], ["#111010", "#30241F", "#64473B", "#191919"]] },
  "people-02": { width: 1600, height: 2400, tones: [["#758993", "#929B9A", "#8B948B", "#808D85"], ["#7F989C", "#937769", "#8F6959", "#6B8079"], ["#869796", "#9A7F6D", "#C7B9B4", "#8D9A99"], ["#5E6363", "#5E5A5C", "#C5BEBF", "#B7B3B3"]] },
  "people-03": { width: 1600, height: 1068, tones: [["#EAEAF7", "#EAE8F5", "#E3E1F0", "#E1DEEF"], ["#EFEAF7", "#A399A1", "#B8AEBA", "#E0DDEE"], ["#CBC0D3", "#B699A1", "#C6BAC7", "#DAD7E9"], ["#DFD8E5", "#B3A2AF", "#D6D3DB", "#ACA1B8"]] },
  "people-04": { width: 1600, height: 1067, tones: [["#8B8987", "#958F8C", "#A39E97", "#7F7A71"], ["#9B9493", "#8A7C77", "#93897E", "#8F8477"], ["#B1AEB1", "#625C59", "#726457", "#978672"], ["#A4A4A5", "#8D8C8F", "#B8B7BC", "#BABBC3"]] },
  "seniors-01": { width: 1600, height: 1068, tones: [["#B6CEE5", "#C7D4E2", "#B4C2D1", "#BAD0E5"], ["#B0C4D2", "#B2A7AA", "#BD978B", "#A9ABA8"], ["#9C9580", "#726D72", "#CE7762", "#B3845D"], ["#867C70", "#504F58", "#C53C33", "#DE876F"]] },
  "seniors-02": { width: 1600, height: 2396, tones: [["#D8DAD9", "#E4E6E5", "#E7E9E8", "#E2E4E4"], ["#CACACB", "#BFAAA5", "#D0CAC7", "#E5E8EB"], ["#BCBFD2", "#B1A7B8", "#A89393", "#C9C4C5"], ["#6E778C", "#858090", "#8F8189", "#8F7D7C"]] },
  "seniors-03": { width: 1600, height: 1067, tones: [["#9CA885", "#A5A699", "#BECBC1", "#C4D6D2"], ["#9EA071", "#A47B62", "#7A6654", "#9BA37A"], ["#B0A37D", "#986C52", "#977A63", "#AEA883"], ["#9A9A95", "#8A9394", "#99A3A5", "#CED1CC"]] }
};

function hexToRgbTuple(hex: string): [number, number, number] {
  const c = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
}

/**
 * The measured photo tone under a horizontal band of a page (a text box),
 * accounting for the image element's box, `fit`, and focal point — the same
 * crop math the canvas (object-position) and PDF export use. Samples five
 * points across the band's vertical middle and averages the grid cells they
 * land on. Returns null when the image has no measured data (uploads) or
 * none of the points land on the image.
 */
export function sampleStockImageTone(
  image: ImageElement,
  band: { x: number; y: number; width: number; height: number }
): string | null {
  const data = image.stockImageId ? STOCK_IMAGE_TONES[image.stockImageId] : undefined;
  if (!data) return null;

  const cover = image.fit !== "contain";
  const scale = cover
    ? Math.max(image.width / data.width, image.height / data.height)
    : Math.min(image.width / data.width, image.height / data.height);
  const fx = cover ? image.focalPoint?.x ?? 0.5 : 0.5;
  const fy = cover ? image.focalPoint?.y ?? 0.5 : 0.5;
  const offsetX = (image.width - data.width * scale) * fx;
  const offsetY = (image.height - data.height * scale) * fy;

  const cy = band.y + band.height / 2;
  const sum = [0, 0, 0];
  let n = 0;
  for (let k = 0; k < 5; k++) {
    const px = band.x + band.width * ((k + 0.5) / 5);
    if (px < image.x || px > image.x + image.width || cy < image.y || cy > image.y + image.height) continue;
    const ix = (px - image.x - offsetX) / scale;
    const iy = (cy - image.y - offsetY) / scale;
    if (ix < 0 || iy < 0 || ix >= data.width || iy >= data.height) continue;
    const col = Math.min(3, Math.floor((ix / data.width) * 4));
    const row = Math.min(3, Math.floor((iy / data.height) * 4));
    const [r, g, b] = hexToRgbTuple(data.tones[row][col]);
    sum[0] += r;
    sum[1] += g;
    sum[2] += b;
    n += 1;
  }
  if (n === 0) return null;
  return "#" + sum.map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/**
 * Tones under a text box at 3 rows x 5 columns (same crop math as
 * sampleStockImageTone). Used to tell a quiet area (sky, plain wall: all
 * samples alike) from a busy one (people, hands, a laptop: samples differ
 * a lot) — a large title can sit on the first but needs a panel on the
 * second, even when its contrast against the AVERAGE tone passes.
 * Returns [] when the image has no measured data.
 */
export function sampleStockImageTones(
  image: ImageElement,
  band: { x: number; y: number; width: number; height: number }
): string[] {
  const out: string[] = [];
  for (const fy of [0.2, 0.5, 0.8]) {
    for (let k = 0; k < 5; k++) {
      const px = band.x + band.width * ((k + 0.5) / 5);
      const py = band.y + band.height * fy;
      const tone = sampleStockImageTone(image, { x: px - 0.5, y: py - 0.5, width: 1, height: 1 });
      if (tone) out.push(tone);
    }
  }
  return out;
}
