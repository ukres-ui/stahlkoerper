/** The map of the Deep Forge: the way leads down, small enemies on stone ledges, bosses behind big gates. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { arenaCampaign } from '../../data/arena';
import { bossById, CHAPTERS, type Boss, type Stage } from '../../domain/arena/bosses';
import type { StageProgress } from '../../domain/arena/campaign';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { clock, num } from '../../i18n/format';
import { GlutCoin } from '../components/Funken';
import { Sheet } from '../components/overlay';
import { Icon, type IconName } from '../design/icons';
import { fightHash } from './contract';
import { MinionArt } from './Minions';
import { ArenaTop, asset, calm, css, Stars, strike } from './parts';

type MapRow =
  | { type: 'depth'; chapter: number; height: number; x: number }
  | { type: 'minion' | 'boss'; entry: StageProgress; height: number; x: number }
  | { type: 'bottom'; height: number; x: number };

const HEIGHT = { depth: 78, minion: 154, boss: 372, bottom: 130 };
/** Where the ledges sit, as percent of the width: the path winds down. */
const SWING = [27, 70, 34, 74];

function layout(stages: readonly StageProgress[]): MapRow[] {
  const rows: MapRow[] = [];
  let swing = 0;
  let chapter = 0;
  for (const entry of stages) {
    if (entry.stage.chapter !== chapter) {
      chapter = entry.stage.chapter;
      rows.push({ type: 'depth', chapter, height: HEIGHT.depth, x: 50 });
    }
    if (entry.stage.kind === 'boss') rows.push({ type: 'boss', entry, height: HEIGHT.boss, x: 50 });
    else rows.push({ type: 'minion', entry, height: HEIGHT.minion, x: SWING[swing++ % SWING.length]! });
  }
  rows.push({ type: 'bottom', height: HEIGHT.bottom, x: 50 });
  return rows;
}

/** The molten channel between the stages: it glows as far as the way has been fought. */
function Channel({ rows }: { rows: MapRow[] }) {
  let top = 0;
  const points = rows.flatMap((row) => {
    const y = top + row.height / 2;
    top += row.height;
    return row.type === 'minion' || row.type === 'boss' ? [{ x: row.x, y, cleared: row.entry.status === 'cleared' }] : [];
  });
  const segments = points.slice(1).map((b, i) => {
    const a = points[i]!;
    const mid = (a.y + b.y) / 2;
    return { d: `M${a.x} ${a.y} C${a.x} ${mid} ${b.x} ${mid} ${b.x} ${b.y}`, lit: a.cleared, key: i };
  });
  return (
    <svg class="ar-channel" viewBox={`0 0 100 ${top}`} preserveAspectRatio="none" style={{ height: `${top}px` }} aria-hidden="true">
      {segments.map((s) => (
        <path key={`b${s.key}`} d={s.d} class="bed" />
      ))}
      {segments.map((s) =>
        s.lit ? (
          <g key={s.key}>
            <path d={s.d} class="lava" />
            <path d={s.d} class="flow" />
          </g>
        ) : (
          <path key={s.key} d={s.d} class="dry" />
        ),
      )}
    </svg>
  );
}

function Here() {
  return (
    <span class="ar-here">
      {text.campaign.here}
      <i aria-hidden="true" />
    </span>
  );
}

function MinionNode({ entry, x, onOpen }: { entry: StageProgress; x: number; onOpen: () => void }) {
  const { stage, status, stars } = entry;
  const name = arenaStory.minions[stage.minion!]?.name ?? stage.name;
  return (
    <button type="button" class={`ar-node minion ${status}`} style={css({ left: `${x}%` })} onClick={onOpen}>
      {status === 'open' && <Here />}
      <span class="ar-ledge">
        <MinionArt kind={stage.minion!} size={86} still={status === 'locked'} />
        {status === 'locked' && (
          <span class="ar-seal">
            <Icon name="lock" size={18} />
          </span>
        )}
        {status === 'cleared' && (
          <span class="ar-seal won">
            <Icon name="check" size={18} />
          </span>
        )}
        {stage.units > 1 && <span class="ar-units num">×{stage.units}</span>}
      </span>
      <span class="ar-node-name">{name}</span>
      {status === 'cleared' ? <Stars n={stars} size={14} /> : status === 'locked' ? <span class="sr-only">{text.campaign.locked}</span> : null}
    </button>
  );
}

