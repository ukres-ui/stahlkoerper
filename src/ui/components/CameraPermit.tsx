/** Asks for the camera once, right at the start, and says how to make the phone remember the answer. */
import { useEffect, useState } from 'preact/hooks';
import { camera as text } from '../../i18n/camera.de';
import { Button, IconButton } from './base';

const DONE = 'sk-camera';
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

export function CameraPermit() {
  const [state, setState] = useState<'hidden' | 'ask' | 'done' | 'denied'>('hidden');

  useEffect(() => {
    if (localStorage.getItem(DONE) || !navigator.mediaDevices?.getUserMedia) return;
    const ask = () => setState('ask');
    if (!navigator.permissions?.query) return ask();
    navigator.permissions
      .query({ name: 'camera' as PermissionName })
      .then((p) => (p.state === 'granted' ? localStorage.setItem(DONE, '1') : ask()))
      .catch(ask);
  }, []);

  if (state === 'hidden') return null;

  const dismiss = () => {
    localStorage.setItem(DONE, '1');
    setState('hidden');
  };

  const allow = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      for (const track of stream.getTracks()) track.stop();
      localStorage.setItem(DONE, '1');
      setState('done');
    } catch {
      setState('denied');
    }
  };

  return (
    <section class="panel camera-permit" aria-live="polite">
      <div class="row between">
        <h3>{state === 'done' ? text.done : text.title}</h3>
        <IconButton icon="close" label={text.later} onClick={dismiss} />
      </div>
      <p class="muted small">{state === 'denied' ? text.denied : text.why}</p>
      {apple() && <p class="small">{text.apple}</p>}
      {state === 'ask' && (
        <Button variant="primary" block icon="camera" onClick={() => void allow()}>
          {text.allow}
        </Button>
      )}
    </section>
  );
}
