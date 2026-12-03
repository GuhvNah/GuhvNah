import { extractTextItems } from "./pdfText";
import { parseRecipeItems } from "./parseRecipe";
import { suggestTags } from "./tags";
import type { Recipe } from "./types";

async function loadPdfJs() {
  // The legacy build supports older phone browsers (e.g. iOS < 17.4).
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

export const pdfjsReady = () => loadPdfJs();

export function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Read a recipe card PDF into a new Recipe (not yet saved). */
export async function recipeFromPdf(file: File): Promise<Recipe> {
  const pdfjs = await loadPdfJs();
  const items = await extractTextItems(pdfjs, new Uint8Array(await file.arrayBuffer()));
  if (!items.some((i) => i.str.trim())) {
    throw new Error(`"${file.name}" has no readable text (it may be a scanned image).`);
  }
  const parsed = parseRecipeItems(items);
  const now = Date.now();
  return {
    ...parsed,
    id: newId(),
    tags: suggestTags(parsed),
    favorite: false,
    rating: 0,
    myNotes: "",
    addedAt: now,
    updatedAt: now,
    fileName: file.name,
    needsReview: parsed.ingredients.length === 0 || parsed.steps.length === 0,
  };
}
