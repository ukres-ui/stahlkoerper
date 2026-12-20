/** One thing in detail: try it on, see the price, buy or wear it. Opens as a sheet from every list of the Schmiede. */
import { Fragment } from 'preact';
import { useRef } from 'preact/hooks';
import { buyItem, equipItem } from '../../data/shop';
import { MAX_SHIELDS_HELD, itemById } from '../../domain/shop';
import { benchOf, type Bench } from '../../domain/shop-collection';
import { num } from '../../i18n/format';
import { shopV3 as text } from '../../i18n/shop.v3.de';
import { previewSound, sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Button } from '../components/base';
import { BenchIcon, ItemArt, Preview } from '../components/ForgeArt';
import { GlutCoin } from '../components/Funken';
import { Sheet, toast } from '../components/overlay';
import { Icon } from '../design/icons';
import { confetti, type ConfettiStyle } from '../fx/confetti';
import { setWish } from './actions';
import { shopView } from './view';

export const nameOf = (id: string) => text.names[id] ?? id;

/** One line about a thing: its own note, or how a forged thing is made. */
export function noteOf(id: string): string {
  const item = itemById(id);
  if (item?.requires?.length) {
    const [a, b] = item.requires.map(nameOf);
    return item.slot === 'title' ? text.sheet.joined(a!, b!) : text.sheet.mixed(a!, b!);
  }
  return text.notes[id] ?? '';
}

