import type { TextItem } from "./parseRecipe";

/** Minimal subset of the pdf.js API we use, so browser and Node builds both fit. */
interface PdfJsLike {
  getDocument(src: { data: Uint8Array; isEvalSupported?: boolean }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{
        getTextContent(): Promise<{ items: unknown[] }>;
      }>;
      destroy(): Promise<void>;
    }>;
  };
}

interface RawItem {
  str?: string;
  transform?: number[];
  height?: number;
  fontName?: string;
}

export async function extractTextItems(pdfjs: PdfJsLike, data: Uint8Array): Promise<TextItem[]> {
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  const out: TextItem[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      for (const raw of content.items as RawItem[]) {
        if (!raw.str || !raw.transform) continue;
        const [a, b, c, d, e, f] = raw.transform;
        const size = Math.hypot(c, d) || Math.hypot(a, b) || raw.height || 10;
        out.push({ str: raw.str, x: e, y: f, h: size, font: raw.fontName ?? "", page: p });
      }
    }
  } finally {
    await doc.destroy();
  }
  return out;
}
