import { Icon, type IconName } from '../ui/design/icons';
import { nav } from '../i18n/de';
import { haptics } from '../services/haptics';
import { TABS, href, route, type Tab } from './router';

const ICONS: Record<Tab, IconName> = {
  heute: 'sun',
  training: 'dumbbell',
  arena: 'arena',
  du: 'person',
};

/** Which tab a sub page belongs to. */
const PARENT: Record<string, Tab> = {
  plan: 'training',
  weg: 'training',
  uebungen: 'training',
  ausdauer: 'training',
  muskeln: 'training',
  einstellungen: 'du',
  essen: 'du',
  fortschritt: 'du',
  schmiede: 'du',
  spielregeln: 'du',
  versionen: 'du',
  infos: 'du',
  datenschutz: 'du',
  design: 'du',
};

/** The colour of the area a page belongs to (see --c-* in tokens.css), for the mark under the active tab. Heute and the rest stay white. */
const AREA: Record<string, string> = {
  training: 'var(--c-kraft)',
  weg: 'var(--c-kraft)',
  plan: 'var(--c-kraft)',
  uebungen: 'var(--c-kraft)',
  zaehler: 'var(--c-kraft)',
  ausdauer: 'var(--c-ausdauer)',
  lauf: 'var(--c-ausdauer)',
  muskeln: 'var(--warm-4)',
  arena: 'var(--c-arena)',
  essen: 'var(--c-essen)',
  schmiede: 'var(--c-funken)',
  shop: 'var(--c-funken)',
};

export function TabBar() {
  const path = route.value.path;
  const active = (TABS as readonly string[]).includes(path) ? (path as Tab) : (PARENT[path] ?? 'heute');
  const index = TABS.indexOf(active);
  return (
    <nav class="tabbar" aria-label={nav.label} style={{ '--tab': AREA[path] ?? 'var(--text)' }}>
      {/* The row is as wide as the tabs (max 640 px, centred), so the marker moves exactly over the tab on every screen. */}
      <div class="tab-row">
        <span class="tab-marker" style={{ width: `${100 / TABS.length}%`, translate: `${index * 100}% 0` }} aria-hidden="true" />
        <ul>
          {TABS.map((tab) => (
            <li key={tab}>
              <a href={href(tab)} aria-current={tab === active ? 'page' : undefined} onClick={() => haptics.tap()}>
                <Icon name={ICONS[tab]} />
                <span>{nav[tab]}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
