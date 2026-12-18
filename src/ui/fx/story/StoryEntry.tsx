/** The invitation on the progress page: a calm panel with a line of narrator voice and a round play button. */
import { derived } from '../../../data/store';
import { feiern } from '../../../i18n/feiern.v2.de';
import { num } from '../../../i18n/format';
import { story as text } from '../../../i18n/story.de';
import { unlockAudio } from '../../../services/audio';
import { haptics } from '../../../services/haptics';
import { Icon } from '../../design/icons';
import '../../design/story.css';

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
      <span class="bz-entry-words">
        <span class="voice bz-entry-kicker">{feiern.entry.kicker}</span>
        <b>{text.open}</b>
        <span>{teaser}</span>
      </span>
      <span class="bz-entry-go" aria-hidden="true">
        <Icon name="play" size={20} filled />
      </span>
    </button>
  );
}
