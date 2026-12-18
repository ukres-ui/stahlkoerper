import type { ComponentChildren } from 'preact';
import { Icon, type IconName } from '../design/icons';
import { FigureThumb } from '../figure/Figure';

/**
 * One tappable list row: symbol (or a small picture of an exercise), title, small line below, arrow.
 * Link when `to` is given, else a button.
 */
export function Row({
  icon,
  thumb,
  title,
  sub,
  to,
  onClick,
  trailing,
}: {
  icon?: IconName;
  /** Exercise id: shows the small picture of that exercise instead of a symbol. */
  thumb?: string;
  title: string;
  sub?: string;
  to?: string;
  onClick?: () => void;
  trailing?: ComponentChildren;
}) {
  const content = (
    <>
      {thumb ? (
        <FigureThumb id={thumb} size={48} />
      ) : (
        icon && (
          <span class="item-icon">
            <Icon name={icon} />
          </span>
        )
      )}
      <span class="grow">
        <span class="item-title">{title}</span>
        {sub && <span class="item-sub">{sub}</span>}
      </span>
      {trailing ?? <Icon name="right" size={20} class="muted" />}
    </>
  );
  return to ? (
    <a class="item" href={to}>
      {content}
    </a>
  ) : (
    <button type="button" class="item" onClick={onClick}>
      {content}
    </button>
  );
}
