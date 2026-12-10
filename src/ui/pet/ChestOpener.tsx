/** Opening: three knocks, the lid flies, the reward rises. "All" opens the whole pile with one knock round. */
import { createPortal } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { busy as appBusy } from '../../app/state';
import { equipItem } from '../../data/shop';
import { derived, profile } from '../../data/store';
import { dayMonth } from '../../i18n/format';
import { pet as text } from '../../i18n/pet.de';
import { shop as shopText } from '../../i18n/shop.de';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import type { Chest } from '../../domain/loot';
import { equippedId } from '../../domain/shop';
import { addDays } from '../../domain/dates';
import type { DayKey } from '../../domain/types';
import { Button, CountUp } from '../components/base';
import { FunkenCounter, GlutCoin } from '../components/Funken';
import { toast, useOverlay } from '../components/overlay';
import { Icon } from '../design/icons';
import { confetti } from '../fx/confetti';
import { flyFunken } from '../fx/funken';
import { openChests, type Opening } from './actions';
import { ChestArt } from './ChestArt';
import { calm, emit } from './particles';
import { voice } from './voice';

const KNOCKS = 3;

export const chestWhen = (chest: Chest, today: DayKey) =>
  chest.kind === 'welcome' ? text.loot.forYou : chest.day === today ? text.loot.today : chest.day === addDays(today, -1) ? text.loot.yesterday : dayMonth(chest.day);

function Reward({ results }: { results: Opening[] }) {
  const funken = results.reduce((sum, r) => sum + r.funken, 0);
  const shields = results.filter((r) => r.bonus?.type === 'shield').length;
  const titles = results.flatMap((r) => (r.bonus?.type === 'title' ? [r.bonus.id] : []));
  const worn = equippedId(profile.value.shop, 'title');
  return (
    <div class="loot-reward">
      <p class="loot-funken">
        <GlutCoin size={44} />
        <span>
          +<CountUp value={funken} duration={900} /> {shopText.funken}
        </span>
      </p>
      {shields > 0 && (
        <div class="loot-bonus">
          <Icon name="shield" size={30} />
          <span>
            <strong>{text.loot.shields(shields)}</strong>
            <small>{text.loot.shieldNote}</small>
          </span>
        </div>
      )}
      {titles.map((id) => {
        const name = shopText.items[id]?.name ?? id;
        return (
          <div class="loot-bonus" key={id}>
            <Icon name="medal" size={30} />
            <span>
              <strong>{text.loot.titleBonus(name)}</strong>
              <small>{text.loot.titleNote}</small>
            </span>
            <Button small disabled={worn === id} onClick={() => void equipItem('title', id)}>
              {worn === id ? text.loot.worn : text.loot.wear}
            </Button>
          </div>
        );
      })}
      {results.some((r) => r.swapped) && <p class="small loot-swapped">{text.loot.swapped}</p>}
    </div>
  );
}

export function ChestOpener({ chests, all, onClose }: { chests: Chest[]; all: boolean; onClose: () => void }) {
  // The page drops opened chests from its list, so the opener keeps its own.
  const [queue] = useState(chests);
  const [index, setIndex] = useState(0);
  const [knocks, setKnocks] = useState(0);
  const [results, setResults] = useState<Opening[]>();
  const busy = useRef(false);
  const ref = useOverlay(onClose);
  const box = useRef<HTMLButtonElement>(null);
  const art = useRef<HTMLSpanElement>(null);
  const fx = useRef<HTMLDivElement>(null);
  const purse = useRef<HTMLElement | null>(null);
  const chest = queue[index]!;
  const left = queue.length - index - 1;
  const { today, funken } = derived.value;

  // While the chest is on screen, the app's own "+N Funken" message waits, so it does not cover the reward.
  useEffect(() => {
    const before = appBusy.peek();
    appBusy.value = true;
    return () => void (appBusy.value = before);
  }, []);

  const shake = (strength: number) => {
    if (calm()) return;
    const a = strength * 3;
    art.current?.animate?.(
      [
        { transform: 'rotate(0) scale(1)' },
        { transform: `rotate(${-a}deg) scale(1.08, 0.92)` },
        { transform: `rotate(${a}deg) scale(0.95, 1.07)` },
        { transform: `rotate(${-a / 2}deg)` },
        { transform: 'rotate(0) scale(1)' },
      ],
      { duration: 360, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' },
    );
  };

  const knock = async () => {
    if (busy.current || results) return;
    const step = calm() ? KNOCKS : knocks + 1;
    setKnocks(step);
    voice.clank(step);
    haptics.tap();
    shake(step);
    emit(fx.current, 'spark', 4 + step * 3, 50, 52, 60 + step * 40, 40 + step * 30);
    if (step < KNOCKS) return;
    busy.current = true;
    try {
      await new Promise((r) => window.setTimeout(r, calm() ? 0 : 380));
      const opened = await openChests(all ? queue : [chest]);
      setResults(opened);
      const bonus = opened.some((o) => o.bonus);
      if (bonus || chest.kind === 'week') sounds.record();
      else sounds.success();
      haptics.success();
      emit(fx.current, 'spark', 34, 50, 46, 220, 220);
      confetti({ count: bonus || all ? 130 : 60, origin: 'center', durationMs: 1900, style: 'gold' });
      if (box.current && purse.current) void flyFunken(box.current, purse.current, 12);
    } catch {
      toast(shopText.error);
      setKnocks(0);
    } finally {
      busy.current = false;
    }
  };

  const next = () => {
    setIndex(index + 1);
    setKnocks(0);
    setResults(undefined);
  };

  const title = all ? text.loot.allTitle(queue.length) : text.loot.kinds[chest.kind];

  return createPortal(
    <div class="opener" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
      <div class="opener-top">
        <FunkenCounter value={funken.balance} size={30} label={shopText.balance(funken.balance)} coinRef={(el) => (purse.current = el)} />
        <button type="button" class="icon-btn" onClick={onClose} aria-label={text.loot.close}>
          <Icon name="close" />
        </button>
      </div>
      <div class="opener-head">
        <h2>{all && !results ? text.loot.waiting(queue.length) : title}</h2>
        {!all && <p>{chestWhen(chest, today)}</p>}
      </div>
      <div class={`opener-stage${results ? ' open' : ''}`} style={{ '--charge': knocks }}>
        <span class="cere-rays" aria-hidden="true" />
        <button type="button" key={chest.id} class="opener-chest" ref={box} onClick={() => void knock()} aria-label={text.loot.openNow} disabled={!!results}>
          <span ref={art}>
            <ChestArt kind={chest.kind} open={!!results} size="100%" />
          </span>
        </button>
        <div class="pet-fx" ref={fx} aria-hidden="true" />
      </div>
      <div class="opener-foot" aria-live="polite">
        {results ? (
          <>
            <Reward results={results} />
            {!all && left > 0 ? (
              <Button variant="primary" block onClick={next}>
                {text.loot.next(left)}
              </Button>
            ) : (
              <Button variant="primary" block onClick={onClose}>
                {text.loot.close}
              </Button>
            )}
          </>
        ) : (
          <>
            <p class="opener-hint">{calm() ? text.loot.openNow : knocks === 0 ? text.loot.tap : text.loot.tapLeft(KNOCKS - knocks)}</p>
            <span class="opener-pips" aria-hidden="true">
              {Array.from({ length: KNOCKS }, (_, i) => (
                <i key={i} class={i < knocks ? 'on' : ''} />
              ))}
            </span>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
