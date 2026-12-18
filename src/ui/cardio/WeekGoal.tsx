/** This week: distance goal with its line, minutes per day and the load hint. */
import { derived } from '../../data/store';
import { addDays, weekStart } from '../../domain/dates';
import { sum } from '../../domain/util';
import { cardio as cardioText } from '../../i18n/de';
import { cardioUi as text } from '../../i18n/cardio.de';
import { fixed, num, WEEKDAYS_SHORT } from '../../i18n/format';
import { haptics } from '../../services/haptics';
import { AreaHead } from '../components/Area';
import { Banner } from '../components/base';
import { GoalRoad } from './GoalRoad';
import { GOAL_MAX, GOAL_MIN, setWeekGoal, weekGoalKm, weekSums } from './goal';

export function WeekGoal() {
  const monday = weekStart(derived.value.today);
  const current = weekSums(monday);
  const previous = weekSums(addDays(monday, -7));
  const high = previous.minutes >= 40 && current.minutes > previous.minutes * 1.1;
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    return sum(current.list.filter((c) => c.day === day).map((c) => c.movingSeconds)) / 60;
  });
  const max = Math.max(30, ...days);
  const goal = weekGoalKm.value;
  const change = (step: number) => {
    haptics.tap();
    setWeekGoal(goal + step);
  };

  return (
    <section class="section area-sec tone-ausdauer">
      <div class="section-head">
        <AreaHead tone="ausdauer">{text.weekGoal}</AreaHead>
        <div class="goal-set">
          <button type="button" aria-label={text.goalLess} disabled={goal <= GOAL_MIN} onClick={() => change(-1)}>
            −
          </button>
          <span class="num" aria-live="polite">
            {num(goal)} km
          </span>
          <button type="button" aria-label={text.goalMore} disabled={goal >= GOAL_MAX} onClick={() => change(1)}>
            +
          </button>
        </div>
      </div>
      <div class="panel goal-card">
        <p class="goal-figure">
          <b class="num">{fixed(current.km, 1)}</b>
          <span>{text.goalOf(goal)}</span>
        </p>
        <GoalRoad km={current.km} goal={goal} />
        <p class="week-note small muted">{current.km >= goal ? text.goalDone : text.goalLeft(goal - current.km)}</p>
        <div class="goal-days">
          <div class="day-bars" aria-hidden="true">
            {days.map((m, i) => (
              <span key={i}>
                <i style={{ height: `${Math.max(8, (m / max) * 100)}%`, animationDelay: `${i * 40}ms` }} class={m ? 'on' : ''} />
                {WEEKDAYS_SHORT[i]}
              </span>
            ))}
          </div>
          <p class="small muted">{text.weekMinutes(Math.round(current.minutes))}</p>
        </div>
      </div>
      {previous.minutes > 0 && <Banner tone={high ? 'warn' : 'good'}>{high ? cardioText.loadHigh : cardioText.loadOk}</Banner>}
    </section>
  );
}
