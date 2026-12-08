/** "Stahl-Bilanz": everything achieved so far as a tappable story. */
import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact/compat';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { appData, derived, profile } from '../../data/store';
import { DEFAULT_WEIGHT_KG } from '../../domain/energy';
import { biggestFit, HEIGHTS, MASSES, pushedKg, REP_HEIGHT_M } from '../../domain/story';
import { common, story as text } from '../../i18n/de';
import { date, fixed, num } from '../../i18n/format';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Button, CountUp, IconButton } from '../components/base';
import { useOverlay } from '../components/overlay';
import { Icon, type IconName } from '../design/icons';
import { shareRecordCard } from '../share/card';
import { confetti } from './confetti';
import { Embers } from './Embers';

const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A quick press moves on, a long one only pauses. */
const HOLD_MS = 250;

const times = (value: number) => num(value, value < 10 ? 1 : 0);

function Slide({ icon, children }: { icon: IconName; children: ComponentChildren }) {
  return (
    <div class="story-slide">
      <Icon name={icon} size={56} class="accent story-icon" />
      {children}
    </div>
  );
}

/** One plate per fitting comparison, dropping onto the stack. */
function Stack({ count }: { count: number }) {
  return (
    <div class="story-stack" aria-hidden="true">
      {Array.from({ length: Math.max(1, Math.min(10, Math.round(count))) }, (_, i) => (
        <i key={i} style={{ animationDelay: `${500 + i * 110}ms` }} />
      ))}
    </div>
  );
}

function buildSlides(onClose: () => void) {
  const d = derived.value;
  const data = appData.value;
  const weight = profile.value.weightKg ?? DEFAULT_WEIGHT_KG;
  const kg = pushedKg(data.sets, weight, d.stats.implausibleSets);
  const metres = d.stats.totalPushups * REP_HEIGHT_M;
  const first = [...d.stats.activeDays].sort()[0];
  const mass = biggestFit(kg, MASSES);
  const height = biggestFit(metres, HEIGHTS);

  const slides: ComponentChildren[] = [
    <Slide key="intro" icon="flame">
      <h2 class="story-title">{text.title}</h2>
      {first && <p class="muted">{text.since(date(first))}</p>}
      <p class="lead">{text.intro}</p>
    </Slide>,
    <Slide key="reps" icon="dumbbell">
      <b class="mega">
        <CountUp value={d.stats.totalPushups} duration={1600} />
      </b>
      <p class="lead">{text.reps}</p>
    </Slide>,
    <Slide key="mass" icon="scale">
      <p class="muted">{text.mass}</p>
      <b class="mega">
        {kg >= 1000 ? <CountUp value={kg / 1000} digits={1} duration={1600} /> : <CountUp value={kg} duration={1600} />}
        <small>{kg >= 1000 ? ' t' : ' kg'}</small>
      </b>
      {mass && (
        <>
          <p class="lead">{text.massCompare(mass.times, times(mass.times), mass.id)}</p>
          <Stack count={mass.times} />
        </>
      )}
      <p class="tiny muted">{text.massNote(num(weight), profile.value.weightKg === undefined)}</p>
    </Slide>,
    <Slide key="height" icon="chart">
      <p class="muted">{text.height}</p>
      <b class="mega">
        <CountUp value={Math.round(metres)} duration={1600} />
        <small> m</small>
      </b>
      {height && <p class="lead">{text.heightCompare(height.times, times(height.times), height.id)}</p>}
      <p class="tiny muted">{text.heightNote}</p>
    </Slide>,
  ];

  if (d.stats.cardioMinutes > 0) {
    slides.push(
      <Slide key="cardio" icon="run">
        <p class="muted">{text.cardio}</p>
        <b class="mega">
          {d.stats.cardioKm >= 1 ? (
            <>
              <CountUp value={d.stats.cardioKm} digits={1} duration={1600} />
              <small> km</small>
            </>
          ) : (
            <>
              <CountUp value={Math.round(d.stats.cardioMinutes)} duration={1600} />
              <small> min</small>
            </>
          )}
        </b>
        {d.stats.cardioKm >= 1 && <p class="lead">{text.laps(num(Math.round(d.stats.cardioKm / 0.4)))}</p>}
        <p class="muted">{text.minutes(num(Math.round(d.stats.cardioMinutes)))}</p>
      </Slide>,
    );
  }

  slides.push(
    <Slide key="streak" icon="flame">
      <p class="muted">{text.streak}</p>
      <b class="mega">
        <CountUp value={d.streak.longest} duration={1200} />
      </b>
      <p class="lead">{text.streakDays(d.streak.longest)}</p>
      <p class="muted">{text.badges(d.badgeTimes.size, d.level.level)}</p>
    </Slide>,
    <Slide key="end" icon="trophy">
      <h2 class="story-title">{text.end}</h2>
      <p class="muted">{text.endSub}</p>
      {d.stats.record > 0 && (
        <p class="lead">
          {text.record} <b class="accent num">{fixed(d.stats.record, 0)}</b>
        </p>
      )}
      <div class="story-actions">
        {d.stats.record > 0 && (
          <Button icon="share" block onClick={() => void shareRecordCard(d.stats.record, d.stats.recordCamera)}>
            {text.share}
          </Button>
        )}
        <Button variant="primary" block onClick={onClose}>
          {common.done}
        </Button>
      </div>
    </Slide>,
  );
  return slides;
}

export function Story({ onClose }: { onClose: () => void }) {
  const ref = useOverlay(onClose);
  const slides = useMemo(() => buildSlides(onClose), []);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const pressedAt = useRef(0);
  const last = index === slides.length - 1;
  const still = reducedMotion();

  const go = (step: number) => setIndex((i) => Math.max(0, Math.min(slides.length - 1, i + step)));

  useEffect(() => {
    if (index === 0) return;
    haptics.tap();
    if (last) {
      sounds.success();
      confetti({ count: 120, durationMs: 2600 });
    } else sounds.tick();
  }, [index]);

  return createPortal(
    <div
      class={`story tone-${index % 3}${held ? ' held' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={text.title}
      tabIndex={-1}
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
      }}
    >
      <Embers count={last ? 44 : 18} />
      <div class="story-bars" aria-hidden="true">
        {slides.map((_, i) => (
          <i key={i} class={i < index || (still && i === index) ? 'done' : i === index ? 'now' : ''}>
            {/* The end of the bar moves on, so holding pauses both at once. */}
            <b onAnimationEnd={() => !last && go(1)} />
          </i>
        ))}
      </div>
      <button
        type="button"
        class="story-tap"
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
      <div class="story-close">
        <IconButton icon="close" label={common.close} onClick={onClose} />
      </div>
      <div class="story-body" key={index} aria-live="polite">
        {slides[index]}
      </div>
    </div>,
    document.body,
  );
}
