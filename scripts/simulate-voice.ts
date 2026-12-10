/**
 * Checks the pure parts of the own voice pack with synthetic data: key normalisation against the real texts of the
 * app, the phrase catalogue, trimming, normalising, the WAV encoder and the automatic stop of a recording.
 * Nothing audible is tested here. Run: npm run simulate:voice
 */
import {
  COUNT_MAX,
  GROUPS,
  PHRASES,
  clipCandidates,
  countProgress,
  germanNumber,
  groupProgress,
  normalizeKey,
  pendingPhrases,
  phraseByKey,
  phrasesOf,
} from '../src/domain/voice-phrases';
import {
  MAX_CLIP_MS,
  MAX_GAIN,
  PAD_MS,
  SpeechGate,
  TARGET_PEAK,
  decodeWav16,
  encodeWav16,
  fadeEdges,
  findSpeech,
  levelToMeter,
  mixToMono,
  normalizePeak,
  peakOf,
  processClip,
  readWavHeader,
  reduceRate,
  rms,
  trimSilence,
} from '../src/services/voice-audio';
import { makeRecordedClip, micSupport, type MicProblem } from '../src/services/voice-recorder';
import { formWarning, invalidReason, counter, player, run, settings, timer } from '../src/i18n/de';
import { voicepack } from '../src/i18n/voicepack.de';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};
const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;

// ---------- Key normalisation ----------

check('Los! matches los', normalizeKey('Los!') === 'los');
check('trim and case', normalizeKey('  LOS. ') === 'los');
check('apostrophes are dropped', normalizeKey('Weiter geht’s') === 'weitergehts' && normalizeKey("Weiter geht's") === 'weitergehts');
check('umlauts and ß stay', normalizeKey('Hüfte hoch, Bauch fest') === 'hüftehochbauchfest' && normalizeKey('Dreißig') === 'dreißig');
check('empty text', normalizeKey('  ...  ') === '');
let digitsOk = true;
for (let n = 1; n <= 99; n++) if (normalizeKey(String(n)) !== String(n)) digitsOk = false;
check('plain numbers 1..99 match by digits', digitsOk);
check('leading zero', normalizeKey('07') === '7');
check('decimals and times are no counted numbers', normalizeKey('1,5') !== '15' && normalizeKey('5:30') !== '530' && normalizeKey('3.') === '3');

// ---------- Catalogue ----------

const keys = PHRASES.map((p) => p.key);
check('keys are unique', new Set(keys).size === keys.length);
check('every key is its normalised text (counted numbers: the digits)', PHRASES.every((p) => (p.group === 'count' ? p.key === String(Number(p.key)) : p.key === normalizeKey(p.say))));
check('counting 1..50', phrasesOf('count').length === COUNT_MAX && phraseByKey.get('50')?.say === 'Fünfzig' && phraseByKey.get('1')?.say === 'Eins');
check(
  'German number words',
  [germanNumber(13), germanNumber(21), germanNumber(30), germanNumber(45), germanNumber(99)].join() === 'dreizehn,einundzwanzig,dreißig,fünfundvierzig,neunundneunzig',
);
const quick = PHRASES.filter((p) => p.quick);
check('quick set: countdown, 1..20, Pause, Weiter, Geschafft, Halbzeit', quick.length === 4 + 20 + 4 && quick.every((p) => p.group !== 'count' || Number(p.key) <= 20));
check('every group has phrases', GROUPS.every((g) => phrasesOf(g).length > 0));
check('every phrase has a tone hint and every group a title', PHRASES.every((p) => voicepack.tones[p.tone] && voicepack.groups[p.group]));
check('quick phrases come first in wizard order', pendingPhrases([], 'quick').map((p) => p.key).join() === quick.map((p) => p.key).join());

