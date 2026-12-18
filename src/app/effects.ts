/** Side effects of the running app: appearance, services, day change, unlocks, second tab. */
import { IS_BETA } from '../channel';
import { effect, signal, untracked } from '@preact/signals';
import { appData, derived, profile, refresh, storedBadges, tickDay, importGeneration } from '../data/store';
import { getMeta, setMeta, unlockBadges } from '../data/repo';
import { db } from '../data/db';
import { setSoundEnabled, setSoundOverMute, unlockAudio } from '../services/audio';
import { setSpeechMode, setVoicePrefs, unlockSpeech } from '../services/speech';
import { clipKeys, loadVoicePack, setVoicePackEnabled } from '../services/voicepack';
import { setHapticsEnabled } from '../services/haptics';
import { requestPersistence } from '../services/share';
import { levelOf } from '../domain/level';
import { MILESTONE_BONUS, equippedId } from '../domain/shop';
import { setSoundPack } from '../services/audio';
import type { Derived } from '../domain/derived';
import { shop as shopText } from '../i18n/shop.de';
import { sounds } from '../services/audio';
import { toast } from '../ui/components/overlay';
import { burstAt } from '../ui/fx/sparks';
import { busy, celebrate, online, secondTab } from './state';

function appearance() {
  const query = matchMedia('(prefers-color-scheme: light)');
  const systemLight = signal(query.matches);
  query.addEventListener('change', (e) => (systemLight.value = e.matches));
  effect(() => {
    const p = profile.value;
    const light = p.theme === 'light' || (p.theme === 'auto' && systemLight.value);
    const root = document.documentElement;
    root.dataset.theme = light ? 'light' : 'dark';
    root.dataset.motion = p.reducedMotion ? 'reduced' : 'full';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#ffffff' : '#000000');
    setSoundEnabled(p.sound);
    setSoundOverMute(p.soundOverMute === true);
    setSpeechMode(p.speechMode ?? 'tones');
    setVoicePrefs({ name: p.voiceName, rate: p.speechRate });
    // Own voice: on as soon as one clip exists, unless the user switched it off.
    setVoicePackEnabled(p.voicePack ?? clipKeys.value.size > 0);
    setHapticsEnabled(p.haptics);
    // Looks bought in the Schmiede.
    const look = (slot: 'accent' | 'flame' | 'confetti' | 'sound') => equippedId(p.shop, slot).replace(`${slot}-`, '');
    for (const slot of ['accent', 'flame', 'confetti'] as const) {
      const value = look(slot);
      if (value === 'default') delete root.dataset[slot];
      else root.dataset[slot] = value;
    }
    setSoundPack(look('sound'));
  });
}

/** Unlocks badges and queues celebrations when derived values rise. */
async function achievements() {
  let seenRecord = await getMeta<number>('seenRecord');
  let seenLevel = await getMeta<number>('seenLevel');
  let seenStreak = await getMeta<number>('seenStreak');
  const pending = new Set<string>();
  let silentBadges = false;

  let generation = importGeneration.peek();

  const check = (d: Derived) => {
    if (generation !== importGeneration.peek()) {
      // Imported history is not new: take it as the baseline without celebrating.
      generation = importGeneration.peek();
      seenRecord = undefined;
      seenLevel = undefined;
      seenStreak = undefined;
      silentBadges = true;
    }
    if (seenRecord !== d.stats.record) {
      if (seenRecord !== undefined && d.stats.record > seenRecord) {
        celebrate({
          type: 'record',
          value: d.stats.record,
          previous: seenRecord,
          camera: d.stats.recordCamera,
        });
      }
      seenRecord = d.stats.record;
      void setMeta('seenRecord', seenRecord);
    }

    const level = levelOf(d.xp.total);
    if (seenLevel !== level) {
      if (seenLevel !== undefined && level > seenLevel) celebrate({ type: 'level', level });
      seenLevel = level;
      void setMeta('seenLevel', level);
    }

    // Streak milestones pay a one-time bonus of Funken (computed), the moment is shown once.
    if (seenStreak !== d.streak.longest) {
      const before = seenStreak;
      if (before !== undefined && d.streak.longest > before) {
        const reached = MILESTONE_BONUS.filter(([days]) => days > before && days <= d.streak.longest);
        const last = reached[reached.length - 1];
        if (last) celebrate({ type: 'streak', days: last[0], bonus: reached.reduce((sum, [, b]) => sum + b, 0), tier: d.funken.tier.id });
      }
      seenStreak = d.streak.longest;
      void setMeta('seenStreak', seenStreak);
    }

    const quiet = silentBadges;
    silentBadges = false;
    const stored = new Set(storedBadges.peek().map((b) => b.badgeId));
    const fresh = [...d.fulfilled].filter((id) => !stored.has(id) && !pending.has(id));
    if (!fresh.length) return;
    fresh.forEach((id) => pending.add(id));
    void unlockBadges(fresh).then(() => {
      fresh.forEach((id) => pending.delete(id));
      if (!quiet) celebrate({ type: 'badges', ids: fresh });
    });
  };

  effect(() => {
    const d = derived.value;
    untracked(() => check(d));
  });
}

