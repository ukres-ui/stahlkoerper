/** The arena explained in short pieces, each with a small picture. */
import type { ComponentChildren } from 'preact';
import { TIERS } from '../../domain/arena/ranks';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { Art, Icon } from '../design/icons';
import { RankCrest } from './Crest';
import { FORMAT_ART } from './DuelView';
import { MinionArt } from './Minions';
import { ArenaTop, css } from './parts';

function Topic({ title, art, children }: { title: string; art: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="ar-topic">
      <div class="ar-topic-art" aria-hidden="true">
        {art}
      </div>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function HelpView() {
  return (
    <>
      <ArenaTop title={text.nav.help} />
      <Topic
        title={text.help.eloTitle}
        art={
          <div class="ar-scale">
            <span class="up">+16</span>
            <b>1.000</b>
            <span class="down">−16</span>
          </div>
        }
      >
        <p>{text.help.elo}</p>
      </Topic>

      <Topic
        title={text.help.rankTitle}
        art={
          <div class="ar-crest-row">
            {TIERS.map((t, i) => (
              <span key={t.key} style={css({ '--i': i })}>
                <RankCrest tier={t.key} size={38} />
              </span>
            ))}
          </div>
        }
      >
        <p>{text.help.rank}</p>
      </Topic>

      <Topic
        title={text.help.formatTitle}
        art={
          <div class="ar-format-row">
            {(['sprint', 'marathon', 'race'] as const).map((f) => (
              <Art key={f} name={FORMAT_ART[f]} size={52} />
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
        title={text.help.leagueTitle}
        art={
          <div class="ar-steps">
            <i>2</i>
            <i>1</i>
            <i>3</i>
          </div>
        }
      >
        <p>{text.help.league}</p>
      </Topic>

      <Topic title={text.help.bossTitle} art={<MinionArt kind="golem" size={92} />}>
        <p>{text.help.boss}</p>
      </Topic>

      <Topic title={text.help.botTitle} art={<img class="ar-bot-art" src={`${import.meta.env.BASE_URL}art/smith/bot.webp`} width="92" height="92" alt="" />}>
        <p>{text.help.bot}</p>
      </Topic>

      <Topic title={text.help.fairTitle} art={<Icon name="shield" size={54} />}>
        <p>{arenaStory.fairness}</p>
      </Topic>
    </>
  );
}