// The real texts the app passes to speak(), taken from the i18n constants the call sites use.
const durations = (activity: string) => [timer.announce(activity, 30), timer.announce(activity, 180)];
const realTexts: string[] = [
  player.go, // Countdown.tsx, CameraCounter
  counter.go,
  player.halfway, // Player.tsx
  player.announceDone,
  ...player.coach,
  player.announceRest(60), // "Pause, 60 Sekunden"
  ...Object.values(formWarning), // CameraCounter.tsx
  ...Object.values(invalidReason),
  counter.lost,
  run.announceStart, // Run.tsx
  run.autoPaused,
  run.announceResume,
  run.announcePause,
  timer.done, // Timer.tsx
  ...Object.values(timer.activity).flatMap((activity) => durations(activity)),
  settings.speechShort.key, // SpeechChip.tsx
  settings.speechShort.full,
];
const missing = realTexts.filter((t) => !clipCandidates(t).some((k) => phraseByKey.has(k)));
check('every fixed call-site text has a clip phrase', missing.length === 0, missing.join(' | '));

const reached = new Set(realTexts.flatMap((t) => clipCandidates(t)));
const orphans = PHRASES.filter((p) => p.group !== 'count' && p.group !== 'countdown' && !reached.has(p.key));
check('every phrase outside counting and countdown is a real call-site text', orphans.length === 0, orphans.map((p) => p.say).join(' | '));

check('Los and Halbzeit reach their clip', clipCandidates('Los')[0] === 'los' && clipCandidates(player.halfway)[0] === 'halbzeit');
check('counted numbers 1..50 have a phrase', Array.from({ length: COUNT_MAX }, (_, i) => clipCandidates(String(i + 1))[0]!).every((k) => phraseByKey.has(k)));
check('numbers above the range have no phrase', !phraseByKey.has(clipCandidates('51')[0]!) && !phraseByKey.has(clipCandidates('99')[0]!));
check('countdown context prefers the countdown word', clipCandidates('3', 'countdown').join() === 'drei,3' && clipCandidates('1', 'countdown')[0] === 'eins');
check('counting prefers the counted number', clipCandidates('3').join() === '3,drei' && clipCandidates('7').join() === '7');
check('rest announcement boils down to Pause', clipCandidates('Pause, 90 Sekunden').join() === 'pause90sekunden,pause');
check('timer activity boils down to the word', clipCandidates(timer.announce(timer.activity.run, 30)).includes('laufen') && clipCandidates('Gas, 2 Minuten').includes('gas'));

// Dynamic sentences must not hit a clip.
const dynamic = [
  player.announce('Liegestütze', '10 Wiederholungen'),
  run.announceKm(3, '5:30'),
  run.announceTime(10, '1,5'),
  counter.counted(12),
  'Pause machen und trinken',
  'Pause, 60',
];
check('dynamic sentences have no clip', dynamic.every((t) => !clipCandidates(t).some((k) => phraseByKey.has(k))), dynamic.join(' | '));

// ---------- Progress counting ----------

const empty = countProgress([]);
check('progress of nothing', empty.done === 0 && empty.total === PHRASES.length && empty.quickDone === 0 && empty.quickTotal === quick.length);
const some = countProgress(['1', '2', '3', 'los', 'pause', '35', 'unknown-key']);
check('progress counts catalogue keys only', some.done === 6 && some.quickDone === 5, `${some.done}/${some.quickDone}`);
check('progress of everything', countProgress(keys).done === PHRASES.length && countProgress(keys).quickDone === quick.length);
check('group progress', groupProgress('countdown', ['drei', 'los', 'x']).done === 2 && groupProgress('count', ['1', '50']).total === 50);
check('pending phrases', pendingPhrases(['los', '1']).length === PHRASES.length - 2 && pendingPhrases(quick.map((p) => p.key), 'quick').length === 0 && pendingPhrases(quick.map((p) => p.key), 'rest').length === PHRASES.length - quick.length);

// ---------- Synthetic audio ----------

const SR = 44100;
const ms = (n: number) => Math.round((n / 1000) * SR);

/** Deterministic noise in [-amp, amp]. */
let seed = 12345;
const noise = (amp: number) => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 0xffffffff - 0.5) * 2 * amp;
};

function silence(length: number, amp = 0.003): Float32Array {
  return Float32Array.from({ length: ms(length) }, () => noise(amp));
}

