/** The end of a duel: who won and why, the Elo counting up, the rank, rewards, rematch. */
import { useEffect, useState } from 'preact/hooks';
import { rankLabel, rankMove, rankProgress, stepAt } from '../../../domain/arena/ranks';
import type { MatchResult } from '../../../domain/arena/types';
import { arenaFight as text } from '../../../i18n/arena-fight.de';
import { botBadge } from '../../../i18n/arena-bots.de';
import { num } from '../../../i18n/format';
import { sounds } from '../../../services/audio';
import { haptics } from '../../../services/haptics';
import { Button } from '../../components/base';
import { Icon } from '../../design/icons';
import { confetti } from '../../fx/confetti';
import { Crest, Face } from './art';
import { clockText } from './duel-session';
import type { Fighter } from './fighter';
import { useCountTo } from './fx';
import { RankCeremony } from './RankCeremony';

export interface DuelRating {
  eloBefore: number;
  eloAfter: number;
  stepBefore: number;
  stepAfter: number;
}

export interface DuelResultProps {
  result: MatchResult;
  me: Fighter;
  opp: Fighter;
  /** Missing for duels that do not count. */
  rating?: DuelRating;
  funken: number;
  /** Names of titles earned with this duel. */
  titles: string[];
  notes: string[];
  /** A line from the bot. */
  cheer?: string;
  onAgain: () => void;
  onArena: () => void;
}

function reasonText(result: MatchResult, opponent: string): string {
  const r = text.result.reason;
  const won = result.outcome === 'win';
  if (result.endReason === 'forfeit') return won ? r.forfeitOpp(opponent) : r.forfeitMe;
  if (result.endReason === 'target') return won ? r.targetMe(clockText(result.durationMs)) : r.targetOpp(opponent, clockText(result.durationMs));
  if (result.endReason === 'out') return result.outcome === 'draw' ? r.outBoth : won ? r.outOpp(opponent) : r.outMe;
  if (result.endReason === 'cap') return r.cap;
  return r.time;
}

const signed = (n: number) => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(-n)}` : '±0');

function headline(result: MatchResult): string {
  if (result.outcome === 'draw') return text.result.draw;
  if (result.outcome === 'loss') return text.result.loss;
  const close = result.endReason !== 'forfeit' && result.me.score - result.opponent.score === 1;
  return close ? text.result.photoFinish : text.result.win;
}

export function DuelResult({ result, me, opp, rating, funken, titles, notes, cheer, onAgain, onArena }: DuelResultProps) {
  const move = rating ? rankMove(rating.stepBefore, rating.stepAfter) : undefined;
  const [ceremony, setCeremony] = useState(move?.change === 'promoted');
  const [run, setRun] = useState(false);
  const won = result.outcome === 'win';

  useEffect(() => {
    if (ceremony) return;
    const timers = [setTimeout(() => setRun(true), 700)];
    if (won && move?.change !== 'promoted') {
      sounds.success();
      haptics.success();
      confetti({ count: 90, durationMs: 2200 });
    } else if (result.outcome === 'loss') sounds.rest();
    return () => timers.forEach(clearTimeout);
  }, [ceremony]);

  const elo = useCountTo(rating?.eloBefore ?? 0, rating?.eloAfter ?? 0, run, 1300, (v) => v % 2 === 0 && sounds.tap());
  const delta = rating ? rating.eloAfter - rating.eloBefore : 0;

  let bar: { from: number; to: number; line: string } | undefined;
  if (rating) {
    const before = rankProgress(rating.stepBefore, rating.eloBefore);
    const after = rankProgress(rating.stepAfter, rating.eloAfter);
    const from = rating.stepBefore === rating.stepAfter ? before.fraction : rating.stepAfter > rating.stepBefore ? 0 : 1;
    bar = { from, to: after.fraction, line: after.next ? text.result.toNext(after.toNext, after.next.label) : text.result.top };
    if (after.inDanger) bar.line = text.result.danger;
  }

  return (
    <main class={`fullscreen af-result ${result.outcome}`}>
      <div class="af-result-scroll">
        <header class="af-result-head">
          <h1>{headline(result)}</h1>
          <p>{reasonText(result, opp.name)}</p>
        </header>

        <section class="af-score-duel">
          <ScoreSide fighter={me} score={result.me.score} bravo={result.me.bravo} side="me" winner={won} />
          <span class="af-score-colon" aria-hidden="true">
            :
          </span>
          <ScoreSide fighter={opp} score={result.opponent.score} bravo={result.opponent.bravo} side="opp" winner={result.outcome === 'loss'} />
        </section>

        {rating && bar && (
          <section class="af-rating">
            <div class="af-rating-crest">
              <Crest step={stepAt(rating.stepAfter)} size={64} />
            </div>
            <div class="af-rating-body">
              <p class="af-rating-rank">
                {rankLabel(rating.stepAfter, rating.eloAfter)}
                {move?.change === 'demoted' && <small class="bad">{text.result.demoted}</small>}
                {move?.change === 'promoted' && <small class="good">{text.result.promoted}</small>}
              </p>
              <p class="af-rating-elo">
                <b class="num">{num(elo)}</b>
                <span class={`af-delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}`}>{signed(delta)}</span>
              </p>
              <div class="af-rank-bar">
                <i style={{ width: `${(run ? bar.to : bar.from) * 100}%` }} />
              </div>
              <p class="small muted">{bar.line}</p>
            </div>
          </section>
        )}

        <ul class="af-rewards">
          {funken > 0 && (
            <li class="af-reward-funken">
              <Icon name="spark" size={18} />
              {text.result.funken(funken)}
            </li>
          )}
          {titles.map((t) => (
            <li key={t} class="af-reward-title">
              <Icon name="medal" size={18} />
              {text.result.title(t)}
            </li>
          ))}
        </ul>
        {notes.map((n) => (
          <p key={n} class="small muted center">
            {n}
          </p>
        ))}
        {cheer && <p class="af-cheer">{cheer}</p>}
      </div>

      <div class="af-result-actions">
        <Button variant="primary" block icon="repeat" onClick={onAgain}>
          {text.again}
        </Button>
        <Button variant="ghost" block onClick={onArena}>
          {text.toArena}
        </Button>
      </div>

      {ceremony && move && <RankCeremony from={move.from} to={move.to} big={move.tierChanged} onDone={() => setCeremony(false)} />}
    </main>
  );
}

function ScoreSide({ fighter, score, bravo, side, winner }: { fighter: Fighter; score: number; bravo: number; side: 'me' | 'opp'; winner: boolean }) {
  const shown = useCountTo(0, score, true, 800);
  return (
    <div class={`af-score-side ${side}${winner ? ' winner' : ''}`}>
      <Face src={fighter.image} name={fighter.name} initials={fighter.initials} side={side} />
      <span class="af-score-name">
        <span class="ellipsis">{fighter.me ? text.you : fighter.name}</span>
        {fighter.kind === 'bot' && !fighter.me && <i class="af-bot">{botBadge}</i>}
      </span>
      <b class="num">{shown}</b>
      <small>{bravo > 0 ? text.result.bravo(bravo) : ' '}</small>
    </div>
  );
}
