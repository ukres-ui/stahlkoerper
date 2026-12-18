import type { Quote } from './quotes';

/** The list of sayings. Only real, checked quotes; see .sim/quotes-sources.md (private) for where each one was checked. */
export const QUOTE_DATA: readonly Quote[] = [
  {
    text: 'Es ist nicht genug zu wissen, man muss auch anwenden; es ist nicht genug zu wollen, man muss auch tun.',
    author: 'Johann Wolfgang von Goethe',
    source: 'Wilhelm Meisters Lehrjahre',
  },
];
