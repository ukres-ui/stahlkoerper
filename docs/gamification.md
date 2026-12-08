# XP, level, streak, quests, badges

All numbers are in `src/domain/gamification.config.ts`. XP is always recomputed from the raw entries.

## XP

| For | XP |
|---|---|
| one push-up (camera or player) | 1 |
| self counted push-ups (tap, tempo, manual) | 1, at most 150 per day |
| new record (against an earlier real set) | 50 + 2 per repetition above the old one |
| workout of at least 1 minute | 30 + 3 per minute (max. 120 minutes), +10 if the whole plan was done |
| endurance of at least 3 minutes | 20 + 2 per minute + 10 per km |
| first food entry of a day | 10 |
| weight entry of a day | 5 |
| daily quest | 15 |
| weekly challenge | 60 |
| rest day after at least 4 training days in a row | 20 |
| badge | bronze 25, silver 50, gold 100 |

Implausible values do not count: more than 200 reps in a set, a manual set far above the best (more than twice the
best plus 20), endurance over 6 hours, runs over 100 km, rides over 400 km.

## Level

`level = floor(sqrt(xp / 60)) + 1`

## Streak

- A day counts if you trained or checked in a rest or mobility day.
- Planned rest days and vacations neither count nor break the streak.
- Today never breaks it.
- 3 training days in one week earn a shield (at most 2). A shield saves one missed planned day.

## Quests

Three per day, chosen deterministically from the date. Rest days never ask for heavy push-up volume. One weekly
challenge per calendar week.

## Badges

76 badges in `src/domain/badges.ts`: 21 families with bronze, silver and gold, 10 milestones on the way to 100 and
3 for trying features. Only real entries count, never values typed during onboarding. Unlocked badges stay.
