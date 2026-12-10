/** The own rank: crest, the way to the next step, the rating curve, the numbers and the ladder of all ranks. */
import { useState } from 'preact/hooks';
import { href } from '../../app/router';
import { arenaProfile, arenaRank, arenaStanding, arenaTitles } from '../../data/arena';
import { DIVISION_LABEL, TIERS } from '../../domain/arena/ranks';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { clock, date, num } from '../../i18n/format';
import { Icon } from '../design/icons';
import { RankCrest, tierColor } from './Crest';
import { ArenaTop, css, useRoll } from './parts';

const W = 340;
const H = 168;
const PAD = { left: 6, right: 46, top: 22, bottom: 10 };

interface Point {
  at: number;
  elo: number;
  delta: number;
}

/** Rating after every duel, with the tier borders it crossed. Touch or hover shows a single duel. */
function EloChart({ history }: { history: readonly Point[] }) {
  const [pick, setPick] = useState<number>();
  const first = history[0]!;
  const values = [first.elo - first.delta, ...history.map((p) => p.elo)];
  const low = Math.min(...values) - 30;
  const high = Math.max(Math.max(...values) + 30, low + 120);
  const step = (W - PAD.left - PAD.right) / (values.length - 1);
  const x = (i: number) => PAD.left + i * step;
  const y = (v: number) => PAD.top + ((high - v) / (high - low)) * (H - PAD.top - PAD.bottom);
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const last = values.length - 1;
  const borders = TIERS.filter((t) => t.from > low && t.from < high);
  const move = (event: PointerEvent) => {
    const box = (event.currentTarget as SVGElement).getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    setPick(Math.max(1, Math.min(last, Math.round((px - PAD.left) / step))));
  };
  const picked = pick === undefined ? undefined : history[pick - 1];

  return (
    <div class="ar-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${text.rank.chart}: ${values.map((v) => num(v)).join(', ')}`} onPointerDown={move} onPointerMove={move} onPointerLeave={() => setPick(undefined)}>
        <defs>
          <linearGradient id="ar-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="var(--accent)" stop-opacity="0.3" />
            <stop offset="1" stop-color="var(--accent)" stop-opacity="0" />
          </linearGradient>
        </defs>
        {borders.map((t) => (
          <g key={t.key}>
            <line class="border" x1={PAD.left} x2={W - PAD.right} y1={y(t.from)} y2={y(t.from)} />
            <text x={W - PAD.right + 6} y={y(t.from) + 4}>
              {t.name}
            </text>
          </g>
        ))}
        <path class="area" d={`${line} L${x(last)} ${H - PAD.bottom} L${x(0)} ${H - PAD.bottom}Z`} />
        <path class="line" d={line} pathLength={1} />
        {pick !== undefined && <line class="cross" x1={x(pick)} x2={x(pick)} y1={PAD.top - 6} y2={H - PAD.bottom} />}
        <circle class="dot" cx={x(pick ?? last)} cy={y(values[pick ?? last]!)} r="5.5" />
        {pick === undefined && (
          <text class="now" x={x(last)} y={y(values[last]!) - 11} text-anchor="end">
            {num(values[last]!)}
          </text>
        )}
      </svg>
      <p class="ar-chart-tip num" aria-live="polite">
        {picked ? (
          <>
            {date(picked.at)}: <b>{num(picked.elo)}</b> <span class={picked.delta >= 0 ? 'up' : 'down'}>({picked.delta >= 0 ? '+' : '−'}{Math.abs(picked.delta)})</span>
          </>
        ) : (
          ' '
        )}
      </p>
    </div>
  );
}

