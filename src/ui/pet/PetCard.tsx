/** Compact card for the home screen: the dragon, its mood, chests waiting. Leads to #/drache. */
import { href } from '../../app/router';
import { pet as text } from '../../i18n/pet.de';
import { ChestArt } from './ChestArt';
import { dragonArt, petModel } from './model';
import '../design/pet.css';

export function PetCard() {
  const { grow, mood, name, chests } = petModel();
  const line = grow.ready ? (grow.stage === 1 ? text.card.readyEgg : text.card.ready) : text.moodShort[mood];
  return (
    <a class={`pet-card${grow.ready ? ' ready' : ''}`} href={href('drache')} aria-label={text.card.label(name, line)}>
      <span class={`pet-card-pic mood-${mood}`}>
        <img src={dragonArt(grow.stage)} alt="" width={84} height={84} />
      </span>
      <span class="pet-card-text">
        <strong>{name}</strong>
        <span>{line}</span>
        <span class="pet-card-bar" aria-hidden="true">
          <i style={{ transform: `scaleX(${grow.ratio})` }} />
        </span>
      </span>
      {chests.length > 0 && (
        <span class="pet-card-loot">
          <ChestArt kind={chests[0]!.kind} size={54} />
          <small>{text.card.chests(chests.length)}</small>
        </span>
      )}
    </a>
  );
}