/** "A, B und C" */
export const joinNames = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names.at(-1)}` : (names[0] ?? '');

/** Shows the thing off: confetti falls, the sound plays. */
export function showOff(id: string) {
  const bench = benchOf(itemById(id)!);
  if (bench === 'confetti')
    confetti({ count: 50, origin: 'center', durationMs: 1400, style: id.replace('confetti-', '') as ConfettiStyle });
  else if (bench === 'sound') previewSound(id.replace('sound-', ''));
}

export function ItemSheet({ id, onClose, onOpen }: { id: string; onClose: () => void; onOpen: (id: string) => void }) {
  const item = itemById(id);
  const busy = useRef(false);
  const view = shopView();
  if (!item) return null;
  const bench: Bench = benchOf(item);
  const state = view.stateOf(item);
  const forged = !!item.requires?.length;
  const name = nameOf(id);
  const note = noteOf(id);
  const missing = Math.max(0, item.price - view.balance);
  const days = view.daysFor(missing);
  const parts = (item.requires ?? []).map((part) => itemById(part)!);
  const lacking = parts.filter((p) => !view.owned.has(p.id));
  const wished = view.wish?.id === id;
  const canWish = !!item.slot && state !== 'worn' && state !== 'owned';

  const pay = async () => {
    if (busy.current) return;
    busy.current = true;
    // A failed write must not leave the button dead for the rest of the visit.
    const result = await buyItem(id).finally(() => {
      busy.current = false;
    });
    if (result !== 'ok') {
      haptics.warning();
      toast(
        result === 'poor'
          ? text.sheet.noFunds
          : result === 'maxShields'
            ? text.sheet.maxShields
            : result === 'locked'
              ? text.sheet.noIngredients
              : text.sheet.error,
      );
      return;
    }
    sounds.success();
    haptics.success();
    toast(forged ? text.sheet.forged(name) : text.sheet.bought(name));
    showOff(id);
  };

  const wear = (on: boolean) => {
    haptics.tap();
    if (!item.slot) return;
    void equipItem(item.slot, on ? id : 'default');
    toast(on ? text.sheet.wornToast(name) : text.sheet.unwornToast(name));
  };

  const wish = () => {
    haptics.tap();
    void setWish(wished ? undefined : id);
    toast(wished ? text.goal.cleared : text.goal.setDone(name));
  };

  return (
    <Sheet title={name} onClose={onClose}>
      <Preview id={id} name={name} shields={view.shields} shieldSlots={MAX_SHIELDS_HELD} />
      {bench === 'confetti' && (
        <Button variant="ghost" small icon="sparkles" onClick={() => showOff(id)}>
          {text.sheet.probe}
        </Button>
      )}
      {bench === 'sound' && (
        <Button variant="ghost" small icon="volume" onClick={() => showOff(id)}>
          {text.sheet.listen}
        </Button>
      )}

      <div class="sh-facts">
        <span class="sh-kind">
          <BenchIcon bench={bench} size={18} />
          {text.bench[bench]}
        </span>
        {forged && <span class="sh-kind">{text.sheet.forgeNote}</span>}
      </div>
      {note && <p class="sh-note">{note}</p>}
      {!note && <p class="sh-note">{text.benchHint[bench]}</p>}

      {forged && (
        <section class="sh-recipe-box" aria-label={text.sheet.recipe}>
          <span class="sh-box-title">{text.sheet.recipe}</span>
          <div class="sh-trio">
            {parts.map((part, i) => (
              <Fragment key={part.id}>
                {i > 0 && <Icon name="plus" size={18} class="sh-op" />}
                <button
                  type="button"
                  class={`sh-part${view.owned.has(part.id) ? ' have' : ' lack'}`}
                  onClick={() => onOpen(part.id)}
                >
                  <ItemArt id={part.id} size="s" />
                  <span>{nameOf(part.id)}</span>
                  <Icon name={view.owned.has(part.id) ? 'check' : 'lock'} size={14} class="sh-part-mark" />
                </button>
              </Fragment>
            ))}
          </div>
          <span class="sh-small">{text.sheet.keepNote}</span>
        </section>
      )}

      {(state === 'buy' || state === 'poor' || state === 'locked') && (
        <div class="sh-pricebar">
          <span class="sh-price big">
            <GlutCoin size={22} />
            {num(item.price)}
          </span>
          <span class="sh-small">{text.sheet.have(view.balance)}</span>
        </div>
      )}

      {state === 'buy' && (
        <Button
          variant="primary"
          big
          block
          onClick={() => void pay()}
          label={forged ? text.forge.forgeFor(name, item.price) : undefined}
        >
          {forged ? text.sheet.forge : text.sheet.buy}
        </Button>
      )}
      {state === 'poor' && (
        <div class="sh-poor" role="status">
          <span class="sh-line gold" aria-hidden="true">
            <i style={{ width: `${Math.round(Math.min(1, view.balance / item.price) * 100)}%` }} />
          </span>
          <span class="sh-small strong">{text.sheet.short(missing)}</span>
          {days !== undefined && <span class="sh-small">{text.goal.pace(days)}</span>}
        </div>
      )}
      {state === 'locked' && (
        <p class="sh-lockline">
          <Icon name="lock" size={18} />
          {text.sheet.lockedBy(joinNames(lacking.map((p) => nameOf(p.id))))}
        </p>
      )}
      {state === 'owned' && (
        <Button variant="primary" big block onClick={() => wear(true)}>
          {text.sheet.wear}
        </Button>
      )}
      {state === 'worn' && (
        <>
          <p class="sh-wornline">
            <Icon name="check" size={20} />
            {text.sheet.worn}
          </p>
          <Button variant="ghost" block onClick={() => wear(false)}>
            {text.sheet.unwear}
          </Button>
        </>
      )}
      {state === 'full' && <p class="sh-lockline">{text.sheet.shieldFull(MAX_SHIELDS_HELD)}</p>}
      {bench === 'shield' && state !== 'full' && (
        <p class="sh-small">{text.sheet.shieldHeld(view.shields, MAX_SHIELDS_HELD)}</p>
      )}

      {canWish && (
        <Button variant="quiet" block icon={wished ? 'close' : 'star'} onClick={wish}>
          {wished ? text.goal.clear : text.goal.set}
        </Button>
      )}
    </Sheet>
  );
}
