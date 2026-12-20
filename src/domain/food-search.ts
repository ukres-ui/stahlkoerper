/** Local food search: forgiving about umlauts and word order, best matches first. */
import type { FoodItem, Meal } from './types';

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    // Other accents (Crème fraîche, Chicorée) lose their mark, so "creme" finds them. The umlauts above went first.
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ae/g, 'a')
    .replace(/oe/g, 'o')
    .replace(/ue/g, 'u')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lower is better; undefined means no match. */
export function matchScore(query: string[], haystack: string): number | undefined {
  let score = 0;
  for (const word of query) {
    const at = haystack.indexOf(word);
    if (at < 0) return undefined;
    if (at === 0) score += 0;
    else if (haystack[at - 1] === ' ') score += 1;
    else score += 4;
  }
  return score * 100 + haystack.length;
}

export function searchFoods<T extends Pick<FoodItem, 'id' | 'name' | 'brand' | 'favorite'>>(
  items: readonly T[],
  query: string,
  limit = 30,
  preferred: ReadonlySet<string> = new Set(),
): T[] {
  const words = normalize(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  const hits: { item: T; score: number }[] = [];
  for (const item of items) {
    const score = matchScore(words, normalize(item.brand ? `${item.name} ${item.brand}` : item.name));
    if (score === undefined) continue;
    hits.push({ item, score: score - (item.favorite ? 150 : 0) - (preferred.has(item.id) ? 80 : 0) });
  }
  return hits
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((h) => h.item);
}

/** The meal that fits the time of day. */
export function mealAt(date: Date): Meal {
  const hour = date.getHours() + date.getMinutes() / 60;
  if (hour >= 4 && hour < 10.5) return 'breakfast';
  if (hour >= 11 && hour < 14.5) return 'lunch';
  if (hour >= 17 && hour < 21.5) return 'dinner';
  return 'snack';
}
