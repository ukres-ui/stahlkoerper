/** Compact card for the home page: the next alarm, or an invitation to set one. */
import { useEffect } from 'preact/hooks';
import { href } from '../../app/router';
import { nextAlarm } from '../../domain/alarm';
import { alarmText as text, dayWord } from '../../i18n/alarm.de';
import { time } from '../../i18n/format';
import { Art, Icon } from '../design/icons';
import '../design/alarm.css';
import { useNow } from './device';
import { alarms, alarmsLoaded, loadAlarms } from './store';

export function AlarmCard() {
  const now = useNow(30_000);
  useEffect(() => void loadAlarms().catch(() => {}), []);
  if (!alarmsLoaded.value) return null;
  const next = nextAlarm(alarms.value, now);
  return (
    <a class="al-card" href={href('wecker')}>
      <Art name="alarm" size={52} />
      <span class="grow">
        <b>{next ? text.cardNext(time(next.at)) : text.cardInviteTitle}</b>
        <span>{next ? text.cardSub(dayWord(next.at, now), text.task(next.alarm.reps, next.alarm.challenge)) : text.cardInvite}</span>
      </span>
      <Icon name="right" />
    </a>
  );
}
