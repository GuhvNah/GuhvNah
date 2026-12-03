export interface Ingredient {
  /** Sub-heading the ingredient sits under, e.g. "Sauce". */
  group?: string;
  name: string;
  /** Amount as printed, e.g. "400" or "~150". */
  amount: string;
}

export interface Step {
  /** Bold lead-in, e.g. "Brown the pork (7 min)." */
  title?: string;
  text: string;
}

export interface MacroTable {
  header: string[];
  rows: string[][];
  note?: string;
}

export interface ExtraSection {
  heading: string;
  text: string;
}

/** Everything that can be read from a recipe card PDF. */
export interface ParsedRecipe {
  title: string;
  description: string;
  /** The raw "Serves · Time · Yield" line. */
  meta: string;
  serves?: number;
  timeMin?: number;
  yieldG?: number;
  /** Unit of the amount column, e.g. "g". */
  amountUnit: string;
  ingredients: Ingredient[];
  steps: Step[];
  macros?: MacroTable;
  /** Energy per serve, kcal. */
  kcal?: number;
  /** Protein per serve, grams. */
  protein?: number;
  notes: Step[];
  extraSections: ExtraSection[];
  /** All text on the card, for search. */
  rawText: string;
}

export interface Recipe extends ParsedRecipe {
  id: string;
  tags: string[];
  favorite: boolean;
  /** 0 = unrated, otherwise 1–5. */
  rating: number;
  /** Your own notes ("used half the chilli"). */
  myNotes: string;
  addedAt: number;
  updatedAt: number;
  /** Original file name of the PDF. */
  fileName: string;
  /** True when the parser could not find ingredients or steps. */
  needsReview: boolean;
}
