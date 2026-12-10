/** Rules of the game, information, licences and privacy. */
import { BADGES } from '../../domain/badges';
import { levelStartXp, rankStartLevel } from '../../domain/level';
import { info, privacy, ranks, rules, settings } from '../../i18n/de';
import { num } from '../../i18n/format';
import { map as mapText } from '../../i18n/map.de';
import { shop } from '../../i18n/shop.de';
import { Page, Section } from '../components/base';
import { Icon } from '../design/icons';

const REPOSITORY = 'https://github.com/ukres-ui/stahlkoerper';

function Bullets({ items }: { items: readonly string[] }) {
  return (
    <ul class="bullets">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function RulesPage() {
  return (
    <Page title={rules.title} backTo="einstellungen">
      <p>{rules.intro}</p>
      <Section title={rules.rolesTitle}>
        <Bullets items={rules.roles} />
      </Section>
      <Section title={rules.xp}>
        <dl class="rule-table panel">
          {rules.rows.map(([what, how]) => (
            <div key={what}>
              <dt>{what}</dt>
              <dd>{how}</dd>
            </div>
          ))}
        </dl>
        <p class="small muted">{rules.typo}</p>
      </Section>
      <Section title={rules.level}>
        <p>{rules.levelText}</p>
        <ol class="list panel">
          {ranks.map((rank, i) => (
            <li key={rank} class="item">
              <span class="grow">{rank}</span>
              <span class="item-value muted">{rules.levelRow(rankStartLevel(i), num(levelStartXp(rankStartLevel(i))))}</span>
            </li>
          ))}
        </ol>
        <p class="small muted">{rules.badges(BADGES.length)}</p>
      </Section>
      <Section title={rules.streak}>
        <Bullets items={rules.streakText} />
      </Section>
      <Section title={shop.rules.title}>
        <p>{shop.rules.text}</p>
      </Section>
      <Section title={rules.plan}>
        <Bullets items={rules.planText} />
      </Section>
      <Section title={rules.counter}>
        <Bullets items={rules.counterText} />
      </Section>
    </Page>
  );
}

export function InfoPage() {
  return (
    <Page title={info.title} backTo="einstellungen">
      <p>{info.about}</p>
      <a class="btn ghost" href={REPOSITORY} target="_blank" rel="noopener noreferrer">
        <Icon name="book" size={22} />
        <span>{info.source}</span>
      </a>
      <Section title={info.medicalTitle}>
        <p class="panel outline">{info.medical}</p>
        <p class="small">{info.eating}</p>
      </Section>
      <Section title={info.cameraTitle}>
        <ul class="cues">
          {info.cameraCan.map((t) => (
            <li key={t}>
              <Icon name="check" size={20} class="good" />
              {t}
            </li>
          ))}
          {info.cameraCannot.map((t) => (
            <li key={t}>
              <Icon name="close" size={20} class="bad" />
              {t}
            </li>
          ))}
        </ul>
      </Section>
      <Section title={info.dataTitle}>
        <p class="small">{info.foods}</p>
        <p class="small">{info.off}</p>
        <p class="small">
          {info.map}{' '}
          <a href={mapText.creditUrl} target="_blank" rel="noopener noreferrer">
            {mapText.creditLink}
          </a>
        </p>
        <p class="small">{info.poses}</p>
        <p class="small">{info.art}</p>
      </Section>
      <Section title={info.libsTitle}>
        <Bullets items={info.libs} />
        <a class="btn quiet" href={`${import.meta.env.BASE_URL}third-party-licenses.txt`} target="_blank" rel="noopener">
          <span>{info.licenseTexts}</span>
        </a>
      </Section>
    </Page>
  );
}

export function PrivacyPage() {
  return (
    <Page title={privacy.title} backTo="einstellungen">
      <p class="lead">
        <Icon name="shield" class="good" /> {privacy.short}
      </p>
      <dl class="rule-table panel enter">
        {privacy.points.map(([what, how]) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>{how}</dd>
          </div>
        ))}
      </dl>
      <a class="small" href="#/einstellungen">
        {settings.title}
      </a>
    </Page>
  );
}
