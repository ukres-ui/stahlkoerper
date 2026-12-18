/** The arena (Version 2 "Tinte"): hall (hub) and its rooms, chosen by `#/arena?view=…`. */
import '../design/arena.css';
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { route } from '../../app/router';
import { BotsView, BotView } from './BotsView';
import { CampaignView } from './CampaignView';
import { DuelView } from './DuelView';
import { HelpView } from './HelpView';
import { HistoryView } from './HistoryView';
import { HubView } from './HubView';
import { LeagueView } from './LeagueView';
import { NameView } from './NameView';
import { RankView } from './RankView';
import { TitlesView } from './TitlesView';
import { WorldView } from './WorldView';
import { useArenaSync } from './sync';

const VIEWS: Record<string, () => JSX.Element> = {
  '': () => <HubView />,
  kampf: () => <DuelView />,
  gegner: () => <BotsView />,
  bot: () => <BotView />,
  bosse: () => <CampaignView />,
  rang: () => <RankView />,
  welt: () => <WorldView />,
  liga: () => <LeagueView />,
  verlauf: () => <HistoryView />,
  titel: () => <TitlesView />,
  name: () => <NameView />,
  hilfe: () => <HelpView />,
};

export function ArenaPage() {
  const view = route.value.params.get('view') ?? '';
  const id = route.value.params.get('id') ?? '';
  useArenaSync();
  // The router keeps the scroll position inside one page; a new room starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view, id]);
  const room = VIEWS[view] ?? VIEWS['']!;
  return (
    <main class="page ar-page enter" key={`${view}-${id}`}>
      {room()}
    </main>
  );
}
