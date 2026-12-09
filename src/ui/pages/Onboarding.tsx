/** First start: a few short steps, everything can be skipped (chapter 8.1). */
import { useState } from 'preact/hooks';
import { saveBody, savePlan, saveProfile } from '../../data/repo';
import { profile } from '../../data/store';
import { phaseFor } from '../../domain/plan';
import { toDayKey } from '../../domain/dates';
import { EQUIPMENT, type Equipment, type Sex, type Weekday } from '../../domain/types';
import { account as accountText, common, equipment as equipmentText, onboarding as text, phaseName } from '../../i18n/de';
import { WEEKDAYS_LONG, WEEKDAYS_SHORT } from '../../i18n/format';
import { navigate, href } from '../../app/router';
import { unlockAudio, sounds } from '../../services/audio';
import { Button, Field, NumberInput, Segmented, Stepper, TextInput } from '../components/base';
import { AccountSheet } from '../components/AccountSheet';
import { Logo } from '../components/Logo';
import { Icon } from '../design/icons';
import { Embers } from '../fx/Embers';

const STEPS = ['welcome', 'max', 'body', 'days', 'equipment', 'summary'] as const;

export function OnboardingPage() {
  const initial = profile.value;
  const [step, setStep] = useState(0);
  const [login, setLogin] = useState(false);
  const [name, setName] = useState(initial.name);
  const [max, setMax] = useState(10);
  const [unknown, setUnknown] = useState(false);
  const [weight, setWeight] = useState<number | undefined>(initial.weightKg);
  const [height, setHeight] = useState<number | undefined>(initial.heightCm);
  const [birthYear, setBirthYear] = useState<number | undefined>(initial.birthYear);
  const [sex, setSex] = useState<Sex | undefined>(initial.sex);
  const [days, setDays] = useState<Weekday[]>(initial.trainingDays);
  const [gear, setGear] = useState<Equipment[]>(initial.equipment);
  const current = STEPS[step]!;
  const daysError = days.length < 2 ? text.daysTooFew : days.length > 6 ? text.daysTooMany : '';

  const next = () => {
    sounds.tap();
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  async function finish(skipAll = false) {
    unlockAudio();
    const today = toDayKey(new Date());
    const test = !skipAll && unknown;
    await savePlan({ programStart: today, trainingDaysHistory: [] });
    await saveProfile({
      name: name.trim(),
      startMaxPushups: skipAll || unknown ? 0 : max,
      heightCm: skipAll ? undefined : height,
      birthYear: skipAll ? undefined : birthYear,
      sex,
      trainingDays: daysError || skipAll ? [0, 2, 4] : [...days].sort((a, b) => a - b),
      equipment: skipAll ? [] : gear,
      onboardedAt: Date.now(),
    });
    if (!skipAll && weight) await saveBody(today, { weightKg: weight });
    sounds.success();
    if (test) navigate('player', { w: 'test' });
    else navigate('heute', undefined, { replace: true });
  }

  return (
    <main class="onboarding">
      {current === 'welcome' && <Embers count={34} />}
      <header class="onboarding-head">
        {step > 0 ? (
          <button type="button" class="icon-btn" aria-label={common.back} onClick={() => setStep(step - 1)}>
            <Icon name="left" />
          </button>
        ) : (
          <span />
        )}
        <ol class="dots" aria-label={`${step + 1} / ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <li key={s} class={i === step ? 'on' : i < step ? 'past' : ''} />
          ))}
        </ol>
        <span />
      </header>

      <div class="onboarding-body enter" key={current}>
        {current === 'welcome' && (
          <>
            <div class="center">
              <Logo size={108} animated />
            </div>
            <h1 class="onboarding-title">{text.title}</h1>
            <p class="center lead">{text.goal}</p>
            <p class="center muted">{text.welcome}</p>
            <ul class="promises">
              {text.promise.map((p) => (
                <li key={p}>
                  <Icon name="check" size={20} class="good" />
                  {p}
                </li>
              ))}
            </ul>
            <Field label={text.nameLabel} hint={common.optional}>
              <TextInput value={name} onCommit={setName} maxLength={30} label={text.nameLabel} />
            </Field>
          </>
        )}

        {current === 'max' && (
          <>
            <h2>{text.maxTitle}</h2>
            <p class="muted">{text.maxHint}</p>
            <div class={unknown ? 'dimmed' : ''}>
              <Stepper
                value={max}
                onChange={(v) => {
                  setMax(v);
                  setUnknown(false);
                }}
                min={0}
                max={200}
                label={common.reps}
              />
            </div>
            <button type="button" class="chip wide" aria-pressed={unknown} onClick={() => setUnknown(!unknown)}>
              {unknown && <Icon name="check" size={16} />}
              {text.unknown}
            </button>
          </>
        )}

        {current === 'body' && (
          <>
            <h2>{text.bodyTitle}</h2>
            <p class="muted">{text.bodyHint}</p>
            <div class="grid-2">
              <Field label={text.weight}>
                <NumberInput value={weight} onChange={setWeight} unit="kg" min={30} max={300} label={text.weight} />
              </Field>
              <Field label={text.height}>
                <NumberInput value={height} onChange={setHeight} unit="cm" min={100} max={250} integer label={text.height} />
              </Field>
            </div>
            <Field label={text.birthYear}>
              <NumberInput value={birthYear} onChange={setBirthYear} min={1900} max={new Date().getFullYear() - 5} integer label={text.birthYear} />
            </Field>
            <Segmented
              label={text.sex}
              value={sex}
              onChange={setSex}
              options={[
                { value: 'm', label: text.sexM },
                { value: 'w', label: text.sexW },
                { value: 'x', label: text.sexX },
              ]}
            />
          </>
        )}

        {current === 'days' && (
          <>
            <h2>{text.daysTitle}</h2>
            <p class="muted">{text.daysHint}</p>
            <div class="weekdays" role="group" aria-label={text.daysTitle}>
              {WEEKDAYS_SHORT.map((d, i) => {
                const on = days.includes(i as Weekday);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={WEEKDAYS_LONG[i]}
                    onClick={() => {
                      sounds.tap();
                      setDays(on ? days.filter((x) => x !== i) : [...days, i as Weekday]);
                    }}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
            <p class="warn small" role="alert">
              {daysError}
            </p>
          </>
        )}

        {current === 'equipment' && (
          <>
            <h2>{text.equipTitle}</h2>
            <p class="muted">{text.equipHint}</p>
            <div class="gear-grid" role="group" aria-label={text.equipTitle}>
              {EQUIPMENT.map((id) => {
                const on = gear.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    class="gear"
                    aria-pressed={on}
                    onClick={() => {
                      sounds.tap();
                      setGear(on ? gear.filter((g) => g !== id) : [...gear, id]);
                    }}
                  >
                    <Icon name={on ? 'check' : 'plus'} size={18} />
                    <span>{equipmentText[id]}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {current === 'summary' && (
          <>
            <div class="center">
              <Icon name="trophy" size={72} class="accent impact" />
            </div>
            <h2 class="center">{text.summaryTitle}</h2>
            <p class="center lead">{unknown ? text.summaryTest : text.summaryPhase(phaseName[phaseFor(max)]!)}</p>
          </>
        )}
      </div>

      <footer class="onboarding-actions">
        {current === 'summary' ? (
          <Button variant="primary" big block onClick={() => void finish()}>
            {unknown ? text.startTest : text.startPlan}
          </Button>
        ) : (
          <Button variant="primary" big block onClick={next} disabled={current === 'days' && !!daysError}>
            {current === 'welcome' ? text.go : common.next}
          </Button>
        )}
        {current === 'welcome' && (
          <>
            <Button variant="quiet" block onClick={() => void finish(true)}>
              {text.skipAll}
            </Button>
            <p class="center small muted">
              {accountText.haveAccount}{' '}
              <button type="button" class="link-btn" onClick={() => setLogin(true)}>
                {accountText.login}
              </button>
            </p>
            <p class="center small muted">
              {text.imported} <a href={href('einstellungen', { import: 1 })}>{text.importLink}</a>
            </p>
          </>
        )}
        {(current === 'max' || current === 'body' || current === 'equipment') && (
          <Button
            variant="quiet"
            block
            onClick={() => {
              if (current === 'max') setUnknown(true);
              next();
            }}
          >
            {common.skip}
          </Button>
        )}
      </footer>
      {login && <AccountSheet initialMode="login" onClose={() => setLogin(false)} />}
    </main>
  );
}
