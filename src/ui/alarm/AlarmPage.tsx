/**
 * The alarm clock (#/wecker). A web app cannot ring while it is closed, so the alarm runs as a night mode:
 * the page stays open, watches the clock, rings, and is only quiet once the task is done.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { setLeaveGuard } from '../../app/router';
import { busy } from '../../app/state';
import { addSet, getMeta, setMeta } from '../../data/repo';
import { derived } from '../../data/store';
import {
  checkAlarms,
  fixSnooze,
  nextAlarm,
  RING_LIMIT_MS,
  SNOOZE_MS,
  spendOnce,
  startWatch,
  type Alarm,
  type Challenge,
  type Due,
  type Watch,
} from '../../domain/alarm';
import { toDayKey } from '../../domain/dates';
import { alarmText as text } from '../../i18n/alarm.de';
import { time } from '../../i18n/format';
import { sounds, unlockAudio } from '../../services/audio';
import { closeCamera, openCamera, type Facing } from '../../services/camera';
import { haptics } from '../../services/haptics';
import { loadPoseDetector } from '../../services/pose';
import { speak, unlockSpeech } from '../../services/speech';
import { confirmDialog, toast } from '../components/overlay';
import { CameraIntro } from '../counter/CameraCounter';
import { confetti } from '../fx/confetti';
import '../design/alarm.css';
import { draftAlarm, Hub } from './Hub';
import { Morning, type Result } from './Morning';
import { Night, type CameraState } from './Night';
import { Ringing } from './Ringing';
import { birds, chime, releaseAlarmSound, setQuiet, startRinging, stopRinging, unlockAlarmSound } from './sound';
import { alarms, loadAlarms, loadArmed, logMorning, mornings, saveAlarms, saveArmed } from './store';
import { MathChallenge, PushupTask, SquatTask } from './Tasks';

type Phase = 'home' | 'intro' | 'night' | 'ringing' | 'task' | 'morning';

/** Tasks when the camera cannot help, and when the person is not fit for sport. */
const SUMS_CAMERA = 5;
const SUMS_SICK = 8;

/** One going-off of an alarm, kept over snoozes and several attempts. */
interface Ring {
  alarm: Alarm;
  /** Scheduled time. */
  at: number;
  /** Sound started, for the sunrise. */
  since: number;
  snoozed: number;
  test: boolean;
  task: Challenge;
  /** Repetitions the camera counted, over all attempts. */
  done: number;
  times: number[];
  quality: number[];
  sums: number;
  sumsGoal: number;
  /** Camera attempts that ended without a single repetition. */
  fails: number;
  cameraFailed: boolean;
}

const newRing = (alarm: Alarm, at: number, test: boolean): Ring => ({
  alarm,
  at,
  since: Date.now(),
  snoozed: 0,
  test,
  task: alarm.challenge,
  done: 0,
  times: [],
  quality: [],
  sums: 0,
  sumsGoal: alarm.challenge === 'math' ? alarm.reps : SUMS_CAMERA,
  fails: 0,
  cameraFailed: false,
});

