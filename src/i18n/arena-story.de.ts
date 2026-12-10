/**
 * Story texts of the arena: bosses, their phases, the small enemies, titles and the rules of the formats in words.
 * Keyed by the ids of domain/arena (bosses.ts, rewards.ts, formats.ts). Screen texts of the arena pages do not
 * belong here.
 */

export interface BossText {
  /** Two or three sentences shown before the fight. */
  story: string;
  /** What the boss says when the fight starts. */
  taunt: string;
  /** Shown after the victory. */
  defeated: string;
}

export interface PhaseText {
  name: string;
  /** One line that says what to do. */
  hint: string;
}

export const arenaStory = {
  /** Name of the campaign and its opening lines. */
  campaign: {
    title: 'Die Tiefe Schmiede',
    intro:
      'Unter der alten Schmiede liegt eine zweite, viel ältere. Dort unten ist das Feuer nie ausgegangen, und was es geschmiedet hat, will nicht mehr zurück an den Amboss. Stufe für Stufe geht es hinab, bis zu dem, der den ersten Hammer hob.',
    finished: 'Die Tiefe Schmiede ist still. Das Feuer brennt jetzt für dich.',
  },

  bosses: {
    boss1: {
      story:
        'Was beim Schmieden abfällt, landet auf der Halde. Irgendwann hat sich die Schlacke dort zusammengerottet und kriecht seitdem durch die Kohlen. Der Schlackenkriecher ist langsam, aber wo die Kruste aufbricht, glüht es noch.',
      taunt: 'Kchhh … noch warm … noch hungrig …',
      defeated: 'Die Schlacke erkaltet und zerfällt. Der Weg nach unten ist frei.',
    },
    boss2: {
      story:
        'Er hat einmal das Tor der Schmiede bewacht. Dann stieg das Wasser, und niemand kam, um ihn abzulösen. Jetzt steht der Rostritter in der überfluteten Halle, und der Rost frisst sich zurück in jede Lücke, die du ihm lässt.',
      taunt: 'Niemand … passiert … das Tor.',
      defeated: 'Die Rüstung fällt in sich zusammen. Darin war schon lange keiner mehr.',
    },
    boss3: {
      story:
        'Die Gießerei darunter ist mit Ketten verschlossen, jedes Glied so dick wie ein Arm. Der Kettenwächter trägt die Schlüssel nicht bei sich: Er ist das Schloss. Wer stehen bleibt, bekommt die Haken zu spüren.',
      taunt: 'Kein Glied reißt. Keines.',
      defeated: 'Das letzte Glied springt auf. Die Ketten rasseln zu Boden.',
    },
    boss4: {
      story:
        'Tief im Schacht atmet etwas. Die Blasebalg-Bestie hat einst das große Feuer angefacht, jetzt bläst sie Funkenstürme durch die Gänge. Lass sie nicht Luft holen, sonst kommt sie wieder zu Kräften.',
      taunt: 'Hhhhhh … FFFFFF!',
      defeated: 'Ein letztes Pfeifen, dann fällt der Balg zusammen. Es wird still im Schacht.',
    },
    boss5: {
      story:
        'In der großen Esse wohnt der, dem sie alle ihr Feuer verdanken. Der Essendämon ist aus Kohle und Flamme, und in seiner Brust sitzt ein Kern aus Weißglut. Nur saubere Schläge kommen durch die Hitze.',
      taunt: 'Komm näher. Ich wärme dich.',
      defeated: 'Die Flammen sinken in die Glut zurück. Die Esse gehört wieder der Schmiede.',
    },
    boss6: {
      story:
        'Die Halle ist so hoch wie ein Dom, und in ihrer Mitte steht einer mit einem Amboss als Kopf. Der Amboss-Riese hat jeden Hammerschlag der Welt eingesteckt und keinen vergessen. Wenn du zögerst, schlägt er zurück.',
      taunt: 'Schlag zu. Ich habe Zeit.',
      defeated: 'Ein Riss läuft durch den schwarzen Stahl. Der Riese kniet, dann liegt er.',
    },
    boss7: {
      story:
        'Ihre Rüstung besteht aus hundert Klingen, ihre Krone aus Dolchen. Die Klingenkönigin hat jede Waffe behalten, die je in der Tiefe geschmiedet wurde. Sie ist schnell, sie ist kalt, und sie verzeiht keine Pause.',
      taunt: 'Wie stumpf du bist. Das ändern wir.',
      defeated: 'Die Klingen fallen wie Regen. Sie nickt dir zu und geht.',
    },
    boss8: {
      story:
        'Ganz unten, vor dem Vulkan, steht der Erste. Der Urschmied hat den ersten Hammer gehoben und das Feuer in die Welt gebracht, sein Bart ist flüssiges Metall. Er prüft nicht, ob du stark bist. Er prüft, ob du aufhörst.',
      taunt: 'Zeig mir, woraus du gemacht bist.',
      defeated: 'Der Urschmied senkt den Hammer und reicht ihn dir. Du bist aus Stahl.',
    },
  } as Record<string, BossText>,

  /** What each kind of phase means, for a small rule line under the life bar. */
  phaseKinds: {
    plain: 'Jede Wiederholung trifft.',
    glut: 'Saubere Wiederholungen treffen doppelt.',
    hammer: 'Nicht stehen bleiben: Bei langer Pause schlägt er zurück.',
    rost: 'Nicht stehen bleiben: Bei langer Pause heilt er sich.',
    sturm: 'Saubere treffen doppelt, lange Pausen kosten Herzen.',
  },

  phases: {
    'b1-kruste': { name: 'Kruste', hint: 'Brich die Kruste auf. Lass dir Zeit.' },
    'b1-glut': { name: 'Glut', hint: 'Jetzt glüht er: Saubere Wiederholungen treffen doppelt.' },
    'b2-rostpanzer': { name: 'Rostpanzer', hint: 'Schlag den Rost ab, eine nach der anderen.' },
    'b2-rostfrass': { name: 'Rostfraß', hint: 'Pausierst du zu lange, wächst der Rost nach.' },
    'b3-ketten': { name: 'Ketten', hint: 'Zerr an den Ketten. Bleib dran.' },
    'b3-kettenhagel': { name: 'Kettenhagel', hint: 'Bei langen Pausen fliegen die Haken.' },
    'b3-letztes-glied': { name: 'Letztes Glied', hint: 'Saubere treffen doppelt. Nicht nachlassen.' },
    'b4-luftholen': { name: 'Luftholen', hint: 'Lass sie nicht verschnaufen, sonst erholt sie sich.' },
    'b4-funkensturm': { name: 'Funkensturm', hint: 'Sauber durch den Sturm: doppelter Schaden.' },
    'b4-atemnot': { name: 'Atemnot', hint: 'Sie japst. Kurze Pausen, dann weiter.' },
    'b5-glut': { name: 'Glut', hint: 'Nur saubere Schläge kommen richtig durch.' },
    'b5-flammenwand': { name: 'Flammenwand', hint: 'Hinter der Wand heilt er. Bleib in Bewegung.' },
    'b5-weissglut': { name: 'Weißglut', hint: 'Der Kern liegt frei. Sauber und ohne lange Pause.' },
    'b6-hammerschlag': { name: 'Hammerschlag', hint: 'Zögerst du, schlägt er zurück.' },
    'b6-amboss': { name: 'Amboss', hint: 'Er richtet sich wieder auf, wenn du wartest.' },
    'b6-schmiedefeuer': { name: 'Schmiedefeuer', hint: 'Letzte Hitze: sauber und zügig.' },
    'b7-klingentanz': { name: 'Klingentanz', hint: 'Schnell bleiben, sonst trifft sie.' },
    'b7-spiegelstahl': { name: 'Spiegelstahl', hint: 'Jede lange Pause schließt ihre Rüstung wieder.' },
    'b7-tausend-klingen': { name: 'Tausend Klingen', hint: 'Jetzt alles: sauber, zügig, kaum Pause.' },
    'b8-urfeuer': { name: 'Urfeuer', hint: 'Sauber treffen und nicht stehen bleiben.' },
    'b8-sternenhammer': { name: 'Sternenhammer', hint: 'Er heilt und schlägt. Nur kurze Atempausen.' },
    'b8-letzte-schmiede': { name: 'Letzte Schmiede', hint: 'Das Ende. Hör nicht auf.' },
    'm-skelett': { name: 'Klappern', hint: 'Ein paar Wiederholungen, dann fällt es auseinander.' },
    'm-glutkaefer': { name: 'Schwarm', hint: 'Schnell sein. Saubere erwischen zwei auf einmal.' },
    'm-golem': { name: 'Schlacke', hint: 'Zäh. Wartest du zu lange, wächst er nach.' },
    'm-schrottwicht': { name: 'Gezeter', hint: 'Bleibst du stehen, zwickt er.' },
  } as Record<string, PhaseText>,

  minions: {
    skelett: { name: 'Klapperskelett', about: 'Alte Gesellen, die das Hämmern nicht lassen können. Klappern mehr, als sie taugen.' },
    glutkaefer: { name: 'Glutkäfer', about: 'Kommen im Schwarm aus der Asche. Klein, flink und schnell erledigt, wenn du flott bist.' },
    golem: { name: 'Schlackengolem', about: 'Ein Brocken aus erkalteter Schlacke. Langsam, aber er setzt sich immer wieder zusammen.' },
    schrottwicht: { name: 'Schrottwicht', about: 'Wohnt im Altmetall und klaut dir die Pause. Zwickt, sobald du stehen bleibst.' },
  } as Record<string, { name: string; about: string }>,

  titles: {
    boss1: 'Schlackenbrecher',
    boss2: 'Rostlöser',
    boss3: 'Kettensprenger',
    boss4: 'Sturmbändiger',
    boss5: 'Glutläufer',
    boss6: 'Riesenfäller',
    boss7: 'Klingenmeister',
    boss8: 'Erbe des Urschmieds',
    'rank-silber': 'Silberschmied',
    'rank-gold': 'Goldschmied',
    'rank-platin': 'Platinhand',
    'rank-titan': 'Titan',
    'rank-legende': 'Legende der Schmiede',
    'wins-10': 'Duellant',
    'wins-50': 'Arenakämpfer',
    'wins-200': 'Arenameister',
    'streak-5': 'Fünf am Stück',
    'streak-10': 'Unbesiegt',
    'bravo-25': 'Sauberer Stahl',
    'sprint-40': 'Blitzhammer',
    'marathon-50': 'Dauerbrenner',
    'league-podium': 'Auf dem Treppchen',
    'league-first': 'Wochensieger',
  } as Record<string, string>,

  /** The three formats in one line each, matching the rules in domain/arena/formats.ts. */
  formats: {
    sprint: { name: 'Sprint', rule: '60 Sekunden. Wer mehr schafft, gewinnt. Die Uhr läuft auch in der Pause.' },
    marathon: { name: 'Marathon', rule: 'Wer länger durchhält. Mehr als 6 Sekunden Pause, und du bist raus. Es zählt deine Zahl beim Ausscheiden.' },
    race: { name: 'Wettlauf', rule: 'Wer zuerst 25 hat. Pausen sind frei, spätestens nach 4 Minuten ist Schluss.' },
  },

  /** The Bravo rule in words. */
  bravo: {
    shout: 'Bravo!',
    rule: 'Tief runter, Körper gerade, gleichmäßiges Tempo: Für eine sehr saubere Wiederholung gibt es eine extra. Frühestens jede fünfte und höchstens alle 8 Sekunden.',
  },

  /** Rules of a rated duel in words. */
  fairness: 'Im Kampf zählt die Kamera streng, für alle gleich. Kein +1, kein −1, keine Eingabe von Hand.',
};
