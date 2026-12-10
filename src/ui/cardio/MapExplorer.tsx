/** Full screen map: drag and zoom through the area, jump to your routes or back to yourself. */
import { createPortal } from 'preact/compat';
import { useRef, useState } from 'preact/hooks';
import { href } from '../../app/router';
import { cardioKind, common } from '../../i18n/de';
import { cardioUi as text } from '../../i18n/cardio.de';
import { map as mapText } from '../../i18n/map.de';
import { dayMonth, km } from '../../i18n/format';
import { IconButton } from '../components/base';
import { useOverlay } from '../components/overlay';
import { Icon } from '../design/icons';
import { ExploreMap, type ExploreHandle, type Locate } from './ExploreMap';
import type { RecentRoute } from './routes';

export function MapExplorer({ routes, locate, onLocate, onClose }: { routes: RecentRoute[]; locate: boolean; onLocate: () => void; onClose: () => void }) {
  const ref = useOverlay(onClose);
  const map = useRef<ExploreHandle>(null);
  const [state, setState] = useState<Locate>('wait');
  const [selected, setSelected] = useState<string>();
  const current = routes.find((r) => r.log.id === selected) ?? routes[0];

  return createPortal(
    <div class="xmap xmap-full" role="dialog" aria-modal="true" aria-label={mapText.nearbyTitle} tabIndex={-1} ref={ref}>
      <ExploreMap
        ref={map}
        routes={routes}
        locate={locate}
        selected={selected}
        onState={setState}
        onSelect={setSelected}
        onFail={onClose}
        zoomControl={false}
      />
      <header class="xmap-top">
        <h2>{mapText.nearbyTitle}</h2>
        <IconButton icon="close" label={common.close} onClick={onClose} filled />
      </header>
      <div class="xmap-bottom">
        <div class="xmap-actions">
          {routes.length > 1 && (
            <button type="button" class="xmap-pill" onClick={() => map.current?.allRoutes()}>
              {text.mapAll}
            </button>
          )}
          <button type="button" class="xmap-pill strong" onClick={() => (locate && state !== 'denied' ? map.current?.toMe() : onLocate())}>
            <Icon name="target" size={20} />
            {locate ? mapText.nearbyMe : text.mapLocate}
          </button>
        </div>
        {state === 'denied' && <p class="xmap-note">{mapText.nearbyDenied}</p>}
        {routes.length ? (
          <div class="xmap-routes" role="group" aria-label={text.mapRoutes}>
            {routes.map((r) => (
              <button key={r.log.id} type="button" class="xmap-route" aria-pressed={current?.log.id === r.log.id} onClick={() => setSelected(r.log.id)}>
                <b>{km(r.log.distanceM ?? 0, 1)}</b>
                <span>
                  {cardioKind[r.log.kind]}, {dayMonth(r.log.day)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p class="xmap-note">{text.mapNoRoutes}</p>
        )}
        {current && (
          <a class="xmap-pill wide" href={href('ausdauer', { id: current.log.id })}>
            {text.mapView}
          </a>
        )}
      </div>
    </div>,
    document.body,
  );
}
