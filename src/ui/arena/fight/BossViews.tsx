/** What a boss fight looks like: the story before it, the picture over the camera, and the end of it. */
import { bossById, type Stage } from '../../../domain/arena/bosses';
import { currentPhase, fightTimeLeftMs, nextPunishInMs, type FightState } from '../../../domain/arena/campaign';
import { arenaFight as text } from '../../../i18n/arena-fight.de';
import { arenaStory } from '../../../i18n/arena-story.de';
import { clock } from '../../../i18n/format';
import { Button, IconButton } from '../../components/base';
import { Heart, Minion } from './art';
import { clockText } from './duel-session';
import type { HudPhase } from './DuelHud';

export const enemyName = (stage: Stage) => (stage.minion ? (arenaStory.minions[stage.minion]?.name ?? stage.name) : stage.name);

/** The picture of the enemy: the painting of a boss, or the drawn figure of a small one. */
export function Enemy({ stage, share = 1, hit = 0, defeated }: { stage: Stage; share?: number; hit?: number; defeated?: boolean }) {
  const boss = stage.bossId ? bossById(stage.bossId) : undefined;
  if (!boss) return <Minion kind={stage.minion!} units={stage.units} share={share} hit={hit} defeated={defeated} />;
  return (
    <div class={`af-portrait${defeated ? ' defeated' : ''}`}>
      <div key={hit} class={hit ? 'af-flinch' : ''}>
        <img src={`${import.meta.env.BASE_URL}${boss.image}`} alt="" />
      </div>
    </div>
  );
}

export function BossIntro({ stage, attempts, onStart, onClose }: { stage: Stage; attempts: number; onStart: () => void; onClose: () => void }) {
  const story = stage.bossId ? arenaStory.bosses[stage.bossId] : undefined;
  const { hp, hearts, timeLimitMs, phases } = stage.encounter;
  return (
    <main class="fullscreen af-intro">
      <div class="af-scroll">
        <div class={`af-intro-art${stage.bossId ? ' boss' : ' minion'}`}>
          <Enemy stage={stage} />
          <IconButton icon="close" label={text.close} onClick={onClose} filled />
          <div class="af-intro-title">
            <p class="voice">{stage.bossId ? text.boss.chapter(stage.chapter) : text.boss.minion}</p>
            <h1>{enemyName(stage)}</h1>
          </div>
        </div>
        <div class="af-intro-body">
          <p>{story?.story ?? (stage.minion && arenaStory.minions[stage.minion]?.about)}</p>
          {story && <blockquote class="voice">{story.taunt}</blockquote>}
          <dl class="af-facts">
            <div>
              <dt>{text.boss.lives}</dt>
              <dd class="num">{hp}</dd>
            </div>
            <div>
              <dt>{text.boss.hearts}</dt>
              <dd class="af-fact-hearts" aria-label={String(hearts)}>
                {Array.from({ length: hearts }, (_, i) => (
                  <Heart key={i} />
                ))}
              </dd>
            </div>
            <div>
              <dt>{text.boss.time}</dt>
              <dd class="num">{clock(timeLimitMs / 1000)}</dd>
            </div>
          </dl>
          <h2>{text.boss.phases}</h2>
          <ol class="af-phase-list">
            {phases.map((p) => (
              <li key={p.key} class={p.kind}>
                <b>{arenaStory.phases[p.key]?.name}</b>
                <span>{arenaStory.phaseKinds[p.kind]}</span>
              </li>
            ))}
          </ol>
          <p class="small muted center">
            {text.boss.reward(stage.reward.funken)}
            {attempts > 0 && <br />}
            {attempts > 0 && text.boss.attempts(attempts)}
          </p>
        </div>
      </div>
      <div class="af-actions">
        <Button variant="primary" block icon="camera" onClick={onStart}>
          {text.boss.start}
        </Button>
      </div>
    </main>
  );
}

export interface BossHudProps {
  stage: Stage;
  fight: FightState;
  phase: HudPhase;
  atMs: number;
  ready: boolean;
  /** Last hit; `id` changes with every one. */
  hit?: { id: number; damage: number; clean: boolean };
  heal?: { id: number; amount: number };
  strike: number;
  /** Counts the phase changes, for the banner. */
  phaseShown: number;
  stamp?: string;
}

/** The telegraph before a strike or a heal appears this long ahead. */
const WARN_MS = 5000;