/** A voiced burst: sine with a fast attack and a slower release, optionally a soft consonant at the start. */
function speech(length: number, amp = 0.3, soft = 0): Float32Array {
  const n = ms(length);
  const out = new Float32Array(n);
  const softN = ms(soft);
  for (let i = 0; i < n; i++) {
    const attack = Math.min(1, i / ms(8));
    const release = Math.min(1, (n - i) / ms(25));
    const level = i < softN ? 0.12 : 1;
    out[i] = Math.sin((2 * Math.PI * 220 * i) / SR) * amp * attack * release * level + noise(0.002);
  }
  return out;
}

const join = (...parts: Float32Array[]) => {
  const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};
const lengthMs = (a: Float32Array) => (a.length / SR) * 1000;

// rms and meter
const sine = Float32Array.from({ length: SR }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / SR));
check('rms of a full-scale sine', near(rms(sine), Math.SQRT1_2, 0.001));
check('level meter', levelToMeter(0) === 0 && levelToMeter(0.0005) === 0 && near(levelToMeter(0.5), 1, 0.01) && levelToMeter(0.9) === 1 && levelToMeter(0.05) > levelToMeter(0.01) && levelToMeter(0.01) > 0);

// trimming
const plain = join(silence(800), speech(400), silence(1000));
const found = findSpeech(plain, SR);
check('speech found at 800..1200 ms', !!found && near((found.start / SR) * 1000, 800, 25) && near((found.end / SR) * 1000, 1200, 25), found ? `${((found.start / SR) * 1000).toFixed(0)}..${((found.end / SR) * 1000).toFixed(0)}` : 'none');
const trimmed = trimSilence(plain, SR)!;
check('trimming keeps speech plus about 40 ms each side', near(lengthMs(trimmed), 400 + 2 * PAD_MS, 30), `${lengthMs(trimmed).toFixed(0)} ms`);
check('trimming keeps the loudest part of the speech', near(peakOf(trimmed), peakOf(plain), 0.0001));

const soft = join(silence(600), speech(300, 0.3, 60), silence(900));
const softFound = findSpeech(soft, SR)!;
check('a soft consonant at the start is kept', (softFound.start / SR) * 1000 <= 600 + 25, `${((softFound.start / SR) * 1000).toFixed(0)} ms`);

const twoWords = join(silence(500), speech(200), silence(110), speech(300), silence(700));
const two = trimSilence(twoWords, SR)!;
check('a short gap inside the speech stays', near(lengthMs(two), 200 + 110 + 300 + 2 * PAD_MS, 35), `${lengthMs(two).toFixed(0)} ms`);

const click = join(silence(400), speech(300), silence(700), speech(12, 0.9), silence(100));
const noClick = trimSilence(click, SR)!;
check('a lone click after the speech (tap on stop) is cut', near(lengthMs(noClick), 300 + 2 * PAD_MS, 35), `${lengthMs(noClick).toFixed(0)} ms`);

const onlyShort = join(silence(500), speech(30), silence(500));
check('a lone short sound is still found (never dropped)', findSpeech(onlyShort, SR) !== undefined);
check('only silence: no speech', findSpeech(silence(1500, 0.001), SR) === undefined);
check('empty input', findSpeech(new Float32Array(0), SR) === undefined && trimSilence(new Float32Array(0), SR) === undefined);

// fades and normalising
const faded = fadeEdges(Float32Array.from({ length: SR / 10 }, () => 0.5), SR);
check('fade edges start and end at zero', faded[0] === 0 && faded[faded.length - 1] === 0 && near(faded[Math.floor(faded.length / 2)]!, 0.5, 1e-6));
const loud = speech(400, 0.3);
const quiet = speech(400, 0.02);
const nLoud = normalizePeak(loud);
const nQuiet = normalizePeak(quiet);
check('normalising hits the target peak', near(peakOf(nLoud.samples), TARGET_PEAK, 1e-5) && near(peakOf(nQuiet.samples), TARGET_PEAK, 1e-5), `${peakOf(nLoud.samples).toFixed(4)} / ${peakOf(nQuiet.samples).toFixed(4)}`);
check('loud and quiet clips end up equally loud', near(peakOf(nLoud.samples), peakOf(nQuiet.samples), 1e-5));
const nTiny = normalizePeak(speech(400, 0.0105), TARGET_PEAK);
check('the gain is limited', nTiny.gain <= MAX_GAIN + 1e-9 && peakOf(nTiny.samples) < TARGET_PEAK);
check('normalising nothing', normalizePeak(new Float32Array(10)).gain === 1);

