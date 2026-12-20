/** Rules of the game, information, licences and privacy (Version 2: calm cards, each with one symbol). */
import type { ComponentChildren } from 'preact';
import { BADGES } from '../../domain/badges';
import { levelStartXp, rankStartLevel } from '../../domain/level';
import { info, privacy, ranks, rules, settings } from '../../i18n/de';
import { appV2 } from '../../i18n/app.v2.de';
import { num } from '../../i18n/format';
import { map as mapText } from '../../i18n/map.de';
import { questRules } from '../../i18n/quests.v3.de';
import { shop } from '../../i18n/shop.de';
import { Page } from '../components/base';
import { Icon, type IconName } from '../design/icons';
import '../design/settings.css';

const REPOSITORY = 'https://github.com/ukres-ui/stahlkoerper';

function Bullets({ items }: { items: readonly string[] }) {
  return (
    <ul class="inf-bullets">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

/** One card: a symbol and a title, then what there is to say. */
function Block({ icon, title, children }: { icon: IconName; title: string; children: ComponentChildren }) {
  return (
    <section class="inf-block">
      <header class="inf-head">
        <Icon name={icon} size={24} />
        <h2>{title}</h2>
      </header>
      {children}
    </section>
  );
}

const pageTitle = (title: string) => <span class="pg-title">{title}</span>;

export function RulesPage() {
  return (
    <Page title={pageTitle(rules.title)} backTo="einstellungen">
      <p class="inf-intro voice">{rules.intro}</p>
      <Block icon="help" title={rules.rolesTitle}>
        <Bullets items={rules.roles} />
      </Block>
      <Block icon="bolt" title={rules.xp}>
        <dl class="inf-table">
          {rules.rows.map(([what, how]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>{how}</dd>
            </div>
          ))}
        </dl>
        <p class="inf-note">{rules.typo}</p>
      </Block>
      <Block icon="star" title={rules.level}>
        <p>{rules.levelText}</p>
        <ol class="inf-levels">
          {ranks.map((rank, i) => (
            <li key={rank}>
              <span>{rank}</span>
              <span class="num">{rules.levelRow(rankStartLevel(i), num(levelStartXp(rankStartLevel(i))))}</span>
            </li>
          ))}
        </ol>
        <p class="inf-note">{rules.badges(BADGES.length)}</p>
      </Block>
      <Block icon="flame" title={rules.streak}>
        <Bullets items={rules.streakText} />
      </Block>
      <Block icon="target" title={questRules.title}>
        <Bullets items={questRules.lines} />
      </Block>
      <Block icon="spark" title={shop.rules.title}>
        <p>{shop.rules.text}</p>
      </Block>
      <Block icon="calendar" title={rules.plan}>
        <Bullets items={rules.planText} />
      </Block>
      <Block icon="camera" title={rules.counter}>
        <Bullets items={rules.counterText} />
      </Block>
    </Page>
  );
}

export function InfoPage() {
  return (
    <Page title={pageTitle(info.title)} backTo="einstellungen">
      <Block icon="info" title={appV2.info.aboutTitle}>
        <p>{info.about}</p>
        <a class="btn ghost inf-link" href={REPOSITORY} target="_blank" rel="noopener noreferrer">
          <Icon name="book" size={22} />
          <span>{info.source}</span>
        </a>
      </Block>
      <Block icon="heart" title={info.medicalTitle}>
        <p>{info.medical}</p>
        <p class="muted">{info.eating}</p>
      </Block>
      <Block icon="camera" title={info.cameraTitle}>
        <ul class="inf-cues">
          {info.cameraCan.map((t) => (
            <li key={t}>
              <Icon name="check" size={20} />
              {t}
            </li>
          ))}
          {info.cameraCannot.map((t) => (
            <li key={t} class="no">
              <Icon name="close" size={20} />
              {t}
            </li>
          ))}
        </ul>
      </Block>
      <Block icon="book" title={info.dataTitle}>
        <p>{info.foods}</p>
        <p>{info.off}</p>
        <p>
          {info.map}{' '}
          <a href={mapText.creditUrl} target="_blank" rel="noopener noreferrer">
            {mapText.creditLink}
          </a>
        </p>
        <p>{info.poses}</p>
        <p>{info.art}</p>
      </Block>
      <Block icon="sparkles" title={info.libsTitle}>
        <Bullets items={info.libs} />
        <a class="btn ghost inf-link" href={`${import.meta.env.BASE_URL}third-party-licenses.txt`} target="_blank" rel="noopener">
          <span>{info.licenseTexts}</span>
        </a>
      </Block>
    </Page>
  );
}

/** A symbol for each point of the privacy text, found by its title (a new point just gets the info symbol). */
function privacyIcon(what: string): IconName {
  const w = what.toLowerCase();
  if (w.startsWith('speicher')) return 'lock';
  if (w.startsWith('konto')) return 'person';
  if (w.startsWith('arena')) return 'arena';
  if (w.startsWith('kamera')) return 'camera';
  if (w.startsWith('standort')) return 'map';
  if (w.startsWith('produkt')) return 'barcode';
  if (w.startsWith('karten')) return 'map';
  if (w.startsWith('meine reise')) return 'route';
  if (w.startsWith('hosting')) return 'upload';
  if (w.startsWith('tracking')) return 'shield';
  if (w.startsWith('löschen')) return 'trash';
  return 'info';
}

export function PrivacyPage() {
  return (
    <Page title={pageTitle(privacy.title)} backTo="einstellungen">
      <div class="inf-lead">
        <Icon name="shield" size={28} />
        <p>{privacy.short}</p>
      </div>
      <div class="inf-block inf-box enter">
        {privacy.points.map(([what, how]) => (
          <details key={what} class="inf-fold">
            <summary>
              <Icon name={privacyIcon(what)} size={24} />
              <span>{what}</span>
              <Icon name="down" size={20} />
            </summary>
            <p>{how}</p>
          </details>
        ))}
      </div>
      <a class="st-more" href="#/einstellungen">
        {settings.title}
      </a>
    </Page>
  );
}