/** Shows "+N Funken" once a workout or set is saved, never for data that was only loaded or synced. */
function funkenToast() {
  let shown: number | undefined;
  let generation = importGeneration.peek();
  let pending = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  effect(() => {
    const earned = derived.value.funken.earned;
    const idle = !busy.value;
    untracked(() => {
      if (generation !== importGeneration.peek()) {
        generation = importGeneration.peek();
        shown = undefined;
      }
      if (shown === undefined || earned < shown) {
        shown = earned;
        return;
      }
      // While a workout runs, the gain waits and is added up with the end of it.
      if (!idle || earned === shown) return;
      pending += earned - shown;
      shown = earned;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const gained = pending;
        pending = 0;
        toast(shopText.gained(gained));
        sounds.tick();
        burstAt(window.innerWidth / 2, window.innerHeight - 140, 12);
      }, 700);
    });
  });
}

function clock() {
  setInterval(tickDay, 30_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tickDay();
  });
}

function connection() {
  window.addEventListener('online', () => (online.value = true));
  window.addEventListener('offline', () => (online.value = false));
}

let channel: BroadcastChannel | undefined;
const tabId = Math.random().toString(36).slice(2);

/** Two open tabs would overwrite each other's drafts, so only one is active at a time. */
function singleTab() {
  if (typeof BroadcastChannel === 'undefined') return;
  channel = new BroadcastChannel(IS_BETA ? 'stahlkoerper-beta' : 'stahlkoerper');
  channel.onmessage = (event: MessageEvent<{ type: string; from: string }>) => {
    const { type, from } = event.data;
    if (from === tabId) return;
    if (type === 'hello' && !secondTab.value) channel?.postMessage({ type: 'taken', from: tabId });
    if (type === 'taken') secondTab.value = true;
    if (type === 'takeover') secondTab.value = true;
  };
  channel.postMessage({ type: 'hello', from: tabId });
}

export function takeOver() {
  channel?.postMessage({ type: 'takeover', from: tabId });
  secondTab.value = false;
  void refresh();
}

export function startEffects() {
  appearance();
  void loadVoicePack();
  void achievements();
  funkenToast();
  clock();
  connection();
  singleTab();
  // A newer version in another tab upgrades the database: reload instead of failing.
  db.on('versionchange', () => location.reload());
  // The first tap unlocks sound and voice on the iPhone. 'click' counts as a user gesture,
  // 'pointerdown' does not on touch screens.
  window.addEventListener(
    'click',
    () => {
      unlockAudio();
      unlockSpeech();
    },
    { once: true, capture: true },
  );
  effect(() => {
    if (appData.value.profile.onboardedAt) untracked(() => void requestPersistence());
  });
}