function Numbers() {
  const { stats } = arenaStanding.value;
  const cells: [string, string][] = [
    [text.rank.played, num(stats.played)],
    [text.rank.wins, num(stats.wins)],
    [text.rank.winRate, stats.played ? `${Math.round(stats.winRate * 100)} %` : '–'],
    [text.rank.streak, num(stats.bestStreak)],
    [text.rank.reps, num(stats.reps)],
    [text.rank.bravo, num(stats.bravo)],
    [text.rank.vsHumans, num(stats.vsHumans)],
    [text.rank.fastest, stats.fastestRaceMs ? clock(stats.fastestRaceMs / 1000) : '–'],
  ];
  return (
    <dl class="ar-numbers">
      {cells.map(([label, value], i) => (
        <div key={label} style={css({ '--i': i })}>
          <dt>{label}</dt>
          <dd class="num">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Ladder() {
  const { step } = arenaRank.value;
  const peak = arenaRank.value.peak.tier;
  return (
    <ol class="ar-ladder">
      {[...TIERS].reverse().map((t, i) => {
        const here = t.key === step.tier.key;
        return (
          <li key={t.key} class={here ? 'here' : t.from > peak.from ? 'ahead' : ''} style={css({ '--metal': tierColor(t.key), '--i': i })}>
            <RankCrest tier={t.key} size={here ? 64 : 48} dim={t.from > peak.from} shine={here} />
            <span class="grow">
              <strong>{t.name}</strong>
              <span class="num">{t.from <= 500 ? text.rank.below(t.to!) : text.rank.from(t.from)}</span>
            </span>
            {here && (
              <span class="ar-here-tag">
                {step.division !== 0 && (
                  <span class="ar-pips" aria-label={`Stufe ${DIVISION_LABEL[step.division]}`}>
                    {[3, 2, 1].map((d) => (
                      <i key={d} class={step.division <= d ? 'on' : ''} />
                    ))}
                  </span>
                )}
                {text.rank.you}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function RankView() {
  const standing = arenaStanding.value;
  const { step, progress, peak } = arenaRank.value;
  const profile = arenaProfile.value;
  const elo = useRoll(standing.elo, Math.max(0, standing.elo - 150), 900, 250);
  const title = profile.title && arenaTitles.value.includes(profile.title) ? arenaStory.titles[profile.title] : undefined;
  const next = progress.next;
  const fraction = Math.max(0.035, progress.fraction);

  return (
    <div class="ar-profile" style={css({ '--metal': tierColor(step.tier.key) })}>
      <ArenaTop title={text.nav.rank} />
      <section class="ar-throne">
        <RankCrest tier={step.tier.key} division={step.division} size={168} shine />
        <h2>{step.label}</h2>
        <p class="ar-throne-elo">
          <b class="num">{num(elo)}</b> {text.hub.elo}
        </p>
        <div class="ar-heat" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)}>
          <i style={css({ '--f': fraction })} />
          <span class="ar-heat-tip" style={css({ '--f': fraction })} />
        </div>
        <p class="small">{next ? text.hub.toNext(progress.toNext, next.label) : text.hub.top}</p>
        {peak.index > step.index && <p class="small muted">{text.rank.peak(peak.label)}</p>}
      </section>

      <div class="ar-identity">
        <a href={href('arena', { view: 'name' })}>
          <span>
            <strong>{profile.nickname || text.rank.noName}</strong>
            <span>{profile.nickname ? text.rank.editName : text.rank.setName}</span>
          </span>
          <Icon name="right" size={20} />
        </a>
        <a href={href('arena', { view: 'titel' })}>
          <span>
            <strong>{title ?? text.titles.none}</strong>
            <span>{text.rank.wearTitle}</span>
          </span>
          <Icon name="right" size={20} />
        </a>
      </div>

      <section>
        <h2 class="ar-h">{text.rank.chart}</h2>
        {standing.history.length ? <EloChart history={standing.history.slice(-40)} /> : <p class="muted">{text.rank.chartEmpty}</p>}
      </section>

      <section>
        <h2 class="ar-h">{text.rank.stats}</h2>
        <Numbers />
      </section>

      <section>
        <h2 class="ar-h">{text.rank.ladder}</h2>
        <Ladder />
      </section>
    </div>
  );
}
