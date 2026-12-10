/** Shared between the arena screens and the fight screen: what a fight is started with. */
import type { MatchFormat } from '../../domain/arena/types';

export type FightRequest =
  | { kind: 'duel'; format: MatchFormat; opponent: 'search' | 'bot'; botId?: string }
  | { kind: 'boss'; stageId: string };

/** Link target of the fight page: #/kampf?kind=duel&format=sprint&opponent=bot&bot=ID or #/kampf?kind=boss&stage=ID */
export const fightHash = (request: FightRequest): string =>
  request.kind === 'boss'
    ? `#/kampf?kind=boss&stage=${encodeURIComponent(request.stageId)}`
    : `#/kampf?kind=duel&format=${request.format}&opponent=${request.opponent}${request.botId ? `&bot=${encodeURIComponent(request.botId)}` : ''}`;
