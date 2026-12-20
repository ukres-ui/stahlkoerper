/** Version overview: what came with which version and when (Einstellungen → Versionen). */
import { fullDate } from '../../i18n/format';
import { versions, versionsText } from '../../i18n/versionen.de';
import { Page } from '../components/base';
import { Icon } from '../design/icons';
import '../design/settings.css';

export function VersionsPage() {
  // The two newest are open, and the installed one, so the page starts at what matters.
  const open = new Set(versions.slice(0, 2).map((v) => v.id));
  open.add(__APP_VERSION__);
  return (
    <Page title={<span class="pg-title">{versionsText.title}</span>} backTo="einstellungen">
      <p class="inf-intro voice">{versionsText.intro}</p>
      {versions.map((v) => {
        const current = v.id === __APP_VERSION__;
        return (
          <details key={v.id} class={current ? 'ver is-current' : 'ver'} open={open.has(v.id)}>
            <summary>
              <span class="ver-num">{v.id}</span>
              <span class="ver-meta">
                <b>{v.title}</b>
                <span class="ver-sub">
                  <small>{fullDate(v.day)}</small>
                  {current && <span class="ver-chip">{versionsText.installed}</span>}
                </span>
              </span>
              <Icon name="down" size={20} />
            </summary>
            <ul class="inf-bullets">
              {v.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </details>
        );
      })}
    </Page>
  );
}
