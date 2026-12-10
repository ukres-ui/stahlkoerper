/**
 * Everything drawn over the camera picture of a duel, readable from two metres: the live score bar with the
 * heat seam on top, the own count big at the bottom, countdown, Bravo and the final stamp.
 */
import { pauseLeftMs, scoreToBeat, timeLeftMs } from '../../../domain/arena/formats';
import { stepAt, stepForElo } from '../../../domain/arena/ranks';
import { arenaFight as text } from '../../../i18n/arena-fight.de';
import { arenaStory } from '../../../i18n/arena-story.de';
import { botBadge } from '../../../i18n/arena-bots.de';
import { Face } from './art';
import { clockText, seam, type DuelSession } from './duel-session';
import type { Fighter } from './fighter';

/** Camera not ready yet, waiting for the start, counting, or already decided. */
export type HudPhase = 'setup' | 'countdown' | 'run' | 'over';

export interface DuelHudProps {
  session: DuelSession;
  me: Fighter;
  opp: Fighter;
  phase: HudPhase;
  /** Time since the start signal, negative while the countdown runs. */
  atMs: number;
  /** Position found, waiting for the start. */
  ready: boolean;
  /** Seconds left to be ready (real duels cancel after that). */
  readyLeft?: number;
  /** Counters that replay the effect when they change. */
  bravo: number;
  oppBravo: number;
  banner?: string;
  stamp?: string;
}