/** Life bar of a boss, notched where its phases change. */
export function BossBar({ boss, full = true }: { boss: Boss; full?: boolean }) {
  return (
    <span class="ar-boss-bar">
      <i style={css({ '--f': full ? 1 : 0 })} />
      {boss.phases.slice(1).map((p) => (
        <u key={p.key} style={{ left: `${p.fromPct * 100}%` }} />
      ))}
    </span>
  );
}

function BossNode({ entry, onOpen }: { entry: StageProgress; onOpen: () => void }) {
  const { stage, status, stars } = entry;
  const boss = bossById(stage.bossId!)!;
  return (
    <button type="button" class={`ar-node boss ${status}`} onClick={onOpen}>
      {status === 'open' && <Here />}
      <span class="ar-gatehouse">
        <img src={asset(boss.image)} alt="" loading="lazy" decoding="async" width="320" height="320" />
        {status === 'locked' && (
          <span class="ar-chains" aria-hidden="true">
            <i />
            <i />
            <b>
              <Icon name="lock" size={30} />
            </b>
          </span>
        )}
        {status === 'cleared' && <span class="ar-stamp">{text.campaign.cleared}</span>}
        <span class="ar-nameplate">
          <strong>{boss.name}</strong>
          <BossBar boss={boss} full={status !== 'cleared'} />
          <span class="ar-plate-row num">
            <span>
              {text.campaign.hp} {status === 'cleared' ? 0 : boss.hp} / {boss.hp}
            </span>
            {status === 'cleared' && <Stars n={stars} />}
          </span>
        </span>
      </span>
    </button>
  );
}

const KIND_ICON: Record<string, IconName> = { plain: 'target', glut: 'flame', hammer: 'bolt', rost: 'repeat', sturm: 'sparkles' };

function Facts({ stage }: { stage: Stage }) {
  const { hp, hearts, timeLimitMs } = stage.encounter;
  return (
    <dl class="ar-facts num">
      <div>
        <dt>{text.campaign.hp}</dt>
        <dd>{num(hp)}</dd>
      </div>
      <div>
        <dt>{text.campaign.hearts}</dt>
        <dd class="ar-hearts">
          {Array.from({ length: hearts }, (_, i) => (
            <Icon key={i} name="heart" size={20} filled />
          ))}
        </dd>
      </div>
      <div>
        <dt>{text.campaign.time}</dt>
        <dd>{clock(timeLimitMs / 1000)}</dd>
      </div>
    </dl>
  );
}

function StageSheet({ entry, onClose }: { entry: StageProgress; onClose: () => void }) {
  const { stage, status, stars, attempts, bestMs } = entry;
  const boss = stage.bossId ? bossById(stage.bossId) : undefined;
  const story = boss ? arenaStory.bosses[boss.id] : undefined;
  const minion = stage.minion ? arenaStory.minions[stage.minion] : undefined;
  const cleared = status === 'cleared';
  const title = stage.reward.title ? arenaStory.titles[stage.reward.title] : undefined;
  return (
    <Sheet title={boss?.name ?? minion?.name ?? stage.name} onClose={onClose}>
      {boss ? (
        <div class="ar-sheet-art boss">
          <img src={asset(boss.image)} alt="" />
          <BossBar boss={boss} />
        </div>
      ) : (
        <div class="ar-sheet-art minion">
          <MinionArt kind={stage.minion!} size={156} />
          {stage.units > 1 && <span class="ar-units num">{text.campaign.swarm(stage.units)}</span>}
        </div>
      )}

      <p>{boss ? story?.story : minion?.about}</p>
      {story && <p class="ar-taunt">„{story.taunt}“</p>}

      <h3>{text.campaign.phases}</h3>
      <ul class="ar-phases">
        {stage.encounter.phases.map((p) => (
          <li key={p.key}>
            <span class={`ar-phase-icon ${p.kind}`}>
              <Icon name={KIND_ICON[p.kind]!} size={20} />
            </span>
            <span>
              <strong>{arenaStory.phases[p.key]?.name}</strong>
              <span>{arenaStory.phases[p.key]?.hint ?? arenaStory.phaseKinds[p.kind]}</span>
            </span>
          </li>
        ))}
      </ul>

      <Facts stage={stage} />

      <p class="ar-loot">
        <GlutCoin size={30} />
        <span>
          <strong>{cleared ? text.campaign.rewardPaid : `${text.campaign.reward}: ${text.campaign.rewardFunken(stage.reward.funken)}`}</strong>
          {title && !cleared && <span>{text.campaign.rewardTitle(title)}</span>}
          {!boss && !cleared && <span>{text.campaign.rest}</span>}
        </span>
      </p>

      {(attempts > 0 || cleared) && (
        <p class="ar-history muted small">
          {cleared && <Stars n={stars} size={18} />}
          <span>{text.campaign.attempts(attempts)}</span>
          {bestMs !== undefined && <span>{text.campaign.best(clock(bestMs / 1000))}</span>}
        </p>
      )}

      {status === 'locked' ? (
        <p class="ar-locked-note">
          <Icon name="lock" size={20} />
          {text.campaign.lockedHint}
        </p>
      ) : (
        <div class="ar-sheet-go">
          <a class="ar-go solid" href={fightHash({ kind: 'boss', stageId: stage.id })} onClick={(e) => strike(e, 24)}>
            <Icon name="bolt" filled size={26} />
            <strong>{cleared ? text.campaign.again : text.campaign.fight}</strong>
          </a>
        </div>
      )}
    </Sheet>
  );
}

