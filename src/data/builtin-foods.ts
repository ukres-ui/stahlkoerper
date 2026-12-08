/**
 * The built-in food list. Values come from the Bundeslebensmittelschlüssel (BLS) 4.0 of the
 * Max Rubner-Institut, CC BY 4.0. It is loaded on first use to keep the start fast.
 */
import type { FoodItem } from '../domain/types';

let cache: Promise<FoodItem[]> | undefined;

type Row = [string, string, number, number | null, number, number, number | null, number | null, number | null, number | null, number | null];

export function builtinFoods(): Promise<FoodItem[]> {
  cache ??= import('./foods.builtin.json').then((module) => {
    const data = module.default as unknown as { categories: string[]; foods: Row[] };
    return data.foods.map(([code, name, category, servingG, kcal, protein, carbs, fat, sugar, fiber, salt]) => ({
      id: `bls:${code}`,
      createdAt: 0,
      updatedAt: 0,
      name,
      source: 'builtin' as const,
      category: data.categories[category],
      servingG: servingG ?? undefined,
      per100: {
        kcal,
        protein,
        carbs: carbs ?? 0,
        fat: fat ?? 0,
        sugar: sugar ?? undefined,
        fiber: fiber ?? undefined,
        salt: salt ?? undefined,
      },
    }));
  });
  return cache;
}
