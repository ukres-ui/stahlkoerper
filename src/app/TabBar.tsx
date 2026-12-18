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
  infos: 'du',
  datenschutz: 'du',
  design: 'du',
};

export function TabBar() {
  const path = route.value.path;
  const active = (TABS as readonly string[]).includes(path) ? (path as Tab) : (PARENT[path] ?? 'heute');
  const index = TABS.indexOf(active);
  return (
    <nav class="tabbar" aria-label={nav.label}>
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
    </nav>
  );
}
