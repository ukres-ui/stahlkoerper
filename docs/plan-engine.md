# Push-up plan engine

Source: `src/domain/plan.ts`. `nextSession(history, profile, today)` is a pure function.

## Phases (by current maximum)

| Phase | Maximum | Main variant |
|---|---|---|
| 0 | below 8 | incline (maximum 0 or 1) or knee push-ups |
| 1 | 8 to 24 | standard |
| 2 | 25 to 49 | standard, hard day with feet raised (chair) or diamond |
| 3 | 50 to 79 | standard, volume day with a cluster block of 3 x 10 and 10 s rest |
| 4 | 80 and more | towards 100, with taper before the next test |

The phase can be set by hand in the settings.

The **current maximum** is the latest test (not older than 60 days), raised by better sets since then. Without a test
the profile record or the start value from onboarding is used.

## Session types

`volume`, `intensity` and `ladder` rotate in this order, across weeks. A `test` is due every 14 days, after more than
21 days without training, or when nothing is known yet.

## Progression

| Situation of the last session of the same type | Next session |
|---|---|
| all sets done, effort at most 8 of 10 | about 10 % more repetitions, every second time as an extra set |
| all sets done, effort above 8 | repeat |
| a set below 80 % of its target | repeat with 15 s more rest |
| missed twice in a row | 90 % of the last successful session |
| more than 7 days pause | 80 % |
| clearly better test | take over the new load, at most +15 % |

## Safety limits

- Weekly volume is capped at 115 % of the best of the last two comparable weeks.
- Every 4th training week is a deload with 60 % and no open last set.
- Training again within two days is flagged as "too soon".
- Reported joint pain blocks push training. Mild wrist pain suggests fists or grips.

## Constants

All numbers are in the `PLAN` object at the top of `plan.ts`.

## Energy values of exercises

`src/domain/exercises.ts` holds one MET value per exercise. They are rough estimates in the usual range of the
Compendium of Physical Activities and have **not** been checked entry by entry. Calories shown in the app are
estimates: `kcal = MET x body weight x hours`. For running and walking with a known distance:
`1.0` and `0.5 kcal x kg x km`.
