/** The dragon's cave: the dragon, how far it has grown, and the loot chests earned by training. */
import { useRef, useState } from 'preact/hooks';
import { back, href, navigate } from '../../app/router';
import { CHEST_TABLE, QUESTS_FOR_CHEST, TRAINING_XP_FOR_CHEST, trainingXpByDay, type Chest, type ChestKind } from '../../domain/loot';
import { MAX_NAME, STAGE_XP, cleanName, type Stage } from '../../domain/pet';
import { weekStart } from '../../domain/dates';
import { common, challenge as challengeText } from '../../i18n/de';
import { num } from '../../i18n/format';
import { pet as text } from '../../i18n/pet.de';
import { shop as shopText } from '../../i18n/shop.de';
import { unlockAudio } from '../../services/audio';
import { haptics } from '../../services/haptics';
import { Button, IconButton } from '../components/base';
import { FunkenCounter } from '../components/Funken';
import { Sheet, toast } from '../components/overlay';
import { Icon } from '../design/icons';
import { markSeen, renameDragon } from './actions';
import { Ceremony } from './Ceremony';
import { ChestArt } from './ChestArt';
import { ChestOpener, chestWhen } from './ChestOpener';
import { DragonStage } from './DragonStage';
import { dragonArt, petModel, type PetModel } from './model';
import { voice } from './voice';
import '../design/pet.css';

const STAGES: Stage[] = [1, 2, 3, 4, 5];

function NameForm({ initial, onDone }: { initial: string; onDone?: () => void }) {
  const [value, setValue] = useState(initial);
  const save = async (raw: string) => {
    const name = cleanName(raw);
    if (!name) return;
    voice.chirp();
    haptics.success();
    await renameDragon(name);
    toast(text.named(name));
    onDone?.();
  };
  return (
    <form
      class="pet-nameform"
      onSubmit={(e) => {
        e.preventDefault();
        void save(value);
      }}
    >
      <div class="pet-nameline">
        <input class="input" type="text" value={value} maxLength={MAX_NAME} placeholder={text.namePlaceholder} aria-label={text.nameLabel} onInput={(e) => setValue(e.currentTarget.value)} />
        <Button type="submit" variant="primary" disabled={!cleanName(value)}>
          {text.nameSave}
        </Button>
      </div>
      <div class="pet-ideas">
        {text.nameIdeas.map((idea) => (
          <button key={idea} type="button" onClick={() => setValue(idea)}>
            {idea}
          </button>
        ))}
      </div>
    </form>
  );
}

function Growth({ model }: { model: PetModel }) {
  const { grow } = model;
  const progress = (grow.stage - 1 + (grow.next ? grow.ratio : 0)) / (STAGES.length - 1);
  const line = !grow.next ? text.grown : grow.ready ? text.readyLine(grow.next) : text.toNext(grow.missing, grow.next, grow.trainingsToGo);
  return (
    <section class="pet-growth" aria-label={text.growthTitle}>
      <ol class="pet-track" style={{ '--p': progress }}>
        {STAGES.map((s) => {
          const seen = s <= grow.stage;
          return (
            <li key={s} class={seen ? (s === grow.stage ? 'now' : 'done') : s === grow.next ? 'next' : 'locked'}>
              <span class="pet-socket" role="img" aria-label={seen ? text.stageSeen(s) : text.stageLocked(s)}>
                <img src={dragonArt(s)} alt="" loading="lazy" />
                {!seen && <b aria-hidden="true">?</b>}
              </span>
              <span class="pet-socket-name" aria-hidden="true">
                {seen ? text.stageNames[s] : `${num(STAGE_XP[s - 1]!)} XP`}
              </span>
            </li>
          );
        })}
      </ol>
      <p class="pet-need">{line}</p>
      <p class="small muted">{text.growsFrom}</p>
    </section>
  );
}

interface Way {
  kind: ChestKind;
  title: string;
  note: string;
  link: string;
  /** 0..1 */
  ratio: number;
  done: boolean;
}

