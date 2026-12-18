import type { Quote } from './quotes';

/**
 * Sayings of documented athletes and coaches. Each one is word for word from a dated interview, speech, advert or
 * press conference (checked against the page, see .sim/quotes-athletes.md, private). Spoken in German: the German
 * wording. Spoken in English: the English wording, marked `lang: 'en'`, never translated by us.
 */
export const SPORT_QUOTES: readonly Quote[] = [
  {
    text: 'Für mich ist ein Gewinner nicht jemand, der ständig gewinnt – die kenne ich überhaupt nicht – sondern derjenige, der es ständig versucht.',
    author: 'Jürgen Klopp',
    source: 'Interview mit SPORT1, 2022',
  },
  {
    text: 'I’ve failed over and over and over again in my life. And that is why I succeed.',
    lang: 'en',
    author: 'Michael Jordan',
    source: 'Nike-Werbespot „Failure“, 1997',
  },
  {
    text: 'Ich habe mich im Endeffekt durchgebissen und im zweiten Jahr war schon alles viel besser.',
    author: 'Dirk Nowitzki',
    source: 'Interview mit dem Nordkurier, 2014',
  },
  {
    text: 'Wenn ich die Wahl hätte zwischen einem müden Körper und einem müden Geist, dann würde ich den müden Körper nehmen. Denn ein wacher Geist, der hoch motiviert ist, kann auch aus einem müden Körper sehr viel rausholen.',
    author: 'Malaika Mihambo',
    source: 'Interview mit dem Apotheken Magazin, 2022',
  },
  {
    text: 'Pressure is a privilege.',
    lang: 'en',
    author: 'Billie Jean King',
    source: 'Titel ihres Buchs, 2008',
  },
  {
    text: 'Ich war zu verkrampft, ich hatte nur an Gold gedacht.',
    author: 'Fabian Hambüchen',
    source: 'Interview mit der Abendzeitung, 2008',
  },
  {
    text: 'I can tell people that no human is limited.',
    lang: 'en',
    author: 'Eliud Kipchoge',
    source: 'Pressekonferenz nach dem Marathon unter zwei Stunden, Wien 2019',
  },
  {
    text: 'Ich möchte nicht nur ein guter Weitspringer im paralympischen Bereich sein, sondern der beste Weitspringer überhaupt. Das ist meine Motivation, warum ich noch weitermache.',
    author: 'Markus Rehm',
    source: 'Interview mit SPORT1, 2021',
  },
  {
    text: 'True heroism is remarkably sober, very undramatic. It is not the urge to surpass all others at whatever cost, but the urge to serve others at whatever cost.',
    lang: 'en',
    author: 'Arthur Ashe',
    source: 'Abschlussrede an der Ohio Wesleyan University, 1991',
  },
  {
    text: 'Ich hatte als Kind nicht das Ziel, Weltmeister zu werden. Das war einfach ein Traum.',
    author: 'Philipp Lahm',
    source: 'Interview mit dem Apotheken Magazin, 2022',
  },
  {
    text: 'Ich habe gemerkt, wie die Welt so tickt, aber auch gelernt mit Druck und Scheitern umzugehen.',
    author: 'Britta Steffen',
    source: 'Interview mit der taz, 2021',
  },
  {
    text: 'I hated every minute of it. But I said to myself, ‘Suffer now, and live the rest of your life as a champion.’',
    lang: 'en',
    author: 'Muhammad Ali',
    source: 'Newsweek, 1978, über sein Training',
  },
  {
    text: 'Es war schon immer Teil meiner Einstellung, mich nicht auf meinen Namen und meine bisherigen Erfolge zu verlassen.',
    author: 'Fabian Hambüchen',
    source: 'Interview mit t-online, 2015',
  },
  {
    text: 'The truth is, whatever game you play in life, sometimes, you’re going to lose a point, a match, a season, a job.',
    lang: 'en',
    author: 'Roger Federer',
    source: 'Abschlussrede am Dartmouth College, 2024',
  },
];
