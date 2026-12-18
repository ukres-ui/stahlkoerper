/**
 * The chapters of the Stahl-Bilanz (Version 2, "Tinte"). A chapter is only built when there is data of its own. All figures come
 * from the same selectors the other screens use, so the story never disagrees with them. Every chapter is the same
 * picture: a line of narrator voice, one huge thin number, a few quiet lines. Black or white, grey steps, no painted backgrounds.
 */
import type { ComponentChildren, JSX } from 'preact';
import { arenaCampaign, arenaCampaignRows, arenaRank, arenaStanding } from '../../../data/arena';
import { appData, derived, profile } from '../../../data/store';
import { BOSSES } from '../../../domain/arena/bosses';
import { beatenBosses } from '../../../domain/arena/campaign';
import { BADGES, badgeById, badgeProgress, type BadgeDef } from '../../../domain/badges';
import { addDays, dayRange, fromDayKey, weekStart } from '../../../domain/dates';
import { DEFAULT_WEIGHT_KG } from '../../../domain/energy';
import { ALL_PUSHUPS, MUSCLES } from '../../../domain/exercises';
import { rankIndex } from '../../../domain/level';
import { buildReport, prepareReport } from '../../../domain/report';
import {
  barDays,
  biggestFit,
  favouriteExercise,
  HEIGHTS,
  MARATHON_KM,
  MASSES,
  muscleSets,
  nextThing,
  plankStep,
  pushedKg,
  REP_HEIGHT_M,
} from '../../../domain/story';
import { badge as badgeText, common, ranks } from '../../../i18n/de';
import { exerciseName, muscleName } from '../../../i18n/exercises.de';
import { feiern } from '../../../i18n/feiern.v2.de';
import { clock, date, duration, km as kmText, longDay, month, num, shortMonth } from '../../../i18n/format';
import { story as text } from '../../../i18n/story.de';
import { navigate } from '../../../app/router';
import { RankCrest } from '../../arena/Crest';
import { MuscleMap } from '../../charts/MuscleMap';
import { trips } from '../../cardio/trip-store';
import { YearMap, yearSummary } from '../../cardio/YearMap';
import { BadgeArt } from '../../components/BadgeArt';
import { Button, CountUp, Meter } from '../../components/base';
import { Climb } from '../../components/Climb';
import { Icon, type IconName } from '../../design/icons';
import type { StoryCard } from '../../share/card';
import '../../design/arena.css';
import '../../design/cardio.css';
import '../../design/map.css';
import '../../design/story.css';
import { HEIGHT_ART, MassThing, Ring, Track } from './art';
import { Athlete } from './Athlete';
import { CardPreview } from './CardPreview';

export interface SlideDef {
  id: string;
  /** How long the chapter stays before the story moves on. */
  ms?: number;
  /** A badge or a success sound when the chapter appears. */
  sound?: 'badge' | 'success';
  render: () => ComponentChildren;
}

const times = (value: number) => num(value, value < 10 ? 1 : 0);
/** A hold to the second: "45" with "Sekunden", or "1:55" with "Minuten", so it never looks as if a mark was reached that was not. */
const heldParts = (seconds: number): [string, string] =>
  seconds < 90 ? [num(Math.round(seconds)), 'Sekunden'] : [clock(seconds), seconds >= 3600 ? 'Stunden' : 'Minuten'];
const delay = (ms: number) => ({ animationDelay: `${ms}ms` });
const css = (vars: Record<string, string | number>) => vars as unknown as JSX.CSSProperties;

function Slide({ head, children, class: extra }: { head: ComponentChildren; children: ComponentChildren; class?: string }) {
  return (
    <div class={`bz-slide${extra ? ` ${extra}` : ''}`}>
      <h2 class="voice bz-kicker">{head}</h2>
      {children}
    </div>
  );
}

