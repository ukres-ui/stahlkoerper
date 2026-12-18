/** Living style guide: every building block of the design in one place (chapter 3). */
import { useState } from 'preact/hooks';
import { BADGES } from '../../domain/badges';
import { settings } from '../../i18n/de';
import { sounds, unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Banner, Button, Chips, Meter, Page, Section, Segmented, Stat, Stepper, Switch } from '../components/base';
import { BadgeArt } from '../components/BadgeArt';
import { PlateDial } from '../components/PlateDial';
import { toast } from '../components/overlay';
import { Logo } from '../components/Logo';
import { ICON_NAMES, Icon } from '../design/icons';
import { confetti } from '../fx/confetti';
import { celebrate } from '../../app/state';

const COLORS = ['bg', 'surface', 'raised', 'line', 'line-strong', 'muted', 'text', 'steel', 'green', 'yellow', 'red', 'heat-1', 'heat-2', 'heat-3', 'heat-4'];

const SOUNDS = ['tap', 'tick', 'go', 'success', 'record', 'badge', 'warning', 'water'] as const;

export function DesignPage() {
  const [value, setValue] = useState(42);
  const [on, setOn] = useState(true);
  const [tab, setTab] = useState<'a' | 'b' | 'c'>('a');

  return (
    <Page title={settings.design} backTo="einstellungen">
      <div class="center">
        <Logo size={96} animated />
        <p class="hero-title">Stahlkörper</p>
        <p class="voice muted">Tinte auf Papier: Schwarz, Weiß und Linien.</p>
      </div>

      <Section title="Farben">
        <div class="swatches">
          {COLORS.map((c) => (
            <figure key={c}>
              <i style={{ background: `var(--${c})` }} />
              <figcaption>{c}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section title="Schrift">
        <p class="mega">100</p>
        <h1>Überschrift eins</h1>
        <h2>Überschrift zwei</h2>
        <p>Fließtext in Inter: gut lesbar, auch verschwitzt aus einem Meter Abstand.</p>
        <p class="voice" style={{ fontSize: '1.25rem' }}>Noch eine Spur tiefer. (Erzählstimme in Serifenschrift)</p>
        <p class="display" style={{ fontSize: '5rem' }}>1 2 3</p>
        <div style={{ height: 40, borderRadius: 12, border: '1px solid var(--line)', background: 'var(--stripe)' }} aria-label="Streifen für Schwachpunkte" />
        <p class="small muted">Klein und zurückhaltend.</p>
      </Section>

      <Section title="Knöpfe">
        <Button variant="primary" big block icon="play" onClick={() => toast('Los')}>
          Hauptaktion
        </Button>
        <div class="grid-2">
          <Button icon="plus">Normal</Button>
          <Button variant="ghost">Umriss</Button>
          <Button variant="quiet">Leise</Button>
          <Button variant="good" icon="check">
            Gut
          </Button>
          <Button variant="danger" icon="trash">
            Löschen
          </Button>
          <Button disabled>Aus</Button>
        </div>
      </Section>

      <Section title="Bedienelemente">
        <Segmented
          label="Auswahl"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'a', label: 'Eins' },
            { value: 'b', label: 'Zwei' },
            { value: 'c', label: 'Drei' },
          ]}
        />
        <Chips label="Chips" options={[{ value: 'x', label: 'Chip' }, { value: 'y', label: 'Noch einer' }]} selected={['x']} onToggle={() => {}} />
        <Switch label="Schalter" hint="Mit Erklärung" checked={on} onChange={setOn} />
        <Stepper value={value} onChange={setValue} min={0} max={100} step={5} label="Wert" />
        <Meter value={value} max={100} tone="accent" shine label="Fortschritt" />
        <Banner tone="good">Alles gut.</Banner>
        <Banner tone="warn">Achtung, bitte prüfen.</Banner>
      </Section>

      <Section title="Hantelscheibe">
        <div class="center">
          <PlateDial value={value} label={`${value} von 100`} pulseKey={value}>
            <b class="plate-number">{value}</b>
          </PlateDial>
        </div>
        <div class="grid-3">
          <Stat value={value} label="Wert" />
          <Stat value="12:30" label="Zeit" />
          <Stat value="5,2" label="km" />
        </div>
      </Section>

      <Section title="Abzeichen">
        <div class="badge-grid">
          {[BADGES[0]!, BADGES[1]!, BADGES[2]!].map((b) => (
            <div key={b.id} class="badge-cell">
              <BadgeArt badge={b} />
            </div>
          ))}
          <div class="badge-cell">
            <BadgeArt badge={BADGES[0]!} locked />
          </div>
        </div>
      </Section>

      <Section title="Zeichen">
        <div class="icon-grid">
          {ICON_NAMES.map((name) => (
            <span key={name} title={name}>
              <Icon name={name} />
            </span>
          ))}
        </div>
      </Section>

      <Section title="Töne und Effekte">
        <div class="row-s wrap">
          {SOUNDS.map((name) => (
            <button
              key={name}
              type="button"
              class="chip"
              onClick={() => {
                unlockAudio();
                sounds[name]();
                haptics.tap();
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div class="grid-2">
          <Button onClick={() => confetti({ count: 150 })}>Konfetti</Button>
          <Button onClick={() => celebrate({ type: 'record', value: 100, previous: 87, camera: true })}>Rekord-Feier</Button>
        </div>
      </Section>
    </Page>
  );
}
