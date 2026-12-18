/**
 * A block with a short heading and a dot in the colour of its area (see design/area.css and the same language on "Heute").
 * Use it instead of `Section` where the area matters; `tone` picks the colour from tokens.css.
 */
import type { ComponentChildren } from 'preact';
import '../design/area.css';

export type Tone = 'kraft' | 'ausdauer' | 'essen' | 'wasser' | 'arena' | 'funken' | 'warm' | 'neutral';

/** Only the heading line, for pages that build their own block. */
export function AreaHead({
  tone = 'neutral',
  children,
  id,
}: {
  tone?: Tone;
  children: ComponentChildren;
  id?: string;
}) {
  return (
    <h2 class={`area-h tone-${tone}`} id={id}>
      {children}
    </h2>
  );
}

export function AreaSection({
  title,
  tone = 'neutral',
  aside,
  children,
}: {
  title: string;
  tone?: Tone;
  /** Something small on the right of the heading (a count, a switch). */
  aside?: ComponentChildren;
  children: ComponentChildren;
}) {
  return (
    <section class={`section area-sec tone-${tone}`}>
      <div class="section-head">
        <AreaHead tone={tone}>{title}</AreaHead>
        {aside && <span class="area-aside">{aside}</span>}
      </div>
      {children}
    </section>
  );
}
