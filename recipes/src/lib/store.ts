import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { deleteRecipe, getAllRecipes, putRecipe } from "./db";
import type { Recipe } from "./types";

/** Small in-memory cache of all recipes, backed by IndexedDB. */
let recipes: Recipe[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

async function load() {
  recipes = await getAllRecipes();
  loaded = true;
  emit();
}

let loadOnce: Promise<void> | undefined;

export function useRecipes() {
  useEffect(() => {
    loadOnce ??= load();
  }, []);
  const list = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => recipes,
  );
  const isLoaded = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => loaded,
  );
  return { recipes: list, loaded: isLoaded };
}

export async function saveRecipe(recipe: Recipe, pdf?: Blob) {
  const r = { ...recipe, updatedAt: Date.now() };
  await putRecipe(r, pdf);
  const i = recipes.findIndex((x) => x.id === r.id);
  recipes = i >= 0 ? recipes.map((x) => (x.id === r.id ? r : x)) : [...recipes, r];
  emit();
}

export async function removeRecipe(id: string) {
  await deleteRecipe(id);
  recipes = recipes.filter((r) => r.id !== id);
  emit();
}

export const reloadRecipes = load;

/** Patch a recipe in place (e.g. toggle favourite, set rating). */
export function updateRecipe(id: string, patch: Partial<Recipe>) {
  const r = recipes.find((x) => x.id === id);
  if (r) return saveRecipe({ ...r, ...patch });
}

/* ---------- hash router ---------- */

export type Route =
  | { name: "list" }
  | { name: "recipe"; id: string }
  | { name: "edit"; id: string }
  | { name: "pdf"; id: string };

function parseHash(): Route {
  const [, a, id, b] = location.hash.replace(/^#/, "").split("/");
  if (a === "r" && id) {
    if (b === "edit") return { name: "edit", id };
    if (b === "pdf") return { name: "pdf", id };
    return { name: "recipe", id };
  }
  return { name: "list" };
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (l) => (addEventListener("hashchange", l), () => removeEventListener("hashchange", l)),
    () => location.hash,
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(parseHash, [hash]);
}

export function go(path: string) {
  location.hash = path;
}

export function back(fallback = "/") {
  if (history.length > 1) history.back();
  else go(fallback);
}

/** Keep the screen on while `on` is true (where supported). */
export function useWakeLock(on: boolean) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
        if (cancelled) lock.release();
        else {
          setActive(true);
          lock.addEventListener("release", () => setActive(false));
        }
      } catch {
        setActive(false);
      }
    };
    const onVis = () => document.visibilityState === "visible" && acquire();
    acquire();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      lock?.release();
      setActive(false);
    };
  }, [on]);
  return active;
}
