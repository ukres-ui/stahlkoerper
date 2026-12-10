/**
 * The fight screen (#/kampf, query described in ui/arena/contract.ts): live duels and boss fights with the camera.
 */
import { useEffect, useState } from 'preact/hooks';
import { navigate, route } from '../../../app/router';
import { busy } from '../../../app/state';
import { getMeta, setMeta } from '../../../data/repo';
import { MATCH_FORMATS, type MatchFormat } from '../../../domain/arena/types';
import { arenaFight as text } from '../../../i18n/arena-fight.de';
import { unlockAudio } from '../../../services/audio';
import type { Facing } from '../../../services/camera';
import { Button } from '../../components/base';
import { CameraIntro } from '../../counter/CameraCounter';
import '../../design/arena-fight.css';
import type { FightRequest } from '../contract';
import { BossFight } from './BossFight';
import { DuelFight } from './DuelFight';

function parseRequest(params: URLSearchParams): FightRequest | undefined {
  if (params.get('kind') === 'boss') {
    const stageId = params.get('stage');
    return stageId ? { kind: 'boss', stageId } : undefined;
  }
  const format = params.get('format') as MatchFormat | null;
  if (params.get('kind') !== 'duel' || !format || !MATCH_FORMATS.includes(format)) return undefined;
  return { kind: 'duel', format, opponent: params.get('opponent') === 'search' ? 'search' : 'bot', botId: params.get('bot') ?? undefined };
}

export function FightPage() {
  const request = parseRequest(route.value.params);
  /** Raised by "Nochmal": the fight starts over from scratch. */
  const [round, setRound] = useState(0);
  const [introSeen, setIntroSeen] = useState<boolean>();
  const [facing, setFacing] = useState<Facing>('user');

  useEffect(() => {
    // No celebrations or update prompts on top of a fight.
    busy.value = true;
    void getMeta<boolean>('cameraIntroSeen')
      .then((seen) => setIntroSeen(!!seen))
      .catch(() => setIntroSeen(false));
    return () => {
      busy.value = false;
    };
  }, []);

  const toArena = () => navigate('arena', undefined, { replace: true });

  if (!request) {
    return (
      <main class="fullscreen af-stage af-message">
        <p>{text.broken}</p>
        <Button variant="primary" onClick={toArena}>
          {text.toArena}
        </Button>
      </main>
    );
  }
  if (introSeen === undefined) return <main class="fullscreen af-stage" />;
  // Read before the search starts: a found opponent must not wait while the note is read.
  if (!introSeen) {
    return (
      <CameraIntro
        facing={facing}
        onChoose={(next) => {
          setFacing(next);
          void setMeta('cameraFacing', next);
        }}
        onCancel={toArena}
        onAllow={() => setIntroSeen(true)}
      />
    );
  }

  const key = `${route.value.params.toString()}#${round}`;
  const again = () => setRound((n) => n + 1);
  return (
    // A tap anywhere unlocks sound on the iPhone.
    <div class="af-root" onClick={() => unlockAudio()}>
      {request.kind === 'boss' ? <BossFight key={key} stageId={request.stageId} onAgain={again} /> : <DuelFight key={key} request={request} onAgain={again} />}
    </div>
  );
}
