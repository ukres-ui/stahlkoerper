/** The Schmiede: what the Funken are good for. Streak shields and new looks for the app. */
import { useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { buyItem, equipItem } from '../../data/shop';
import { derived, profile } from '../../data/store';
import { ITEMS, MAX_SHIELDS_HELD, TIERS, equippedId, ownedIds, tierIndex, type ShopItem } from '../../domain/shop';
import type { ShopSlot } from '../../domain/types';
import { num } from '../../i18n/format';
import { shop as text } from '../../i18n/shop.de';
import { previewSound, sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Banner, Button, CountUp, Meter, Page, Section } from '../components/base';
import { toast } from '../components/overlay';
import { Icon } from '../design/icons';
import { confetti, type ConfettiStyle } from '../fx/confetti';
import { burstAt } from '../fx/sparks';

/** The card that was just bought, so it can be stamped. */
const lastBought = signal('');

const SLOTS: readonly (ShopSlot | 'shield')[] = ['shield', 'accent', 'flame', 'confetti', 'title', 'sound'];
const slotOf = (item: ShopItem): ShopSlot | 'shield' => item.slot ?? 'shield';

/** Swatches shown on the cards. They mirror the colours in extras.css. */
export const ACCENT_SWATCH: Record<string, string> = {
  default: '#ff6b3d',
  'accent-steel': '#5aa9ee',
  'accent-mint': '#3fd9a4',
  'accent-violet': '#a98bff',
  'accent-rose': '#ff6fa5',
  'accent-gold': '#f2c14e',
};
export const FLAME_SWATCH: Record<string, string> = {
  default: '#ffa15c',
  'flame-blue': '#4aa8ff',
  'flame-green': '#4fe08a',
  'flame-violet': '#b48cff',
  'flame-white': '#f4f8ff',
};

function Preview({ id, slot }: { id: string; slot: ShopSlot | 'shield' }) {
  if (slot === 'accent') return <span class="swatch" style={{ background: ACCENT_SWATCH[id] }} aria-hidden="true" />;
  if (slot === 'flame') {
    return (
      <span style={{ color: FLAME_SWATCH[id], display: 'inline-flex' }}>
        <Icon name="flame" size={34} filled class="flame" />
      </span>
    );
  }
  if (slot === 'title') return <span class="title-pill">{id === 'default' ? '–' : text.items[id]?.name}</span>;
  if (slot === 'confetti') return <Icon name="sparkles" size={32} class="accent" />;
  if (slot === 'sound') return <Icon name="volume" size={32} class="steel" />;
  return <Icon name="shield" size={34} filled class="steel" />;
}

function Card({ id, slot, item }: { id: string; slot: ShopSlot | 'shield'; item?: ShopItem }) {
  const d = derived.value;
  const state = profile.value.shop;
  const owned = !item || (item.slot ? ownedIds(state).has(id) : false);
  const active = item?.slot ? equippedId(state, item.slot) === id : slot !== 'shield' && equippedId(state, slot) === 'default';
  const price = item?.price ?? 0;
  const missing = Math.max(0, price - d.funken.balance);
  const name = item ? (text.items[id]?.name ?? id) : text.defaultName;
  const note = item ? text.items[id]?.text : '';
  const isShield = slot === 'shield';
  const full = isShield && d.streak.shields >= MAX_SHIELDS_HELD;

  const buy = async (event: MouseEvent) => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const result = await buyItem(id);
    if (result === 'ok') {
      sounds.success();
      haptics.success();
      burstAt(box.left + box.width / 2, box.top + box.height / 2, 20);
      lastBought.value = id;
      setTimeout(() => (lastBought.value = ''), 1200);
      toast(text.bought(name));
      return;
    }
    haptics.warning();
    toast(result === 'poor' ? text.noFunds : result === 'maxShields' ? text.maxShields : text.error);
  };

  const look = () => {
    if (slot === 'confetti') confetti({ count: 60, origin: 'center', durationMs: 1500, style: (id === 'default' ? 'steel' : id.replace('confetti-', '')) as ConfettiStyle });
    else if (slot === 'sound') previewSound(id === 'default' ? 'default' : id.replace('sound-', ''));
  };

  return (
    <li class={`shop-card${active ? ' on' : ''}${owned && !active ? ' owned' : ''}${lastBought.value === id ? ' just' : ''}`}>
      <div class="shop-preview">
        <Preview id={id} slot={slot} />
      </div>
      <div class="shop-body">
        <strong>{name}</strong>
        {note && <span class="muted small">{note}</span>}
        {isShield && <span class="muted small">{text.shieldsHeld(d.streak.shields)}</span>}
      </div>
      <div class="shop-actions">
        {(slot === 'confetti' || slot === 'sound') && (
          <Button small variant="quiet" onClick={look}>
            {slot === 'sound' ? text.listen : text.preview}
          </Button>
        )}
        {item && !owned && (
          <Button small variant="primary" disabled={missing > 0 || full} onClick={buy}>
            <span class="price">
              <Icon name="bolt" size={16} filled />
              {num(price)}
            </span>
          </Button>
        )}
        {owned && slot !== 'shield' && !active && (
          <Button small onClick={() => void equipItem(slot as ShopSlot, id)}>
            {text.equip}
          </Button>
        )}
        {active && (
          <span class="shop-on">
            <Icon name="check" size={16} />
            {text.equipped}
          </span>
        )}
        {isShield && (
          <Button small variant="primary" disabled={missing > 0 || full} onClick={buy}>
            <span class="price">
              <Icon name="bolt" size={16} filled />
              {num(price)}
            </span>
          </Button>
        )}
      </div>
      {item && !owned && missing > 0 && <span class="shop-missing small muted">{text.tooPoor(missing)}</span>}
    </li>
  );
}

