/**
 * Full screen moments for records, level ups, new badges and streaks (Version 2, "Tinte"): one huge thin number, one line
 * of narrator voice, one hairline ring that draws itself once. Black or white, no colour, no glow.
 */
import type { JSX } from 'preact';
import { createPortal } from 'preact/compat';
import { useEffect, useRef } from 'preact/hooks';
import { busy, celebrations, nextCelebration, type Celebration } from '../../app/state';
import { derived } from '../../data/store';
import { badgeById, badgeXp } from '../../domain/badges';
import { rankIndex } from '../../domain/level';
import { badge as badgeText, celebrate as text, progress, ranks } from '../../i18n/de';
import { feiern } from '../../i18n/feiern.v2.de';
import { shop } from '../../i18n/shop.de';
import { href } from '../../app/router';
import { num } from '../../i18n/format';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { speak } from '../../services/speech';
import { Button, CountUp } from '../components/base';
import { BadgeArt } from '../components/BadgeArt';
import { Icon } from '../design/icons';
import '../design/story.css';
import { shareRecordCard } from '../share/card';
import { confetti } from './confetti';

const t = feiern.celebrate;

/** A hairline ring that draws itself once behind or around the number. */
function Halo() {
  return (
    <svg class="fx-halo" viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="98" pathLength={1} transform="rotate(-90 100 100)" />
    </svg>
  );
}

/** The number, with the count of its characters so the size can fit the screen. */
function Big({ value }: { value: number }) {
  return (
    <div class="display fx-number" style={{ '--n': num(value).length } as JSX.CSSProperties}>
      <CountUp value={value} duration={900} />
    </div>
  );
}

function RecordMoment({ item }: { item: Extract<Celebration, { type: 'record' }> }) {
  return (
    <>
      <p class="voice fx-kicker">{t.record}</p>
      <div class="fx-stage">
        <Halo />
        <Big value={item.value} />
      </div>
      <span class="fx-tag">{item.camera ? t.camera : t.self}</span>
      <p class="voice fx-line">{item.previous > 0 ? t.recordLine(item.value, item.previous) : t.firstRecord(item.value)}</p>
      <Button variant="ghost" icon="share" onClick={() => void shareRecordCard(item.value, item.camera)}>
        {progress.shareRecord}
      </Button>
    </>
  );
}

function LevelMoment({ level }: { level: number }) {
  return (
    <>
      <p class="voice fx-kicker">{t.level}</p>
      <div class="fx-stage round">
        <Halo />
        <Big value={level} />
      </div>
      <p class="voice fx-line">{t.levelLine(ranks[rankIndex(level)]!)}</p>
    </>
  );
}

function BadgeMoment({ ids }: { ids: string[] }) {
  const items = ids.map(badgeById).filter((b) => !!b);
  const shown = items.slice(0, 6);
  const xp = items.reduce((sum, b) => sum + badgeXp(b.tier), 0);
  return (
    <>
      <p class="voice fx-kicker">{t.badge(items.length)}</p>
      <div class={`fx-badges n${shown.length}`}>
        {shown.map((b, i) => (
          <figure key={b.id} style={{ animationDelay: `${i * 120}ms` }}>
            <BadgeArt badge={b} size={shown.length === 1 ? 150 : 84} />
            <figcaption>
              <strong>{badgeText.name(b)}</strong>
              <span>{badgeText.desc(b)}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      {items.length > shown.length && <p class="muted">{t.more(items.length - shown.length)}</p>}
      <span class="fx-tag">{t.xp(xp)}</span>
    </>
  );
}

function StreakMoment({ item }: { item: Extract<Celebration, { type: 'streak' }> }) {
  return (
    <>
      <p class="voice fx-kicker">{shop.celebrate.title(item.days)}</p>
      <div class="fx-stage">
        <Halo />
        <Big value={item.days} />
      </div>
      <p class="voice fx-line">{shop.celebrate.tier(shop.tiers[item.tier])}</p>
      <span class="fx-tag">{shop.celebrate.bonus(item.bonus)}</span>
      <p class="muted small">{shop.celebrate.mult}</p>
      <Button variant="ghost" icon="bolt" href={href('schmiede')} onClick={nextCelebration}>
        {shop.celebrate.go}
      </Button>
    </>
  );
}

const labelOf = (item: Celebration) => (item.type === 'streak' ? shop.celebrate.title(item.days) : item.type === 'badges' ? text.badge : text[item.type]);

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
    <div class="fx-celebrate" role="dialog" aria-modal="true" aria-label={labelOf(item)} ref={ref}>
      <div class="fx-celebrate-body">
        <Icon name={item.type === 'record' ? 'trophy' : item.type === 'level' ? 'bolt' : item.type === 'streak' ? 'flame' : 'medal'} size={30} class="fx-icon" />
        {item.type === 'record' && <RecordMoment item={item} />}
        {item.type === 'level' && <LevelMoment level={item.level} />}
        {item.type === 'badges' && <BadgeMoment ids={item.ids} />}
        {item.type === 'streak' && <StreakMoment item={item} />}
        <Button variant="primary" big block onClick={nextCelebration}>
          {t.continue}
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
