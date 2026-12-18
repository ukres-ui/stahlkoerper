/** The Schmiede: what the Funken are good for. A stage shows the look, workbenches hold the pieces. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { buyItem, equipItem } from '../../data/shop';
import { derived, profile } from '../../data/store';
import { ITEMS, MAX_SHIELDS_HELD, TIERS, equippedId, ownedIds, tierIndex, type ShopItem } from '../../domain/shop';
import type { ShopSlot } from '../../domain/types';
import { num } from '../../i18n/format';
import { shop as text } from '../../i18n/shop.de';
import { previewSound, sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Banner, Page } from '../components/base';
import { BenchIcon, ForgeScene, LockGlyph, PieceArt, type Bench, type StageLook } from '../components/ForgeArt';
import { FunkenCounter, GlutCoin } from '../components/Funken';
import { toast } from '../components/overlay';
import { LootSection } from '../loot/LootSection';
import { Icon } from '../design/icons';
import { confetti, type ConfettiStyle } from '../fx/confetti';
import { flyFunken } from '../fx/funken';
import { useSession } from '../remember';
import { burstAt } from '../fx/sparks';

const BENCHES: readonly Bench[] = ['shield', 'accent', 'flame', 'confetti', 'title', 'sound'];
const benchOf = (item: ShopItem): Bench => item.slot ?? 'shield';
const itemsOf = (bench: Bench) => ITEMS.filter((i) => benchOf(i) === bench);

type PieceState = 'equipped' | 'owned' | 'buy' | 'poor' | 'full';

interface Piece {
  id: string;
  bench: Bench;
  name: string;
  note: string;
  price: number;
  state: PieceState;
  missing: number;
}

function usePieces(): { pieces: Piece[]; balance: number; shields: number } {
  const d = derived.value;
  const state = profile.value.shop;
  const owned = ownedIds(state);
  const balance = d.funken.balance;
  const shields = d.streak.shields;
  const pieces: Piece[] = [];
  for (const bench of BENCHES) {
    if (bench !== 'shield') {
      pieces.push({ id: 'default', bench, name: bench === 'title' ? text.noTitle : text.defaultName, note: '', price: 0, state: equippedId(state, bench) === 'default' ? 'equipped' : 'owned', missing: 0 });
    }
    for (const item of itemsOf(bench)) {
      const info = text.items[item.id];
      const missing = Math.max(0, item.price - balance);
      const pieceState: PieceState = !item.slot
        ? shields >= MAX_SHIELDS_HELD
          ? 'full'
          : missing
            ? 'poor'
            : 'buy'
        : equippedId(state, item.slot) === item.id
          ? 'equipped'
          : owned.has(item.id)
            ? 'owned'
            : missing
              ? 'poor'
              : 'buy';
      pieces.push({ id: item.id, bench, name: info?.name ?? item.id, note: info?.text ?? '', price: item.price, state: pieceState, missing });
    }
  }
  return { pieces, balance, shields };
}

const showOff = (piece: Piece) => {
  if (piece.bench === 'confetti') confetti({ count: 50, origin: 'center', durationMs: 1400, style: (piece.id === 'default' ? 'steel' : piece.id.replace('confetti-', '')) as ConfettiStyle });
  else if (piece.bench === 'sound') previewSound(piece.id === 'default' ? 'default' : piece.id.replace('sound-', ''));
};

function Tag({ piece, fresh }: { piece: Piece; fresh: boolean }) {
  if (piece.state === 'equipped') {
    return (
      <span class="tag on">
        <Icon name="check" size={13} />
        {text.state.equipped}
      </span>
    );
  }
  if (piece.state === 'owned') return <span class="tag have">{fresh ? text.state.fresh : text.state.owned}</span>;
  if (piece.state === 'full') return <span class="tag have">{text.shieldCount(MAX_SHIELDS_HELD)}</span>;
  return (
    <span class={`tag price${piece.state === 'poor' ? ' poor' : ''}`}>
      {piece.state === 'poor' ? <LockGlyph size={13} /> : <GlutCoin size={15} />}
      {num(piece.price)}
    </span>
  );
}

function Heat() {
  const { streak, funken, weekStreak } = derived.value;
  const now = tierIndex(streak.current);
  const next = funken.next;
  return (
    <section class="heat">
      <div class="heat-head">
        <h3>{text.heatTitle}</h3>
        <span class="heat-mult">{text.mult(funken.tier.mult)}</span>
      </div>
      <ol class="heat-bar" aria-label={text.tierTitle}>
        {TIERS.map((t, i) => (
          <li key={t.id} class={i < now ? 'done' : i === now ? 'now' : ''} style={{ '--h': i }}>
            <i />
            <span class="heat-name">{text.tiers[t.id]}</span>
            <span class="heat-from">{t.from}</span>
          </li>
        ))}
      </ol>
      <p class="small muted">
        {text.streakDays(streak.current)}. {next ? text.nextTier(text.tiers[next.id], next.from - streak.current) : text.topTier}
      </p>
      <div class="heat-week">
        <span class="rivets" aria-hidden="true">
          {Array.from({ length: weekStreak.target }, (_, i) => (
            <i key={i} class={i < weekStreak.thisWeek ? 'on' : ''} />
          ))}
        </span>
        <span class="small">
          <strong>
            {text.weekTitle}: {text.weeks(weekStreak.current)}
          </strong>
          <br />
          <span class="muted">{text.weekShort(weekStreak.thisWeek, weekStreak.target)}</span>
        </span>
      </div>
    </section>
  );
}

export function ShopPage() {
  const { funken } = derived.value;
  const { pieces, balance, shields } = usePieces();
  const state = profile.value.shop;
  const [bench, setBench] = useSession<Bench>('shop-bench', 'accent');
  const [picked, setPicked] = useState<Partial<Record<Bench, string>>>({});
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [moment, setMoment] = useState<'' | 'fly' | 'strike' | 'stamp'>('');
  const [how, setHow] = useState(false);
  /** The piece just paid for jumps on its shelf, once. */
  const [bought, setBought] = useState('');
  const busy = useRef(false);
  const coin = useRef<HTMLElement | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  const onBench = pieces.filter((p) => p.bench === bench);
  const worn = bench === 'shield' ? 'shield' : equippedId(state, bench);
  const selected = onBench.find((p) => p.id === (picked[bench] ?? worn)) ?? onBench[0]!;

  // The stage wears what is equipped, plus the piece that is being looked at.
  const wear = (slot: ShopSlot) => (bench === slot ? selected.id : equippedId(state, slot));
  const titleId = wear('title');
  const look: StageLook = {
    accent: wear('accent'),
    flame: wear('flame'),
    confetti: wear('confetti'),
    sound: wear('sound'),
    title: titleId === 'default' ? undefined : text.items[titleId]?.name,
    noTitle: text.noTitle,
    shields,
    shieldSlots: MAX_SHIELDS_HELD,
  };

  const pick = (piece: Piece) => {
    haptics.tap();
    setPicked({ ...picked, [bench]: piece.id });
    showOff(piece);
  };

  const anvil = () => {
    const box = stage.current?.getBoundingClientRect();
    // The preview in the middle of the stage.
    return box ? { x: box.left + box.width / 2, y: box.top + 84 } : { x: innerWidth / 2, y: 200 };
  };

  const forge = async () => {
    if (busy.current) return;
    busy.current = true;
    const piece = selected;
    const result = await buyItem(piece.id);
    if (result !== 'ok') {
      busy.current = false;
      haptics.warning();
      toast(result === 'poor' ? text.noFunds : result === 'maxShields' ? text.maxShields : text.error);
      return;
    }
    // Funken leave the purse, the hammer falls when they arrive.
    const target = anvil();
    setMoment('fly');
    await flyFunken(coin.current ?? target, target, 12);
    setMoment('strike');
    later(() => {
      sounds.success();
      haptics.success();
      burstAt(target.x, target.y, 26);
      setFresh((old) => new Set(old).add(piece.id));
      setBought(piece.id);
    }, 230);
    later(() => setBought(''), 1300);
    later(() => setMoment('stamp'), 520);
    later(() => {
      setMoment('');
      busy.current = false;
      toast(text.bought(piece.name));
      showOff(piece);
    }, 1150);
  };

  // Five quick taps on the purse: a free rain of sparks.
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
    for (let i = 0; i < 10; i++) later(() => burstAt(box.left + Math.random() * box.width, box.top + Math.random() * box.height, 14), i * 110);
  };

  const stateLine =
    selected.state === 'equipped' || selected.state === 'full'
      ? ''
      : selected.state === 'owned'
        ? text.state.owned
        : bench === 'shield'
            ? text.shieldsHeld(shields)
            : text.state.tryOn;

  return (
    <Page title={<span class="pg-title">{text.title}</span>} backTo="heute" actions={<FunkenCounter class="purse-top" value={balance} size={30} label={text.purseLabel(balance)} onClick={egg} coinRef={(el) => (coin.current = el)} />}>
      <LootSection />

      <div class={`forge-stage${moment ? ` ${moment}` : ''}`} ref={stage} data-state={selected.state}>
        <ForgeScene look={look} focus={bench} />
        <div class="stage-info">
          <div class="stage-text">
            {stateLine && <span class={`stage-state ${selected.state}`}>{stateLine}</span>}
            <h2>{selected.name}</h2>
            <p class="small">{selected.state === 'full' ? text.shieldFull : selected.note || text.slotHints[bench]}</p>
          </div>
          <div class="stage-cta">
            {selected.state === 'buy' && (
              <button type="button" class="forge-btn" onClick={() => void forge()} aria-label={text.forgeFor(selected.name, selected.price)}>
                <span>{text.forge}</span>
                <span class="forge-price">
                  <GlutCoin size={20} />
                  {num(selected.price)}
                </span>
              </button>
            )}
            {selected.state === 'poor' && (
              <div class="forge-poor" role="status">
                <span class="forge-price">
                  <LockGlyph size={14} />
                  {num(selected.price)}
                </span>
                <span class="poor-bar" aria-hidden="true">
                  <i style={{ width: `${Math.round((balance / selected.price) * 100)}%` }} />
                </span>
                <span class="poor-text">{text.missing(selected.missing)}</span>
              </div>
            )}
            {selected.state === 'owned' && (
              <button
                type="button"
                class="forge-btn equip"
                onClick={() => {
                  haptics.tap();
                  setMoment('stamp');
                  later(() => setMoment(''), 600);
                  void equipItem(bench as ShopSlot, selected.id);
                }}
              >
                {text.equip}
              </button>
            )}
            {selected.state === 'equipped' && (
              <span class="forge-stamp">
                <Icon name="check" size={20} />
                {text.state.equipped}
              </span>
            )}
            {selected.state === 'full' && <span class="forge-stamp full">{text.shieldCount(MAX_SHIELDS_HELD)}</span>}
          </div>
        </div>
      </div>

      <nav class="benches" aria-label={text.benches}>
        {BENCHES.map((b) => (
          <button key={b} type="button" class="bench-tab" aria-pressed={b === bench} onClick={() => (haptics.tap(), setBench(b))}>
            <BenchIcon bench={b} />
            <span>{text.bench[b]}</span>
          </button>
        ))}
      </nav>

      <section class="shelf" aria-label={text.slots[bench]}>
        <ul class="shelf-row">
          {onBench.map((piece, i) => (
            <li key={piece.id} style={{ '--i': i }}>
              <button
                type="button"
                class={`piece ${piece.state}${fresh.has(piece.id) ? ' fresh' : ''}${bought === piece.id ? ' bought' : ''}`}
                aria-pressed={piece.id === selected.id}
                onClick={() => pick(piece)}
              >
                <PieceArt id={piece.id} bench={bench} title={piece.id === 'default' ? undefined : piece.name} />
                <span class="piece-name">{piece.name}</span>
                <Tag piece={piece} fresh={fresh.has(piece.id)} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <Heat />

      <section class="forge-notes">
        <p class="small muted">{text.ledger(funken.earned, funken.spent)}{funken.milestoneBonus > 0 ? `. ${text.bonus(funken.milestoneBonus)}` : ''}.</p>
        <button type="button" class="tap-link small" aria-expanded={how} onClick={() => setHow(!how)}>
          {text.howTitle}
        </button>
        {how && (
          <>
            <ul class="bullets">
              {text.how.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <Banner tone="info">{text.rules.text}</Banner>
          </>
        )}
      </section>
    </Page>
  );
}
