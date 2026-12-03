import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { extractTextItems } from "./pdfText";
import { parseRecipeItems } from "./parseRecipe";

async function parseSample(name: string) {
  const path = fileURLToPath(new URL(`../../samples/${name}`, import.meta.url));
  const items = await extractTextItems(pdfjs, new Uint8Array(readFileSync(path)));
  return parseRecipeItems(items);
}

describe("Gochujang stir-fry (method beside ingredients)", async () => {
  const r = await parseSample("Gochujang-Pork-Pattypan-Stir-Fry.pdf");

  it("reads the header", () => {
    expect(r.title).toBe("Gochujang Pork & Pattypan Stir-Fry");
    expect(r.description).toMatch(/^Crispy lean pork.*One wok, about 25 minutes\.$/);
    expect(r.serves).toBe(3);
    expect(r.timeMin).toBe(25);
    expect(r.yieldG).toBe(1200);
  });

  it("reads ingredients with groups", () => {
    expect(r.ingredients).toHaveLength(15);
    expect(r.ingredients[0]).toEqual({ group: undefined, name: "Lean pork mince", amount: "500" });
    expect(r.ingredients[10]).toEqual({ group: "Sauce", name: "Gochujang", amount: "40" });
    expect(r.amountUnit).toBe("g");
  });

  it("reads steps with bold titles", () => {
    expect(r.steps).toHaveLength(6);
    expect(r.steps[1].title).toBe("Brown the pork (7 min).");
    expect(r.steps[1].text).toMatch(/^Heat the oil in a wok or large pan on high\..*leaving any fat in the pan\.$/);
    expect(r.steps[5]).toEqual({ title: "Serve.", text: "Top with sesame seeds and spring onion greens." });
  });

  it("reads macros", () => {
    expect(r.kcal).toBe(417);
    expect(r.protein).toBe(43);
    expect(r.macros?.rows).toHaveLength(6);
    expect(r.macros?.note).toMatch(/^Estimates assume lean pork/);
  });

  it("reads notes", () => {
    expect(r.notes).toHaveLength(4);
    expect(r.notes[0].title).toBe("Protein + fibre boost: edamame.");
    expect(r.notes[3].text).toMatch(/^Toddler-friendly:.*instead\.$/);
  });
});

describe("Beetroot pasta (macros & notes beside ingredients)", async () => {
  const r = await parseSample("Creamy-Beetroot-Ricotta-Pasta.pdf");

  it("reads the header", () => {
    expect(r.title).toBe("Creamy Beetroot & Ricotta Pasta with Beef, Lentils & Zucchini");
    expect(r.description).toMatch(/^Pink beetroot-ricotta sauce.*mince pan\.$/);
    expect(r.serves).toBe(4);
    expect(r.timeMin).toBe(45);
    expect(r.yieldG).toBe(2900);
  });

  it("reads ingredients", () => {
    expect(r.ingredients).toHaveLength(17);
    expect(r.ingredients.at(-1)).toEqual({ group: undefined, name: "Reserved pasta water", amount: "~150" });
  });

  it("reads steps", () => {
    expect(r.steps).toHaveLength(6);
    expect(r.steps[0].title).toBe("Start the mince and lentils (35 min).");
    expect(r.steps[0].text).toMatch(/dries out early\.$/);
  });

  it("reads macros", () => {
    expect(r.kcal).toBe(843);
    expect(r.protein).toBe(60);
    expect(r.macros?.header).toEqual(["", "Per serve (~725 g)", "Per 100 g"]);
    expect(r.macros?.note).toMatch(/48 g protein each\.$/);
  });

  it("reads notes", () => {
    expect(r.notes).toHaveLength(4);
    expect(r.notes[3].text).toBe("Sauce thickens overnight: add a splash of water before reheating.");
  });
});
