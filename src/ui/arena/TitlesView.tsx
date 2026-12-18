/** Titles as a calm list: earned ones can be worn, the others tell how to get them. */
import { arenaProfile, arenaTitles, setArenaTitle } from '../../data/arena';
import { bossById, CAMPAIGN } from '../../domain/arena/bosses';
import { TIERS } from '../../domain/arena/ranks';
import { ARENA_TITLES, type ArenaTitle, type TitleKind } from '../../domain/arena/rewards';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { Icon } from '../design/icons';
import { RankCrest } from './Crest';
import { ArenaTop, asset, css, strike } from './parts';

const KINDS: TitleKind[] = ['boss', 'rank', 'feat'];

/** What a title is about: the boss it was won from, the rank, or the deed. */
function about({ id, kind }: ArenaTitle) {
  if (kind === 'boss') {
    const boss = bossById(CAMPAIGN.find((s) => s.reward.title === id)?.bossId ?? '');
    return { how: text.titles.how.boss(boss?.name ?? ''), image: boss?.image };
  }
  if (kind === 'rank') {
    const tier = TIERS.find((t) => `rank-${t.key}` === id)!;
    return { how: text.titles.how.rank(tier.name), tier: tier.key };
  }
  return { how: (text.titles.how as unknown as Record<string, string>)[id] ?? '' };
}

export function TitlesView() {
  const earned = arenaTitles.value;
  const worn = earned.includes(arenaProfile.value.title) ? arenaProfile.value.title : '';
  const name = arenaProfile.value.nickname;

  const wear = (event: MouseEvent, id: string) => {
    strike(event, 0);
    void setArenaTitle(id);
  };

  return (
    <>
      <ArenaTop title={text.nav.titles} />
      <section class="ar-wearing">
        <strong>{name || text.duel.you}</strong>
        <span class="voice" key={worn}>
          {worn ? arenaStory.titles[worn] : text.titles.none}
        </span>
      </section>
      <p class="muted small ar-lead">{text.titles.lead}</p>
      <p class="tiny muted ar-count num">{text.titles.count(earned.length, ARENA_TITLES.length)}</p>

      {KINDS.map((kind) => (
        <section key={kind}>
          <h2 class="ar-h">{text.titles[kind]}</h2>
          <ul class="ar-titles">
            {ARENA_TITLES.filter((t) => t.kind === kind).map((t, i) => {
              const info = about(t);
              const has = earned.includes(t.id);
              const on = worn === t.id;
              return (
                <li key={t.id} style={css({ '--i': i })}>
                  <button type="button" class={`ar-title${has ? ' has' : ''}${on ? ' on' : ''}`} disabled={!has} aria-pressed={on} onClick={(e) => wear(e, on ? '' : t.id)}>
                    <span class="ar-emblem">
                      {info.image ? (
                        <img src={asset(info.image)} alt="" loading="lazy" decoding="async" />
                      ) : info.tier ? (
                        <RankCrest tier={info.tier} size={32} dim={!has} />
                      ) : (
                        <Icon name="medal" size={26} />
                      )}
                    </span>
                    <span class="grow">
                      <b>{arenaStory.titles[t.id]}</b>
                      <span>{info.how}</span>
                    </span>
                    {on ? <em class="ar-here">{text.titles.wearing}</em> : has ? <Icon name="check" size={18} class="muted" /> : <Icon name="lock" size={16} class="muted" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
