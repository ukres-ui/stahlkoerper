/** One tap switches between: only tones (music keeps playing), important announcements, everything. */
import { profile } from '../../data/store';
import { saveProfile } from '../../data/repo';
import { settings as text } from '../../i18n/de';
import { speak, unlockSpeech } from '../../services/speech';
import { Icon } from '../design/icons';

const NEXT = { tones: 'key', key: 'full', full: 'tones' } as const;

export function SpeechChip() {
  const mode = profile.value.speechMode ?? 'tones';
  const next = NEXT[mode];
  return (
    <button
      type="button"
      class="chip"
      aria-label={`${text.speech}: ${text.speechShort[mode]}`}
      onClick={() => {
        void saveProfile({ speechMode: next, speech: next !== 'tones' });
        if (next !== 'tones') {
          unlockSpeech(true);
          setTimeout(() => speak(text.speechShort[next], { force: true }), 80);
        }
      }}
    >
      <Icon name={mode === 'tones' ? 'mute' : 'volume'} size={16} />
      {text.speechShort[mode]}
    </button>
  );
}
