/** The big shout during a recording: a full kilometre, a place on the journey or the weekly goal. Ink only. */
import { Icon } from '../design/icons';

export interface CheerData {
  id: number;
  title: string;
  sub?: string;
  word: string;
}

export function Cheer({ data, kind }: { data: CheerData; kind: 'run' | 'walk' | 'bike' }) {
  return (
    <div class="cheer" role="status" key={data.id}>
      <span class="cheer-ring" aria-hidden="true" />
      <Icon name={kind === 'bike' ? 'flag' : 'run'} size={56} class="cheer-icon" />
      <b>{data.title}</b>
      {data.sub && <span class="num">{data.sub}</span>}
      <em class="voice">{data.word}</em>
    </div>
  );
}