/** The hero: a huge thin number, sized so that it always fits the width (`max` is the biggest size in px). */
function Mega({ value, digits = 0, unit, suffix, max }: { value: number; digits?: number; unit?: string; suffix?: string; max?: number }) {
  // A short unit (kg, m, km) sits behind the number and takes a bit of its width.
  const width = num(value, digits).length + (suffix ? Math.ceil(suffix.length * 0.4) + 0.3 : 0);
  return (
    <div class="bz-hero">
      <b class="display bz-mega" style={css({ '--n': width, ...(max ? { '--max': `${max}px` } : {}) })}>
        <CountUp value={value} digits={digits} duration={1500} />
        {suffix && <small>{suffix}</small>}
      </b>
      {unit && <span class="bz-unit">{unit}</span>}
    </div>
  );
}

/** The hero for a value that is already written out, such as a time. */
function MegaText({ value, unit }: { value: string; unit?: string }) {
  return (
    <div class="bz-hero">
      <b class="display bz-mega num" style={css({ '--n': value.length })}>
        {value}
      </b>
      {unit && <span class="bz-unit">{unit}</span>}
    </div>
  );
}

function Facts({ lines }: { lines: (string | false | undefined)[] }) {
  const shown = lines.filter(Boolean) as string[];
  if (!shown.length) return null;
  return (
    <ul class="bz-facts">
      {shown.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

/** As many cut-outs as fit into the mass, the last one only as far as it fits. */
function Pile({ id, count }: { id: string; count: number }) {
  const full = Math.max(1, Math.floor(count));
  const shown = Math.min(12, full);
  const part = full < 12 && count - full >= 0.2 ? count - full : 0;
  const total = shown + (part ? 1 : 0);
  const [cols, width] = total === 1 ? [1, 230] : total <= 4 ? [2, 132] : total <= 9 ? [3, 94] : [4, 72];
  return (
    <div class="bz-pile" aria-hidden="true">
      <div class="bz-pile-grid" style={{ maxWidth: cols! * width! + (cols! - 1) * 8 }}>
        {Array.from({ length: shown }, (_, i) => (
          <span key={i} class="bz-drop" style={delay(350 + i * 90)}>
            <MassThing id={id} width={width!} />
          </span>
        ))}
        {part > 0 && (
          <span class="bz-drop bz-part" style={delay(350 + shown * 90)}>
            <MassThing id={id} width={width!} />
            <span style={{ clipPath: `inset(0 ${(1 - part) * 100}% 0 0)` }}>
              <MassThing id={id} width={width!} />
            </span>
          </span>
        )}
      </div>
      {full > 12 && <p class="bz-foot">{text.mass.more(num(full - 12))}</p>}
    </div>
  );
}

/** The own height as a rail, next to the next thing that is still taller. */
function HeightScene({ metres }: { metres: number }) {
  const goal = nextThing(metres, HEIGHTS) ?? HEIGHTS[HEIGHTS.length - 1]!;
  const art = HEIGHT_ART[goal.id]!;
  const tall = 190;
  const ground = 224;
  const sy = tall / 100;
  const sx = Math.min(sy, 170 / art.w);
  const cx = 226;
  const top = ground - tall;
  const mine = ground - Math.max(8, tall * Math.min(1, metres / goal.size));
  return (
    <svg class="bz-height" viewBox="0 0 320 232" aria-hidden="true">
      <g transform={`translate(${cx - (art.w * sx) / 2} ${top}) scale(${sx} ${sy})`}>
        <g class="bz-goal">{art.art}</g>
      </g>
      <line class="ground" x1="0" x2="320" y1={ground} y2={ground} />
      <text class="goal-name" x={cx} y={top - 12} text-anchor="middle">
        {text.height.name(goal.id)}, {num(goal.size)} m
      </text>
      <rect class="rail" x="34" y={mine} width="6" height={ground - mine} rx="3" />
      <g class="mark" style={css({ '--rise': `${ground - mine}px` })}>
        <line x1="37" x2="300" y1={mine} y2={mine} />
        <circle cx="37" cy={mine} r="7" />
        <text x="54" y={mine - 9}>
          {text.height.you}: {num(Math.round(metres))} m
        </text>
      </g>
    </svg>
  );
}

function monthName(day: string): string {
  return month(day).split(' ')[0]!;
}

interface Row {
  label: string;
  now: number;
  before: number;
  digits?: number;
}

function MonthBars({ rows, now, before }: { rows: Row[]; now: string; before: string }) {
  return (
    <div class="bz-months">
      {rows.map((row, i) => {
        const max = Math.max(row.now, row.before, 0.001);
        const bar = (label: string, value: number, cls: string, wait: number) => (
          <p class={`bz-month-row ${cls}`}>
            <span>{label}</span>
            <i>
              <b style={{ width: `${Math.max(2, (value / max) * 100)}%`, ...delay(wait) }} />
            </i>
            <em class="num">{num(value, row.digits ?? 0)}</em>
          </p>
        );
        return (
          <div key={row.label} class="bz-month">
            <h3>{row.label}</h3>
            {bar(before, row.before, 'before', 350 + i * 220)}
            {bar(now, row.now, 'now', 500 + i * 220)}
          </div>
        );
      })}
    </div>
  );
}

export interface StoryActions {
  close: () => void;
}

function teaser({ close }: StoryActions): SlideDef[] {
  const items: [IconName, string][] = [
    ['scale', text.empty.items.mass],
    ['chart', text.empty.items.height],
    ['flame', text.empty.items.streak],
    ['medal', text.empty.items.badges],
    ['share', text.empty.items.card],
  ];
  return [
    {
      id: 'cold',
      render: () => (
        <div class="bz-slide">
          <Icon name="flame" size={112} class="bz-thin bz-cold" />
          <h2 class="bz-title">{text.empty.head}</h2>
          <p class="voice bz-line">{text.empty.text}</p>
          <p class="bz-foot">{text.hint}</p>
        </div>
      ),
    },
    {
      id: 'soon',
      render: () => (
        <Slide head={text.empty.soon}>
          <ul class="bz-soon">
            {items.map(([icon, label], i) => (
              <li key={icon} style={delay(150 + i * 110)}>
                <Icon name={icon} size={24} />
                <span>{label}</span>
              </li>
            ))}
          </ul>
          <div class="bz-actions">
            <Button
              variant="primary"
              block
              onClick={() => {
                close();
                navigate('training');
              }}
            >
              {text.empty.train}
            </Button>
            <Button block onClick={close}>
              {common.close}
            </Button>
          </div>
        </Slide>
      ),
    },
  ];
}

export function buildSlides(actions: StoryActions): SlideDef[] {
  const d = derived.value;
  const data = appData.value;
  const person = profile.value;
  const stats = d.stats;
  const standing = arenaStanding.value;
  const campaign = arenaCampaignRows.value;
  if (!stats.trainingDays.size && !standing.stats.played && !campaign.length) return teaser(actions);

  const total = stats.totalPushups;
  const record = stats.record;
  const weight = person.weightKg ?? DEFAULT_WEIGHT_KG;
  const kg = pushedKg(data.sets, weight, stats.implausibleSets);
  const metres = total * REP_HEIGHT_M;
  const longest = d.streak.longest;
  const slides: SlideDef[] = [];

  const first = [...stats.trainingDays].sort()[0];
  const days = stats.trainingDays.size;
  slides.push({
    id: 'intro',
    render: () => (
      <div class="bz-slide bz-intro">
        <h2 class="bz-title">{text.title}</h2>
        <p class="voice bz-kicker">{text.intro.head(person.name.trim())}</p>
        <Mega value={days} unit={`${text.intro.days(days)}${first ? ` ${text.intro.since(date(first))}` : ''}`} />
        <p class="bz-foot">{text.hint}</p>
      </div>
    ),
  });

  if (total > 0) {
    const pushSets = data.sets.filter((s) => ALL_PUSHUPS.has(s.exerciseId));
    const usual = favouriteExercise(pushSets)?.id ?? 'pushup_std';
    slides.push({
      id: 'reps',
      render: () => (
        <Slide head={text.reps.head}>
          <div class="bz-scene">
            <Athlete id={usual} width={330} height={210} />
          </div>
          <Mega value={total} />
          <Facts
            lines={[
              stats.variants > 1 && text.reps.variants(stats.variants),
              stats.cameraValidReps > 0 && text.reps.camera(num(stats.cameraValidReps)),
            ]}
          />
        </Slide>
      ),
    });

    const mass = biggestFit(kg, MASSES);
    slides.push({
      id: 'mass',
      ms: 7500,
      render: () => (
        <Slide head={text.mass.head}>
          {mass && <Pile id={mass.id} count={mass.times} />}
          {kg >= 1000 ? <Mega value={kg / 1000} digits={1} suffix="t" max={150} /> : <Mega value={kg} suffix="kg" max={150} />}
          {mass && <p class="bz-lead">{text.mass.compare(mass.times, times(mass.times), mass.id)}</p>}
          <p class="bz-foot">{text.mass.note(num(weight), person.weightKg === undefined)}</p>
        </Slide>
      ),
    });

    const height = biggestFit(metres, HEIGHTS);
    const goal = nextThing(metres, HEIGHTS);
    slides.push({
      id: 'height',
      ms: 7500,
      render: () => (
        <Slide head={text.height.head}>
          <HeightScene metres={metres} />
          <Mega value={Math.round(metres)} suffix="m" max={150} />
          {height && <p class="bz-lead">{text.height.compare(height.times, times(height.times), height.id)}</p>}
          {goal && <p class="voice bz-line">{text.height.goal(num(Math.ceil(goal.size - metres)), goal.id)}</p>}
          <p class="bz-foot">{text.height.note}</p>
        </Slide>
      ),
    });
  }

  if (record > 0) {
    // A record of the last seven days gets the poster treatment (and a quiet fanfare); an older one is the same picture without it.
    const fresh = !!stats.recordDay && stats.recordDay >= addDays(d.today, -7);
    slides.push({
      id: 'record',
      sound: fresh ? 'success' : 'badge',
      render: () => (
        <Slide head={text.record.head} class="bz-poster">
          {fresh && <span class="bz-tag">{feiern.recap.recordNew}</span>}
          <Mega value={record} max={200} unit={feiern.recap.recordUnit} />
          <div class="bz-bar">
            <Meter value={record} max={100} label={text.record.head} />
          </div>
          <p class="voice bz-line">{record >= 100 ? feiern.recap.recordTop : fresh ? feiern.recap.recordFresh : text.record.toGo(100 - record)}</p>
          <p class="bz-foot">
            {stats.recordCamera ? text.record.camera : text.record.self}
            {stats.recordDay && `, ${date(stats.recordDay)}`}
          </p>
        </Slide>
      ),
    });
  }

  if (stats.maxDayPushups > 0) {
    const bars = barDays(stats.pushByDay, stats.maxDayPushupsDay);
    const max = stats.maxDayPushups;
    slides.push({
      id: 'day',
      render: () => (
        <Slide head={text.day.head}>
          <div class="bz-chart" aria-hidden="true">
            {bars.map(([day, n], i) => (
              <span key={day} class={day === stats.maxDayPushupsDay ? 'best' : ''}>
                {day === stats.maxDayPushupsDay && <Icon name="trophy" size={22} />}
                <i style={css({ '--h': n / max, ...delay(250 + i * 55) })} />
                <small class="num">{fromDayKey(day).getDate()}.</small>
              </span>
            ))}
          </div>
          <p class="bz-foot">{text.day.caption}</p>
          <Mega value={max} unit={text.day.unit} max={150} />
          {stats.maxDayPushupsDay && <p class="voice bz-line">{longDay(stats.maxDayPushupsDay)}</p>}
        </Slide>
      ),
    });
  }

  if (longest > 0) {
    const start = addDays(weekStart(d.today), -28);
    const grid = dayRange(start, addDays(start, 34));
    slides.push({
      id: 'streak',
      render: () => (
        <Slide head={text.streak.head}>
          <Icon name="flame" size={96} class="bz-thin" />
          <Mega value={longest} unit={text.streak.unit(longest)} max={150} />
          <div class="bz-days" role="img" aria-label={text.streak.grid}>
            {grid.map((day, i) => (
              <i
                key={day}
                class={`${stats.activeDays.has(day) ? 'on' : day > d.today ? 'later' : ''}${day === d.today ? ' today' : ''}`}
                style={delay(300 + i * 18)}
              />
            ))}
          </div>
          <Facts lines={[text.streak.now(d.streak.current), d.weekStreak.longest > 1 && text.streak.weeks(d.weekStreak.longest)]} />
        </Slide>
      ),
    });
  }

  if (stats.cardioMinutes > 0) {
    const km = stats.cardioKm;
    const minutes = Math.round(stats.cardioMinutes);
    slides.push({
      id: 'cardio',
      ms: 7000,
      render: () => (
        <Slide head={text.cardio.head}>
          <Track>
            {km >= 1 ? (
              <>
                <b class="bz-big num">
                  <CountUp value={Math.round(km / 0.4)} duration={1500} />
                </b>
                <span>{text.cardio.laps}</span>
              </>
            ) : (
              <Icon name="run" size={44} class="bz-thin-s" />
            )}
          </Track>
          {km >= 1 ? <Mega value={km} digits={1} suffix="km" max={150} /> : <Mega value={minutes} suffix="min" max={150} />}
          {km >= 1 && (
            <p class="bz-lead">
              {km >= MARATHON_KM ? text.cardio.marathon(num(km / MARATHON_KM, 1)) : text.cardio.toMarathon(num(MARATHON_KM - km, 1))}
            </p>
          )}
          {(stats.longestRunKm > 0 || !!stats.fastestKmSec) && (
            <div class="bz-pair">
              {stats.longestRunKm > 0 && (
                <p>
                  <b class="num">{kmText(stats.longestRunKm * 1000)}</b>
                  <span>{text.cardio.longest}</span>
                </p>
              )}
              {!!stats.fastestKmSec && (
                <p>
                  <b class="num">{clock(stats.fastestKmSec)}</b>
                  <span>{text.cardio.fastest}</span>
                </p>
              )}
            </div>
          )}
          <p class="bz-foot">{text.cardio.minutes(num(minutes))}</p>
        </Slide>
      ),
    });
  }

  // The year map: only when this year moved a trip forward and the map has a line to draw (the same check the map makes itself).
  const year = Number(d.today.slice(0, 4));
  const travelled = yearSummary(trips.value, data.cardio, year).drawn.length > 0;
  if (travelled) {
    slides.push({
      id: 'year',
      ms: 7000,
      render: () => (
        <Slide head={feiern.recap.year.head(year)} class="bz-year">
          <div class="bz-yearmap">
            <YearMap year={year} compact />
          </div>
        </Slide>
      ),
    });
  }

  if (stats.longestPlankSec > 0) {
    const seconds = stats.longestPlankSec;
    const [held, heldUnit] = heldParts(seconds);
    slides.push({
      id: 'plank',
      render: () => (
        <Slide head={text.plank.head}>
          <Ring ratio={1} size={250}>
            <Athlete id="plank" width={190} height={110} />
          </Ring>
          <MegaText value={held} unit={heldUnit} />
          <p class="voice bz-line">{text.plank.line(plankStep(seconds))}</p>
          {stats.longestPlankDay && <p class="bz-foot">{date(stats.longestPlankDay)}</p>}
        </Slide>
      ),
    });
  }

  const favourite = favouriteExercise(data.sets);
  if (favourite && favourite.sets >= 3) {
    slides.push({
      id: 'favourite',
      render: () => (
        <Slide head={text.favourite.head}>
          <div class="bz-scene bz-stage">
            <Athlete id={favourite.id} width={320} height={240} />
          </div>
          <b class="bz-name">{exerciseName(favourite.id)}</b>
          <p class="bz-lead">{text.favourite.sets(favourite.sets)}</p>
        </Slide>
      ),
    });
  }

  const worked = muscleSets(data.sets);
  const muscles = MUSCLES.filter((m) => m !== 'cardio' && worked[m]).sort((a, b) => worked[b]! - worked[a]!);
  if (muscles.length) {
    slides.push({
      id: 'muscles',
      render: () => (
        <Slide head={text.muscles.head} class="bz-muscles">
          <MuscleMap sets={worked} />
          <p class="bz-lead">{text.muscles.top(muscleName[muscles[0]!], worked[muscles[0]!]!)}</p>
          <p class="bz-foot">{text.muscles.count(muscles.length, MUSCLES.length - 1)}</p>
        </Slide>
      ),
    });
  }

  // The same figures as the monthly report: an unfinished month is compared up to the same day.
  const report = buildReport(data, { kind: 'month', start: d.today }, d.today, prepareReport(data, d.today, d));
  const compare = report.compare;
  const rows: Row[] = (
    [
      { label: text.month.pushups, now: compare.pushups.value ?? 0, before: compare.pushups.previous ?? 0 },
      { label: text.month.days, now: compare.activeDays.value ?? 0, before: compare.activeDays.previous ?? 0 },
      { label: text.month.km, now: compare.km.value ?? 0, before: compare.km.previous ?? 0, digits: 1 },
    ] satisfies Row[]
  ).filter((row) => row.now > 0 || row.before > 0);
  if (report.previous.hasData && rows.some((r) => r.before > 0)) {
    const now = compare.pushups.value ?? 0;
    const before = compare.pushups.previous ?? 0;
    const verdict =
      before > 0 && now > before
        ? now >= before * 1.05
          ? text.month.more(num(Math.round(((now - before) / before) * 100)))
          : text.month.ahead
        : now < before
          ? text.month.behind(num(before - now))
          : now === before && now > 0
            ? text.month.even
            : now > 0
              ? text.month.ahead
              : text.month.steady;
    slides.push({
      id: 'month',
      ms: 7500,
      render: () => (
        <Slide head={text.month.head(monthName(report.start), monthName(report.previous.start))}>
          <MonthBars rows={rows} now={shortMonth(report.start)} before={shortMonth(report.previous.start)} />
          <p class="voice bz-line">{verdict}</p>
          {report.previous.partial && <p class="bz-foot">{text.month.partial}</p>}
        </Slide>
      ),
    });
  }

  const level = d.level;
  const rankName = ranks[rankIndex(level.level)]!;
  slides.push({
    id: 'level',
    sound: 'badge',
    render: () => (
      <Slide head={text.level.head}>
        <Mega value={level.level} max={200} />
        <b class="bz-name">{rankName}</b>
        <p class="bz-lead num">
          {num(level.xp)} {feiern.recap.unit.xp}
        </p>
        <div class="bz-bar">
          <Meter value={level.intoLevel} max={level.neededForLevel} label={`Level ${level.level}`} />
        </div>
        <p class="bz-foot">{text.level.toNext(num(level.toNext), level.level + 1)}</p>
      </Slide>
    ),
  });

  const won = [...d.fulfilled]
    .map(badgeById)
    .filter((b): b is BadgeDef => !!b)
    .sort((a, b) => (d.badgeTimes.get(b.id) ?? 0) - (d.badgeTimes.get(a.id) ?? 0));
  if (won.length) {
    slides.push({
      id: 'badges',
      sound: 'badge',
      ms: 7000,
      render: () => (
        <Slide head={text.badges.head}>
          <div class="bz-medals">
            {won.slice(0, 9).map((b, i) => (
              <span key={b.id} style={delay(200 + i * 90)}>
                <BadgeArt badge={b} size={78} />
                <small>{badgeText.name(b)}</small>
              </span>
            ))}
          </div>
          <Mega value={won.length} unit={text.badges.of(BADGES.length)} max={130} />
        </Slide>
      ),
    });
  }

  if (d.funken.earned > 0) {
    const { earned, balance } = d.funken;
    slides.push({
      id: 'funken',
      render: () => (
        <Slide head={text.funken.head}>
          <div class="bz-coins" aria-hidden="true">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} class="bz-fall" style={{ left: `${(i * 37 + 6) % 88}%`, ...delay((i * 173) % 900) }}>
                <Icon name="spark" size={14 + ((i * 5) % 10)} />
              </span>
            ))}
            <Icon name="spark" size={104} class="bz-thin bz-coin" />
          </div>
          <Mega value={earned} max={150} />
          <p class="bz-lead">{text.funken.balance(num(balance))}</p>
        </Slide>
      ),
    });
  }

  const duels = standing.stats;
  const rank = arenaRank.value;
  if (duels.played > 0) {
    slides.push({
      id: 'arena',
      sound: 'badge',
      ms: 7000,
      render: () => (
        <Slide head={text.arena.head}>
          <div class="bz-crest">
            <RankCrest tier={rank.step.tier.key} division={rank.step.division} size={150} />
          </div>
          <b class="bz-name">{rank.label}</b>
          <Mega value={Math.round(standing.elo)} suffix={text.arena.elo} max={130} />
          <p class="bz-lead">{text.arena.wins(num(duels.wins), num(duels.played))}</p>
          {duels.bestStreak > 1 && <p class="bz-foot">{text.arena.streak(duels.bestStreak)}</p>}
        </Slide>
      ),
    });
  }

  if (campaign.length) {
    const beaten = new Set(beatenBosses(campaign));
    const stages = arenaCampaign.value;
    const cleared = stages.filter((s) => s.status === 'cleared').length;
    slides.push({
      id: 'bosses',
      ms: 7000,
      render: () => (
        <Slide head={text.bosses.head(beaten.size, BOSSES.length)}>
          <div class="bz-bosses">
            {BOSSES.map((boss, i) => (
              <span key={boss.id} class={beaten.has(boss.id) ? 'beaten' : 'open'} style={delay(150 + i * 100)}>
                <img src={`${import.meta.env.BASE_URL}${boss.image}`} alt="" />
                <small>{beaten.has(boss.id) ? boss.name : '?'}</small>
              </span>
            ))}
          </div>
          <p class="bz-lead">{text.bosses.stages(cleared, stages.length)}</p>
        </Slide>
      ),
    });
  }

  const milestone = d.nextMilestone;
  if (milestone && record > 0) {
    const close = BADGES.filter((b) => !d.fulfilled.has(b.id))
      .map((b) => ({ b, part: badgeProgress(b, d.metrics) }))
      .sort((a, b) => b.part - a.part)[0];
    slides.push({
      id: 'goal',
      ms: 7000,
      render: () => (
        <Slide head={text.goal.head}>
          <div class="bz-climb">
            <Climb record={record} />
          </div>
          <Mega value={milestone} unit={text.goal.unit} max={150} />
          <p class="voice bz-line">{text.goal.toGo(milestone - record)}</p>
          {close && close.part > 0 && (
            <div class="bz-almost">
              <BadgeArt badge={close.b} locked size={52} />
              <p>
                <span>{text.goal.badge}</span>
                <b>{badgeText.name(close.b)}</b>
                <span class="num">{text.goal.of(num(Math.floor(d.metrics[close.b.metric])), num(close.b.threshold))}</span>
              </p>
            </div>
          )}
        </Slide>
      ),
    });
  }

  const cells: [string, string][] = [];
  if (total > 0) cells.push([num(total), text.card.reps]);
  if (record > 0) cells.push([num(record), text.card.record]);
  if (longest > 0) cells.push([num(longest), text.card.streak]);
  if (kg >= 1000) cells.push([`${num(kg / 1000, 1)} t`, text.card.mass]);
  else if (kg > 0) cells.push([`${num(kg)} kg`, text.card.mass]);
  if (won.length) cells.push([num(won.length), text.card.badges]);
  if (stats.cardioKm >= 1) cells.push([num(stats.cardioKm, 1), text.card.km]);
  if (cells.length < 6 && stats.longestPlankSec > 0) cells.push([duration(stats.longestPlankSec), text.card.plank]);
  if (cells.length < 6) cells.push([num(days), text.card.days]);
  const card: StoryCard = {
    title: text.card.title,
    name: text.card.who(person.name.trim()),
    level: level.level,
    rank: text.card.level(level.level, rankName),
    cells,
    ...(standing.games > 0 ? { line: text.card.arena(rank.label, num(Math.round(standing.elo))) } : {}),
  };
  slides.push({
    id: 'end',
    sound: 'success',
    render: () => (
      <Slide head={text.end.head} class="bz-end">
        <CardPreview card={card} onDone={actions.close} />
      </Slide>
    ),
  });
  return slides;
}
