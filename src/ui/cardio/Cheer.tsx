/** The big shout during a recording: a full kilometre, a place on the journey or the weekly goal. */
import { Art } from '../design/icons';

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
      <Art name={kind === 'bike' ? 'flag' : 'run'} size={72} class="cheer-art" />
      <b>{data.title}</b>
      {data.sub && <span class="num">{data.sub}</span>}
      <em>{data.word}</em>
    </div>
  );
}
