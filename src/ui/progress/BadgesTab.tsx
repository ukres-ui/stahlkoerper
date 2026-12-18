/** All badges by group; a tap turns the medal around. Medals are grey (silver), copper (bronze) or gold. */
import { useState } from 'preact/hooks';
import { derived } from '../../data/store';
import { BADGES, badgeProgress, badgeXp, type BadgeDef, type BadgeGroup } from '../../domain/badges';
import { toDayKey } from '../../domain/dates';
import { badge as text, progress } from '../../i18n/de';
import { fortschrittV3 as v3 } from '../../i18n/muskeln.v3.de';
import { date, num } from '../../i18n/format';
import { Meter } from '../components/base';
import { BadgeArt } from '../components/BadgeArt';
import { Sheet } from '../components/overlay';
import { sounds } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { burstAt } from '../fx/sparks';

export function BadgesTab() {
  const [open, setOpen] = useState<BadgeDef>();
  const d = derived.value;
  const groups = [...new Set(BADGES.map((b) => b.group))] as BadgeGroup[];
  const unlocked = (b: BadgeDef) => d.fulfilled.has(b.id);

  return (
    <div class="stack">
      <div class="panel ar-funken stack-s">
        <p class="lead">{progress.badgesCount(d.fulfilled.size, BADGES.length)}</p>
        <Meter value={d.fulfilled.size} max={BADGES.length} tone="accent" label={progress.badgesCount(d.fulfilled.size, BADGES.length)} />
      </div>
      {groups.map((group) => (
        <section key={group} class="stack-s">
          <h2 class="pg-h row between">
            {text.group[group]}
            <span class="pg-count">{v3.badgeCount(BADGES.filter((b) => b.group === group && unlocked(b)).length, BADGES.filter((b) => b.group === group).length)}</span>
          </h2>
          <div class="badge-grid">
            {BADGES.filter((b) => b.group === group).map((b) => (
              <button
                key={b.id}
                type="button"
                class={`badge-cell${unlocked(b) ? ' won' : ''}`}
                onClick={(e) => {
                  setOpen(b);
                  if (unlocked(b)) {
                    sounds.badge();
                    burstAt(e.clientX, e.clientY, 20);
                  }
                  haptics.tap();
                }}
              >
                <BadgeArt badge={b} locked={!unlocked(b)} size={68} />
                <span class="tiny">{text.name(b)}</span>
                {!unlocked(b) && <Meter value={badgeProgress(b, d.metrics)} max={1} tone="steel" label={text.locked} />}
              </button>
            ))}
          </div>
        </section>
      ))}
      {open && (
        <Sheet title={text.name(open)} onClose={() => setOpen(undefined)}>
          <div class="center stack-s">
            <div class="badge-flip">
              <BadgeArt badge={open} locked={!unlocked(open)} size={160} />
            </div>
            <p class="lead">{text.desc(open)}</p>
            <p class={`tier tier-${open.tier}`}>
              {text.tier[open.tier]}, +{badgeXp(open.tier)} XP
            </p>
            {unlocked(open) ? (
              d.badgeTimes.has(open.id) && <p class="good">{progress.unlockedOn(date(toDayKey(d.badgeTimes.get(open.id)!)))}</p>
            ) : (
              <>
                <div class="ar-funken">
                  <Meter value={badgeProgress(open, d.metrics)} max={1} tone="accent" label={text.locked} />
                </div>
                <p class="muted num">{progress.progressOf(num(Math.floor(d.metrics[open.metric])), num(open.threshold))}</p>
              </>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