// the whole pipeline
const ok1 = processClip([join(silence(900), speech(500), silence(1200))], SR);
check('pipeline: ok, length and peak', ok1.ok && near(ok1.ms, 500 + 2 * PAD_MS, 35) && near(peakOf(ok1.samples), TARGET_PEAK, 1e-5), ok1.ok ? `${ok1.ms} ms` : ok1.problem);
check('pipeline: edges are faded', ok1.ok && ok1.samples[0] === 0 && ok1.samples[ok1.samples.length - 1] === 0);
const longClip = processClip([join(silence(300), speech(3500), silence(300))], SR);
check('pipeline: too long is rejected', !longClip.ok && longClip.problem === 'too-long' && (longClip.ms ?? 0) > MAX_CLIP_MS, longClip.ok ? 'ok' : `${longClip.problem} ${longClip.ms}`);
const edge = processClip([join(silence(300), speech(2500), silence(300))], SR);
check('pipeline: 2.5 s speech is fine', edge.ok);
check('pipeline: silence is rejected', (() => { const r = processClip([silence(2000, 0.002)], SR); return !r.ok && r.problem === 'silent'; })());
check('pipeline: a whisper of noise is rejected', (() => { const r = processClip([silence(2000, 0.008)], SR); return !r.ok && r.problem === 'silent'; })());
check('pipeline: a tiny blip is too short', (() => { const r = processClip([join(silence(500), speech(15), silence(500))], SR); return !r.ok && r.problem === 'too-short'; })());
check('pipeline: empty input', (() => { const r = processClip([], SR); return !r.ok; })());

const dc = join(silence(500), speech(400), silence(700)).map((v) => v + 0.12);
const dcResult = processClip([dc], SR);
check('pipeline: DC offset does not matter', dcResult.ok && near(dcResult.ms, 400 + 2 * PAD_MS, 35) && near(mean(dcResult.samples), 0, 0.02), dcResult.ok ? `${dcResult.ms} ms` : dcResult.problem);
function mean(a: Float32Array) {
  return a.reduce((s, v) => s + v, 0) / (a.length || 1);
}

const left = join(silence(500), speech(400), silence(500));
const stereo = processClip([left, new Float32Array(left.length)], SR);
check('pipeline: stereo is mixed to mono and normalised', stereo.ok && near(peakOf(stereo.samples), TARGET_PEAK, 1e-5));
check('mixToMono averages', near(mixToMono([[1, 0], [0, 0]])[0]!, 0.5, 1e-6) && mixToMono([]).length === 0);

// the thump of the record button
const thump = join(speech(70, 0.9), silence(400), speech(400), silence(900));
const withSkip = processClip([thump], SR, { skipStartMs: 120 });
const withoutSkip = processClip([thump], SR);
check('pipeline: the first 120 ms of a recording are dropped', withSkip.ok && near(withSkip.ms, 400 + 2 * PAD_MS, 35) && withoutSkip.ok && withoutSkip.ms > withSkip.ms + 300, `${withSkip.ok ? withSkip.ms : withSkip.problem} vs ${withoutSkip.ok ? withoutSkip.ms : withoutSkip.problem}`);

// ---------- WAV ----------

