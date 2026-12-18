/** The way down into the Deep Forge (Version 2 "Tinte"): one thin line, small enemies as round pictures, bosses as big ones. */
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { arenaCampaign } from '../../data/arena';
import { bossById, CHAPTERS, type Boss, type Stage } from '../../domain/arena/bosses';
import type { StageProgress } from '../../domain/arena/campaign';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { clock, num } from '../../i18n/format';
import { Button } from '../components/base';
import { Sheet } from '../components/overlay';
import { Icon, type IconName } from '../design/icons';
import { fightHash } from './contract';
import { MinionArt } from './Minions';
import { ArenaTop, asset, calm, clack, css, Stars } from './parts';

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

function Marker({ status }: { status: StageProgress['status'] }) {
  return (
    <span class={`ar-dot ${status}`} aria-hidden="true">
      {status === 'cleared' && <Icon name="check" size={14} />}
      {status === 'locked' && <Icon name="lock" size={12} />}
    </span>
  );
}

function MinionNode({ entry, onOpen }: { entry: StageProgress; onOpen: () => void }) {
  const { stage, status, stars } = entry;
  const name = arenaStory.minions[stage.minion!]?.name ?? stage.name;
  return (
    <button type="button" class={`ar-node minion ${status}`} onClick={onOpen}>
      <Marker status={status} />
      <span class="ar-thumb">
        <MinionArt kind={stage.minion!} size={56} still={status === 'locked'} />
      </span>
      <span class="grow">
        <b>{name}</b>
        <span class="ar-node-sub num">
          {stage.units > 1 && <>×{stage.units}</>}
          {status === 'open' && <em class="ar-here">{text.campaign.here}</em>}
          {status === 'locked' && <span class="sr-only">{text.campaign.locked}</span>}
        </span>
      </span>
      {status === 'cleared' && <Stars n={stars} size={14} />}
    </button>
  );
}

function BossNode({ entry, onOpen }: { entry: StageProgress; onOpen: () => void }) {
  const { stage, status, stars } = entry;
  const boss = bossById(stage.bossId!)!;
  return (
    <button type="button" class={`ar-node boss ${status}`} onClick={onOpen}>
      <Marker status={status} />
      <span class="ar-bosscard">
        <span class="ar-bossart">
          <img src={asset(boss.image)} alt="" loading="lazy" decoding="async" width="320" height="320" />
          {status === 'cleared' && <span class="ar-stamp">{text.campaign.cleared}</span>}
          {status === 'locked' && (
            <span class="ar-lockmark" aria-hidden="true">
              <Icon name="lock" size={28} />
            </span>
          )}
        </span>
        <span class="ar-nameplate">
          <span class="row between">
            <b>{boss.name}</b>
            {status === 'open' && <em class="ar-here">{text.campaign.here}</em>}
            {status === 'cleared' && <Stars n={stars} />}
          </span>
          <BossBar boss={boss} full={status !== 'cleared'} />
          <span class="ar-node-sub num">
            {text.campaign.hp} {status === 'cleared' ? 0 : boss.hp} / {boss.hp}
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
            <Icon key={i} name="heart" size={18} />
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
          <MinionArt kind={stage.minion!} size={132} />
          {stage.units > 1 && <span class="ar-units num">{text.campaign.swarm(stage.units)}</span>}
        </div>
      )}

      <p>{boss ? story?.story : minion?.about}</p>
      {story && <p class="voice ar-taunt">„{story.taunt}“</p>}

      <h3>{text.campaign.phases}</h3>
      <ul class="ar-phases">
        {stage.encounter.phases.map((p) => (
          <li key={p.key}>
            <span class="ar-phase-icon">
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
        <Icon name="spark" size={22} />
        <span>
          <strong>{cleared ? text.campaign.rewardPaid : `${text.campaign.reward}: ${text.campaign.rewardFunken(stage.reward.funken)}`}</strong>
          {title && !cleared && <span>{text.campaign.rewardTitle(title)}</span>}
          {!boss && !cleared && <span>{text.campaign.rest}</span>}
        </span>
      </p>

      {(attempts > 0 || cleared) && (
        <p class="ar-history muted small">
          {cleared && <Stars n={stars} size={16} />}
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
        <Button variant="primary" block icon="bolt" href={fightHash({ kind: 'boss', stageId: stage.id })} onClick={clack}>
          {cleared ? text.campaign.again : text.campaign.fight}
        </Button>
      )}
    </Sheet>
  );
}

export function CampaignView() {
  const stages = arenaCampaign.value;
  const [open, setOpen] = useState<string>();
  const path = useRef<HTMLOListElement>(null);
  const done = stages.filter((s) => s.status === 'cleared').length;
  const stars = stages.reduce((a, s) => a + s.stars, 0);
  const selected = stages.find((s) => s.stage.id === open);

  useEffect(() => {
    // Travel down to where the way goes on, later than the page's own scroll to the top.
    const current = path.current?.querySelector('.ar-node.open');
    const first = stages[0]?.status === 'open';
    const timer = setTimeout(() => {
      if (current && !first) current.closest('li')?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    }, 450);
    return () => clearTimeout(timer);
    // Only once on entering the map.
  }, []);

  let chapter = 0;
  return (
    <>
      <ArenaTop title={arenaStory.campaign.title} />
      <div class="ar-tally">
        <span class="ar-line">
          <i style={css({ '--f': done / stages.length })} />
        </span>
        <span class="num">{text.hub.bossProgress(done, stages.length)}</span>
        <span class="ar-tally-stars num">
          <Icon name="star" size={16} filled />
          {stars}
        </span>
      </div>
      <p class="voice ar-lead">{done === stages.length ? arenaStory.campaign.finished : arenaStory.campaign.intro}</p>

      <ol class="ar-path" ref={path}>
        {stages.map((entry) => {
          const head = entry.stage.chapter !== chapter;
          chapter = entry.stage.chapter;
          const node =
            entry.stage.kind === 'boss' ? (
              <BossNode entry={entry} onOpen={() => setOpen(entry.stage.id)} />
            ) : (
              <MinionNode entry={entry} onOpen={() => setOpen(entry.stage.id)} />
            );
          return (
            <Fragment key={entry.stage.id}>
              {head && (
                <li class="ar-depth">
                  <h2 class="voice">{text.campaign.depth(chapter)}</h2>
                </li>
              )}
              <li class={`ar-stage ${entry.stage.kind}`}>{node}</li>
            </Fragment>
          );
        })}
        <li class="ar-bottom">
          <Icon name={done === stages.length ? 'trophy' : 'flame'} size={28} />
          <p class="voice">
            {done === stages.length ? text.hub.bossDone : text.campaign.bottom(CHAPTERS - stages.filter((s) => s.stage.bossId && s.status === 'cleared').length)}
          </p>
        </li>
      </ol>
      {selected && <StageSheet entry={selected} onClose={() => setOpen(undefined)} />}
    </>
  );
}
