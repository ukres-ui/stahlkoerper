/** The Sammlung tab: your card, what you wear right now, and the display case with everything that can be collected. */
import { derived, profile } from '../../data/store';
import { collection, lookItems, LOOK_BENCHES } from '../../domain/shop-collection';
import type { ShopSlot } from '../../domain/types';
import { shopV3 as text } from '../../i18n/shop.v3.de';
import { haptics } from '../../services/haptics';
import { BenchIcon, ItemArt, swatch } from '../components/ForgeArt';
import { Icon } from '../design/icons';
import { nameOf } from './ItemSheet';
import { shopView } from './view';

function Card() {
  const view = shopView();
  const d = derived.value;
  const title = view.worn.title;
  const accent = view.worn.accent;
  const flame = view.worn.flame;
  const name = profile.value.name?.trim() || text.sheet.yourName;
  return (
    <section class="panel sh-visit" aria-label={text.collection.card}>
      <span class="sh-visit-ring sw" data-ac={swatch(accent)} aria-hidden="true">
        <b>{name.slice(0, 1).toUpperCase()}</b>
      </span>
      <span class="sh-visit-main">
        <strong>{name}</strong>
        <span class={`voice sh-visit-title${title === 'default' ? ' none' : ''}`}>
          {title === 'default' ? text.noTitle : nameOf(title)}
        </span>
        <span class="sh-visit-line">
          <span class="sw-flame" data-fl={swatch(flame)}>
            <Icon name="flame" size={16} filled />
          </span>
          {text.account.streak(d.streak.current)}
          {', '}
          {text.collection.level(d.level.level)}
        </span>
      </span>
    </section>
  );
}

export function CollectionTab({ onOpen, onBench }: { onOpen: (id: string) => void; onBench: (b: ShopSlot) => void }) {
  const view = shopView();
  const count = collection(view.shop);
  return (
    <div class="sh-tab">
      <Card />

      <section class="sh-block">
        <h2 class="sh-section">{text.collection.wornTitle}</h2>
        <div class="sh-list">
          {LOOK_BENCHES.map((b) => {
            const id = view.worn[b];
            const plain = id === 'default';
            return (
              <button key={b} type="button" class="sh-row" onClick={() => (haptics.tap(), onBench(b))}>
                <span class="sh-disc">
                  <BenchIcon bench={b} size={22} />
                </span>
                <span class="sh-row-main">
                  <span class="sh-row-title">{text.bench[b]}</span>
                  <span class="sh-row-sub">
                    {plain ? (b === 'title' ? text.noTitle : text.defaultName) : nameOf(id)}
                  </span>
                </span>
                {!plain && <ItemArt id={id} size="s" />}
                <Icon name="right" size={20} class="sh-arrow" />
              </button>
            );
          })}
        </div>
      </section>

      <section class="sh-block">
        <div class="sh-head-row">
          <h2 class="sh-section">{text.collection.shelfTitle}</h2>
          <span
            class="sh-total num"
            aria-label={`${text.collection.total(count.owned, count.total)} ${text.collection.totalLabel}`}
          >
            {text.collection.total(count.owned, count.total)}
          </span>
        </div>
        <span class="sh-line gold tall" aria-hidden="true">
          <i style={{ width: `${Math.round((count.owned / Math.max(1, count.total)) * 100)}%` }} />
        </span>

        {count.benches.map(({ bench, owned, total }) => (
          <section key={bench} class="sh-case" aria-label={text.benchPlural[bench]}>
            <div class="sh-case-head">
              <span class="sh-disc small">
                <BenchIcon bench={bench} size={18} />
              </span>
              <h3>{text.benchPlural[bench]}</h3>
              <span class="sh-small num">
                {owned === total ? text.collection.complete : text.collection.of(owned, total)}
              </span>
            </div>
            <ul class="sh-shelf">
              {lookItems(bench).map((item) => {
                const have = view.owned.has(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      class={`sh-mini${have ? ' have' : ''}${view.worn[bench] === item.id ? ' worn' : ''}`}
                      onClick={() => (haptics.tap(), onOpen(item.id))}
                      aria-label={`${nameOf(item.id)}${have ? '' : `, ${text.collection.missingThing}`}`}
                    >
                      <ItemArt id={item.id} size="s" />
                      {!have && <Icon name="lock" size={12} class="sh-mini-lock" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </section>
    </div>
  );
}
