/** The Funken on the home screen: balance, flame level and the way into the Schmiede. */
import { derived, profile } from '../../data/store';
import { bestAffordable, tierIndex } from '../../domain/shop';
import { shop as text } from '../../i18n/shop.de';
import { href } from '../../app/router';
import { FunkenPurse } from './Funken';

export function HomeFunken() {
  const { funken, streak } = derived.value;
  const item = bestAffordable(profile.value.shop, funken.balance);
  const name = item && text.items[item.id]?.name;
  return (
    <FunkenPurse
      balance={funken.balance}
      href={href('schmiede')}
      tier={{ index: tierIndex(streak.current), name: text.tiers[funken.tier.id], mult: text.mult(funken.tier.mult) }}
      hint={name}
      hintLabel={text.purseHint}
      label={`${text.purseLabel(funken.balance)}. ${text.homeBarHint}`}
      go={text.purseGo}
    />
  );
}