function Tiers() {
  const { streak, funken } = derived.value;
  const now = tierIndex(streak.current);
  const next = funken.next;
  return (
    <div class="panel tier-card">
      <div class="row between">
        <div>
          <p class="muted small">{text.tierTitle}</p>
          <h2 class="tier-name">{text.tiers[funken.tier.id]}</h2>
        </div>
        <div class="tier-mult">{text.mult(funken.tier.mult)}</div>
      </div>
      <ol class="ladder" aria-label={text.tierTitle}>
        {TIERS.map((t, i) => (
          <li key={t.id} class={i < now ? 'done' : i === now ? 'now' : ''}>
            <Icon name="flame" size={i === now ? 28 : 20} filled={i <= now} class={i === now ? 'flame' : ''} />
            <span class="small">{t.from}</span>
          </li>
        ))}
      </ol>
      <p class="small muted">
        {text.streakDays(streak.current)}
        {next ? `. ${text.nextTier(text.tiers[next.id], next.from - streak.current)}` : `. ${text.topTier}`}
      </p>
      {next && <Meter value={streak.current - funken.tier.from} max={next.from - funken.tier.from} tone="accent" label={text.tierTitle} />}
    </div>
  );
}

function Weeks() {
  const w = derived.value.weekStreak;
  return (
    <div class="panel week-card">
      <div class="row between">
        <div>
          <p class="muted small">{text.weekTitle}</p>
          <h2 class="tier-name">{text.weeks(w.current)}</h2>
        </div>
        <Icon name="calendar" size={30} class={w.current > 0 ? 'accent' : 'muted'} />
      </div>
      <div class="week-dots" aria-hidden="true">
        {Array.from({ length: w.target }, (_, i) => (
          <i key={i} class={i < w.thisWeek ? 'on' : ''} />
        ))}
      </div>
      <p class="small">{text.weekNow(w.thisWeek, w.target)}</p>
      <p class="small muted">{text.weekHint}</p>
      {w.longest > w.current && <p class="small muted">{text.weekBest(w.longest)}</p>}
    </div>
  );
}

export function ShopPage() {
  const { funken } = derived.value;
  const [how, setHow] = useState(false);
  // Five quick taps on the number: a free rain of sparks.
  const taps = useRef<number[]>([]);
  const egg = (event: MouseEvent) => {
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < 2500), now];
    haptics.tap();
    if (taps.current.length < 5) return;
    taps.current = [];
    sounds.record();
    toast(text.egg);
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    for (let i = 0; i < 10; i++) setTimeout(() => burstAt(box.left + Math.random() * box.width, box.top + Math.random() * box.height, 14), i * 110);
  };
  return (
    <Page title={text.title} backTo="heute">
      <div class="panel shop-hero">
        <div class="shop-glow" aria-hidden="true" />
        <p class="muted small">{text.funken}</p>
        <div class="shop-balance" onClick={egg}>
          <Icon name="bolt" size={40} filled class="accent" />
          <CountUp value={funken.balance} duration={900} />
        </div>
        <p class="small muted">
          {text.earned(funken.earned)}, {text.spent(funken.spent)}
          {funken.milestoneBonus > 0 ? `. ${text.bonus(funken.milestoneBonus)}` : ''}
        </p>
        <Button small variant="quiet" onClick={() => setHow(!how)}>
          {text.howTitle}
        </Button>
        {how && (
          <ul class="bullets">
            {text.how.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </div>
      <Tiers />
      <Weeks />
      <p class="muted">{text.intro}</p>
      {SLOTS.map((slot) => {
        const items = ITEMS.filter((i) => slotOf(i) === slot);
        return (
          <Section key={slot} title={text.slots[slot]}>
            <p class="small muted">{text.slotHints[slot]}</p>
            <ul class="shop-grid">
              {slot !== 'shield' && <Card id="default" slot={slot} />}
              {items.map((item) => (
                <Card key={item.id} id={item.id} slot={slot} item={item} />
              ))}
            </ul>
          </Section>
        );
      })}
      <Banner tone="info">{text.rules.text}</Banner>
    </Page>
  );
}
