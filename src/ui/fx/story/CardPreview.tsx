/** The final card: what is shown here is exactly the picture that gets shared. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { common } from '../../../i18n/de';
import { story as text } from '../../../i18n/story.de';
import { Button } from '../../components/base';
import { drawStoryCard, shareStoryCard, type StoryCard } from '../../share/card';

export function CardPreview({ card, onDone }: { card: StoryCard; onDone: () => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement>();

  useEffect(() => {
    let gone = false;
    void drawStoryCard(card).then((drawn) => {
      if (gone) return;
      drawn.setAttribute('role', 'img');
      drawn.setAttribute('aria-label', text.end.alt);
      holder.current?.replaceChildren(drawn);
      setCanvas(drawn);
    });
    return () => {
      gone = true;
    };
  }, [card]);

  return (
    <>
      <div class="bz-card" ref={holder} />
      <div class="bz-actions">
        <Button variant="primary" icon="share" block disabled={!canvas} onClick={() => canvas && void shareStoryCard(canvas)}>
          {text.end.share}
        </Button>
        <Button block onClick={onDone}>
          {common.done}
        </Button>
      </div>
    </>
  );
}
