import { useMemo, useState } from "react";
import { back, saveRecipe, useRecipes } from "../lib/store";
import type { Ingredient, Recipe, Step } from "../lib/types";

/* Plain-text formats so the whole recipe can be edited comfortably on a phone. */

function ingredientsToText(list: Ingredient[]): string {
  let group: string | undefined;
  const out: string[] = [];
  for (const i of list) {
    if (i.group !== group) {
      group = i.group;
      if (group) out.push(`${group}:`);
    }
    out.push(i.amount ? `${i.name} | ${i.amount}` : i.name);
  }
  return out.join("\n");
}

function textToIngredients(text: string): Ingredient[] {
  let group: string | undefined;
  const out: Ingredient[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.endsWith(":") && !line.includes("|")) {
      group = line.slice(0, -1).trim() || undefined;
      continue;
    }
    const [name, amount = ""] = line.split("|").map((s) => s.trim());
    out.push({ group, name, amount });
  }
  return out;
}

const stepsToText = (list: Step[]) => list.map((s) => (s.title ? `**${s.title}** ${s.text}` : s.text)).join("\n\n");

function textToSteps(text: string): Step[] {
  return text
    .split(/\n\s*\n|\n(?=\s*\*\*)/)
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((s) => {
      const m = s.match(/^\*\*(.+?)\*\*\s*(.*)$/);
      return m ? { title: m[1].trim(), text: m[2] } : { text: s };
    });
}

const numOrUndef = (s: string) => (s.trim() === "" || isNaN(Number(s)) ? undefined : Number(s));

export function RecipeEdit({ id }: { id: string }) {
  const { recipes, loaded } = useRecipes();
  const r = recipes.find((x) => x.id === id);
  if (!loaded) return null;
  if (!r) return <p className="empty">Recipe not found.</p>;
  return <EditForm key={r.id} recipe={r} allRecipes={recipes} />;
}

function EditForm({ recipe: r, allRecipes }: { recipe: Recipe; allRecipes: Recipe[] }) {
  const [title, setTitle] = useState(r.title);
  const [description, setDescription] = useState(r.description);
  const [tags, setTags] = useState<string[]>(r.tags);
  const [tagInput, setTagInput] = useState("");
  const [serves, setServes] = useState(String(r.serves ?? ""));
  const [time, setTime] = useState(String(r.timeMin ?? ""));
  const [kcal, setKcal] = useState(String(r.kcal ?? ""));
  const [protein, setProtein] = useState(String(r.protein ?? ""));
  const [ingredients, setIngredients] = useState(ingredientsToText(r.ingredients));
  const [steps, setSteps] = useState(stepsToText(r.steps));
  const [notes, setNotes] = useState(stepsToText(r.notes));
  const [saving, setSaving] = useState(false);

  const knownTags = useMemo(() => {
    const s = new Set<string>();
    for (const x of allRecipes) x.tags.forEach((t) => s.add(t));
    for (const t of ["Breakfast", "Lunch", "Dinner", "Dessert", "Snack", "Freezer-friendly", "Meal prep"]) s.add(t);
    return [...s].sort();
  }, [allRecipes]);

  const suggestions = knownTags.filter(
    (t) => !tags.includes(t) && (!tagInput || t.toLowerCase().includes(tagInput.toLowerCase())),
  );

  const addTag = (t: string) => {
    const tag = t.trim().replace(/,$/, "").trim();
    if (!tag) return;
    const existing = knownTags.find((k) => k.toLowerCase() === tag.toLowerCase());
    const final = existing ?? tag.charAt(0).toUpperCase() + tag.slice(1);
    if (!tags.includes(final)) setTags([...tags, final]);
    setTagInput("");
  };

  async function save() {
    setSaving(true);
    const ings = textToIngredients(ingredients);
    const st = textToSteps(steps);
    await saveRecipe({
      ...r,
      title: title.trim() || "Untitled recipe",
      description: description.trim(),
      tags: tagInput.trim() ? [...tags, tagInput.trim()] : tags,
      serves: numOrUndef(serves),
      timeMin: numOrUndef(time),
      kcal: numOrUndef(kcal),
      protein: numOrUndef(protein),
      ingredients: ings,
      steps: st,
      notes: textToSteps(notes),
      needsReview: ings.length === 0 || st.length === 0,
    });
    back(`/r/${r.id}`);
  }

  return (
    <div className="page edit">
      <header className="detail-bar">
        <button className="icon-btn" aria-label="Cancel" onClick={() => back(`/r/${r.id}`)}>
          ✕
        </button>
        <span className="bar-title">Edit recipe</span>
        <button className="pill primary" onClick={save} disabled={saving}>
          Save
        </button>
      </header>

      <label className="field">
        Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>

      <div className="field">
        Tags
        <div className="tags editable">
          {tags.map((t) => (
            <button key={t} className="tag on" onClick={() => setTags(tags.filter((x) => x !== t))}>
              {t} ✕
            </button>
          ))}
        </div>
        <input
          placeholder="Add a tag and press Enter"
          value={tagInput}
          onChange={(e) => (e.target.value.endsWith(",") ? addTag(e.target.value) : setTagInput(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addTag(tagInput);
            }
          }}
        />
        {suggestions.length > 0 && (
          <div className="chips wrap">
            {suggestions.slice(0, 12).map((t) => (
              <button key={t} className="chip" onClick={() => addTag(t)}>
                + {t}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid4">
        <label className="field">
          Serves
          <input inputMode="numeric" value={serves} onChange={(e) => setServes(e.target.value)} />
        </label>
        <label className="field">
          Minutes
          <input inputMode="numeric" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <label className="field">
          kcal/serve
          <input inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} />
        </label>
        <label className="field">
          Protein g
          <input inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} />
        </label>
      </div>

      <label className="field">
        Description
        <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>

      <label className="field">
        Ingredients
        <span className="hint">One per line as "name | amount". A line ending in ":" starts a group.</span>
        <textarea rows={12} value={ingredients} onChange={(e) => setIngredients(e.target.value)} />
      </label>

      <label className="field">
        Method
        <span className="hint">Separate steps with a blank line. Optional bold lead: **Step title.**</span>
        <textarea rows={14} value={steps} onChange={(e) => setSteps(e.target.value)} />
      </label>

      <label className="field">
        Notes
        <span className="hint">Separate notes with a blank line.</span>
        <textarea rows={8} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>

      <button className="btn primary wide" onClick={save} disabled={saving}>
        Save changes
      </button>
    </div>
  );
}