const wavSamples = ok1.ok ? ok1.samples : new Float32Array(0);
const wav = encodeWav16(wavSamples, SR);
const header = readWavHeader(wav);
const tag = (o: number) => String.fromCharCode(...wav.subarray(o, o + 4));
const view = new DataView(wav.buffer);
check('WAV: size', wav.length === 44 + wavSamples.length * 2, `${wav.length} bytes`);
check('WAV: RIFF chunk', tag(0) === 'RIFF' && tag(8) === 'WAVE' && tag(12) === 'fmt ' && tag(36) === 'data' && view.getUint32(4, true) === wav.length - 8);
check('WAV: PCM, mono, 16 bit, rate', !!header && header.format === 1 && header.channels === 1 && header.bits === 16 && header.sampleRate === SR && header.dataBytes === wavSamples.length * 2);
check('WAV: byte rate and block align', view.getUint32(28, true) === SR * 2 && view.getUint16(32, true) === 2);
const back = decodeWav16(wav);
let worst = 0;
if (back) for (let i = 0; i < wavSamples.length; i++) worst = Math.max(worst, Math.abs(back.samples[i]! - wavSamples[i]!));
check('WAV: round trip is exact to 16 bit', !!back && back.samples.length === wavSamples.length && worst < 1 / 32000, `max error ${worst.toExponential(2)}`);
const extremes = encodeWav16(Float32Array.of(1, -1, 2, -2, 0, 0.5), 8000);
const ev = new DataView(extremes.buffer);
check('WAV: full scale and clamping', ev.getInt16(44, true) === 32767 && ev.getInt16(46, true) === -32768 && ev.getInt16(48, true) === 32767 && ev.getInt16(50, true) === -32768 && ev.getInt16(52, true) === 0 && ev.getInt16(54, true) === 16384);
check('WAV: no WAV is no WAV', readWavHeader(new Uint8Array(100)) === undefined && readWavHeader(new Uint8Array(10)) === undefined && decodeWav16(new Uint8Array(100)) === undefined);
check('WAV: empty clip is a valid file', readWavHeader(encodeWav16(new Float32Array(0), SR))?.dataBytes === 0);

// ---------- A recording from the microphone: raw samples in, stored WAV out ----------

for (const rate of [48000, 44100, 16000]) {
  const ms = (n: number) => Math.round((n / 1000) * rate);
  const raw = new Float32Array(ms(120 + 600 + 700 + 1500));
  // the thump of the tap, a quiet room, 700 ms of voice, the silence that ends the recording
  for (let i = 0; i < ms(60); i++) raw[i] = 0.7 * Math.sin(i * 0.9);
  for (let i = 0; i < raw.length; i++) raw[i]! += 0.002 * Math.sin(i * 1.7);
  for (let i = ms(720); i < ms(1420); i++) raw[i]! += 0.2 * Math.sin((2 * Math.PI * 180 * i) / rate) * (0.6 + 0.4 * Math.sin(i / 300));
  const made = makeRecordedClip(raw, rate);
  const bytes = made.ok ? new Uint8Array(await made.blob.arrayBuffer()) : new Uint8Array(0);
  const head = readWavHeader(bytes);
  const decoded = decodeWav16(bytes);
  check(
    `recording at ${rate} Hz: silence cut at both ends, stored as mono 16-bit WAV`,
    made.ok && made.blob.type === 'audio/wav' && near(made.ms, 700 + 2 * PAD_MS, 40) && !!head && head.channels === 1 && head.bits === 16 && head.format === 1 && head.sampleRate === (rate === 16000 ? 16000 : rate / 2) && made.sampleRate === head.sampleRate && !!decoded && decoded.samples.length === made.samples.length && near(peakOf(decoded.samples), TARGET_PEAK, 0.06),
    made.ok ? `${made.ms} ms, ${head?.sampleRate} Hz, ${bytes.length} bytes` : made.problem,
  );
}
const toneAt = (hz: number, rate: number) => Float32Array.from({ length: rate }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));
const middle = (x: Float32Array) => x.subarray(Math.floor(x.length / 4), Math.floor((x.length * 3) / 4));
const low = reduceRate(toneAt(1000, 48000), 48000);
const high = reduceRate(toneAt(15000, 48000), 48000);
check('rate: 48000 becomes 24000, a voice tone keeps its level', low.sampleRate === 24000 && low.samples.length === 24000 && near(peakOf(middle(low.samples)), 0.5, 0.01), `peak ${peakOf(middle(low.samples)).toFixed(3)}`);
check('rate: tones above the new range are filtered out, not folded back', peakOf(middle(high.samples)) < 0.02, `peak ${peakOf(middle(high.samples)).toFixed(4)}`);
check('rate: 96000 becomes 24000, 44100 becomes 22050', reduceRate(toneAt(500, 96000), 96000).sampleRate === 24000 && reduceRate(toneAt(500, 44100), 44100).sampleRate === 22050);
const keep16 = toneAt(500, 16000);
check('rate: low rates and empty clips stay as they are', reduceRate(keep16, 16000).samples === keep16 && reduceRate(toneAt(500, 32000), 32000).sampleRate === 32000 && reduceRate(new Float32Array(0), 48000).samples.length === 0);
const quietRoom = new Float32Array(48000 * 3);
for (let i = 0; i < quietRoom.length; i++) quietRoom[i] = 0.001 * Math.sin(i * 1.3);
const nothing = makeRecordedClip(quietRoom, 48000);
check('recording: a quiet room is "silent"', !nothing.ok && nothing.problem === 'silent');
const tooLong = new Float32Array(48000 * 8);
for (let i = 96000; i < tooLong.length - 96000; i++) tooLong[i] = 0.3 * Math.sin(i * 0.05);
const longRecording = makeRecordedClip(tooLong, 48000);
check('recording: more than 3 seconds of speech is "too-long"', !longRecording.ok && longRecording.problem === 'too-long');
check('recording: empty is "silent"', makeRecordedClip(new Float32Array(0), 48000).ok === false);
check('recording: no microphone here is reported, not thrown', micSupport() === 'unsupported');
const micProblems: MicProblem[] = ['insecure', 'unsupported', 'denied', 'missing', 'busy', 'blocked', 'dead', 'failed'];
check('recording: every microphone problem has its own text', new Set(micProblems.map((m) => voicepack.noMic[m])).size === micProblems.length && micProblems.every((m) => voicepack.noMic[m].length > 15));

