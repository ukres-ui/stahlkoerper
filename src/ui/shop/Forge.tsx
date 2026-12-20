/** The Schmiede tab: recipes. Two things you own become a new one that the shop does not sell. */
import { Fragment } from 'preact';
import { useRef } from 'preact/hooks';
import { buyItem, equipItem } from '../../data/shop';
import { recipes, type Recipe } from '../../domain/shop-collection';
import { num } from '../../i18n/format';
import { shopV3 as text } from '../../i18n/shop.v3.de';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Button } from '../components/base';
import { ItemArt } from '../components/ForgeArt';
import { GlutCoin } from '../components/Funken';
import { toast } from '../components/overlay';
import { Icon } from '../design/icons';
import { joinNames, nameOf, showOff } from './ItemSheet';
import { shopView } from './view';

function Part({ id, have, onOpen }: { id: string; have: boolean; onOpen: (id: string) => void }) {
  return (
    <button type="button" class={`sh-part${have ? ' have' : ' lack'}`} onClick={() => (haptics.tap(), onOpen(id))}>
      <ItemArt id={id} size="s" />
      <span>{nameOf(id)}</span>
      <Icon name={have ? 'check' : 'lock'} size={14} class="sh-part-mark" />
    </button>
  );
}

function RecipeCard({ recipe, onOpen }: { recipe: Recipe; onOpen: (id: string) => void }) {
  const busy = useRef(false);
  const view = shopView();
  const { item, parts, missing, state, short } = recipe;
  const name = nameOf(item.id);
  const worn = item.slot ? view.worn[item.slot] === item.id : false;
  const days = view.daysFor(short);

  const forge = async () => {
    if (busy.current) return;
    busy.current = true;
    // A failed write must not leave the button dead for the rest of the visit.
    const result = await buyItem(item.id).finally(() => {
      busy.current = false;
    });
    if (result !== 'ok') {
      haptics.warning();
      toast(result === 'poor' ? text.sheet.noFunds : result === 'locked' ? text.sheet.noIngredients : text.sheet.error);
      return;
    }
    sounds.success();
    haptics.success();
    toast(text.sheet.forged(name));
    showOff(item.id);
  };

  return (
    <li class={`panel sh-recipe ${state}`}>
      <div class="sh-recipe-head">
        <h3>{name}</h3>
        <span class={`sh-state ${state}`}>
          {state === 'done' && <Icon name="check" size={14} />}
          {state === 'poor' && <GlutCoin size={14} />}
          {state === 'done'
            ? text.forge.done
            : state === 'ready'
              ? text.forge.ready
              : state === 'poor'
                ? num(item.price)
                : text.state.locked}
        </span>
      </div>
      <div class="sh-trio">
        {parts.map((part, i) => (
          <Fragment key={part.id}>
            {i > 0 && <Icon name="plus" size={18} class="sh-op" />}
            <Part id={part.id} have={!missing.includes(part)} onOpen={onOpen} />
          </Fragment>
        ))}
        <Icon name="right" size={18} class="sh-op" />
        <button
          type="button"
          class={`sh-part result${state === 'done' ? ' have' : ''}`}
          onClick={() => (haptics.tap(), onOpen(item.id))}
        >
          <ItemArt id={item.id} size="s" />
          <span>{name}</span>
        </button>
      </div>
      {state === 'locked' && (
        <p class="sh-small">{text.forge.lockedLine(joinNames(missing.map((m) => nameOf(m.id))))}</p>
      )}
      {state === 'poor' && (
        <div class="sh-poor">
          <span class="sh-line gold" aria-hidden="true">
            <i style={{ width: `${Math.round(Math.min(1, view.balance / item.price) * 100)}%` }} />
          </span>
          <span class="sh-small">
            {text.forge.poor(short)}
            {days !== undefined ? `, ${text.goal.pace(days)}` : ''}
          </span>
        </div>
      )}
      {state === 'ready' && (
        <Button variant="primary" block onClick={() => void forge()} label={text.forge.forgeFor(name, item.price)}>
          <span class="sh-btn-line">
            {text.sheet.forge}
            <span class="sh-price on-accent">
              <GlutCoin size={16} />
              {num(item.price)}
            </span>
          </span>
        </Button>
      )}
      {state === 'done' && item.slot && !worn && (
        <Button
          variant="ghost"
          block
          onClick={() => {
            haptics.tap();
            void equipItem(item.slot!, item.id);
            toast(text.sheet.wornToast(name));
          }}
        >
          {text.sheet.wear}
        </Button>
      )}
    </li>
  );
}

export function ForgeTab({ onOpen }: { onOpen: (id: string) => void }) {
  const view = shopView();
  const all = recipes(view.shop, view.balance);
  const done = all.filter((r) => r.state === 'done').length;
  return (
    <div class="sh-tab">
      <section class="sh-block">
        <p class="voice sh-voice">{text.forge.voice}</p>
        <p class="sh-small">{text.forge.intro}</p>
      </section>
      <section class="sh-block">
        <div class="sh-head-row">
          <h2 class="sh-section">{text.forge.title}</h2>
          <span class="sh-small num">{text.forge.count(done, all.length)}</span>
        </div>
        <ul class="sh-recipes">
          {all.map((recipe) => (
            <RecipeCard key={recipe.item.id} recipe={recipe} onOpen={onOpen} />
          ))}
        </ul>
        <p class="sh-small">{text.forge.keep}</p>
      </section>
    </div>
  );
}
