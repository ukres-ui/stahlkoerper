/** The saying of the day in the narrator voice, with who said it quietly below. Same for everybody on the same day. */
import { derived } from '../../data/store';
import { quoteOfDay } from '../../domain/quotes';
import { heute } from '../../i18n/heute.v2.de';
import '../design/quote.css';

export function DailyQuote() {
  const quote = quoteOfDay(derived.value.today);
  // Long sayings get a little less size so they stay within about three lines.
  const size = quote.text.length > 150 ? ' long' : quote.text.length > 100 ? ' mid' : '';
  return (
    <figure class="dq" aria-label={heute.quote}>
      <blockquote class={`dq-text voice${size}`}>
        <p lang={quote.lang}>{`„${quote.text}“`}</p>
      </blockquote>
      <figcaption class="dq-by">
        <span class="dq-who">
          <span class="dq-author">{quote.author}</span>
          {quote.source && <span class="dq-source">{quote.source}</span>}
        </span>
      </figcaption>
    </figure>
  );
}
