/** Barcode scanner with photo and manual fallback (chapter 8.2 and 8.3). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { derived, profile } from '../../data/store';
import { findByBarcode, queueBarcode, setFlag } from '../../data/repo';
import { mealAt } from '../../domain/food-search';
import type { FoodItem, Meal } from '../../domain/types';
import { common, counter, food, scanner as text } from '../../i18n/de';
import { back, navigate, route } from '../../app/router';
import { attach, CameraFailure, closeCamera, openCamera, setTorch, type CameraError } from '../../services/camera';
import { createBarcodeReader, type BarcodeReader } from '../../services/barcode';
import { lookupBarcode } from '../../services/off';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Banner, Button, Field, IconButton } from '../components/base';
import { AmountSheet, CustomFoodSheet, offToFood } from '../food/sheets';
import { Icon } from '../design/icons';

type State =
  | { kind: 'scanning' }
  | { kind: 'looking'; code: string }
  | { kind: 'found'; item: FoodItem }
  | { kind: 'missing'; code: string; message: string; name?: string }
  | { kind: 'offline'; code: string }
  | { kind: 'create'; code: string; name?: string };

export function ScannerPage() {
  const params = route.value.params;
  const meal = (params.get('meal') as Meal) || mealAt(new Date());
  const day = params.get('day') ?? derived.value.today;
  const [state, setState] = useState<State>({ kind: 'scanning' });
  const [cameraError, setCameraError] = useState<CameraError>();
  const [torch, setTorchOn] = useState(false);
  const [torchWorks, setTorchWorks] = useState(false);
  const [manual, setManual] = useState('');
  const [hint, setHint] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream>();
  const reader = useRef<Promise<BarcodeReader>>();
  const busyRef = useRef(false);
  const scanning = state.kind === 'scanning';

  reader.current ??= createBarcodeReader();

  const lookup = async (code: string) => {
    busyRef.current = true;
    sounds.rep(1);
    haptics.success();
    setState({ kind: 'looking', code });
    const local = await findByBarcode(code);
    if (local) {
      setState({ kind: 'found', item: local });
    } else if (!profile.value.offLookup) {
      setState({ kind: 'missing', code, message: food.onlineOff });
    } else {
      const result = await lookupBarcode(code);
      if (result.status === 'found') setState({ kind: 'found', item: offToFood(result.product) });
      else if (result.status === 'offline') {
        await queueBarcode(code);
        setState({ kind: 'offline', code });
      } else if (result.status === 'incomplete') {
        setState({ kind: 'missing', code, message: text.incomplete, name: result.name });
      } else {
        setState({ kind: 'missing', code, message: text.notFound });
      }
    }
    void setFlag('usedScanner');
    busyRef.current = false;
  };

  // The camera runs only while scanning.
  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;
    let timer = 0;
    let last = '';
    let repeats = 0;
    let failures = 0;
    busyRef.current = false;

    const tick = async () => {
      const el = video.current;
      if (cancelled || !el) return;
      try {
        if (el.readyState >= 2 && !busyRef.current) {
          const code = await (await reader.current!).read(el);
          failures = 0;
          if (code) {
            // Two identical reads in a row avoid misreads.
            repeats = code === last ? repeats + 1 : 1;
            last = code;
            if (repeats >= 2 && !cancelled) {
              void lookup(code);
              return;
            }
          }
        }
      } catch {
        // A single bad frame is not an error, many in a row mean the reader did not load.
        if (++failures === 20) setHint(text.readerFailed);
      }
      timer = window.setTimeout(() => void tick(), 140);
    };

    void (async () => {
      try {
        stream.current = await openCamera('environment', 1280, 720);
        if (cancelled) return closeCamera(stream.current);
        await attach(video.current!, stream.current);
        const track = stream.current.getVideoTracks()[0];
        setTorchWorks(!!(track?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch);
        setCameraError(undefined);
        void tick();
      } catch (error) {
        if (!cancelled) setCameraError(error instanceof CameraFailure ? error.reason : 'failed');
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      closeCamera(stream.current);
      stream.current = undefined;
      setTorchOn(false);
    };
  }, [scanning]);

  const fromPhoto = async (file: File) => {
    setHint('');
    try {
      const bitmap = await createImageBitmap(file);
      const code = await (await reader.current!).read(bitmap);
      bitmap.close();
      if (code) void lookup(code);
      else setHint(text.failed);
    } catch {
      setHint(text.failed);
    }
  };

  const again = () => {
    setManual('');
    setHint('');
    setState({ kind: 'scanning' });
  };

  const leave = () => back('essen');
  const toSearch = () => navigate('essen', { add: 1, meal, day }, { replace: true });

  return (
    <main class="fullscreen scanner">
      <header class="page-head">
        <IconButton icon="close" label={common.close} onClick={leave} />
        <h1 class="grow">{text.title}</h1>
        {torchWorks && scanning && (
          <IconButton
            icon="bolt"
            label={text.torch}
            pressed={torch}
            filled={torch}
            onClick={async () => {
              if (stream.current && (await setTorch(stream.current, !torch))) setTorchOn(!torch);
            }}
          />
        )}
      </header>

      <div class="fs-body stack">
        {scanning && (
          <>
            {cameraError ? (
              <Banner tone="warn">{counter.cameraError[cameraError]}</Banner>
            ) : (
              <div class="scan-view">
                <video ref={video} muted playsInline autoPlay onPointerDown={() => unlockAudio()} />
                <div class="scan-frame" aria-hidden="true">
                  <i />
                </div>
                <p class="scan-aim">{text.aim}</p>
              </div>
            )}
            {hint && <Banner tone="warn">{hint}</Banner>}
            <form
              class="row"
              onSubmit={(e) => {
                e.preventDefault();
                const code = (e.currentTarget.querySelector('input') as HTMLInputElement).value.replace(/\D/g, '');
                if (code.length >= 6) void lookup(code);
              }}
            >
              <div class="grow">
                <Field label={text.manualLabel}>
                  <input class="input" inputMode="numeric" autocomplete="off" value={manual} onInput={(e) => setManual(e.currentTarget.value)} />
                </Field>
              </div>
              <Button type="submit" small disabled={manual.replace(/\D/g, '').length < 6}>
                {text.lookup}
              </Button>
            </form>
            <div class="grid-2">
              <label class="btn ghost file-button">
                <Icon name="camera" size={22} />
                <span>{text.fromPhoto}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  class="sr-only"
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0];
                    if (file) void fromPhoto(file);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              <Button variant="ghost" icon="search" onClick={toSearch}>
                {text.searchName}
              </Button>
            </div>
          </>
        )}

        {state.kind === 'looking' && (
          <div class="center-body">
            <div class="spinner" />
            <p>{text.looking}</p>
            <p class="muted num">{state.code}</p>
          </div>
        )}

        {(state.kind === 'missing' || state.kind === 'offline') && (
          <div class="center-body enter">
            <Icon name={state.kind === 'offline' ? 'warning' : 'search'} size={56} class="muted" />
            <p class="lead">{state.kind === 'offline' ? text.offline : state.message}</p>
            <p class="muted num">{state.code}</p>
            <Button variant="primary" block icon="plus" onClick={() => setState({ kind: 'create', code: state.code, name: state.kind === 'missing' ? state.name : undefined })}>
              {text.createOwn}
            </Button>
            <Button block icon="barcode" onClick={again}>
              {text.again}
            </Button>
            <Button variant="quiet" block onClick={toSearch}>
              {text.searchName}
            </Button>
          </div>
        )}

        {state.kind === 'found' && (
          <div class="center-body enter">
            <Icon name="check" size={56} class="good impact" />
            <p class="lead">{state.item.name}</p>
            <Button block icon="barcode" onClick={again}>
              {text.again}
            </Button>
          </div>
        )}
      </div>

      {state.kind === 'found' && <AmountSheet item={state.item} day={day} meal={meal} onClose={again} onDone={leave} />}
      {state.kind === 'create' && (
        <CustomFoodSheet barcode={state.code} name={state.name} onClose={again} onSaved={(item) => setState({ kind: 'found', item })} />
      )}
    </main>
  );
}