export function AlarmPage() {
  const [phase, setPhase] = useState<Phase>('home');
  const [ring, setRing] = useState<Ring>();
  const [snooze, setSnooze] = useState<{ until: number; ring: Ring }>();
  const [camera, setCamera] = useState<CameraState>('none');
  const [facing, setFacing] = useState<Facing>('user');
  const [notice, setNotice] = useState<string>();
  const [result, setResult] = useState<Result>();
  const introSeen = useRef(false);
  const watch = useRef<Watch>(startWatch(Date.now()));
  const finished = useRef(false);
  /** Time of the last counted repetition before this camera attempt, so the times keep rising. */
  const offset = useRef(0);

  const live = useRef({ phase, ring, snooze });
  live.current = { phase, ring, snooze };
  /** Newest copy of the ringing alarm, for callbacks that outlive a render. */
  const patch = (change: (r: Ring) => Ring) => {
    const old = live.current.ring;
    if (!old) return old;
    const next = change(old);
    live.current.ring = next;
    setRing(next);
    return next;
  };

  const armed = (ringing?: number) => void saveArmed({ watch: watch.current, ringing }).catch(() => {});

  // What happened since the last time: a night mode that was closed must not pass in silence.
  useEffect(() => {
    void (async () => {
      await loadAlarms();
      introSeen.current = !!(await getMeta<boolean>('cameraIntroSeen'));
      const stored = await getMeta<Facing>('cameraFacing');
      if (stored) setFacing(stored);
      const old = await loadArmed();
      if (!old) return;
      await saveArmed(null);
      if (old.ringing) {
        await logMorning(toDayKey(old.ringing), false);
        setNotice(text.ringingLeftover(time(old.ringing)));
        return;
      }
      const check = checkAlarms(alarms.value, old.watch, Date.now());
      const first = check.ring ?? check.missed[0];
      if (!first) return;
      await logMorning(toDayKey(first.at), false);
      await saveAlarms(spendOnce(alarms.value, [first.alarm.id]));
      setNotice(text.armedLeftover(time(first.at)));
    })().catch(() => {});
    return () => {
      releaseAlarmSound();
      busy.value = false;
      setLeaveGuard(undefined);
      // Leaving on purpose (confirmed) is no missed alarm.
      if (live.current.phase !== 'home') void saveArmed(null).catch(() => {});
    };
  }, []);

  const goHome = () => {
    releaseAlarmSound();
    busy.value = false;
    setRing(undefined);
    setSnooze(undefined);
    setResult(undefined);
    setPhase('home');
    void saveArmed(null).catch(() => {});
  };

  const checkCamera = async () => {
    setCamera('checking');
    try {
      // Asking now means no permission question while the alarm rings.
      closeCamera(await openCamera(facing));
      setCamera('ok');
      void loadPoseDetector().catch(() => {});
    } catch {
      setCamera('failed');
    }
  };

  /** Into the night. Has to run inside a tap, so that sound is allowed. */
  const enterNight = () => {
    unlockAlarmSound();
    chime();
    busy.value = true;
    watch.current = startWatch(Date.now());
    setNotice(undefined);
    setRing(undefined);
    setSnooze(undefined);
    setResult(undefined);
    setPhase('night');
    armed();
    if (alarms.value.some((a) => a.enabled && a.challenge !== 'math')) void checkCamera();
    else setCamera('none');
  };

  const arm = () => {
    unlockAudio();
    unlockSpeech();
    unlockAlarmSound();
    const sport = alarms.value.some((a) => a.enabled && a.challenge !== 'math');
    if (sport && !introSeen.current) setPhase('intro');
    else enterNight();
  };

  const test = () => {
    unlockAudio();
    unlockSpeech();
    unlockAlarmSound();
    const alarm = nextAlarm(alarms.value, Date.now())?.alarm ?? alarms.value[0] ?? { ...draftAlarm(), reps: 5 };
    busy.value = true;
    setRing(newRing(alarm, Date.now(), true));
    setPhase('ringing');
  };

  // The night watch: looks at the clock every second and whenever the app comes back.
  useEffect(() => {
    if (phase !== 'night') return;
    let hiddenAt: number | undefined;
    let saved = Date.now();
    const goOff = (next: Ring) => {
      setSnooze(undefined);
      setRing(next);
      setPhase('ringing');
      armed(next.at);
    };
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      const check = checkAlarms(alarms.value, watch.current, now);
      watch.current = check.watch;
      const handled: Due[] = check.ring ? [check.ring, ...check.missed] : check.missed;
      if (handled.length) void saveAlarms(spendOnce(alarms.value, handled.map((d) => d.alarm.id)));
      const missed = check.missed[0];
      if (missed) {
        setNotice(text.missed(time(missed.at)));
        void logMorning(toDayKey(missed.at), false);
      }
      if (check.ring) return goOff(newRing(check.ring.alarm, check.ring.at, false));
      const pause = live.current.snooze;
      if (pause) {
        const until = fixSnooze(pause.until, now);
        if (now >= until) return goOff({ ...pause.ring, since: now });
        if (until !== pause.until) setSnooze({ ...pause, until });
      }
      if (now - saved > 60_000) {
        saved = now;
        armed(pause?.ring.at);
      }
    };
    const seen = () => {
      if (document.visibilityState !== 'visible') {
        hiddenAt = Date.now();
        return;
      }
      const away = hiddenAt ? Math.round((Date.now() - hiddenAt) / 60_000) : 0;
      if (away >= 1) setNotice(text.wasAway(away));
      hiddenAt = undefined;
      look();
    };
    look();
    const timer = setInterval(look, 1000);
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [phase]);

  const noisy = phase === 'ringing' || phase === 'task';
  useEffect(() => {
    if (!noisy) return;
    startRinging();
    return () => stopRinging();
  }, [noisy]);
  useEffect(() => {
    if (phase === 'ringing') setQuiet(false);
  }, [phase]);

  // Nobody reacts for a long time: stop, so it does not ring through the whole day.
  useEffect(() => {
    if (!noisy) return;
    const timer = setTimeout(() => {
      const r = live.current.ring;
      if (!r) return;
      if (r.test) return goHome();
      void logMorning(toDayKey(r.at), false);
      goHome();
      setNotice(text.slept(time(r.at)));
    }, RING_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [noisy, phase, ring?.done, ring?.sums, ring?.since]);

  const held = phase === 'night' || phase === 'ringing' || phase === 'task';
  useEffect(() => {
    if (!held) return;
    setLeaveGuard(async () => {
      const { phase: now, ring: r } = live.current;
      if ((now === 'ringing' || now === 'task') && !r?.test) {
        toast(text.guardRinging);
        return false;
      }
      return confirmDialog({ title: text.guardTitle, text: text.guardText, confirm: text.guardYes, danger: true });
    });
    return () => setLeaveGuard(undefined);
  }, [held]);

  const succeed = async () => {
    const r = live.current.ring;
    if (!r || finished.current) return;
    finished.current = true;
    stopRinging();
    sounds.success();
    haptics.success();
    birds();
    confetti({ count: 90, origin: 'center', durationMs: 1800 });
    const now = Date.now();
    const kind = r.alarm.challenge;
    const before = derived.value.xp.total;
    try {
      if (r.done > 0) {
        await addSet({
          day: toDayKey(now),
          at: now,
          exerciseId: kind === 'squats' ? 'squat' : 'pushup_std',
          reps: r.done,
          validReps: r.done,
          cameraCount: r.done,
          source: 'camera',
          quality: r.quality.length ? Math.round(r.quality.reduce((a, b) => a + b, 0) / r.quality.length) : undefined,
          repTimes: r.times.length ? r.times : undefined,
        });
      }
      if (!r.test) await logMorning(toDayKey(now), true);
    } catch {
      /* the morning is won even if saving fails */
    }
    const xp = derived.value.xp.total - before;
    void saveArmed(null).catch(() => {});
    // A short moment for the sun to reach the top.
    setTimeout(() => {
      setResult({ at: now, reps: r.done, kind: kind === 'math' ? 'pushups' : kind, xp, sums: r.task === 'math' ? r.sums : 0, test: r.test });
      setPhase('morning');
      if (!r.test) speak(text.morning);
    }, 900);
  };

  const start = () => {
    finished.current = false;
    offset.current = live.current.ring?.times.at(-1) ?? 0;
    unlockAudio();
    unlockSpeech();
    setPhase('task');
  };

  /** Back from the camera without being done. */
  const leaveCamera = (failed: boolean) => {
    patch((r) => ({ ...r, cameraFailed: r.cameraFailed || failed, fails: r.done ? 0 : r.fails + 1 }));
    setPhase('ringing');
  };

  const toMath = (sick: boolean) => {
    finished.current = false;
    unlockAudio();
    patch((r) => ({ ...r, task: 'math', sumsGoal: sick ? SUMS_SICK : SUMS_CAMERA, sums: 0 }));
    setPhase('task');
  };

  if (phase === 'intro') {
    return (
      <CameraIntro
        facing={facing}
        onChoose={(next) => {
          setFacing(next);
          void setMeta('cameraFacing', next);
        }}
        onCancel={goHome}
        onAllow={() => {
          introSeen.current = true;
          enterNight();
        }}
      />
    );
  }

  if (phase === 'night') {
    return (
      <Night
        next={nextAlarm(alarms.value, Date.now())?.at}
        snoozeUntil={snooze?.until}
        camera={camera}
        notice={notice}
        onOff={() => {
          haptics.success();
          goHome();
        }}
      />
    );
  }

  if (phase === 'ringing' && ring) {
    const left = ring.task === 'math' ? ring.sumsGoal - ring.sums : ring.alarm.reps - ring.done;
    return (
      <Ringing
        since={ring.since}
        task={ring.task}
        left={left}
        started={ring.done > 0 || ring.sums > 0}
        snoozesLeft={ring.alarm.snoozes - ring.snoozed}
        // The easy way out opens only when the camera really did not work.
        offerMath={camera === 'failed' || ring.cameraFailed || ring.fails >= 2}
        test={ring.test}
        onStart={start}
        onSnooze={() => {
          haptics.tap();
          const until = Date.now() + SNOOZE_MS;
          setSnooze({ until, ring: { ...ring, snoozed: ring.snoozed + 1 } });
          setPhase('night');
          armed(ring.at);
        }}
        onMath={toMath}
        onEndTest={goHome}
      />
    );
  }

  if (phase === 'task' && ring) {
    if (ring.task === 'math') {
      return (
        <MathChallenge
          goal={ring.sumsGoal}
          solved={ring.sums}
          onSolved={() => {
            const next = patch((r) => ({ ...r, sums: r.sums + 1 }));
            if (next && next.sums >= next.sumsGoal) void succeed();
          }}
          onBack={() => setPhase('ringing')}
        />
      );
    }
    if (ring.task === 'squats') {
      return (
        <SquatTask
          key={ring.done}
          left={ring.alarm.reps - ring.done}
          onSet={(outcome) => {
            // Only what the camera saw counts, not what was tapped by hand.
            const seen = Math.max(0, outcome.reps - outcome.manual);
            const next = patch((r) => ({ ...r, done: r.done + seen, quality: seen ? [...r.quality, outcome.quality] : r.quality, fails: seen ? 0 : r.fails + 1 }));
            if (next && next.done >= next.alarm.reps) void succeed();
            else setPhase('ringing');
          }}
          onLeave={leaveCamera}
        />
      );
    }
    return (
      <PushupTask
        goal={ring.alarm.reps}
        done={ring.done}
        onRep={(rep) => {
          if (finished.current) return;
          const next = patch((r) => ({ ...r, done: r.done + 1, times: [...r.times, offset.current + rep.atMs], quality: [...r.quality, rep.quality] }));
          if (next && next.done >= next.alarm.reps) void succeed();
        }}
        onLeave={leaveCamera}
        onGiveUp={() => {
          patch((r) => ({ ...r, cameraFailed: true }));
          toMath(false);
        }}
      />
    );
  }

  if (phase === 'morning' && result) {
    const later = nextAlarm(alarms.value, Date.now());
    return (
      <Morning
        result={result}
        log={mornings.value}
        later={later && later.at - Date.now() < 2 * 3_600_000 ? later.at : undefined}
        onKeep={enterNight}
        onDone={goHome}
      />
    );
  }

  return <Hub notice={notice} onDismiss={() => setNotice(undefined)} onArm={arm} onTest={test} />;
}
