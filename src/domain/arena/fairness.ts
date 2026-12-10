/**
 * What is fixed in every rated duel, so everybody is counted the same way. Training outside the arena keeps
 * whatever the person has set.
 */
import type { CounterConfig } from '../rep-counter';

/** Counter thresholds of a rated duel: the "Streng" depth of the settings and the standard top angle. */
export const RANKED_COUNTER: Partial<CounterConfig> = {
  depthAngle: 100,
  upAngle: 155,
  // The duel decides when it is over, not the idle timer of the counter.
  autoEnd: false,
};

export const RANKED_FAIRNESS = {
  /** No +1 / −1 buttons. */
  manualAdjust: false,
  /** No typing a number in afterwards. */
  manualEntry: false,
  /** Only the camera counter counts. */
  source: 'camera',
} as const;

export type NicknameIssue = 'short' | 'long' | 'chars' | 'reserved';

const RESERVED = ['bot', 'admin', 'stahlkoerper', 'stahlkörper', 'moderator', 'system'];

/** Tidies a nickname as typed: trimmed, inner spaces become one underscore. */
export const tidyNickname = (name: string) => name.trim().replace(/\s+/g, '_');

/**
 * Rules for the nickname shown to other players: 3 to 16 characters, letters, digits, dot, underscore, hyphen.
 * No @ and no spaces, so nobody types an e-mail address or a full name by accident.
 */
export function nicknameIssue(name: string, taken: readonly string[] = []): NicknameIssue | undefined {
  const tidy = tidyNickname(name);
  if (tidy.length < 3) return 'short';
  if (tidy.length > 16) return 'long';
  if (!/^[\p{L}\p{N}._-]+$/u.test(tidy)) return 'chars';
  const lower = tidy.toLowerCase();
  if (RESERVED.includes(lower) || taken.some((t) => t.toLowerCase() === lower)) return 'reserved';
  return undefined;
}
