/**
 * The rank-up ceremony: the new rank sign is drawn in. Up to three blows, each one makes the line brighter, then it
 * stands in full white with a fanfare. A new tier gets the long version, a new division a shorter one.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { RankStep } from '../../../domain/arena/ranks';
import { arenaFight as text } from '../../../i18n/arena-fight.de';
import { sounds } from '../../../services/audio';
import { haptics } from '../../../services/haptics';
import { speak } from '../../../services/speech';
import { Button } from '../../components/base';
import { confetti } from '../../fx/confetti';
import { Crest } from './art';
import { reducedMotion } from './fx';

export function RankCeremony({ from, to, big, onDone }: { from: RankStep; to: RankStep; big: boolean; onDone: () => void }) {
  const blows = big ? 3 : 1;
  const [blow, setBlow] = useState(() => (reducedMotion() ? blows + 1 : 0));
  const forged = blow > blows;

  useEffect(() => {
    if (reducedMotion()) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i <= blows; i++) {
      timers.push(
        setTimeout(
          () => {
            setBlow(i);
            sounds.go();
            haptics.warning();
          },
          300 + (i - 1) * 620,
        ),
      );
    }
    timers.push(setTimeout(() => setBlow(blows + 1), 300 + blows * 620));
    return () => timers.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (!forged) return;
    sounds.record();
    haptics.record();
    speak(text.result.up(to.label), { priority: 'key' });
    confetti({ count: big ? 170 : 90, style: 'sparks', origin: 'center', durationMs: 2600 });
    const second = big ? setTimeout(() => confetti({ count: 120, style: 'gold', durationMs: 2800 }), 650) : undefined;
    return () => clearTimeout(second);
  }, [forged]);

  return (
    <div class={`af-ceremony${forged ? ' cooled' : ''}${big ? ' big' : ''}`} role="dialog" aria-modal="true" aria-label={text.ceremony.up}>
      <p class="af-ceremony-from voice">{forged ? text.ceremony.forged : from.label}</p>
      <div class="af-anvil">
        <div class="af-ceremony-crest" style={{ '--lit': forged ? 1 : Math.min(1, blow / (blows + 1)) } as JSX.CSSProperties}>
          <Crest step={to} size={big ? 168 : 140} />
        </div>
        {blow > 0 && blow <= blows && <i key={blow} class="af-blow-ring" aria-hidden="true" />}
      </div>
      <div class="af-ceremony-words">
        {forged && (
          <>
            <h1>{text.ceremony.up}</h1>
            <p>{to.label}</p>
            <Button variant="primary" onClick={onDone}>
              {text.ceremony.next}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
