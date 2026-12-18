import type { ComponentChildren } from 'preact';
import { Icon, type IconName } from '../design/icons';

/** One tappable list row: symbol, title, small line below, arrow. Link when `to` is given, else a button. */
export function Row({
  icon,
  title,
  sub,
  to,
  onClick,
  trailing,
}: {
  icon: IconName;
  title: string;
  sub?: string;
  to?: string;
  onClick?: () => void;
  trailing?: ComponentChildren;
}) {
  const content = (
    <>
      <span class="item-icon">
        <Icon name={icon} />
      </span>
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
