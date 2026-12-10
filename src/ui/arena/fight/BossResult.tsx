/** The end of a boss fight: beaten or not, stars, what was won, and on to the next stage. */
import { useEffect, useState } from 'preact/hooks';
import type { Stage } from '../../../domain/arena/bosses';
import type { FightSummary } from '../../../domain/arena/campaign';
import { arenaFight as text } from '../../../i18n/arena-fight.de';
import { arenaStory } from '../../../i18n/arena-story.de';
import { clock } from '../../../i18n/format';
import { sounds } from '../../../services/audio';
import { haptics } from '../../../services/haptics';
import { Button } from '../../components/base';
import { confetti } from '../../fx/confetti';
import { enemyName, Enemy } from './BossViews';

export interface BossResultProps {
  stage: Stage;
  summary: FightSummary;
  /** Why it was lost. */
  lostBy?: 'hearts' | 'time' | 'quit';
  /** Life the enemy had left. */
  hpLeft: number;
  funken: number;
  title?: string;
  note?: string;
  /** Absent on the last stage and after a defeat. */
  onNext?: () => void;
  /** The whole campaign is beaten. */
  finished?: boolean;
  onAgain: () => void;
  onArena: () => void;
}


export function BossResult({ stage, summary, lostBy, hpLeft, funken, title, note, onNext, finished, onAgain, onArena }: BossResultProps) {
  const won = summary.won;
  const story = stage.bossId ? arenaStory.bosses[stage.bossId] : undefined;
  const [breathe, setBreathe] = useState(won && onNext ? stage.restAfterSec : 0);

  useEffect(() => {
    if (!won) return sounds.rest();
    sounds.record();
    haptics.record();
    confetti({ count: stage.bossId ? 170 : 80, style: 'sparks', origin: 'center', durationMs: stage.bossId ? 2800 : 1900 });
  }, []);

  useEffect(() => {
    if (breathe <= 0) return;
    const timer = setTimeout(() => setBreathe((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [breathe]);

  const headline = won ? text.boss.won : lostBy === 'time' ? text.boss.lostTime : lostBy === 'quit' ? text.boss.gaveUp : text.boss.lostHearts;

  return (
    <main class={`fullscreen af-boss-result ${won ? 'won' : 'lost'}`}>
      <div class="af-scroll">
        <div class={`af-end-art${stage.bossId ? ' boss' : ' minion'}`}>
          <Enemy stage={stage} share={won ? 0 : hpLeft / stage.encounter.hp} defeated={won} />
          {won && stage.bossId && (
            <svg class="af-crack" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path d="M57 -2 L55 6 L49 11 L52 17 L47 21 L56 27 L53 33 L45 37 L48 43 L41 47 L46 54 L52 56 L48 64 L53 69 L49 76 M47 21 L41 20 L37 26 L30 25 L26 32 M56 27 L63 31 L66 29 L73 37 L72 43 M41 47 L34 46 L29 52 L22 51 M52 56 L59 60 L64 59 L68 67" />
            </svg>
          )}
        </div>
        <div class="af-end-body">
          <h1>{headline}</h1>
          <p class="af-end-name">{enemyName(stage)}</p>
          {won && (
            <div class="af-stars" role="img" aria-label={text.boss.stars(summary.stars)}>
              {[1, 2, 3].map((n) => (
                <img
                  key={n}
                  src={`${import.meta.env.BASE_URL}art/ic/star.webp`}
                  alt=""
                  class={n <= summary.stars ? 'on' : ''}
                  style={{ animationDelay: `${300 + n * 260}ms` }}
                />
              ))}
            </div>
          )}
          <p>{won ? story?.defeated : text.boss.remaining(hpLeft)}</p>
          {won && summary.stars < 3 && <p class="small muted">{text.boss.starHint}</p>}
          <ul class="af-rewards">
            {funken > 0 && (
              <li class="af-reward-funken">
                <i aria-hidden="true" />
                {text.result.funken(funken)}
              </li>
            )}
            {title && <li class="af-reward-title">{text.result.title(title)}</li>}
          </ul>
          <dl class="af-facts">
            <div>
              <dt>{text.boss.count}</dt>
              <dd class="num">{summary.reps}</dd>
              {summary.cleanReps > 0 && <small>{text.boss.cleanReps(summary.cleanReps)}</small>}
            </div>
            <div>
              <dt>{text.boss.duration}</dt>
              <dd class="num">{clock(summary.clockMs / 1000)}</dd>
            </div>
          </dl>
          {note && <p class="small muted">{note}</p>}
          {finished && <p class="accent">{text.boss.finished}</p>}
        </div>
      </div>
      <div class="af-actions">
        {onNext ? (
          <>
            {breathe > 0 && (
              <p class="small center muted num" role="timer">
                {text.boss.breathe(breathe)}
              </p>
            )}
            <Button variant="primary" big block icon="right" onClick={onNext}>
              {text.boss.next}
            </Button>
            <div class="grid-2">
              <Button variant="ghost" onClick={onAgain}>
                {text.again}
              </Button>
              <Button variant="ghost" onClick={onArena}>
                {text.toArena}
              </Button>
            </div>
          </>
        ) : (
          <>
            <Button variant="primary" big block icon="repeat" onClick={onAgain}>
              {won ? text.again : text.boss.again}
            </Button>
            <Button variant="ghost" block onClick={onArena}>
              {text.toArena}
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
