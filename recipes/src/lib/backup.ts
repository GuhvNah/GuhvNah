import { getAllRecipes, getPdf, putRecipe } from "./db";
import type { Recipe } from "./types";

interface BackupFile {
  app: "recipe-box";
  version: 1;
  exportedAt: string;
  recipes: (Recipe & { pdfBase64?: string })[];
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function base64ToBlob(b64: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: "application/pdf" });
}

export async function exportBackup(): Promise<void> {
  const recipes = await getAllRecipes();
  const out: BackupFile = { app: "recipe-box", version: 1, exportedAt: new Date().toISOString(), recipes: [] };
  for (const r of recipes) {
    const pdf = await getPdf(r.id);
    out.recipes.push({ ...r, pdfBase64: pdf ? await blobToBase64(pdf) : undefined });
  }
  const blob = new Blob([JSON.stringify(out)], { type: "application/json" });
  const name = `recipe-box-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([blob], name, { type: "application/json" });
  // On phones, the share sheet is the easiest way to save to Files / Drive.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Recipe Box backup" });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Restore a backup, merging with what's there. Returns the number of recipes restored. */
export async function importBackup(file: File): Promise<number> {
  const data = JSON.parse(await file.text()) as BackupFile;
  if (data.app !== "recipe-box" || !Array.isArray(data.recipes)) throw new Error("That isn't a Recipe Box backup file.");
  for (const { pdfBase64, ...recipe } of data.recipes) {
    await putRecipe(recipe, pdfBase64 ? base64ToBlob(pdfBase64) : undefined);
  }
  return data.recipes.length;
}
