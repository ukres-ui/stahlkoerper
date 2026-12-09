/** Side effects of the running app: appearance, services, day change, unlocks, second tab. */
import { effect, signal, untracked } from '@preact/signals';
import { appData, derived, profile, refresh, storedBadges, tickDay, importGeneration } from '../data/store';
import { getMeta, setMeta, unlockBadges } from '../data/repo';
import { db } from '../data/db';
import { setSoundEnabled, setSoundOverMute, unlockAudio } from '../services/audio';
import { setSpeechMode, setVoicePrefs, unlockSpeech } from '../services/speech';
import { setHapticsEnabled } from '../services/haptics';
import { requestPersistence } from '../services/share';
import { levelOf } from '../domain/level';
import type { Derived } from '../domain/derived';
import { celebrate, online, secondTab } from './state';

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
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#eef1f5' : '#0f1319');
    setSoundEnabled(p.sound);
    setSoundOverMute(p.soundOverMute === true);
    setSpeechMode(p.speechMode ?? 'tones');
    setVoicePrefs({ name: p.voiceName, rate: p.speechRate });
    setHapticsEnabled(p.haptics);
  });
}

/** Unlocks badges and queues celebrations when derived values rise. */
async function achievements() {
  let seenRecord = await getMeta<number>('seenRecord');
  let seenLevel = await getMeta<number>('seenLevel');
  const pending = new Set<string>();
  let silentBadges = false;

  let generation = importGeneration.peek();

  const check = (d: Derived) => {
    if (generation !== importGeneration.peek()) {
      // Imported history is not new: take it as the baseline without celebrating.
      generation = importGeneration.peek();
      seenRecord = undefined;
      seenLevel = undefined;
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
  channel = new BroadcastChannel('stahlkoerper');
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
  void achievements();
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
