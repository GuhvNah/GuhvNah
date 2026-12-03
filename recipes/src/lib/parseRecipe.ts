import type { ExtraSection, Ingredient, MacroTable, ParsedRecipe, Step } from "./types";

/** A positioned run of text from a PDF page (PDF coordinates: y grows upwards). */
export interface TextItem {
  str: string;
  x: number;
  y: number;
  /** Font size (approx.). */
  h: number;
  font: string;
  page: number;
}

type SectionKind = "ingredients" | "method" | "macros" | "notes" | "other";

interface Heading {
  text: string;
  kind: SectionKind;
  x: number;
  y: number; // page-adjusted
}

interface Line {
  y: number;
  items: TextItem[];
}

const PAGE_GAP = 100000;
/** Page-adjusted y so that later pages sort below earlier ones. */
const gy = (it: TextItem) => it.y - (it.page - 1) * PAGE_GAP;

function kindOf(heading: string): SectionKind {
  const h = heading.toLowerCase();
  if (/ingredient/.test(h)) return "ingredients";
  if (/method|instruction|direction|steps|preparation/.test(h)) return "method";
  if (/macro|nutrition/.test(h)) return "macros";
  if (/note|tip/.test(h)) return "notes";
  return "other";
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const joinText = (parts: string[]) =>
  clean(parts.join(" ")).replace(/(\w)- (\w)/g, "$1-$2");

/** Most common font size among body text. */
function bodySize(items: TextItem[]): number {
  const counts = new Map<number, number>();
  for (const it of items) {
    const k = Math.round(it.h);
    counts.set(k, (counts.get(k) ?? 0) + it.str.length);
  }
  let best = 10;
  let bestN = -1;
  for (const [k, n] of counts) if (n > bestN) [best, bestN] = [k, n];
  return best;
}

/** Group items into visual lines (same y within tolerance), each sorted left→right. */
function toLines(items: TextItem[]): Line[] {
  const sorted = [...items].sort((a, b) => gy(b) - gy(a) || a.x - b.x);
  const lines: Line[] = [];
  for (const it of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - gy(it)) <= 2.5) last.items.push(it);
    else lines.push({ y: gy(it), items: [it] });
  }
  for (const l of lines) l.items.sort((a, b) => a.x - b.x);
  return lines;
}

const lineText = (l: Line) => clean(l.items.map((i) => i.str).join(" "));

/**
 * Split a block of lines into entries (steps / bullet notes). A new entry starts
 * when the first item on a line matches `startRe`. A leading run of text in a
 * different font from the body (i.e. bold) becomes the entry's title.
 */
function toEntries(lines: Line[], startRe: RegExp): Step[] {
  const entries: { items: TextItem[] }[] = [];
  for (const l of lines) {
    const first = l.items[0];
    if (startRe.test(first.str) || entries.length === 0) entries.push({ items: [...l.items] });
    else entries[entries.length - 1].items.push(...l.items);
  }
  return entries.map(({ items }) => {
    const parts = [...items];
    // Strip the marker ("1." / "•"), which may be its own item or a prefix.
    const m = parts[0].str.match(startRe);
    if (m) {
      const rest = parts[0].str.slice(m[0].length).trim();
      if (rest) parts[0] = { ...parts[0], str: rest };
      else parts.shift();
    }
    let title: string | undefined;
    if (parts.length >= 2) {
      const bodyFont = parts[parts.length - 1].font;
      const lead: string[] = [];
      while (parts.length > 1 && parts[0].font !== bodyFont) lead.push(parts.shift()!.str);
      if (lead.length) title = joinText(lead);
    }
    return { title, text: joinText(parts.map((p) => p.str)) };
  });
}

const hasDigit = (s: string) => /\d/.test(s);

function parseIngredients(lines: Line[]): { ingredients: Ingredient[]; unit: string } {
  const ingredients: Ingredient[] = [];
  let unit = "";
  let group: string | undefined;
  for (const l of lines) {
    const cells = l.items.map((i) => clean(i.str)).filter(Boolean);
    if (!cells.length) continue;
    const last = cells[cells.length - 1];
    if (cells.length >= 2 && !hasDigit(last)) {
      // Column header row, e.g. "Ingredient | g" or "Sauce | Grams".
      const u = last.toLowerCase();
      if (!unit) unit = u === "grams" || u === "gram" ? "g" : last;
      const label = cells.slice(0, -1).join(" ");
      group = /^ingredients?$/i.test(label) ? undefined : label;
      continue;
    }
    if (cells.length === 1) {
      // A lone line: either a sub-heading or an amount-less ingredient.
      if (/:$/.test(last)) group = last.replace(/:$/, "");
      else ingredients.push({ group, name: last, amount: "" });
      continue;
    }
    ingredients.push({ group, name: cells.slice(0, -1).join(" "), amount: last });
  }
  return { ingredients, unit: unit || "g" };
}

