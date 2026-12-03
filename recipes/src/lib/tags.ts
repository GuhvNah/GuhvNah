import type { ParsedRecipe } from "./types";

const PROTEINS: [string, RegExp][] = [
  ["Beef", /\bbeef|steak|brisket\b/i],
  ["Pork", /\bpork|bacon|ham\b|chorizo|prosciutto/i],
  ["Chicken", /\bchicken/i],
  ["Lamb", /\blamb\b/i],
  ["Turkey", /\bturkey/i],
  ["Fish", /\bfish|salmon|tuna|cod\b|barramundi|snapper|trout/i],
  ["Seafood", /\bprawn|shrimp|squid|mussel|scallops?\b(?!\s*\(pattypan)/i],
  ["Tofu", /\btofu|tempeh/i],
];

const MEAT = /\b(beef|pork|bacon|ham|chorizo|prosciutto|chicken|lamb|turkey|fish|salmon|tuna|cod|barramundi|snapper|trout|prawn|shrimp|squid|mussel|mince|sausage|anchov)/i;

const DISHES: [string, RegExp][] = [
  ["Pasta", /pasta|spaghetti|penne|rigatoni|lasagn|gnocchi/i],
  ["Stir-fry", /stir[- ]?fry/i],
  ["Curry", /curry|dal\b|dahl/i],
  ["Soup", /soup|broth|chowder/i],
  ["Salad", /salad/i],
  ["Noodles", /noodle|ramen|udon|soba|pad thai/i],
  ["Rice", /\brice\b|risotto|fried rice|pilaf/i],
  ["Bake", /bake|casserole|traybake|gratin/i],
  ["Tacos", /taco|burrito|quesadilla|fajita/i],
  ["Burger", /burger/i],
];

/** Suggest tags from a parsed recipe. Users can edit them afterwards. */
export function suggestTags(r: ParsedRecipe): string[] {
  const tags = new Set<string>();
  const ingredientText = r.ingredients.map((i) => i.name).join("\n");
  // The "main" ingredients are usually listed first, so only look there for proteins.
  const mainIngredients = r.ingredients.slice(0, 8).map((i) => i.name).join("\n") + "\n" + r.title;
  for (const [tag, re] of PROTEINS) if (re.test(mainIngredients)) tags.add(tag);
  if (r.ingredients.length && !MEAT.test(ingredientText)) tags.add("Vegetarian");
  for (const [tag, re] of DISHES) if (re.test(r.title)) tags.add(tag);
  if (r.timeMin && r.timeMin <= 30) tags.add("Quick");
  if (r.protein && r.protein >= 40) tags.add("High protein");
  if (/toddler[- ]friendly|kid[- ]friendly/i.test(r.rawText)) tags.add("Kid-friendly");
  return [...tags];
}