export function CampaignView() {
  const stages = arenaCampaign.value;
  const rows = layout(stages);
  const [open, setOpen] = useState<string>();
  const map = useRef<HTMLDivElement>(null);
  const done = stages.filter((s) => s.status === 'cleared').length;
  const stars = stages.reduce((a, s) => a + s.stars, 0);
  const selected = stages.find((s) => s.stage.id === open);

  useEffect(() => {
    const root = map.current;
    if (!root) return;
    // Nodes appear as they come into view.
    const watch = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('seen');
          watch.unobserve(e.target);
        }
      },
      // A little before the row is on screen, so the pop is never preceded by a flash.
      { rootMargin: '0px 0px 8% 0px' },
    );
    for (const node of root.querySelectorAll('.ar-map-row')) watch.observe(node);
    // Then travel down to where the way goes on. Later than the page's own scroll to the top.
    const current = root.querySelector('.ar-node.open');
    const first = stages[0]?.status === 'open';
    const timer = setTimeout(() => {
      if (current && !first) current.closest('.ar-map-row')?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    }, 450);
    return () => {
      clearTimeout(timer);
      watch.disconnect();
    };
    // Only once on entering the map.
  }, []);

  return (
    <>
      <ArenaTop title={arenaStory.campaign.title} />
      <div class="ar-tally">
        <span class="ar-tally-bar">
          <i style={css({ '--f': done / stages.length })} />
        </span>
        <span class="num">{text.hub.bossProgress(done, stages.length)}</span>
        <span class="ar-tally-stars num">
          <Icon name="star" size={16} filled />
          {stars}
        </span>
      </div>
      <p class="ar-lead small">{done === stages.length ? arenaStory.campaign.finished : arenaStory.campaign.intro}</p>

      <div class="ar-map" ref={map}>
        <Channel rows={rows} />
        {rows.map((row, i) => (
          <div key={i} class={`ar-map-row ${row.type}`} style={{ height: `${row.height}px` }}>
            {row.type === 'depth' ? (
              <h2 class="ar-depth">{text.campaign.depth(row.chapter)}</h2>
            ) : row.type === 'minion' ? (
              <MinionNode entry={row.entry} x={row.x} onOpen={() => setOpen(row.entry.stage.id)} />
            ) : row.type === 'boss' ? (
              <BossNode entry={row.entry} onOpen={() => setOpen(row.entry.stage.id)} />
            ) : (
              <p class="ar-bottom">
                {done === stages.length ? <Icon name="trophy" size={34} /> : <Icon name="flame" size={34} filled />}
                {done === stages.length ? text.hub.bossDone : text.campaign.bottom(CHAPTERS - stages.filter((s) => s.stage.bossId && s.status === 'cleared').length)}
              </p>
            )}
          </div>
        ))}
      </div>
      {selected && <StageSheet entry={selected} onClose={() => setOpen(undefined)} />}
    </>
  );
}
