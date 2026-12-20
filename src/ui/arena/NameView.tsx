/** Choosing the nickname others see. Checked on the phone at once and by the server when there is a connection. */
import { useEffect, useState } from 'preact/hooks';
import { back } from '../../app/router';
import { account } from '../../data/account';
import { arenaProfile, arenaRank, arenaTitles, setNickname } from '../../data/arena';
import { BOT_NAMES } from '../../domain/arena/bots';
import { nicknameIssue, tidyNickname } from '../../domain/arena/fairness';
import { checkNickname, setNickname as setServerNickname } from '../../services/arena-net';
import { arenaStory } from '../../i18n/arena-story.de';
import { arenaUi as text } from '../../i18n/arena.de';
import { Button } from '../components/base';
import { toast } from '../components/overlay';
import { RankCrest } from './Crest';
import { ArenaTop } from './parts';

type Problem = keyof typeof text.name.problems;

const problemOf = (detail: string | undefined): Problem => (detail && detail in text.name.problems ? (detail as Problem) : 'other');

export function NameView() {
  const profile = arenaProfile.value;
  const { step } = arenaRank.value;
  const [value, setValue] = useState(profile.nickname);
  const [remote, setRemote] = useState<Problem>();
  const [busy, setBusy] = useState(false);
  const tidy = tidyNickname(value);
  const changed = tidy !== profile.nickname;
  // Nothing to complain about before the first letters are typed.
  const local = value ? nicknameIssue(value, BOT_NAMES) : undefined;
  const problem = local ?? remote;
  const online = !!account.value;
  const title = profile.title && arenaTitles.value.includes(profile.title) ? arenaStory.titles[profile.title] : undefined;

  useEffect(() => {
    setRemote(undefined);
    if (!online || !changed || !tidy || nicknameIssue(tidy, BOT_NAMES)) return;
    // An answer for an older spelling must not block the name that stands in the field now.
    let current = true;
    const timer = setTimeout(() => {
      void checkNickname(tidy).then((answer) => {
        if (current && !answer.ok && answer.reason === 'rejected') setRemote(problemOf(answer.detail));
      });
    }, 600);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [tidy, online, changed]);

  const save = async (event: Event) => {
    event.preventDefault();
    const issue = nicknameIssue(value, BOT_NAMES);
    if (issue) return setRemote(issue);
    setBusy(true);
    try {
      let checked = false;
      if (online) {
        // The server decides first: a name it refuses is not kept on the phone either.
        const answer = await setServerNickname(tidy);
        if (answer.ok) checked = true;
        else if (answer.reason === 'rejected') return setRemote(problemOf(answer.detail));
      }
      const refused = await setNickname(tidy);
      if (refused) return setRemote(refused);
      toast(checked || !online ? text.name.saved : text.name.savedLocal);
      back('arena');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ArenaTop title={text.nav.name} />
      <section class="panel ar-plate-preview">
        <RankCrest tier={step.tier.key} division={step.division} size={64} />
        <span>
          <strong class={tidy ? '' : 'empty'}>{tidy || text.name.placeholder}</strong>
          <span class="voice">{title ?? step.label}</span>
        </span>
      </section>
      <p class="voice ar-lead">{text.name.lead}</p>

      <form class="ar-name-form" onSubmit={save}>
        <label for="ar-nick">{text.name.label}</label>
        <input
          id="ar-nick"
          class={problem ? 'bad' : ''}
          value={value}
          placeholder={text.name.placeholder}
          maxLength={16}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          aria-invalid={!!problem}
          aria-describedby="ar-nick-note"
          onInput={(e) => setValue(e.currentTarget.value)}
        />
        <p id="ar-nick-note" class={`small ${problem ? 'bad' : 'muted'}`} aria-live="polite">
          {problem ? text.name.problems[problem] : text.name.rules}
        </p>
        <Button type="submit" variant="primary" block disabled={busy || !tidy || !changed || !!problem}>
          {busy ? text.name.checking : text.name.save}
        </Button>
      </form>
      <p class="ar-fine">{text.name.once}</p>
    </>
  );
}
