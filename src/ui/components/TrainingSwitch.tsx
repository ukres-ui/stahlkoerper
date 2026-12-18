import { navigate, route } from '../../app/router';
import { nav } from '../../i18n/de';
import { Segmented } from './base';

type Kind = 'training' | 'ausdauer' | 'uebungen';
const KINDS: readonly string[] = ['training', 'ausdauer', 'uebungen'];

/** Kraft, Ausdauer and Übungen are three views of one area, the Training tab. */
export function TrainingSwitch() {
  const path = route.value.path;
  return (
    <Segmented<Kind>
      label={nav.switchLabel}
      value={KINDS.includes(path) ? (path as Kind) : undefined}
      onChange={(kind) => navigate(kind)}
      options={[
        { value: 'training', label: nav.kraft },
        { value: 'ausdauer', label: nav.ausdauer },
        { value: 'uebungen', label: nav.uebungen },
      ]}
    />
  );
}
