/**
 * "Deine Gegend": streets, forests and paths around you with your latest routes on top. Drag and zoom
 * right on the card, or open it full screen. The position is only asked for after a tap.
 */
import { useRef, useState } from 'preact/hooks';
import { profile } from '../../data/store';
import { map as text } from '../../i18n/map.de';
import { cardioUi } from '../../i18n/cardio.de';
import { ALLOWED, ExploreMap, type ExploreHandle, type Locate } from '../cardio/ExploreMap';
import { MapExplorer } from '../cardio/MapExplorer';
import { useRecentRoutes } from '../cardio/routes';
import { Icon } from '../design/icons';
import { Button } from './base';
import '../design/map.css';

export function NearbyMap({ height = 280 }: { height?: number }) {
  const routes = useRecentRoutes();
  const [on, setOn] = useState(() => localStorage.getItem(ALLOWED) === '1');
  const [state, setState] = useState<Locate>('wait');
  const [accuracy, setAccuracy] = useState(0);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  const map = useRef<ExploreHandle>(null);

  if (profile.value.mapOff) return null;

  if (!on && !routes.length) {
    return (
      <div class="nearby-ask" style={{ backgroundImage: `linear-gradient(rgb(10 14 20 / 0.05), rgb(10 14 20 / 0.9)), url(${import.meta.env.BASE_URL}art/story-road.webp)` }}>
        <b>{text.nearbyTitle}</b>
        <span>{text.nearbyHint}</span>
        <Button small variant="primary" icon="map" onClick={() => setOn(true)}>
          {text.nearbyShow}
        </Button>
      </div>
    );
  }

  const status = failed ? text.nearbyNone : !on ? '' : state === 'ok' ? text.nearbyRough(accuracy) : state === 'denied' ? text.nearbyDenied : state === 'none' ? text.nearbyNone : text.nearbyWait;

  return (
    <div class="nearby">
      <div class="nearby-head">
        <h3>{text.nearbyTitle}</h3>
        <span class="small muted" aria-live="polite">
          {status}
        </span>
      </div>
      <div class="xmap nearby-canvas" style={{ height: `${height}px` }}>
        {/* While the full screen map is open, only that one watches and draws. */}
        {!full && (
          <ExploreMap
            ref={map}
            routes={routes}
            locate={on}
            onState={(s, a) => {
              setState(s);
              setAccuracy(a);
            }}
            onFail={() => setFailed(true)}
          />
        )}
        <button type="button" class="xmap-expand" aria-label={cardioUi.mapExpandLabel} onClick={() => setFull(true)}>
          <Icon name="map" size={18} />
          {cardioUi.mapExpand}
        </button>
        <button type="button" class="xmap-me" onClick={() => (on && state !== 'denied' ? map.current?.toMe() : setOn(true))}>
          <Icon name="target" size={18} />
          {on ? text.nearbyMe : cardioUi.mapLocate}
        </button>
      </div>
      {full && <MapExplorer routes={routes} locate={on} onLocate={() => setOn(true)} onClose={() => setFull(false)} />}
    </div>
  );
}
