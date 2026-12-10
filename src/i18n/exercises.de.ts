/** German texts of the exercise catalogue: name, short description, technique cues, common mistakes. */
import type { ExerciseId, Muscle, ExerciseFamily } from '../domain/exercises';

export interface ExerciseText {
  name: string;
  desc: string;
  cues: string[];
  mistakes: string[];
}

const x = (name: string, desc: string, cues: string[], mistakes: string[]): ExerciseText => ({ name, desc, cues, mistakes });

export const exerciseText: Record<ExerciseId, ExerciseText> = {
  pushup_wall: x(
    'Wand-Liegestütz',
    'Der sanfteste Einstieg: im Stehen gegen die Wand. Gut zum Lernen der Körperspannung.',
    ['Körper vom Kopf bis zur Ferse gerade', 'Ellbogen etwa 45 Grad vom Körper', 'Ganze Handfläche an der Wand'],
    ['Po bleibt hinten stehen', 'Ellbogen zeigen weit nach außen', 'Nur der Kopf geht zur Wand'],
  ),
  pushup_incline: x(
    'Liegestütz erhöht',
    'Hände auf Tisch, Bank oder Fensterbrett. Je höher, desto leichter.',
    ['Hände auf stabiler Fläche, die nicht wegrutscht', 'Rumpf fest wie ein Brett', 'Brust zur Kante führen'],
    ['Wackelige Unterlage', 'Hüfte knickt ein', 'Halbe Bewegung'],
  ),
  pushup_knee: x(
    'Liegestütz auf Knien',
    'Wie der normale Liegestütz, aber auf den Knien. Die Linie von Knie bis Kopf bleibt gerade.',
    ['Linie von Knie bis Kopf gerade', 'Hände etwas breiter als die Schultern', 'Brust fast bis zum Boden'],
    ['Hüfte bleibt hochgestreckt', 'Kinn schiebt nach vorn', 'Nur halb herunter'],
  ),
  pushup_std: x(
    'Liegestütz',
    'Der Klassiker und das Ziel dieser App: Brust, Trizeps, Schultern und Rumpf arbeiten zusammen.',
    ['Hände etwas breiter als die Schultern', 'Bauch und Po anspannen', 'Brust bis eine Faust über dem Boden', 'Oben die Arme ganz strecken'],
    ['Hüfte hängt durch', 'Ellbogen im 90-Grad-Winkel nach außen', 'Bewegung nur halb'],
  ),
  pushup_wide: x(
    'Breiter Liegestütz',
    'Hände weit außen, die Brust trägt mehr Last.',
    ['Hände deutlich außerhalb der Schultern', 'Finger leicht nach außen drehen', 'Rumpf fest'],
    ['So breit, dass die Schultern ziehen', 'Hüfte hängt', 'Zu schnell'],
  ),
  pushup_diamond: x(
    'Diamant-Liegestütz',
    'Hände eng unter der Brust. Fordert vor allem den Trizeps.',
    ['Daumen und Zeigefinger bilden eine Raute', 'Ellbogen nah am Körper', 'Brust zu den Händen'],
    ['Ellbogen weit nach außen', 'Hände unter dem Gesicht', 'Rumpf dreht sich'],
  ),
  pushup_decline: x(
    'Liegestütz Füße erhöht',
    'Füße auf Stuhl oder Sofa. Mehr Gewicht auf Schultern und oberer Brust.',
    ['Füße auf stabiler Erhöhung', 'Kein Hohlkreuz, Bauch fest', 'Blick knapp vor die Hände'],
    ['Hohlkreuz', 'Stuhl rutscht weg', 'Kopf taucht zuerst ab'],
  ),
  pushup_archer: x(
    'Bogenschützen-Liegestütz',
    'Ein Arm beugt, der andere bleibt lang zur Seite. Vorstufe zum einarmigen Liegestütz.',
    ['Hände sehr breit', 'Gewicht über den beugenden Arm schieben', 'Hüfte bleibt gerade'],
    ['Hüfte dreht mit', 'Gestreckter Arm beugt ein', 'Zu früh geübt'],
  ),
  pushup_pseudo: x(
    'Pseudo-Planche-Liegestütz',
    'Hände auf Hüfthöhe, Körper nach vorn gelehnt. Sehr schwer für Schultern und Rumpf.',
    ['Hände auf Höhe der unteren Rippen', 'Schultern vor die Hände schieben', 'Rücken leicht rund, Po fest'],
    ['Vorlage geht beim Tiefgehen verloren', 'Handgelenke nicht aufgewärmt', 'Hüfte hängt'],
  ),
  dip_chair: x(
    'Dips am Stuhl',
    'Hände hinter dir auf der Sitzfläche, Hintern vor dem Stuhl absenken.',
    ['Stuhl steht fest an der Wand', 'Ellbogen zeigen nach hinten', 'Schultern weg von den Ohren'],
    ['Zu tief mit schmerzender Schulter', 'Ellbogen zur Seite', 'Stuhl rutscht'],
  ),
  dip_bar: x(
    'Dips am Barren',
    'Am Barren oder an zwei stabilen Stangen. Stark für Trizeps und untere Brust.',
    ['Schultern unten halten', 'Bis die Oberarme waagerecht sind', 'Kontrolliert hochdrücken'],
    ['Schultern ziehen hoch', 'Mit Schwung', 'Zu tief ohne Kraft dafür'],
  ),
  plank: x(
    'Unterarmstütz',
    'Halten auf Unterarmen und Zehen. Trainiert die Körperspannung, die du für 100 Liegestütze brauchst.',
    ['Ellbogen unter den Schultern', 'Becken auf einer Linie', 'Bauchnabel nach innen', 'Ruhig weiteratmen'],
    ['Po zu hoch', 'Rücken hängt durch', 'Luft anhalten'],
  ),
  plank_knee: x(
    'Unterarmstütz auf Knien',
    'Die leichtere Planke für den Anfang.',
    ['Linie von Knie bis Kopf', 'Rücken gerade', 'Weiteratmen'],
    ['Po zu hoch', 'Kopf hängt', 'Schultern vor den Ellbogen'],
  ),
  plank_reach: x(
    'Planke mit Arm-Heben',
    'Aus der Planke abwechselnd einen Arm nach vorn strecken, ohne zu wackeln.',
    ['Füße etwas breiter', 'Becken ruhig halten', 'Langsam wechseln'],
    ['Hüfte dreht', 'Zu schnell', 'Schulter sackt ein'],
  ),
  plank_side: x(
    'Seitstütz',
    'Auf einem Unterarm seitlich halten. Trainiert die seitlichen Bauchmuskeln.',
    ['Ellbogen unter der Schulter', 'Hüfte oben', 'Kopf in Verlängerung der Wirbelsäule'],
    ['Hüfte sinkt', 'Oberkörper kippt nach vorn', 'Nur eine Seite trainiert'],
  ),
  crunch: x(
    'Crunch',
    'Kurzer Weg: die Rippen Richtung Becken ziehen.',
    ['Kinn weg von der Brust', 'Rippen zum Becken', 'Unterer Rücken bleibt liegen'],
    ['Am Kopf ziehen', 'Mit Schwung', 'Ganz aufsetzen'],
  ),
  crunch_bicycle: x(
    'Fahrrad-Crunch',
    'Ellbogen zum gegenüberliegenden Knie, im ruhigen Wechsel.',
    ['Langsam', 'Schulter dreht zum Gegenknie', 'Gestrecktes Bein knapp über dem Boden'],
    ['Nur die Ellbogen bewegen', 'Hektisch', 'Rücken hebt ab'],
  ),
  legraise: x(
    'Beinheben',
    'Im Liegen die gestreckten Beine heben und langsam senken.',
    ['Lendenwirbelsäule am Boden', 'Beine langsam ablassen', 'Hände neben oder unter dem Po'],
    ['Hohlkreuz beim Senken', 'Mit Schwung', 'Beine fallen lassen'],
  ),
  legraise_bent: x(
    'Beinheben gebeugt',
    'Wie Beinheben, aber mit gebeugten Knien. Schont den Rücken.',
    ['Knie im 90-Grad-Winkel', 'Rücken flach', 'Langsam senken'],
    ['Hohlkreuz', 'Zu schnell', 'Knie schnellen zur Brust'],
  ),
  hanging_kneeraise: x(
    'Kniehebe im Hängen',
    'An der Stange hängen und die Knie zur Brust ziehen.',
    ['Nicht schwingen', 'Becken leicht einrollen', 'Kontrolliert ablassen'],
    ['Schwung holen', 'Schultern passiv hängen lassen', 'Nur die Füße bewegen'],
  ),
  hanging_legraise: x(
    'Beinheben im Hängen',
    'Mit gestreckten Beinen an der Stange. Sehr anspruchsvoll.',
    ['Beine gestreckt', 'Kontrolliert', 'Schultern aktiv'],
    ['Pendeln', 'Hohlkreuz', 'Griff vergessen: Magnesium oder Handtuch hilft'],
  ),
  mountain: x(
    'Bergsteiger',
    'Aus der Liegestützposition die Knie abwechselnd zur Brust ziehen.',
    ['Hüfte tief', 'Schultern über den Händen', 'Schnelle, leichte Füße'],
    ['Po hüpft hoch', 'Hände zu weit vorn', 'Flach atmen'],
  ),
  deadbug: x(
    'Dead Bug',
    'Auf dem Rücken Gegenarm und Gegenbein strecken. Lehrt, den Rumpf zu halten.',
    ['Rücken flach am Boden', 'Gegenseite strecken', 'Beim Strecken ausatmen'],
    ['Hohlkreuz', 'Zu schnell', 'Gleiche Seite statt gekreuzt'],
  ),
  deadbug_weight: x(
    'Dead Bug mit Gewicht',
    'Dead Bug mit Hantel oder voller Flasche in den Händen.',
    ['Gewicht ruhig über der Brust beginnen', 'Rücken flach', 'Langsam'],
    ['Gewicht zu schwer', 'Hohlkreuz', 'Schwung'],
  ),
  hollow_hold: x(
    'Hollow Hold',
    'Schiffchen: Rücken am Boden, Schultern und Beine leicht abheben und halten.',
    ['Unterer Rücken drückt in den Boden', 'Arme neben die Ohren oder am Körper', 'Beine so tief, wie der Rücken unten bleibt'],
    ['Hohlkreuz', 'Kinn auf der Brust', 'Luft anhalten'],
  ),
  twist_russian: x(
    'Russische Drehung',
    'Im Sitzen leicht zurücklehnen und den Oberkörper von Seite zu Seite drehen.',
    ['Rücken lang', 'Drehung aus dem Brustkorb', 'Ruhiges Tempo'],
    ['Runder Rücken', 'Nur die Arme bewegen', 'Zu hektisch'],
  ),
  ab_wheel: x(
    'Bauchroller',
    'Auf den Knien nach vorn rollen und mit Bauchkraft zurück.',
    ['Po und Bauch fest', 'Nur so weit, wie der Rücken gerade bleibt', 'Langsam zurück'],
    ['Hohlkreuz', 'Zu weit am Anfang', 'Aus den Armen ziehen'],
  ),
  squat: x(
    'Kniebeuge',
    'Hüfte nach hinten und unten, als würdest du dich setzen.',
    ['Füße schulterbreit', 'Knie in Zehenrichtung', 'Rumpf aufrecht', 'Fersen bleiben unten'],
    ['Knie knicken nach innen', 'Fersen heben ab', 'Runder Rücken'],
  ),
  squat_box: x(
    'Kniebeuge zur Bank',
    'Bis zum Stuhl absenken und sofort wieder hoch. Gibt Sicherheit bei der Tiefe.',
    ['Leicht hinsetzen, sofort aufstehen', 'Knie in Zehenrichtung', 'Brust bleibt offen'],
    ['Plumpsen', 'Mit Schwung hochwippen', 'Stuhl rutscht'],
  ),
  squat_jump: x(
    'Sprungkniebeuge',
    'Aus der Kniebeuge explosiv abspringen.',
    ['Weich landen', 'Über die Fußballen abrollen', 'Knie stabil'],
    ['Harte Landung', 'Knie nach innen', 'Zu viele Sprünge auf hartem Boden'],
  ),
  squat_pistol_assist: x(
    'Einbeinige Kniebeuge mit Halt',
    'Auf einem Bein, mit der Hand an Türrahmen oder Stuhl.',
    ['Nur leicht festhalten', 'Anderes Bein nach vorn', 'Ferse unten'],
    ['Am Griff hochziehen', 'Knie knickt ein', 'Zu tief ohne Kontrolle'],
  ),
  lunge: x(
    'Ausfallschritt',
    'Großer Schritt, hinteres Knie fast bis zum Boden.',
    ['Oberkörper aufrecht', 'Vorderes Knie über dem Fuß', 'Aus der vorderen Ferse drücken'],
    ['Schritt zu kurz', 'Knie schiebt weit über die Zehen', 'Wackeln durch schmalen Stand'],
  ),
  lunge_walk: x(
    'Gehender Ausfallschritt',
    'Ausfallschritte nacheinander durch den Raum.',
    ['Große Schritte', 'Rumpf aufrecht', 'Hüftbreit aufsetzen'],
    ['Hektik', 'Knie knallt auf den Boden', 'Oberkörper kippt'],
  ),
  glute_bridge: x(
    'Gesäßbrücke',
    'Rückenlage, Füße auf, Becken nach oben drücken.',
    ['Becken hoch, Rippen unten', 'Oben Po anspannen', 'Füße nah am Po'],
    ['Hohlkreuz statt Hüftstreckung', 'Knie fallen auseinander', 'Nur aus dem Rücken'],
  ),
  bridge_single: x(
    'Einbeinige Gesäßbrücke',
    'Brücke auf einem Bein, das andere gestreckt.',
    ['Becken waagerecht', 'Ferse drückt in den Boden', 'Oben kurz halten'],
    ['Becken kippt', 'Zu schnell', 'Schwung aus dem freien Bein'],
  ),
  db_goblet_squat: x(
    'Kniebeuge mit Hantel vor der Brust',
    'Hantel nah an der Brust halten und tief beugen.',
    ['Gewicht eng am Körper', 'Ellbogen innen an den Knien vorbei', 'Aufrecht bleiben'],
    ['Gewicht zu weit weg', 'Fersen heben', 'Runder Rücken'],
  ),
  db_lunge: x(
    'Ausfallschritt mit Hanteln',
    'Ausfallschritte mit Zusatzgewicht in beiden Händen.',
    ['Arme lang', 'Schultern zurück', 'Kontrollierte Schritte'],
    ['Zu schwer', 'Oberkörper nach vorn', 'Knie nach innen'],
  ),
  kb_swing: x(
    'Kettlebell-Schwung',
    'Aus der Hüfte schwingen, nicht aus den Armen.',
    ['Rücken gerade', 'Hüfte schnell nach vorn', 'Kugel nur bis Brusthöhe'],
    ['Kniebeuge statt Hüftbeuge', 'Mit den Armen heben', 'Runder Rücken'],
  ),
  wall_sit: x(
    'Wandsitzen',
    'Rücken an die Wand, Knie im rechten Winkel, und dann sitzen bleiben. Brennt in den Oberschenkeln.',
    ['Rücken und Kopf an der Wand', 'Knie im rechten Winkel, direkt über den Füßen', 'Gewicht auf den Fersen, ruhig weiteratmen'],
    ['Zu hoch sitzen', 'Hände drücken auf die Oberschenkel', 'Knie fallen nach innen'],
  ),
  pullup: x(
    'Klimmzug',
    'An der Stange hochziehen, bis das Kinn darüber ist.',
    ['Schulterblätter zuerst nach unten', 'Ellbogen zu den Rippen', 'Kontrolliert ablassen'],
    ['Schwingen', 'Nur halb ablassen', 'Schultern bei den Ohren'],
  ),
  row_inverted: x(
    'Rudern unter dem Tisch',
    'Unter einem sehr stabilen Tisch oder einer Stange die Brust hochziehen.',
    ['Tisch vorher prüfen', 'Körper gerade', 'Schulterblätter zusammen'],
    ['Tisch kippt: nie ungeprüft nutzen', 'Hüfte hängt', 'Nur aus den Armen'],
  ),
  pullup_wide: x(
    'Breiter Klimmzug',
    'Weiter Griff, mehr Arbeit für den breiten Rückenmuskel.',
    ['Nicht schwingen', 'Brust zur Stange', 'Voll aushängen mit aktiven Schultern'],
    ['Zu breiter Griff', 'Halbe Wiederholungen', 'Nacken streckt sich vor'],
  ),
  superman: x(
    'Superman',
    'Bauchlage, Arme und Beine leicht abheben. Stärkt den unteren Rücken.',
    ['Blick zum Boden', 'Nur wenige Zentimeter heben', 'Oben kurz halten'],
    ['Kopf in den Nacken', 'Ruckartig', 'Zu hoch'],
  ),
  towel_row: x(
    'Handtuch-Rudern',
    'Handtuch um eine geschlossene, stabile Tür oder einen Pfosten und den Körper heranziehen.',
    ['Handtuch sicher fixieren', 'Körper als Brett nach hinten lehnen', 'Schulterblätter zusammen'],
    ['Befestigung hält nicht', 'Hüfte knickt', 'Schwung'],
  ),
  db_row: x(
    'Rudern mit Hantel',
    'Vorgebeugt eine Hantel zur Hüfte ziehen.',
    ['Rücken gerade', 'Ellbogen nah am Körper', 'Zur Hüfte ziehen'],
    ['Oberkörper dreht', 'Runder Rücken', 'Zur Schulter reißen'],
  ),
  band_row: x(
    'Rudern mit Band',
    'Band fixieren oder um die Füße legen und heranziehen.',
    ['Aufrecht sitzen oder stehen', 'Ellbogen nach hinten', 'Kurz halten'],
    ['Schultern hochziehen', 'Mit dem Oberkörper wippen', 'Band nicht gesichert'],
  ),
  band_pullapart: x(
    'Band auseinanderziehen',
    'Band vor der Brust mit gestreckten Armen auseinanderziehen. Gut für die Schultern.',
    ['Arme fast gestreckt', 'Schulterblätter zusammen', 'Langsam zurück'],
    ['Hohlkreuz', 'Schultern hoch', 'Zu starkes Band'],
  ),
  db_floor_press: x(
    'Bankdrücken am Boden',
    'Auf dem Rücken zwei Hanteln hochdrücken.',
    ['Oberarme sanft ablegen', 'Handgelenke gerade', 'Über der Brust zusammenführen'],
    ['Ellbogen knallen auf den Boden', 'Handgelenke knicken', 'Zu schwer'],
  ),
  db_shoulder_press: x(
    'Schulterdrücken',
    'Hanteln von den Schultern über den Kopf drücken.',
    ['Bauch fest', 'Nicht ins Hohlkreuz', 'Oben fast gestreckt'],
    ['Hohlkreuz', 'Schwung aus den Beinen', 'Schmerz in der Schulter übergehen'],
  ),
  db_curl: x(
    'Bizeps-Curl',
    'Hanteln zu den Schultern beugen.',
    ['Ellbogen am Körper', 'Ohne Schwung', 'Langsam ablassen'],
    ['Oberkörper wippt', 'Ellbogen wandern nach vorn', 'Zu schwer'],
  ),
  burpee: x(
    'Burpee',
    'Hocke, Liegestützposition, zurück und strecken. Ganzer Körper und Puls.',
    ['Flüssige Bewegung', 'Rumpf in der Liegestützposition fest', 'Weich landen'],
    ['Durchhängen beim Zurückspringen', 'Hart landen', 'Zu schnell starten'],
  ),
  jumping_jack: x(
    'Hampelmann',
    'Beine auf und zu, Arme über den Kopf. Perfekt zum Aufwärmen.',
    ['Weich landen', 'Auf den Fußballen bleiben', 'Gleichmäßig atmen'],
    ['Auf den Fersen landen', 'Arme nur halb', 'Steife Knie'],
  ),
  high_knees: x(
    'Kniehebelauf',
    'Auf der Stelle laufen und die Knie hochziehen.',
    ['Knie bis Hüfthöhe', 'Arme mitnehmen', 'Leicht auf den Ballen'],
    ['Oberkörper lehnt zurück', 'Harte Schritte', 'Nur kleine Schritte'],
  ),
  skater: x(
    'Skater-Sprünge',
    'Seitliche Sprünge von einem Bein auf das andere.',
    ['Weich landen', 'Knie leicht gebeugt', 'Blick nach vorn'],
    ['Knie knickt ein', 'Zu weit ohne Halt', 'Rutschiger Boden'],
  ),
  run_easy: x(
    'Locker laufen',
    'Gesprächstempo. Die Basis für deine Ausdauer.',
    ['Du kannst noch ganze Sätze reden', 'Kurze Schritte', 'Locker in den Schultern'],
    ['Zu schnell loslaufen', 'Lange Schritte auf die Ferse', 'Jeden Tag ohne Pause'],
  ),
  run_tempo: x(
    'Tempolauf',
    'Etwas unangenehm, aber gleichmäßig durchhaltbar.',
    ['Erst warm laufen', 'Gleichmäßiges Tempo', 'Rhythmisch atmen'],
    ['Wie ein Sprint starten', 'Ohne Aufwärmen', 'Danach nicht auslaufen'],
  ),
  run_interval: x(
    'Intervalllauf',
    'Wechsel aus schnellen und lockeren Abschnitten.',
    ['Warm laufen', 'Schnell, aber kontrolliert', 'Locker in den Pausen'],
    ['Alles in der ersten Runde geben', 'Pausen auslassen', 'Zu oft pro Woche'],
  ),
  walk_brisk: x(
    'Zackig gehen',
    'Zügiges Gehen. Zählt voll als Ausdauer.',
    ['Große Schritte', 'Arme mitnehmen', 'Aufrecht'],
    ['Schlendern', 'Blick aufs Handy', 'Hohlkreuz'],
  ),
  rope: x(
    'Seilspringen',
    'Kleine Sprünge, das Seil kommt aus den Handgelenken.',
    ['Kleine Sprünge', 'Aus den Handgelenken drehen', 'Ellbogen am Körper'],
    ['Zu hoch springen', 'Aus den Armen schwingen', 'Auf hartem Boden barfuß'],
  ),
  bike: x(
    'Radfahren',
    'Draußen oder auf dem Heimtrainer.',
    ['Sattel passend einstellen', 'Runde Tritte', 'Locker im Oberkörper'],
    ['Sattel zu tief', 'Zu schwerer Gang', 'Ohne Helm auf der Straße'],
  ),
  rower: x(
    'Rudergerät',
    'Erst Beine, dann Rücken, dann Arme. Zurück in umgekehrter Reihenfolge.',
    ['Beine drücken zuerst', 'Rücken gerade', 'Ruhig zurückrollen'],
    ['Mit den Armen beginnen', 'Runder Rücken', 'Hektisches Vorrollen'],
  ),
  mob_arm_circles: x(
    'Armkreisen',
    'Große, ruhige Kreise vorwärts und rückwärts.',
    ['Klein beginnen, größer werden', 'Beide Richtungen', 'Rippen unten halten'],
    ['Ruckartig', 'Hohlkreuz', 'Nur eine Richtung'],
  ),
  mob_wrists: x(
    'Handgelenke aufwärmen',
    'Kreisen, beugen und strecken. Wichtig vor Liegestützen.',
    ['Langsam kreisen', 'Im Vierfüßlerstand sanft Gewicht verlagern', 'Finger spreizen'],
    ['Überspringen', 'In den Schmerz drücken', 'Zu schnell belasten'],
  ),
  mob_catcow: x(
    'Katze und Kuh',
    'Im Vierfüßlerstand den Rücken abwechselnd rund und hohl machen.',
    ['Mit der Atmung bewegen', 'Wirbel für Wirbel', 'Schultern locker'],
    ['Nur der Nacken bewegt sich', 'Zu schnell', 'Luft anhalten'],
  ),
  mob_hip_circles: x(
    'Hüftkreisen',
    'Große Kreise mit dem Becken in beide Richtungen.',
    ['Hände an die Hüfte', 'Oberkörper ruhig', 'Beide Richtungen'],
    ['Knie durchgedrückt', 'Winzige Kreise', 'Hektisch'],
  ),
  mob_lunge_rotation: x(
    'Ausfallschritt mit Drehung',
    'Tiefer Schritt, eine Hand zum Boden, den anderen Arm zur Decke drehen.',
    ['Vorderes Knie über dem Fuß', 'Blick der Hand folgen', 'Beide Seiten'],
    ['Ruckartig drehen', 'Hinteres Bein schlaff', 'Luft anhalten'],
  ),
  mob_child: x(
    'Kindhaltung',
    'Po zu den Fersen, Arme lang nach vorn. Entspannt den Rücken.',
    ['Tief in den Bauch atmen', 'Stirn ablegen', 'Schultern sinken lassen'],
    ['Verkrampfen', 'Zu kurz halten', 'Knie schmerzen übergehen'],
  ),
  mob_cobra: x(
    'Kobra',
    'Bauchlage, mit den Armen den Oberkörper sanft anheben.',
    ['Becken bleibt liegen', 'Schultern tief', 'Nur so weit wie angenehm'],
    ['In den Nacken fallen', 'Arme erzwingen die Höhe', 'Luft anhalten'],
  ),
  mob_chest: x(
    'Brust dehnen',
    'Unterarm am Türrahmen, Oberkörper sanft wegdrehen.',
    ['Ellbogen auf Schulterhöhe', 'Sanfter Zug', 'Beide Seiten'],
    ['Wippen', 'In den Schmerz', 'Schulter nach vorn rollen'],
  ),
  mob_hamstring: x(
    'Beinrückseite dehnen',
    'Ferse nach vorn aufstellen, mit geradem Rücken vorbeugen.',
    ['Rücken lang', 'Aus der Hüfte beugen', 'Ruhig atmen'],
    ['Runder Rücken', 'Wippen', 'Knie überstrecken'],
  ),
  mob_quad: x(
    'Oberschenkel dehnen',
    'Im Stehen die Ferse zum Po ziehen.',
    ['Knie zusammen', 'Becken aufrichten', 'Bei Bedarf festhalten'],
    ['Hohlkreuz', 'Knie zieht zur Seite', 'Zu stark ziehen'],
  ),
};

export const muscleName: Record<Muscle, string> = {
  chest: 'Brust',
  triceps: 'Trizeps',
  shoulders: 'Schultern',
  biceps: 'Bizeps',
  back: 'Rücken',
  lowerback: 'unterer Rücken',
  abs: 'Bauch',
  obliques: 'seitlicher Bauch',
  glutes: 'Po',
  quads: 'Oberschenkel vorn',
  hamstrings: 'Oberschenkel hinten',
  calves: 'Waden',
  hipflexors: 'Hüftbeuger',
  cardio: 'Kondition',
};

export const familyName: Record<ExerciseFamily, string> = {
  push: 'Drücken',
  core: 'Core',
  legs: 'Beine und Po',
  pull: 'Rücken',
  arms: 'Arme',
  cardio: 'Ausdauer',
  mobility: 'Beweglichkeit',
};

export const exerciseName = (id: string) => exerciseText[id as ExerciseId]?.name ?? id;
