import { useState } from "react";
import { back, go, removeRecipe, updateRecipe, useRecipes, useWakeLock } from "../lib/store";
import type { Ingredient } from "../lib/types";
import { Heart, Stars } from "./Stars";

function groupIngredients(list: Ingredient[]) {
  const groups: { name?: string; items: { ing: Ingredient; idx: number }[] }[] = [];
  list.forEach((ing, idx) => {
    const last = groups[groups.length - 1];
    if (last && last.name === ing.group) last.items.push({ ing, idx });
    else groups.push({ name: ing.group, items: [{ ing, idx }] });
  });
  return groups;
}

export function RecipeDetail({ id, notify }: { id: string; notify: (m: string) => void }) {
  const { recipes, loaded } = useRecipes();
  const r = recipes.find((x) => x.id === id);
  const [haveIng, setHaveIng] = useState<Set<number>>(new Set());
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set());
  const [keepAwake, setKeepAwake] = useState(false);
  const awake = useWakeLock(keepAwake);
  const [myNotes, setMyNotes] = useState<string | null>(null);

  if (!loaded) return null;
  if (!r) {
    return (
      <div className="page">
        <p className="empty">Recipe not found.</p>
        <button className="btn" onClick={() => go("/")}>
          Back to recipes
        </button>
      </div>
    );
  }

  const toggle = (set: Set<number>, setter: (s: Set<number>) => void, i: number) => {
    const next = new Set(set);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setter(next);
  };

  const unit = r.amountUnit;
  const chips = [
    r.timeMin && `⏱ ${r.timeMin} min`,
    r.serves && `🍽 Serves ${r.serves}`,
    r.kcal && `🔥 ${r.kcal} kcal`,
    r.protein && `💪 ${r.protein} g protein`,
  ].filter(Boolean) as string[];

  return (
    <div className="page detail">
      <header className="detail-bar">
        <button className="icon-btn" aria-label="Back" onClick={() => back("/")}>
          ‹
        </button>
        <div className="spacer" />
        <button
          className={`pill ${awake ? "on" : ""}`}
          onClick={() => {
            if (!("wakeLock" in navigator)) notify("This browser can't keep the screen on.");
            setKeepAwake((k) => !k);
          }}
        >
          {awake ? "☀ Screen on" : "☀ Keep screen on"}
        </button>
        <Heart on={r.favorite} onToggle={() => updateRecipe(r.id, { favorite: !r.favorite })} />
      </header>

      <section className="hero">
        <h1>{r.title}</h1>
        {r.description && <p className="desc">{r.description}</p>}
        <div className="meta-chips">
          {chips.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        <div className="rating-row">
          <Stars size="lg" value={r.rating} onChange={(v) => updateRecipe(r.id, { rating: v })} />
          <span className="muted">{r.rating ? "Your rating" : "Tap to rate"}</span>
        </div>
        <div className="tags">
          {r.tags.map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
          <button className="tag add" onClick={() => go(`/r/${r.id}/edit`)}>
            ✎ Edit tags
          </button>
        </div>
        {r.needsReview && (
          <p className="warn-box">
            Some sections couldn't be read automatically.{" "}
            <button className="link" onClick={() => go(`/r/${r.id}/edit`)}>
              Fill them in
            </button>{" "}
            or <button className="link" onClick={() => go(`/r/${r.id}/pdf`)}>view the PDF</button>.
          </p>
        )}
      </section>

      {r.ingredients.length > 0 && (
        <section className="block">
          <h2>
            Ingredients <span className="muted small">tap to tick off</span>
          </h2>
          {groupIngredients(r.ingredients).map((g, gi) => (
            <div key={gi}>
              {g.name && <h3>{g.name}</h3>}
              <ul className="ingredients">
                {g.items.map(({ ing, idx }) => (
                  <li
                    key={idx}
                    className={haveIng.has(idx) ? "done" : ""}
                    onClick={() => toggle(haveIng, setHaveIng, idx)}
                  >
                    <span className="check">{haveIng.has(idx) ? "✓" : ""}</span>
                    <span className="name">{ing.name}</span>
                    {ing.amount && (
                      <span className="amt">
                        {ing.amount}
                        {/\d$/.test(ing.amount) && unit ? ` ${unit}` : ""}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {r.steps.length > 0 && (
        <section className="block">
          <h2>
            Method <span className="muted small">tap a step when done</span>
          </h2>
          <ol className="steps">
            {r.steps.map((s, i) => (
              <li key={i} className={doneSteps.has(i) ? "done" : ""} onClick={() => toggle(doneSteps, setDoneSteps, i)}>
                <span className="num">{doneSteps.has(i) ? "✓" : i + 1}</span>
                <p>
                  {s.title && <strong>{s.title} </strong>}
                  {s.text}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {r.macros && (
        <section className="block">
          <h2>Macros</h2>
          <div className="table-wrap">
            <table className="macros">
              <thead>
                <tr>
                  {r.macros.header.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.macros.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((c, j) => (j === 0 ? <th key={j}>{c}</th> : <td key={j}>{c}</td>))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.macros.note && <p className="muted small">{r.macros.note}</p>}
        </section>
      )}

      {r.notes.length > 0 && (
        <section className="block">
          <h2>Notes</h2>
          <ul className="notes">
            {r.notes.map((n, i) => (
              <li key={i}>
                {n.title && <strong>{n.title} </strong>}
                {n.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.extraSections.map((s, i) => (
        <section className="block" key={i}>
          <h2>{s.heading}</h2>
          <p className="pre">{s.text}</p>
        </section>
      ))}

      <section className="block">
        <h2>My notes</h2>
        <textarea
          className="my-notes"
          placeholder="Tweaks, what worked, who liked it…"
          value={myNotes ?? r.myNotes}
          onChange={(e) => setMyNotes(e.target.value)}
          onBlur={() => {
            if (myNotes !== null && myNotes !== r.myNotes) updateRecipe(r.id, { myNotes });
            setMyNotes(null);
          }}
        />
      </section>

      <section className="block actions">
        <button className="btn" onClick={() => go(`/r/${r.id}/pdf`)}>
          📄 View original PDF
        </button>
        <button className="btn" onClick={() => go(`/r/${r.id}/edit`)}>
          ✎ Edit recipe
        </button>
        <button
          className="btn danger"
          onClick={async () => {
            if (!confirm(`Delete "${r.title}"? This can't be undone.`)) return;
            await removeRecipe(r.id);
            go("/");
            notify("Recipe deleted");
          }}
        >
          Delete
        </button>
      </section>
    </div>
  );
}
