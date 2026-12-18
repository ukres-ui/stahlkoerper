/** The Shop tab: the goal, the looks as a calm grid, the useful things. */
import { MAX_SHIELDS_HELD, itemById, type ShopItem } from '../../domain/shop';
import { LOOK_BENCHES, shopItems } from '../../domain/shop-collection';
import { pickGoal } from '../../domain/shop-goal';
import type { ShopSlot } from '../../domain/types';
import { num } from '../../i18n/format';
import { shopV3 as text } from '../../i18n/shop.v3.de';
import { haptics } from '../../services/haptics';
import { BenchIcon, ItemArt } from '../components/ForgeArt';
import { GlutCoin } from '../components/Funken';
import { Icon } from '../design/icons';
import { joinNames, nameOf } from './ItemSheet';
import { shopView, type ItemState, type ShopView } from './view';

/** The small label under a tile: what you do with it or what it costs. */
function Tag({ state, price, wished }: { state: ItemState; price: number; wished: boolean }) {
  if (state === 'worn') {
    return (
      <span class="sh-tag on">
        <Icon name="check" size={14} />
        {text.state.worn}
      </span>
    );
  }
  if (state === 'owned') return <span class="sh-tag">{text.state.owned}</span>;
  if (state === 'full') return <span class="sh-tag">{text.state.full}</span>;
  return (
    <span class={`sh-tag price${state === 'poor' ? ' poor' : ''}`}>
      {wished ? <Icon name="star" size={13} filled class="sh-star" /> : <GlutCoin size={14} />}
      {num(price)}
    </span>
  );
}

export function Tile({ item, view, onOpen }: { item: ShopItem; view: ShopView; onOpen: (id: string) => void }) {
  const state = view.stateOf(item);
  const wished = view.wish?.id === item.id;
  return (
    <li>
      <button
        type="button"
        class={`sh-tile ${state}`}
        onClick={() => (haptics.tap(), onOpen(item.id))}
        aria-label={`${nameOf(item.id)}, ${state === 'worn' ? text.state.worn : state === 'owned' ? text.state.owned : `${item.price} Funken`}`}
      >
        <ItemArt id={item.id} />
        <span class="sh-tile-name">{nameOf(item.id)}</span>
        <Tag state={state} price={item.price} wished={wished} />
      </button>
    </li>
  );
}

/** The card with the thing you save for: a line that fills, and how long it takes at your pace. */
export function GoalCard({ onOpen }: { onOpen: (id: string) => void }) {
  const view = shopView();
  const goal = pickGoal(view.shop, view.balance);
  if (!goal) {
    return (
      <section class="panel sh-goal done" aria-label={text.goal.allDone}>
        <span class="sh-disc">
          <Icon name="trophy" size={24} />
        </span>
        <span class="sh-goal-main">
          <strong>{text.goal.allDone}</strong>
          <span class="sh-goal-sub">{text.goal.allDoneText}</span>
        </span>
      </section>
    );
  }
  const days = view.daysFor(goal.missing);
  const kicker =
    goal.source === 'wish'
      ? text.goal.kickerWish
      : goal.source === 'next'
        ? text.goal.kickerNext
        : text.goal.kickerReady;
  const sub = goal.blockedBy.length
    ? text.goal.blocked(joinNames(goal.blockedBy.map((p) => nameOf(p.id))))
    : goal.missing > 0
      ? `${text.goal.missing(goal.missing)}${days !== undefined ? `, ${text.goal.pace(days)}` : ''}`
      : text.goal.enough;
  return (
    <button type="button" class="panel sh-goal" onClick={() => (haptics.tap(), onOpen(goal.item.id))}>
      <span class="sh-goal-art">
        <ItemArt id={goal.item.id} size="s" />
      </span>
      <span class="sh-goal-main">
        <span class="sh-kicker">{kicker}</span>
        <strong>{nameOf(goal.item.id)}</strong>
        <span class="sh-goal-sub">{sub}</span>
        <span
          class="sh-line gold"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={goal.item.price}
          aria-valuenow={Math.min(view.balance, goal.item.price)}
          aria-label={nameOf(goal.item.id)}
        >
          <i style={{ width: `${Math.round(goal.ratio * 100)}%` }} />
        </span>
      </span>
      <Icon name="right" size={20} class="sh-arrow" />
    </button>
  );
}

export function Looks({
  bench,
  onBench,
  onOpen,
}: {
  bench: ShopSlot;
  onBench: (b: ShopSlot) => void;
  onOpen: (id: string) => void;
}) {
  const view = shopView();
  const shield = itemById('shield')!;
  const shieldState = view.stateOf(shield);
  return (
    <div class="sh-tab">
      <GoalCard onOpen={onOpen} />

      <section class="sh-block">
        <h2 class="sh-section">{text.looks.title}</h2>
        <nav class="sh-benches" aria-label={text.benchLabel}>
          {LOOK_BENCHES.map((b) => {
            const items = shopItems(b);
            const have = items.filter((i) => view.owned.has(i.id)).length;
            return (
              <button key={b} type="button" aria-pressed={b === bench} onClick={() => (haptics.tap(), onBench(b))}>
                <BenchIcon bench={b} size={22} />
                <span>{text.bench[b]}</span>
                <small class="num">
                  {have}/{items.length}
                </small>
              </button>
            );
          })}
        </nav>
        <p class="sh-small">{text.benchHint[bench]}</p>
        <ul class="sh-grid">
          {shopItems(bench).map((item) => (
            <Tile key={item.id} item={item} view={view} onOpen={onOpen} />
          ))}
        </ul>
      </section>

      <section class="sh-block">
        <h2 class="sh-section">{text.useful.title}</h2>
        <div class="sh-list">
          <button type="button" class="sh-row" onClick={() => (haptics.tap(), onOpen('shield'))}>
            <span class="sh-disc">
              <Icon name="shield" size={22} />
            </span>
            <span class="sh-row-main">
              <span class="sh-row-title">{nameOf('shield')}</span>
              <span class="sh-row-sub">
                {shieldState === 'full'
                  ? text.useful.full(MAX_SHIELDS_HELD)
                  : text.useful.held(view.shields, MAX_SHIELDS_HELD)}
              </span>
            </span>
            {shieldState === 'full' ? (
              <span class="sh-tag">{text.state.full}</span>
            ) : (
              <span class={`sh-tag price${shieldState === 'poor' ? ' poor' : ''}`}>
                <GlutCoin size={14} />
                {num(shield.price)}
              </span>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
