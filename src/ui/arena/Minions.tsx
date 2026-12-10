/** The small recurring enemies, painted with Dunkelkammer. */
import type { MinionKind } from '../../domain/arena/bosses';

export function MinionArt({ kind, size = 96, still }: { kind: MinionKind; size?: number; still?: boolean }) {
  return (
    <span class={`mn mn-${kind}${still ? ' still' : ''}`} style={{ width: `${size}px`, height: `${size}px` }} aria-hidden="true">
      <img src={`${import.meta.env.BASE_URL}art/minion/${kind}.webp`} alt="" draggable={false} />
    </span>
  );
}