export function DuelHud(props: DuelHudProps) {
  const { session, me, opp, phase, atMs, ready, readyLeft, bravo, oppBravo, banner, stamp } = props;
  const { duel } = session;
  const [mine, theirs] = duel.sides;
  const format = duel.rules.format;
  const clockMs = Math.max(0, atMs);
  const left = timeLeftMs(duel, clockMs);
  const urgent = format === 'sprint' && phase === 'run' && left <= 10_000;
  const diff = mine.score - theirs.score;
  const counting = phase === 'run' || phase === 'over';
  const countdown = phase === 'countdown' ? Math.ceil(-atMs / 1000) : undefined;

  return (
    <div class={`af-hud ${format}${urgent ? ' urgent' : ''}`}>
      <div class={`af-bar${diff > 0 ? ' lead-me' : diff < 0 ? ' lead-opp' : ''}`}>
        <div class="af-bar-row">
          <div class="af-bar-side me">
            <Face name={me.name} initials={me.initials} side="me" />
            <span class="af-bar-name ellipsis">{text.you}</span>
            <b key={mine.score} class="af-bar-score" data-testid="score-me">
              {mine.score}
            </b>
          </div>
          <div class="af-bar-clock" role="timer">
            <b>{format === 'sprint' ? clockText(counting ? left : duel.rules.timeLimitMs) : format === 'race' ? duel.rules.target : clockText(Math.floor(clockMs / 1000) * 1000)}</b>
            <small>{format === 'sprint' ? text.hud.clock : format === 'race' ? arenaStory.formats.race.name : arenaStory.formats.marathon.name}</small>
          </div>
          <div class="af-bar-side opp">
            <b key={theirs.score} class="af-bar-score">
              {theirs.score}
            </b>
            <span class="af-bar-name">
              <span class="ellipsis">{opp.name}</span>
              <i>{opp.kind === 'bot' ? botBadge : stepAt(stepForElo(opp.elo)).label}</i>
            </span>
            <Face src={opp.image} name={opp.name} color={opp.color} initials={opp.initials} side="opp" />
          </div>
        </div>

        {format === 'sprint' && (
          <div class="af-tug" aria-hidden="true">
            <i style={{ width: `${seam(mine.score, theirs.score) * 100}%` }} />
            <b style={{ left: `${seam(mine.score, theirs.score) * 100}%` }} />
          </div>
        )}

        {format === 'race' && (
          <div class="af-tracks">
            {[mine, theirs].map((side, i) => (
              <div key={i} class={`af-track ${i === 0 ? 'me' : 'opp'}`} role="progressbar" aria-valuenow={side.score} aria-valuemax={duel.rules.target}>
                <i style={{ width: `${Math.min(100, (side.score / (duel.rules.target ?? 25)) * 100)}%` }} />
              </div>
            ))}
          </div>
        )}

        {format === 'marathon' && (
          <div class="af-fuses">
            {([0, 1] as const).map((i) => {
              const side = duel.sides[i];
              const max = side.lastRepAtMs === undefined ? (duel.rules.startGraceMs ?? 10_000) : (duel.rules.maxPauseMs ?? 6000);
              const rest = side.out ? 0 : counting ? (pauseLeftMs(duel, i, clockMs) ?? max) : max;
              const share = Math.min(1, rest / max);
              const danger = !side.out && counting && rest < 2500;
              return (
                <div key={i} class={`af-fuse ${i === 0 ? 'me' : 'opp'}${danger ? ' danger' : ''}${side.out ? ' out' : ''}`}>
                  <span class="af-fuse-line" style={{ width: `${share * 100}%` }}>
                    {!side.out && <b />}
                  </span>
                  <small>{side.out ? text.hud.out : `${Math.ceil(rest / 1000)} s`}</small>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {oppBravo > 0 && (
        <div key={`opp-${oppBravo}`} class="af-oppbravo" role="status">
          {text.hud.oppBravo(opp.name)}
        </div>
      )}
      {banner && (
        <div class="af-banner" role="alert">
          {banner}
        </div>
      )}

      {phase !== 'setup' && phase !== 'countdown' && (
        <div class="af-mine">
          <b key={mine.score} aria-live="assertive">
            {mine.score}
          </b>
          <span class={diff > 0 ? 'good' : diff < 0 ? 'bad' : ''}>{status(session, opp.name, diff)}</span>
        </div>
      )}

      {phase === 'setup' && (
        <div class="af-ready">
          <p>{ready ? text.hud.waitFor(opp.name) : text.hud.getReady}</p>
          {readyLeft !== undefined && <small>{text.hud.readyDeadline(readyLeft)}</small>}
        </div>
      )}

      {countdown !== undefined && countdown <= 3 && (
        <div class="af-count" role="timer" aria-live="assertive">
          <span key={countdown}>
            <i aria-hidden="true" />
            {countdown}
          </span>
        </div>
      )}
      {countdown !== undefined && countdown > 3 && (
        <div class="af-count">
          <p>{text.hud.getReady}</p>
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

      {bravo > 0 && <Bravo key={bravo} />}
      {stamp && (
        <div class="af-stamp" role="status">
          <span>{stamp}</span>
        </div>
      )}
    </div>
  );
}

/** The one line under the own count: lead, or what the rules of the format ask for right now. */
function status(session: DuelSession, name: string, diff: number): string {
  const { duel } = session;
  const [mine, theirs] = duel.sides;
  if (duel.rules.format === 'marathon') {
    if (mine.out) return theirs.out ? text.hud.youOut : text.hud.holdOn(name);
    const goal = scoreToBeat(duel, 0);
    if (goal !== undefined) return text.hud.beat(Math.max(1, goal - mine.score + 1));
  }
  return diff > 0 ? text.hud.ahead(diff) : diff < 0 ? text.hud.behind(-diff) : text.hud.even;
}

/** Praise for a very clean repetition: gold rays, the word, the extra repetition. */
export function Bravo() {
  return (
    <div class="af-bravo" role="status">
      <i class="af-rays" aria-hidden="true" />
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} class="af-mote" style={{ '--a': `${i * 30 + 8}deg`, '--d': `${120 + (i % 3) * 36}px` }} aria-hidden="true" />
      ))}
      <b>{text.hud.bravo}</b>
      <span>{text.hud.bravoExtra}</span>
    </div>
  );
}