// ---------- Automatic stop ----------

function feed(gate: SpeechGate, levels: number[], step = 50) {
  let state = { heard: false, silentMs: 0, done: false };
  let at = -1;
  levels.forEach((level, i) => {
    state = gate.push(level, step);
    if (state.done && at < 0) at = i * step + step;
  });
  return { state, at };
}
const rep = (level: number, ms: number) => Array.from({ length: Math.round(ms / 50) }, () => level);

const normal = feed(new SpeechGate(), [...rep(0.004, 300), ...rep(0.15, 500), ...rep(0.004, 2000)]);
check('gate: stops about 1.5 s after the speech', normal.state.done && normal.state.heard && near(normal.at, 300 + 500 + 1500, 100), `${normal.at} ms`);
const early = feed(new SpeechGate(), [...rep(0.004, 300), ...rep(0.15, 500), ...rep(0.004, 1400)]);
check('gate: waits for the full silence', !early.state.done && early.state.heard);
const never = feed(new SpeechGate(), rep(0.004, 9000));
check('gate: silence without speech does not stop', !never.state.done && !never.state.heard);
const limit = feed(new SpeechGate(), rep(0.004, 16000));
check('gate: time limit', limit.state.done && near(limit.at, 15000, 100));
const thumpFirst = feed(new SpeechGate(), [0.6, ...rep(0.004, 350), ...rep(0.12, 400), ...rep(0.004, 1800)]);
check('gate: the thump of the tap does not blind it', thumpFirst.state.heard && thumpFirst.state.done, `stopped at ${thumpFirst.at} ms`);
const blip = feed(new SpeechGate(), [...rep(0.004, 300), 0.3, ...rep(0.004, 3000)]);
check('gate: a short blip is not speech', !blip.state.heard && !blip.state.done);
const pause = feed(new SpeechGate(), [...rep(0.004, 300), ...rep(0.15, 400), ...rep(0.004, 800), ...rep(0.15, 400), ...rep(0.004, 1700)]);
check('gate: a pause inside the phrase does not stop', pause.state.done && near(pause.at, 300 + 400 + 800 + 400 + 1500, 100), `${pause.at} ms`);
const noisyRoom = feed(new SpeechGate(), [...rep(0.025, 300), ...rep(0.2, 500), ...rep(0.025, 2000)]);
check('gate: adapts to a noisy room', noisyRoom.state.heard && noisyRoom.state.done, `stopped at ${noisyRoom.at} ms`);

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