export function BossHud({ stage, fight, phase, atMs, ready, hit, heal, strike, phaseShown, stamp }: BossHudProps) {
  const { encounter } = stage;
  const share = Math.max(0, fight.hp / encounter.hp);
  const rules = currentPhase(fight);
  const names = arenaStory.phases[rules.key];
  const punish = phase === 'run' ? nextPunishInMs(fight) : undefined;
  const window = punish && (punish.kind === 'strike' ? (fight.strikesInPause ? rules.strikeEveryMs : rules.graceMs) : fight.healsInPause ? rules.healEveryMs : rules.graceMs);
  const warn = punish && window && punish.inMs <= Math.min(WARN_MS, window) ? punish : undefined;
  const countdown = phase === 'countdown' ? Math.ceil(-atMs / 1000) : undefined;
  const resting = phase === 'run' && fight.status === 'rest';

  return (
    <div class={`af-hud boss${stage.minion ? ' minion-fight' : ''}${warn?.kind === 'strike' ? ' threatened' : ''}`}>
      <div class="af-boss-bar">
        <div class="af-boss-head">
          <b class="ellipsis">{enemyName(stage)}</b>
          <span class="ellipsis">{names?.name}</span>
          <time class={fightTimeLeftMs(fight) <= 20_000 && phase === 'run' ? 'bad' : ''}>{clockText(fightTimeLeftMs(fight))}</time>
        </div>
        <div class={`af-life ${rules.kind}`} role="progressbar" aria-valuenow={fight.hp} aria-valuemax={encounter.hp} aria-label={text.boss.lives}>
          <i class="af-life-ghost" style={{ width: `${share * 100}%` }} />
          <i class="af-life-fill" style={{ width: `${share * 100}%` }} />
          {encounter.phases.slice(1).map((p) => (
            <s key={p.key} style={{ left: `${p.fromPct * 100}%` }} />
          ))}
          <span class="num">
            {fight.hp} / {encounter.hp}
          </span>
        </div>
        <div class="af-hearts" aria-label={text.boss.heartsLeft(fight.hearts)}>
          {Array.from({ length: encounter.hearts }, (_, i) => (
            <Heart key={`${i}-${i < fight.hearts}`} lost={i >= fight.hearts} />
          ))}
        </div>
      </div>

      <div class="af-enemy">
        {warn && (
          <p class={`af-warn ${warn.kind}`} role="alert">
            {warn.kind === 'strike' ? text.boss.strikeIn(Math.ceil(warn.inMs / 1000)) : text.boss.healIn(Math.ceil(warn.inMs / 1000))}
          </p>
        )}
        <div class={`af-enemy-frame${warn ? ` winding ${warn.kind}` : ''}`} style={warn && window ? { '--wind': String(1 - warn.inMs / Math.min(WARN_MS, window)) } : undefined}>
          <Enemy stage={stage} share={share} hit={hit?.id ?? 0} defeated={fight.status === 'won'} />
        </div>
        {hit && (
          <b key={hit.id} class={`af-damage${hit.damage > 1 ? ' crit' : ''}`}>
            −{hit.damage}
            {hit.damage > 1 && <small>{text.boss.clean}</small>}
          </b>
        )}
        {heal && (
          <b key={`h${heal.id}`} class="af-damage heal">
            +{heal.amount}
          </b>
        )}
      </div>

      {(phase === 'run' || phase === 'over') && (
        <div class="af-mine">
          <b key={fight.reps}>{fight.reps}</b>
          <span>{text.boss.count}</span>
        </div>
      )}

      {phase === 'run' && !resting && names && (
        <p key={`hint-${rules.key}`} class="af-phase-hint">
          {names.hint}
        </p>
      )}

      {resting && (
        <div class="af-rest" role="status">
          <p>{text.boss.newPhase(fight.phase + 1)}</p>
          <h2 key={phaseShown}>{names?.name}</h2>
          <p class="af-rest-hint">{names?.hint}</p>
          <b class="num">{Math.ceil(fight.restLeftMs / 1000)}</b>
          <small>
            {text.boss.rest}. {text.boss.restSub}
          </small>
        </div>
      )}

      {phase === 'setup' && (
        <div class="af-ready">
          <p>{ready ? text.hud.go : text.hud.getReady}</p>
        </div>
      )}
      {countdown !== undefined && (
        <div class="af-count" role="timer" aria-live="assertive">
          <span key={countdown}>
            <i aria-hidden="true" />
            {Math.min(3, countdown)}
          </span>
        </div>
      )}
      {phase === 'run' && atMs < 800 && (
        <div class="af-count go">
          <span>
            <i aria-hidden="true" />
            {text.hud.go}
          </span>
        </div>
      )}

      {strike > 0 && (
        <div key={strike} class="af-strike" role="status">
          <span>{text.boss.struck}</span>
        </div>
      )}
      {stamp && (
        <div class="af-stamp">
          <span>{stamp}</span>
        </div>
      )}
    </div>
  );
}
