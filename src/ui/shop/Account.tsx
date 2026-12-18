/** The Funken account at the top of the Schmiede: the balance, the flame level of the streak and the way to "how do I earn them". */
import { derived } from '../../data/store';
import { MILESTONE_BONUS, TIERS, tierIndex } from '../../domain/shop';
import { num } from '../../i18n/format';
import { shopV3 as text } from '../../i18n/shop.v3.de';
import { Button, CountUp } from '../components/base';
import { GlutCoin } from '../components/Funken';
import { Sheet } from '../components/overlay';
import { Icon } from '../design/icons';

const mult = (m: number) => `×${String(m).replace('.', ',')}`;

export function Account({ onEarn }: { onEarn: () => void }) {
  const { funken, streak } = derived.value;
  const now = tierIndex(streak.current);
  const next = funken.next;
  return (
    <section class="panel sh-account" aria-label={text.account.label}>
      <div class="sh-acc-top">
        <span class="sh-label">
          <GlutCoin size={18} />
          {text.account.label}
        </span>
        <button type="button" class="sh-more" onClick={onEarn}>
          {text.account.earn}
          <Icon name="right" size={16} />
        </button>
      </div>
      <p class="sh-balance" role="status" aria-label={text.account.purse(funken.balance)}>
        <CountUp value={funken.balance} remember="schmiede" />
      </p>
      <ol class="sh-heat" aria-label={text.account.heatLabel}>
        {TIERS.map((t, i) => (
          <li key={t.id} class={i < now ? 'done' : i === now ? 'now' : ''}>
            <i />
            <span>{text.tiers[t.id]}</span>
          </li>
        ))}
      </ol>
      <p class="sh-heat-line">
        <strong>{text.account.tier(text.tiers[funken.tier.id], mult(funken.tier.mult))}</strong>
        <span>
          {text.account.streak(streak.current)}
          {'. '}
          {next ? text.account.toNext(next.from - streak.current, text.tiers[next.id]) : text.account.top}
          {'.'}
        </span>
      </p>
    </section>
  );
}

/** Where Funken come from, in short lines, with the flame levels and the week streak. */
export function EarnSheet({ onClose }: { onClose: () => void }) {
  const { funken, streak, weekStreak } = derived.value;
  const now = tierIndex(streak.current);
  const days = MILESTONE_BONUS.map(([d]) => d);
  const milestones = `${days.slice(0, -1).join(', ')} und ${days.at(-1)}`;
  return (
    <Sheet title={text.earn.title} onClose={onClose}>
      <ul class="sh-ways">
        {text.earn.ways.map((way) => (
          <li key={way.title}>
            <span class="sh-disc">
              <Icon name={way.icon} size={22} />
            </span>
            <span class="sh-way-main">
              <strong>{way.title}</strong>
              <span>{typeof way.text === 'function' ? way.text(milestones) : way.text}</span>
            </span>
          </li>
        ))}
      </ul>

      <h3 class="sh-section tight">{text.earn.tiersTitle}</h3>
      <ol class="sh-tiers">
        {TIERS.map((t, i) => (
          <li key={t.id} class={i === now ? 'now' : i < now ? 'done' : ''}>
            <span class="sh-tier-name">{text.tiers[t.id]}</span>
            <span class="sh-tier-info">{text.earn.tierRow(t.from, mult(t.mult))}</span>
            {i === now && <Icon name="flame" size={18} class="sh-tier-mark" filled />}
          </li>
        ))}
      </ol>

      <h3 class="sh-section tight">{text.earn.weekTitle}</h3>
      <div class="sh-week">
        <span class="sh-rivets" aria-hidden="true">
          {Array.from({ length: weekStreak.target }, (_, i) => (
            <i key={i} class={i < weekStreak.thisWeek ? 'on' : ''} />
          ))}
        </span>
        <span>
          {text.earn.weekLine(weekStreak.current, Math.min(weekStreak.thisWeek, weekStreak.target), weekStreak.target)}
        </span>
      </div>
      <p class="sh-small">{text.earn.weekHint}</p>

      <p class="sh-small">
        {text.earn.ledger(num(funken.earned), num(funken.spent))}
        {funken.milestoneBonus > 0 ? `. ${text.earn.bonus(funken.milestoneBonus)}` : ''}
      </p>
      <Button variant="ghost" block onClick={onClose}>
        {text.earn.close}
      </Button>
    </Sheet>
  );
}
