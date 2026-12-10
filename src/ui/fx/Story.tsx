/**
 * "Stahl-Bilanz": everything achieved so far as a tappable story. This is the player: bars, taps, holding and
 * closing. The chapters themselves are built in story/slides.tsx.
 */
import { createPortal } from 'preact/compat';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { common } from '../../i18n/de';
import { story as text } from '../../i18n/story.de';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { IconButton } from '../components/base';
import { useOverlay } from '../components/overlay';
import '../design/story.css';
import { confetti } from './confetti';
import { Embers } from './Embers';
import { Backdrop } from './story/Backdrop';
import { buildSlides } from './story/slides';

const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A quick press moves on, a long one only pauses. */
const HOLD_MS = 250;
const SLIDE_MS = 6000;

export function Story({ onClose }: { onClose: () => void }) {
  const ref = useOverlay(onClose);
  const slides = useMemo(() => buildSlides({ close: onClose }), []);
  const [{ index, back }, setAt] = useState({ index: 0, back: false });
  const [held, setHeld] = useState(false);
  const pressedAt = useRef(0);
  const slide = slides[index]!;
  const last = index === slides.length - 1;
  const still = reducedMotion();

  const go = (step: number) =>
    setAt((at) => {
      const next = Math.max(0, Math.min(slides.length - 1, at.index + step));
      return next === at.index ? at : { index: next, back: step < 0 };
    });

  useEffect(() => {
    if (index === 0) return;
    haptics.tap();
    if (slide.sound === 'success') {
      sounds.success();
      confetti({ count: 120, durationMs: 2600 });
    } else if (slide.sound === 'badge') sounds.badge();
    else sounds.tick();
  }, [index]);

  return createPortal(
    <div
      class={`bz tone-${slide.tone}${held ? ' held' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={text.title}
      tabIndex={-1}
      ref={ref}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
      }}
    >
      {/* Chapters with the same picture keep it, so it does not blink. */}
      {slide.art && <Backdrop key={`art-${slide.art}`} name={slide.art} />}
      <Embers count={last ? 44 : 18} />
      <div class="bz-bars" aria-hidden="true">
        {slides.map((s, i) => (
          <i key={s.id} class={i < index || (still && i === index) ? 'done' : i === index ? 'now' : ''}>
            {/* The end of the bar moves on, so holding pauses both at once. */}
            <b style={{ animationDuration: `${s.ms ?? SLIDE_MS}ms` }} onAnimationEnd={() => !last && go(1)} />
          </i>
        ))}
      </div>
      <button
        type="button"
        class="bz-tap"
        aria-label={text.next}
        onPointerDown={() => {
          unlockAudio();
          pressedAt.current = performance.now();
          setHeld(true);
        }}
        onPointerCancel={() => setHeld(false)}
        onPointerUp={(e) => {
          setHeld(false);
          if (performance.now() - pressedAt.current < HOLD_MS) go(e.clientX < window.innerWidth / 3 ? -1 : 1);
        }}
        onClick={(e) => e.detail === 0 && go(1)}
      />
      <div class="bz-close">
        <IconButton icon="close" label={common.close} onClick={onClose} />
      </div>
      <div class={`bz-body${back ? ' back' : ''}`} key={slide.id} aria-live="polite">
        {slide.render()}
      </div>
    </div>,
    document.body,
  );
}
