import { useMemo, useRef, useState } from "react";
import { exportBackup, importBackup } from "../lib/backup";
import { requestPersistence } from "../lib/db";
import { recipeFromPdf } from "../lib/importPdf";
import { go, reloadRecipes, saveRecipe, updateRecipe, useRecipes } from "../lib/store";
import type { Recipe } from "../lib/types";
import { Heart, Stars } from "./Stars";

type SortKey = "newest" | "az" | "rating" | "quickest" | "protein" | "kcal";

const SORTS: Record<SortKey, { label: string; cmp: (a: Recipe, b: Recipe) => number }> = {
  newest: { label: "Newest", cmp: (a, b) => b.addedAt - a.addedAt },
  az: { label: "A–Z", cmp: (a, b) => a.title.localeCompare(b.title) },
  rating: { label: "Top rated", cmp: (a, b) => b.rating - a.rating || +b.favorite - +a.favorite },
  quickest: { label: "Quickest", cmp: (a, b) => (a.timeMin ?? 1e9) - (b.timeMin ?? 1e9) },
  protein: { label: "Most protein", cmp: (a, b) => (b.protein ?? -1) - (a.protein ?? -1) },
  kcal: { label: "Fewest kcal", cmp: (a, b) => (a.kcal ?? 1e9) - (b.kcal ?? 1e9) },
};

const SORT_STORAGE = "recipe-box:sort";

function searchText(r: Recipe) {
  return [r.title, r.description, r.tags.join(" "), r.ingredients.map((i) => i.name).join(" "), r.myNotes, r.rawText]
    .join(" ")
    .toLowerCase();
}

export function metaSummary(r: Recipe) {
  return [
    r.timeMin && `${r.timeMin} min`,
    r.serves && `Serves ${r.serves}`,
    r.kcal && `${r.kcal} kcal`,
    r.protein && `${r.protein} g protein`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function RecipeList({ notify }: { notify: (msg: string) => void }) {
  const { recipes, loaded } = useRecipes();
  const [query, setQuery] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [favOnly, setFavOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>(() => (localStorage.getItem(SORT_STORAGE) as SortKey) || "newest");
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pdfInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of recipes) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
  }, [recipes]);

  const shown = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return recipes
      .filter((r) => !favOnly || r.favorite)
      .filter((r) => tags.every((t) => r.tags.includes(t)))
      .filter((r) => {
        if (!terms.length) return true;
        const text = searchText(r);
        return terms.every((t) => text.includes(t));
      })
      .sort(SORTS[sort].cmp);
  }, [recipes, query, tags, favOnly, sort]);

  async function onPdfs(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    let added: Recipe | undefined;
    let count = 0;
    const errors: string[] = [];
    for (const file of Array.from(files)) {
      try {
        const r = await recipeFromPdf(file);
        const dupe = recipes.find((x) => x.title.toLowerCase() === r.title.toLowerCase());
        if (dupe && !confirm(`"${r.title}" is already in your box. Add it again?`)) continue;
        await saveRecipe(r, file);
        added = r;
        count++;
      } catch (e) {
        errors.push((e as Error).message || `Couldn't read ${file.name}`);
      }
    }
    setBusy(false);
    if (count) requestPersistence();
    if (errors.length) notify(errors.join("\n"));
    else if (count > 1) notify(`Added ${count} recipes`);
    if (count === 1 && added) go(`/r/${added.id}`);
  }

  async function onBackup(file: File | undefined) {
    if (!file) return;
    try {
      const n = await importBackup(file);
      await reloadRecipes();
      notify(`Restored ${n} recipe${n === 1 ? "" : "s"}`);
    } catch (e) {
      notify((e as Error).message);
    }
  }

  const toggleTag = (t: string) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const filtersActive = query || tags.length || favOnly;

  return (
    <div className="page">
      <header className="top">
        <div className="top-row">
          <h1>Recipe Box</h1>
          <button className="icon-btn" aria-label="Menu" onClick={() => setMenuOpen((o) => !o)}>
            ⋯
          </button>
          {menuOpen && (
            <div className="menu" onClick={() => setMenuOpen(false)}>
              <button onClick={() => exportBackup().catch((e) => notify(String(e)))}>Export backup…</button>
              <button onClick={() => backupInput.current?.click()}>Restore from backup…</button>
            </div>
          )}
        </div>
        <input
          className="search"
          type="search"
          placeholder={`Search ${recipes.length || ""} recipes, ingredients…`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="chips">
          <button className={`chip ${favOnly ? "on" : ""}`} onClick={() => setFavOnly((f) => !f)}>
            ♥ Favourites
          </button>
          {allTags.map((t) => (
            <button key={t} className={`chip ${tags.includes(t) ? "on" : ""}`} onClick={() => toggleTag(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="sort-row">
          <span className="muted">
            {shown.length} of {recipes.length}
            {filtersActive ? (
              <button
                className="link"
                onClick={() => {
                  setQuery("");
                  setTags([]);
                  setFavOnly(false);
                }}
              >
                Clear
              </button>
            ) : null}
          </span>
          <label>
            Sort{" "}
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as SortKey);
                localStorage.setItem(SORT_STORAGE, e.target.value);
              }}
            >
              {Object.entries(SORTS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <main className="list">
        {loaded && recipes.length === 0 && (
          <div className="empty">
            <p className="empty-icon">🍳</p>
            <h2>No recipes yet</h2>
            <p>Add your recipe card PDFs and they'll be read, tagged and searchable here.</p>
            <button className="btn primary" onClick={() => pdfInput.current?.click()}>
              Add recipe PDFs
            </button>
          </div>
        )}
        {loaded && recipes.length > 0 && shown.length === 0 && <p className="empty">No recipes match.</p>}
        {shown.map((r) => (
          <article key={r.id} className="card" onClick={() => go(`/r/${r.id}`)}>
            <div className="card-head">
              <h2>{r.title}</h2>
              <Heart on={r.favorite} onToggle={() => updateRecipe(r.id, { favorite: !r.favorite })} />
            </div>
            <p className="meta">{metaSummary(r)}</p>
            <div className="card-foot">
              <Stars value={r.rating} />
              <div className="tags">
                {r.needsReview && <span className="tag warn">Check details</span>}
                {r.tags.slice(0, 4).map((t) => (
                  <span key={t} className="tag">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </article>
        ))}
      </main>

      <button className="fab" disabled={busy} onClick={() => pdfInput.current?.click()} aria-label="Add recipe PDFs">
        {busy ? "Reading…" : "+ Add PDF"}
      </button>
      <input
        ref={pdfInput}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => {
          onPdfs(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={backupInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          onBackup(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
