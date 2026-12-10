/**
 * The rank-up ceremony: the new crest is forged. Three hammer blows on white-hot metal, then it cools into its
 * colour, with sparks and a fanfare. A new tier gets the full show, a new division a shorter one.
 */
import { useEffect, useState } from 'preact/hooks';
import type { RankStep } from '../../../domain/arena/ranks';
import { arenaFight as text } from '../../../i18n/arena-fight.de';
import { sounds } from '../../../services/audio';
import { haptics } from '../../../services/haptics';
import { speak } from '../../../services/speech';
import { Button } from '../../components/base';
import { confetti } from '../../fx/confetti';
import { Crest, Hammer } from './art';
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
      <i class="af-ceremony-rays" aria-hidden="true" />
      <p class="af-ceremony-from">{forged ? text.ceremony.forged : from.label}</p>
      <div key={blow} class={`af-anvil${blow > 0 && blow <= blows ? ' struck' : ''}`}>
        <div class="af-ceremony-crest">
          <Crest step={to} />
        </div>
        {blow <= blows && <Hammer />}
        {blow > 0 && blow <= blows && (
          <span class="af-blow" aria-hidden="true">
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ '--a': `${i * 26 + blow * 17}deg`, '--d': `${90 + (i % 4) * 28}px` }} />
            ))}
          </span>
        )}
      </div>
      <div class="af-ceremony-words">
        {forged && (
          <>
            <h1>{text.ceremony.up}</h1>
            <p>{to.label}</p>
            <Button variant="primary" big onClick={onDone}>
              {text.ceremony.next}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
