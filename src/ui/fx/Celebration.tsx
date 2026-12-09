/** Full screen moments for records, level ups and new badges. */
import { createPortal } from 'preact/compat';
import { useEffect, useRef } from 'preact/hooks';
import { busy, celebrations, nextCelebration, type Celebration } from '../../app/state';
import { derived } from '../../data/store';
import { badgeById, badgeXp } from '../../domain/badges';
import { rankIndex } from '../../domain/level';
import { badge as badgeText, celebrate as text, progress, ranks } from '../../i18n/de';
import { shop } from '../../i18n/shop.de';
import { href } from '../../app/router';
import { num } from '../../i18n/format';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { speak } from '../../services/speech';
import { Button, CountUp } from '../components/base';
import { BadgeArt } from '../components/BadgeArt';
import { Icon } from '../design/icons';
import { shareRecordCard } from '../share/card';
import { confetti } from './confetti';

function RecordMoment({ item }: { item: Extract<Celebration, { type: 'record' }> }) {
  return (
    <>
      <p class="celebrate-kicker">{text.record}</p>
      <div class="celebrate-number shake">
        <CountUp value={item.value} duration={900} />
      </div>
      <div class="stamp" aria-hidden="true">
        {item.camera ? text.camera : text.stamp}
      </div>
      <p>{item.previous > 0 ? text.recordLine(item.value, item.previous) : text.firstRecord(item.value)}</p>
      <Button variant="ghost" icon="share" onClick={() => void shareRecordCard(item.value, item.camera)}>
        {progress.shareRecord}
      </Button>
    </>
  );
}

function LevelMoment({ level }: { level: number }) {
  return (
    <>
      <p class="celebrate-kicker">{text.level}</p>
      <div class="level-ring">
        <span>{level}</span>
      </div>
      <p>{text.levelLine(ranks[rankIndex(level)]!)}</p>
    </>
  );
}

function BadgeMoment({ ids }: { ids: string[] }) {
  const items = ids.map(badgeById).filter((b) => !!b);
  const shown = items.slice(0, 6);
  const xp = items.reduce((sum, b) => sum + badgeXp(b.tier), 0);
  return (
    <>
      <p class="celebrate-kicker">{text.badge}</p>
      <div class={`celebrate-badges n${shown.length}`}>
        {shown.map((b, i) => (
          <figure key={b.id} class="flip-in" style={{ animationDelay: `${i * 140}ms` }}>
            <div class="badge-shine">
              <BadgeArt badge={b} size={shown.length === 1 ? 150 : 86} />
            </div>
            <figcaption>
              <strong>{badgeText.name(b)}</strong>
              <span class="muted small">{badgeText.desc(b)}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      {items.length > shown.length && <p class="muted">+{items.length - shown.length}</p>}
      <p class="accent">+{num(xp)} XP</p>
    </>
  );
}

function StreakMoment({ item }: { item: Extract<Celebration, { type: 'streak' }> }) {
  return (
    <>
      <p class="celebrate-kicker">{shop.celebrate.title(item.days)}</p>
      <div class="celebrate-number shake">
        <CountUp value={item.days} duration={800} />
      </div>
      <p>{shop.celebrate.tier(shop.tiers[item.tier])}</p>
      <p class="accent">{shop.celebrate.bonus(item.bonus)}</p>
      <p class="muted small">{shop.celebrate.mult}</p>
      <Button variant="ghost" icon="bolt" href={href('schmiede')} onClick={nextCelebration}>
        {shop.celebrate.go}
      </Button>
    </>
  );
}

const labelOf = (item: Celebration) => (item.type === 'streak' ? shop.celebrate.title(item.days) : text[item.type === 'badges' ? 'badge' : item.type]);

function Card({ item }: { item: Celebration }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button.primary')?.focus();
    if (item.type === 'record') {
      sounds.record();
      haptics.record();
      confetti({ count: 180, durationMs: 3200 });
      speak(item.previous > 0 ? text.recordLine(item.value, item.previous) : text.firstRecord(item.value));
    } else if (item.type === 'level') {
      sounds.success();
      haptics.success();
      confetti({ count: 90, origin: 'center' });
      speak(`${text.level}. ${text.levelLine(ranks[rankIndex(item.level)]!)}`);
    } else if (item.type === 'streak') {
      sounds.record();
      haptics.record();
      confetti({ count: 120, durationMs: 2600 });
    } else {
      sounds.badge();
      haptics.success();
      confetti({ count: 60, origin: 'center', durationMs: 1800 });
    }
  }, [item]);
  return (
    <div class="celebrate" role="dialog" aria-modal="true" aria-label={labelOf(item)} ref={ref}>
      <div class="rays" aria-hidden="true" />
      <div class="celebrate-body">
        <Icon name={item.type === 'record' ? 'trophy' : item.type === 'level' ? 'bolt' : item.type === 'streak' ? 'flame' : 'medal'} size={40} class="accent impact" />
        {item.type === 'record' && <RecordMoment item={item} />}
        {item.type === 'level' && <LevelMoment level={item.level} />}
        {item.type === 'badges' && <BadgeMoment ids={item.ids} />}
        {item.type === 'streak' && <StreakMoment item={item} />}
        <Button variant="primary" big block onClick={nextCelebration}>
          {text.continue}
        </Button>
      </div>
    </div>
  );
}

const keys = new WeakMap<object, number>();
let lastKey = 0;
const keyOf = (item: object) => keys.get(item) ?? (keys.set(item, ++lastKey), lastKey);

export function CelebrationHost() {
  const item = celebrations.value[0];
  // Wait until a running workout is over.
  if (!item || busy.value || !derived.value) return null;
  return createPortal(<Card item={item} key={keyOf(item)} />, document.body);
}
