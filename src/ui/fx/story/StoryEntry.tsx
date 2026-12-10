/** The invitation on the progress page: a small stage with the bars of a story. */
import { derived } from '../../../data/store';
import { num } from '../../../i18n/format';
import { story as text } from '../../../i18n/story.de';
import { unlockAudio } from '../../../services/audio';
import { haptics } from '../../../services/haptics';
import { Icon } from '../../design/icons';
import '../../design/story.css';
import { Flame } from './art';
import { Backdrop } from './Backdrop';

export function StoryEntry({ onOpen }: { onOpen: () => void }) {
  const { stats } = derived.value;
  const teaser = !stats.trainingDays.size ? text.entryEmpty : stats.totalPushups > 0 ? text.entryReps(num(stats.totalPushups)) : text.entryData;
  return (
    <button
      type="button"
      class="bz-entry"
      onClick={() => {
        unlockAudio();
        haptics.tap();
        onOpen();
      }}
    >
      <Backdrop name="story-fire" />
      <span class="bz-entry-bars" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <i key={i} style={{ animationDelay: `${i * 450}ms` }} />
        ))}
      </span>
      <span class="bz-entry-flame">
        <Flame size={64} />
      </span>
      <span class="bz-entry-words">
        <b>{text.open}</b>
        <span>{teaser}</span>
      </span>
      <span class="bz-entry-go" aria-hidden="true">
        <Icon name="play" size={22} filled />
      </span>
    </button>
  );
}
