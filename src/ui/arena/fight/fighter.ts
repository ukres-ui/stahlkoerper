/** One side of a duel as the screens show it. */
import type { Bot } from '../../../domain/arena/bots';
import { arenaBots } from '../../../i18n/arena-bots.de';

export interface Fighter {
  kind: 'bot' | 'human';
  /** True for the own side. */
  me?: boolean;
  /** Bot id or server player id. */
  id: string;
  name: string;
  elo: number;
  /** Own rank step (it keeps a demotion buffer); others are derived from their Elo. */
  step?: number;
  image?: string;
  color?: string;
  initials?: string;
  /** Home town of a bot. */
  place?: string;
}

export const botFighter = (bot: Bot): Fighter => ({
  kind: 'bot',
  id: bot.id,
  name: bot.name,
  elo: bot.elo,
  image: `${import.meta.env.BASE_URL}${bot.avatar}`,
  color: bot.color,
  initials: bot.initials,
  place: arenaBots[bot.id]?.place,
});
