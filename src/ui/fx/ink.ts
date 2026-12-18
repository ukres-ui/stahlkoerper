/** Colours for canvas drawings (confetti, dust, cards): read from the theme variables, so light and dark both work. */

export const cssVar = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export interface Ink {
  bg: string;
  text: string;
  muted: string;
  line: string;
  lineStrong: string;
}

export function ink(): Ink {
  return { bg: cssVar('--bg'), text: cssVar('--text'), muted: cssVar('--muted'), line: cssVar('--line'), lineStrong: cssVar('--line-strong') };
}

/** Grey steps for flakes: the text colour, the muted one and the strong hairline. */
export const greys = (): string[] => {
  const { text, muted, lineStrong } = ink();
  return [text, muted, lineStrong, text, muted];
};
