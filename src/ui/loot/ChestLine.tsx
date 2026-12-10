/** One small line on the home page, only while a chest waits. */
import { href } from '../../app/router';
import { loot as text } from '../../i18n/loot.de';
import { Icon } from '../design/icons';
import { closedChests } from './actions';
import { ChestArt } from './ChestArt';
import '../design/loot.css';

export function ChestLine() {
  const chests = closedChests();
  const first = chests[0];
  if (!first) return null;
  return (
    <a class="loot-line" href={href('schmiede')}>
      <ChestArt kind={first.kind} size={40} />
      <span>{text.homeLine(chests.length)}</span>
      <Icon name="right" size={20} />
    </a>
  );
}