function Ways({ model }: { model: PetModel }) {
  const { d } = model;
  const xpToday = trainingXpByDay(d.xp.entries).get(d.today) ?? 0;
  const quests = d.quests.filter((q) => q.done).length;
  // The challenge is booked (and earns its chest) once per week.
  const week = weekStart(d.today);
  const weekDone = d.xp.entries.some((e) => e.reason === 'challenge' && weekStart(e.day) === week);
  const ways: Way[] = [
    {
      kind: 'training',
      title: text.loot.wayTraining,
      note: text.loot.wayTrainingNote,
      link: href('training'),
      ratio: xpToday / TRAINING_XP_FOR_CHEST,
      done: xpToday >= TRAINING_XP_FOR_CHEST,
    },
    {
      kind: 'quest',
      title: text.loot.wayQuests,
      note: text.loot.of(quests, QUESTS_FOR_CHEST),
      link: href('heute'),
      ratio: quests / QUESTS_FOR_CHEST,
      done: quests >= QUESTS_FOR_CHEST,
    },
    {
      kind: 'week',
      title: text.loot.wayWeek,
      note: challengeText[d.challenge.id](d.challenge.target),
      link: href('heute'),
      ratio: d.challenge.progress / d.challenge.target,
      done: weekDone,
    },
  ];
  return (
    <ul class="loot-ways">
      {ways.map((w) => (
        <li key={w.kind} class={w.done ? 'done' : ''}>
          <a href={w.link}>
            <ChestArt kind={w.kind} size={52} />
            <span class="way-text">
              <strong>{w.title}</strong>
              <small>{w.note}</small>
              <span class="way-bar" aria-hidden="true">
                <i style={{ transform: `scaleX(${w.done ? 1 : Math.min(1, w.ratio)})` }} />
              </span>
            </span>
            {w.done ? (
              <span class="way-state">
                <Icon name="check" size={18} />
                {text.loot.done}
              </span>
            ) : (
              <Icon name="right" size={20} />
            )}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Loot({ model, onOpen }: { model: PetModel; onOpen: (chests: Chest[], all: boolean) => void }) {
  const { chests, d } = model;
  const [rules, setRules] = useState(false);
  return (
    <section class="loot" aria-label={text.loot.title}>
      <div class="loot-head">
        <h2>{text.loot.title}</h2>
        {chests.length > 1 && (
          <button
            type="button"
            class="loot-all"
            onClick={() => {
              unlockAudio();
              onOpen(chests, true);
            }}
          >
            {text.loot.openAll}
          </button>
        )}
      </div>
      <p class={chests.length ? 'loot-count' : 'small muted'}>{chests.length ? text.loot.waiting(chests.length) : text.loot.none}</p>
      {chests.length > 0 && (
        <ul class="loot-shelf">
          {chests.map((c, i) => (
            <li key={c.id}>
              <button
                type="button"
                class="loot-chest"
                onClick={() => {
                  unlockAudio();
                  haptics.tap();
                  onOpen([c, ...chests.filter((o) => o !== c)], false);
                }}
                aria-label={text.loot.openOne(text.loot.kinds[c.kind], chestWhen(c, d.today))}
                style={{ '--i': i }}
              >
                <ChestArt kind={c.kind} size={96} />
                <strong>{text.loot.kinds[c.kind]}</strong>
                <small>{chestWhen(c, d.today)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {chests.length > 0 && <h3>{text.loot.ways}</h3>}
      <Ways model={model} />
      <button type="button" class="loot-rules" aria-expanded={rules} onClick={() => setRules(!rules)}>
        {text.loot.rulesTitle}
      </button>
      {rules && (
        <div class="stack-s">
          <ul class="bullets">
            {(Object.keys(CHEST_TABLE) as ChestKind[]).map((kind) => {
              const row = CHEST_TABLE[kind];
              return <li key={kind}>{text.loot.rule(kind, row.min, row.max, row.shield, row.title)}</li>;
            })}
          </ul>
          <p class="small muted">{text.loot.honest}</p>
        </div>
      )}
    </section>
  );
}

export function PetPage() {
  const model = petModel();
  const { grow, mood, moodLine, name, named, d } = model;
  /** The stage a running ceremony starts from. */
  const [ceremony, setCeremony] = useState<Stage>();
  const [opener, setOpener] = useState<{ chests: Chest[]; all: boolean }>();
  const [renaming, setRenaming] = useState(false);
  const revealed = useRef<Stage>(1);

  return (
    <main class="page pet-page enter">
      <div class="pet-hero">
        <DragonStage stage={grow.stage} mood={mood} name={name} ready={grow.ready} />
        <div class="pet-top">
          <IconButton icon="left" label={common.back} onClick={() => back('heute')} />
          <FunkenCounter class="pet-purse" value={d.funken.balance} size={28} remember="pet" label={shopText.balance(d.funken.balance)} onClick={() => navigate('schmiede')} />
        </div>
      </div>

      <header class="pet-id">
        <div class="pet-name">
          <h1>{name}</h1>
          {named && <IconButton icon="edit" label={text.rename} size={20} onClick={() => setRenaming(true)} />}
        </div>
        <p class="pet-stageline">{text.stageLine(grow.stage)}</p>
        <p class="pet-mood">{moodLine}</p>
        {grow.ready && grow.next && (
          <Button
            variant="primary"
            block
            class="pet-hatch"
            onClick={() => {
              unlockAudio();
              setCeremony(grow.stage);
            }}
          >
            {grow.stage === 1 ? text.hatch : text.evolve}
          </Button>
        )}
      </header>

      {!named && (
        <section class="pet-naming">
          <h3>{grow.stage === 1 ? text.nameAskEgg : text.nameAsk}</h3>
          <NameForm initial="" />
        </section>
      )}

      <Growth model={model} />
      <Loot model={model} onOpen={(chests, all) => setOpener({ chests, all })} />

      {ceremony !== undefined && (
        <Ceremony
          key={ceremony}
          from={ceremony}
          to={(ceremony + 1) as Stage}
          name={name}
          more={grow.xp >= (STAGE_XP[ceremony + 1] ?? Infinity)}
          onReveal={() => {
            revealed.current = (ceremony + 1) as Stage;
            void markSeen(revealed.current);
          }}
          onNext={() => setCeremony(revealed.current)}
          onClose={() => setCeremony(undefined)}
        />
      )}
      {opener && <ChestOpener chests={opener.chests} all={opener.all} onClose={() => setOpener(undefined)} />}
      {renaming && (
        <Sheet title={text.rename} onClose={() => setRenaming(false)}>
          <NameForm initial={named ? name : ''} onDone={() => setRenaming(false)} />
        </Sheet>
      )}
    </main>
  );
}
