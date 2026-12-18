/** The arena explained in short pieces, each with one line symbol (Version 2 "Tinte"). */
import type { ComponentChildren } from 'preact';
import { TIERS } from '../../domain/arena/ranks';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { Icon, type IconName } from '../design/icons';
import { RankCrest } from './Crest';
import { FORMAT_ICON } from './DuelView';
import { ArenaTop, css } from './parts';

function Topic({ icon, title, art, children }: { icon: IconName; title: string; art?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="ar-topic">
      <div class="ar-topic-head">
        <Icon name={icon} size={26} />
        <h2>{title}</h2>
      </div>
      {art && (
        <div class="ar-topic-art" aria-hidden="true">
          {art}
        </div>
      )}
      {children}
    </section>
  );
}

export function HelpView() {
  return (
    <>
      <ArenaTop title={text.nav.help} />
      <Topic
        icon="chart"
        title={text.help.eloTitle}
        art={
          <div class="ar-scale num">
            <span>+16</span>
            <b>1.000</b>
            <span>−16</span>
          </div>
        }
      >
        <p>{text.help.elo}</p>
      </Topic>

      <Topic
        icon="medal"
        title={text.help.rankTitle}
        art={
          <div class="ar-crest-row">
            {TIERS.map((t, i) => (
              <span key={t.key} style={css({ '--i': i })}>
                <RankCrest tier={t.key} size={34} />
              </span>
            ))}
          </div>
        }
      >
        <p>{text.help.rank}</p>
      </Topic>

      <Topic
        icon="timer"
        title={text.help.formatTitle}
        art={
          <div class="ar-format-row">
            {(['sprint', 'marathon', 'race'] as const).map((f) => (
              <Icon key={f} name={FORMAT_ICON[f]} size={34} />
            ))}
          </div>
        }
      >
        <dl class="ar-terms">
          {(['sprint', 'marathon', 'race'] as const).map((f) => (
            <div key={f}>
              <dt>{arenaStory.formats[f].name}</dt>
              <dd>{arenaStory.formats[f].rule}</dd>
            </div>
          ))}
          <div>
            <dt>{arenaStory.bravo.shout}</dt>
            <dd>{arenaStory.bravo.rule}</dd>
          </div>
        </dl>
      </Topic>

      <Topic
        icon="podium"
        title={text.help.leagueTitle}
        art={
          <div class="ar-steps num" aria-hidden="true">
            <i>2</i>
            <i>1</i>
            <i>3</i>
          </div>
        }
      >
        <p>{text.help.league}</p>
      </Topic>

      <Topic icon="flame" title={text.help.bossTitle}>
        <p>{text.help.boss}</p>
      </Topic>

      <Topic icon="ghost" title={text.help.botTitle}>
        <p>{text.help.bot}</p>
      </Topic>

      <Topic icon="shield" title={text.help.fairTitle}>
        <p>{arenaStory.fairness}</p>
      </Topic>
    </>
  );
}