function parseMacros(lines: Line[]): MacroTable | undefined {
  const rowsRaw = lines.map((l) => ({ cells: l.items.map((i) => clean(i.str)).filter(Boolean), x: l.items[0].x }));
  const maxCols = Math.max(0, ...rowsRaw.map((r) => r.cells.length));
  if (maxCols < 2) return undefined;
  const leftX = Math.min(...rowsRaw.filter((r) => r.cells.length === maxCols).map((r) => r.x));
  const table: string[][] = [];
  const noteParts: string[] = [];
  for (const r of rowsRaw) {
    if (r.cells.length === 1 && maxCols >= 3) {
      noteParts.push(r.cells[0]);
      continue;
    }
    const cells = [...r.cells];
    // Header rows sometimes leave the first (label) column blank.
    while (cells.length < maxCols && r.x > leftX + 30) cells.unshift("");
    while (cells.length < maxCols) cells.push("");
    table.push(cells);
  }
  if (!table.length) return undefined;
  const [header, ...rows] = hasDigit(table[0].join("")) && !/per/i.test(table[0].join(""))
    ? [new Array(maxCols).fill(""), ...table]
    : table;
  return { header, rows, note: noteParts.length ? joinText(noteParts) : undefined };
}

function num(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const m = s.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : undefined;
}

export function parseRecipeItems(allItems: TextItem[]): ParsedRecipe {
  const items = allItems.filter((i) => i.str.trim());
  const body = bodySize(items);
  const maxH = Math.max(...items.map((i) => i.h));

  // Title: the largest text at the top of the first page.
  const titleItems = items.filter((i) => i.page === 1 && i.h >= maxH - 1);
  const titleY = Math.min(...titleItems.map(gy));

  // Section headings: noticeably larger than body text but not the title.
  const headings: Heading[] = items
    .filter((i) => i.h >= body * 1.18 && i.h < maxH - 1)
    .map((i) => ({ text: clean(i.str), kind: kindOf(i.str), x: i.x, y: gy(i) }));
  const headingSet = new Set(
    items.filter((i) => i.h >= body * 1.18 && i.h < maxH - 1),
  );
  const firstHeadingY = headings.length ? Math.max(...headings.map((h) => h.y)) : -Infinity;

  const header: TextItem[] = [];
  const buckets = new Map<Heading, TextItem[]>();
  for (const h of headings) buckets.set(h, []);

  for (const it of items) {
    if (titleItems.includes(it) || headingSet.has(it)) continue;
    const y = gy(it);
    if (y > firstHeadingY + 2 && y < titleY + 0.5) {
      header.push(it);
      continue;
    }
    if (y > titleY) continue; // anything above the title (page furniture)
    // Nearest heading above this item, in a column that starts at or left of it.
    let best: Heading | undefined;
    for (const h of headings) {
      if (h.y < y + 2 || h.x > it.x + 8) continue;
      if (!best || h.y < best.y - 0.5 || (Math.abs(h.y - best.y) <= 0.5 && h.x > best.x)) best = h;
    }
    if (best) buckets.get(best)!.push(it);
    else header.push(it);
  }

  // Header: description lines, then the meta line ("Serves … · Time …").
  const headerLines = toLines(header);
  const metaIdx = headerLines.findIndex((l) => /serves|time|yield|prep|cook/i.test(lineText(l)) && /·|\|/.test(lineText(l)));
  const metaLine = metaIdx >= 0 ? lineText(headerLines[metaIdx]) : "";
  const descLines = headerLines.filter((_, i) => i !== metaIdx);
  const description = joinText(descLines.map(lineText));

  const serves = num(metaLine.match(/serves:?\s*(\d+)/i)?.[1]);
  const timeMin = num(
    metaLine.match(/time:?\s*~?(\d+)\s*min/i)?.[1] ?? metaLine.match(/~?(\d+)\s*min/i)?.[1],
  );
  const yieldG = num(metaLine.match(/yield:?\s*~?([\d,]+)\s*g/i)?.[1]);

  let ingredients: Ingredient[] = [];
  let amountUnit = "g";
  let steps: Step[] = [];
  let macros: MacroTable | undefined;
  let notes: Step[] = [];
  const extraSections: ExtraSection[] = [];

  for (const h of headings) {
    const lines = toLines(buckets.get(h)!);
    if (!lines.length) continue;
    switch (h.kind) {
      case "ingredients": {
        const r = parseIngredients(lines);
        ingredients = ingredients.concat(r.ingredients);
        amountUnit = r.unit;
        break;
      }
      case "method":
        steps = steps.concat(toEntries(lines, /^\d+[.)]\s*/));
        break;
      case "macros":
        macros = parseMacros(lines) ?? macros;
        break;
      case "notes":
        notes = notes.concat(toEntries(lines, /^[•\-–*·]\s*/));
        break;
      default:
        extraSections.push({ heading: h.text, text: lines.map(lineText).join("\n") });
    }
  }

  let kcal: number | undefined;
  let protein: number | undefined;
  if (macros) {
    const perServeCol = Math.max(1, macros.header.findIndex((c) => /serve/i.test(c)));
    for (const row of macros.rows) {
      const cell = row[perServeCol];
      if (/energy|calorie/i.test(row[0])) kcal = num(cell?.match(/([\d,.]+)\s*kcal/i)?.[1] ?? cell);
      if (/^protein/i.test(row[0])) protein = num(cell);
    }
  }

  return {
    title: joinText(toLines(titleItems).map(lineText)) || "Untitled recipe",
    description,
    meta: metaLine,
    serves,
    timeMin,
    yieldG,
    amountUnit,
    ingredients,
    steps,
    macros,
    kcal,
    protein,
    notes,
    extraSections,
    rawText: toLines(items).map(lineText).join("\n"),
  };
}
