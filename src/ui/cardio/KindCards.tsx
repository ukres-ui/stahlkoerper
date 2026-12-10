/** The three painted cards for running, walking and cycling: links on the overview, a choice before recording. */
import { href } from '../../app/router';
import { cardioKind, common } from '../../i18n/de';
import { cardioUi as text } from '../../i18n/cardio.de';
import { haptics } from '../../services/haptics';
import { Icon } from '../design/icons';

type FigureKind = 'run' | 'walk' | 'bike';
const KINDS: FigureKind[] = ['run', 'walk', 'bike'];

/** Each kind has its own painting with the person on the right, so the text stays free on the left. */
function Scene({ kind }: { kind: FigureKind }) {
  return <span class="kind-art" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}art/scene/kind-${kind}.webp)` }} />;
}

export function StartCards() {
  return (
    <nav class="start-cards" aria-label={text.startLabel}>
      {KINDS.map((kind) => (
        <a key={kind} class={`kind-card ${kind}`} href={href('lauf', { kind })} onClick={() => haptics.tap()}>
          <Scene kind={kind} />
          <span class="kind-text">
            <b>{cardioKind[kind]}</b>
            <span>{text.startSub[kind]}</span>
          </span>
          {kind === 'run' && (
            <span class="kind-go" aria-hidden="true">
              <Icon name="play" size={22} filled />
              {common.start}
            </span>
          )}
        </a>
      ))}
    </nav>
  );
}

export function KindChoice({ value, onChange, label }: { value: FigureKind; onChange: (kind: FigureKind) => void; label: string }) {
  return (
    <div class="kind-choice" role="group" aria-label={label}>
      {KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          class={`kind-card ${kind}`}
          aria-pressed={value === kind}
          onClick={() => {
            haptics.tap();
            onChange(kind);
          }}
        >
          <Scene kind={kind} />
          <span class="kind-text">
            <b>{cardioKind[kind]}</b>
          </span>
        </button>
      ))}
    </div>
  );
}
