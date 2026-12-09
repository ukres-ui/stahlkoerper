/** Home banners that point to the month report (first days of a month) and the year report (first week of January). */
import { useEffect, useState } from 'preact/hooks';
import { derived, today as todayKey } from '../../data/store';
import { getMeta, setMeta } from '../../data/repo';
import { shiftPeriod, type Period, type PeriodKind } from '../../domain/report';
import { month as monthName } from '../../i18n/format';
import { rep } from '../../i18n/report.de';
import { Button, IconButton } from './base';
import { ReportSheet } from './ReportSheet';

type BannerKind = Exclude<PeriodKind, 'week'>;

/** The reports that are marked as seen in the meta table, one key per kind. */
const META: Record<BannerKind, string> = { month: 'reportSeenMonth', year: 'reportSeenYear' };

function Banner({ period, onDone }: { period: Period; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const kind = period.kind as BannerKind;
  const label = kind === 'month' ? monthName(period.start) : period.start.slice(0, 4);
  const markSeen = () => void setMeta(META[kind], period.start);
  return (
    <>
      <div class="panel row between tone-accent rep-banner">
        <div class="grow">
          <p class="lead">{rep.banner[kind]}</p>
          <p class="muted small">{rep.banner.sub(label)}</p>
        </div>
        <Button
          small
          onClick={() => {
            markSeen();
            setOpen(true);
          }}
        >
          {rep.banner.open}
        </Button>
        <IconButton
          icon="close"
          label={rep.banner.dismiss}
          onClick={() => {
            markSeen();
            onDone();
          }}
        />
      </div>
      {open && (
        <ReportSheet
          initial={{ kind, start: period.start }}
          onClose={() => {
            setOpen(false);
            onDone();
          }}
        />
      )}
    </>
  );
}

export function ReportBanners() {
  const d = derived.value;
  const now = todayKey.value;
  const [seen, setSeen] = useState<Record<string, string>>();
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    void Promise.all([getMeta<string>(META.month), getMeta<string>(META.year)]).then(([month, year]) =>
      setSeen({ [META.month]: month ?? '', [META.year]: year ?? '' }),
    );
  }, []);
  if (!seen) return null;

  const day = Number(now.slice(8, 10));
  const offered: Period[] = [];
  const consider = (kind: BannerKind, inWindow: boolean) => {
    if (!inWindow) return;
    const last = shiftPeriod({ kind, start: now }, -1);
    const trained = [...d.stats.trainingDays].some((x) => x >= last.start && x <= last.end);
    // "seen" was read once at the start, so a banner that was just opened stays until its sheet is closed.
    if (trained && seen[META[kind]] !== last.start && !done.includes(`${kind}:${last.start}`)) offered.push(last);
  };
  consider('month', day <= 3);
  consider('year', now.slice(5, 7) === '01' && day <= 7);

  return (
    <>
      {offered.map((p) => (
        <Banner
          key={`${p.kind}:${p.start}`}
          period={p}
          onDone={() => setDone((list) => [...list, `${p.kind}:${p.start}`])}
        />
      ))}
    </>
  );
}
