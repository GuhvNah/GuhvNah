import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Recipe } from "./types";

interface RecipeDB extends DBSchema {
  recipes: { key: string; value: Recipe };
  /** Original PDFs, keyed by recipe id. */
  pdfs: { key: string; value: Blob };
}

let dbPromise: Promise<IDBPDatabase<RecipeDB>> | undefined;

function db() {
  dbPromise ??= openDB<RecipeDB>("recipe-box", 1, {
    upgrade(d) {
      d.createObjectStore("recipes", { keyPath: "id" });
      d.createObjectStore("pdfs");
    },
  });
  return dbPromise;
}

export async function getAllRecipes(): Promise<Recipe[]> {
  return (await db()).getAll("recipes");
}

export async function putRecipe(recipe: Recipe, pdf?: Blob): Promise<void> {
  const d = await db();
  const tx = d.transaction(["recipes", "pdfs"], "readwrite");
  await tx.objectStore("recipes").put(recipe);
  if (pdf) await tx.objectStore("pdfs").put(pdf, recipe.id);
  await tx.done;
}

export async function deleteRecipe(id: string): Promise<void> {
  const d = await db();
  const tx = d.transaction(["recipes", "pdfs"], "readwrite");
  await tx.objectStore("recipes").delete(id);
  await tx.objectStore("pdfs").delete(id);
  await tx.done;
}

export async function getPdf(id: string): Promise<Blob | undefined> {
  return (await db()).get("pdfs", id);
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistence(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* not supported */
  }
}
