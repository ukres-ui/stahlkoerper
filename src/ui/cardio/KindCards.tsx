/** The three painted cards for running, walking and cycling: links on the overview, a choice before recording. */
import { href } from '../../app/router';
import { cardioKind } from '../../i18n/de';
import { cardioUi as text } from '../../i18n/cardio.de';
import { ausdauerV2 as v2 } from '../../i18n/ausdauer.v2.de';
import { haptics } from '../../services/haptics';
import { Icon } from '../design/icons';

type FigureKind = 'run' | 'walk' | 'bike';
const KINDS: FigureKind[] = ['run', 'walk', 'bike'];

/** The painting of a kind, 16 : 9. The person stands on the right, so the picture reads at any crop. */
function Scene({ kind }: { kind: FigureKind }) {
  return <span class="ad-art" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}art/scene/kind-${kind}.webp)` }} aria-hidden="true" />;
}

export function StartCards() {
  return (
    <nav class="ad-kinds" aria-label={text.startLabel}>
      {KINDS.map((kind) => (
        <a key={kind} class={`ad-kind ${kind}`} href={href('lauf', { kind })} onClick={() => haptics.tap()}>
          <Scene kind={kind} />
          <span class="ad-kind-text">
            <b>{cardioKind[kind]}</b>
            <span>{text.startSub[kind]}</span>
          </span>
          {kind === 'run' && (
            <span class="ad-kind-go" aria-hidden="true">
              <Icon name="play" size={18} filled />
              {v2.go}
            </span>
          )}
        </a>
      ))}
    </nav>
  );
}

export function KindChoice({ value, onChange, label }: { value: FigureKind; onChange: (kind: FigureKind) => void; label: string }) {
  return (
    <div class="ad-choice" role="group" aria-label={label}>
      {KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          class={`ad-pick ${kind}`}
          aria-pressed={value === kind}
          onClick={() => {
            haptics.tap();
            onChange(kind);
          }}
        >
          <Scene kind={kind} />
          <span class="ad-pick-name">
            <Icon name={kind} size={18} />
            {cardioKind[kind]}
          </span>
        </button>
      ))}
    </div>
  );
}
