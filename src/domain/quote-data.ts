import type { Quote } from './quotes';
import { SPORT_QUOTES } from './quote-sport';

/** The list of sayings. Only real, checked quotes; see .sim/quotes-sources.md (private) for where each one was checked. */
export const CLASSIC_QUOTES: readonly Quote[] = [
  {
    text: 'Im Anfang war die Tat!',
    author: 'Johann Wolfgang von Goethe',
    source: 'Faust. Der Tragödie erster Teil',
  },
  {
    text: 'Kein Ringkämpfer kann großen Mut zum Kampfe mitbringen, der noch niemals braun und blau geschlagen worden ist.',
    author: 'Seneca',
    source: 'Briefe an Lucilius',
  },
  {
    text: 'Es hat noch niemand etwas Ordentliches geleistet, der nicht etwas Außerordentliches leisten wollte.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Der Mensch ist verloren, der sich früh für ein Genie hält.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Der Mensch spielt nur, wo er in voller Bedeutung des Worts Mensch ist, und er ist nur da ganz Mensch, wo er spielt.',
    author: 'Friedrich Schiller',
    source: 'Über die ästhetische Erziehung des Menschen',
  },
  {
    text: 'Lass dich das Zukünftige nicht anfechten!',
    author: 'Mark Aurel',
    source: 'Selbstbetrachtungen',
  },
  {
    text: 'Es ist mehr Vernunft in deinem Leibe, als in deiner besten Weisheit.',
    author: 'Friedrich Nietzsche',
    source: 'Also sprach Zarathustra',
  },
  {
    text: 'Die Tat ist alles, nichts der Ruhm.',
    author: 'Johann Wolfgang von Goethe',
    source: 'Faust. Der Tragödie zweiter Teil',
  },
  {
    text: 'Siege, aber triumphiere nicht.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Ängstlich zu sinnen und zu denken, was man hätte tun können, ist das Übelste, was man tun kann.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Wer nichts waget, der darf nichts hoffen.',
    author: 'Friedrich Schiller',
    source: 'Wallensteins Lager',
  },
  {
    text: 'Das größte Hindernis des Lebens ist die Erwartung, die vom Morgen abhängt.',
    author: 'Seneca',
    source: 'Von der Kürze des Lebens',
  },
  {
    text: 'Der Sittliche setzt die Schwierigkeit voran und den Lohn hintan.',
    author: 'Konfuzius',
    source: 'Gespräche',
  },
  {
    text: 'Wir aber wollen die Dichter unseres Lebens sein, und im Kleinsten und Alltäglichsten zuerst.',
    author: 'Friedrich Nietzsche',
    source: 'Die fröhliche Wissenschaft',
  },
  {
    text: 'Nichts wird so oft unwiederbringlich versäumt wie eine Gelegenheit, die sich täglich bietet.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Wie kann man sich selbst kennen lernen? Durch Betrachten niemals, wohl aber durch Handeln.',
    author: 'Johann Wolfgang von Goethe',
    source: 'Wilhelm Meisters Wanderjahre',
  },
  {
    text: 'Wenn du Vernunft hast, warum gebrauchst du sie nicht?',
    author: 'Mark Aurel',
    source: 'Selbstbetrachtungen',
  },
  {
    text: 'Ein jeder zählt nur sicher auf sich selbst.',
    author: 'Friedrich Schiller',
    source: 'Wilhelm Tell',
  },
  {
    text: 'Es geht mir mit meiner Gesundheit wie den Müllern zuweilen mit dem Wasser: ich muss immer, wenigstens zwei Tage in der Woche, im Freien sammeln, um die übrigen fünfe mahlen zu können.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'So muss man sich denn alles leichter machen und mit leichtem Sinne ertragen; es ziemt dem Menschen mehr, das Leben zu belachen, als es zu beweinen.',
    author: 'Seneca',
    source: 'Von der Gemütsruhe',
  },
  {
    text: 'Was noch zu leisten ist, das bedenke; was du schon geleistet hast, das vergiss.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Versuche deine Pflicht zu tun, und du weißt gleich, was an dir ist.',
    author: 'Johann Wolfgang von Goethe',
    source: 'Wilhelm Meisters Wanderjahre',
  },
  {
    text: 'Glattes Eis, ein Paradeis für den, der gut zu tanzen weiß.',
    author: 'Friedrich Nietzsche',
    source: 'Die fröhliche Wissenschaft',
  },
  {
    text: 'Du willst ein Athlet in den fünf Spielen sein, oder ein Ringkämpfer; siehe deine Arme, deine Schenkel, deine Lenden an.',
    author: 'Epiktet',
    source: 'Handbüchlein der Moral',
  },
  {
    text: 'Sei bescheiden, wenn du empfangen, und frisch bei der Hand, wenn du etwas weggeben sollst!',
    author: 'Mark Aurel',
    source: 'Selbstbetrachtungen',
  },
  {
    text: 'Alle Tugend aus Vorsatz taugt nicht viel. Gefühl oder Gewohnheit ist das Ding.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Früh übt sich, was ein Meister werden will.',
    author: 'Friedrich Schiller',
    source: 'Wilhelm Tell',
  },
  {
    text: 'Die Pflicht sehen und nicht tun, ist Mangel an Mut.',
    author: 'Konfuzius',
    source: 'Gespräche',
  },
  {
    text: 'Man bleibt jung, solange man noch lernen, neue Gewohnheiten annehmen und einen Widerspruch ertragen kann.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Die Leute gehen an ihre Sachen, und immer wenn sie fast fertig sind, so verderben sie es. Das Ende ebenso in acht nehmen wie den Anfang, dann gibt es keine verdorbenen Sachen.',
    author: 'Laotse',
    source: 'Tao te king',
  },
  {
    text: 'Denke nicht, wenn dir etwas schwer fällt, es sei nicht menschenmöglich.',
    author: 'Mark Aurel',
    source: 'Selbstbetrachtungen',
  },
  {
    text: 'Ich bin ein Mensch gewesen, und das heißt ein Kämpfer sein.',
    author: 'Johann Wolfgang von Goethe',
    source: 'West-östlicher Divan',
  },
  {
    text: 'Halte also fest an dieser vernünftigen und heilsamen Lebensregel, dass du dem Körper nur so viel zugestehst, als für die Gesundheit genügt.',
    author: 'Seneca',
    source: 'Briefe an Lucilius',
  },
  {
    text: 'Der Mensch kann sich alles geben, sogar Mut, wenn er es recht anfängt, aber es ist freilich besser, wenn man ihn schon mit auf die Welt bringt.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Jede Bewegung ist eine um so wirksamere Bewegung, je schneller sie ist.',
    author: 'Arthur Schopenhauer',
    source: 'Aphorismen zur Lebensweisheit',
  },
  {
    text: 'Wie komm ich am besten den Berg hinan? Steig nur hinauf und denk nicht dran!',
    author: 'Friedrich Nietzsche',
    source: 'Die fröhliche Wissenschaft',
  },
  {
    text: 'Alles Große auf Erden beginnt stets als Kleines.',
    author: 'Laotse',
    source: 'Tao te king',
  },
  {
    text: 'So weit deine Selbstbeherrschung geht, so weit geht deine Freiheit.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Mensch, erwäge zuerst genau, was eine Sache erfordert, und dann betrachte dich selbst, ob du ihr gewachsen seiest.',
    author: 'Epiktet',
    source: 'Handbüchlein der Moral',
  },
  {
    text: 'Greife dich immer an, Mensch, wenn du etwas Großes tun willst.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Es ist nicht genug, zu wissen, man muss auch anwenden; es ist nicht genug, zu wollen, man muss auch tun.',
    author: 'Johann Wolfgang von Goethe',
    source: 'Wilhelm Meisters Wanderjahre',
  },
  {
    text: 'Jeder Mensch ist ein neuer Versuch der Natur, über sich ins Reine zu kommen.',
    author: 'Christian Morgenstern',
    source: 'Stufen',
  },
  {
    text: 'Erst handeln und dann mit seinen Worten sich danach richten.',
    author: 'Konfuzius',
    source: 'Gespräche',
  },
  {
    text: 'Wer gar zu viel bedenkt, wird wenig leisten.',
    author: 'Friedrich Schiller',
    source: 'Wilhelm Tell',
  },
  {
    text: 'Wer jedoch alle Zeit zu seinem Gebrauch verwendet, wer jeden Tag so ordnet, als wäre er sein ganzes Leben, der wünscht weder den folgenden, noch fürchtet er ihn.',
    author: 'Seneca',
    source: 'Von der Kürze des Lebens',
  },
  {
    text: 'Wenn es einen Glauben gibt, der Berge versetzen kann, so ist es der Glaube an die eigene Kraft.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Man muss noch Chaos in sich haben, um einen tanzenden Stern gebären zu können.',
    author: 'Friedrich Nietzsche',
    source: 'Also sprach Zarathustra',
  },
  {
    text: 'Wer andere besiegt, hat Kraft. Wer sich selber besiegt, ist stark.',
    author: 'Laotse',
    source: 'Tao te king',
  },
  {
    text: 'Was sich nicht ziemt, das tue auch nicht, und was nicht wahr ist, sage nicht.',
    author: 'Mark Aurel',
    source: 'Selbstbetrachtungen',
  },
  {
    text: 'Lernen und nicht denken ist nichtig. Denken und nicht lernen ist ermüdend.',
    author: 'Konfuzius',
    source: 'Gespräche',
  },
  {
    text: 'Zahlreicher, mein Lucilius, sind die Dinge, die uns schrecken, als die, welche uns drücken, und öfter leiden wir in der Einbildung als in der Wirklichkeit.',
    author: 'Seneca',
    source: 'Briefe an Lucilius',
  },
  {
    text: 'Gekränkt bist du, wenn du dich für gekränkt hältst.',
    author: 'Epiktet',
    source: 'Handbüchlein der Moral',
  },
  {
    text: 'In deiner Brust sind deines Schicksals Sterne.',
    author: 'Friedrich Schiller',
    source: 'Die Piccolomini',
  },
  {
    text: 'Wer auf den höchsten Bergen steigt, der lacht über alle Trauer-Spiele und Trauer-Ernste.',
    author: 'Friedrich Nietzsche',
    source: 'Also sprach Zarathustra',
  },
  {
    text: 'Wer vom Ziel nicht weiß, kann den Weg nicht haben, wird im selben Kreis all sein Leben traben.',
    author: 'Christian Morgenstern',
    source: 'Wir fanden einen Pfad',
  },
  {
    text: 'Es ist gar übel, wenn man alles aus Überlegung tun muss, und zu nichts früh gewöhnt ist.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Der Edle liebt es, langsam im Wort und rasch im Tun zu sein.',
    author: 'Konfuzius',
    source: 'Gespräche',
  },
  {
    text: 'Nur der verdient sich Freiheit wie das Leben, der täglich sie erobern muss.',
    author: 'Johann Wolfgang von Goethe',
    source: 'Faust. Der Tragödie zweiter Teil',
  },
  {
    text: 'Der Starke ist am mächtigsten allein.',
    author: 'Friedrich Schiller',
    source: 'Wilhelm Tell',
  },
  {
    text: 'Dass Schwaches das Starke besiegt und Weiches das Harte besiegt, weiß jedermann auf Erden, aber niemand vermag danach zu handeln.',
    author: 'Laotse',
    source: 'Tao te king',
  },
  {
    text: 'Man muss daher zuerst wissen, worauf das Streben zu richten ist; sodann ist der Weg aufzusuchen, der am raschesten ans Ziel führt.',
    author: 'Seneca',
    source: 'Vom glückseligen Leben',
  },
  {
    text: 'Ehe man tadelt, sollte man immer erst versuchen, ob man nicht entschuldigen kann.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Überhaupt aber beruhen 9/10 unseres Glückes allein auf der Gesundheit.',
    author: 'Arthur Schopenhauer',
    source: 'Aphorismen zur Lebensweisheit',
  },
  {
    text: 'Zwischen Können und Tun liegt ein Meer und auf seinem Grunde die gescheiterte Willenskraft.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Tue nichts mit Widerwillen, nichts ohne Rücksicht auf das Gemeinwohl, nichts ungeprüft, nichts wobei du noch ein Bedenken hast.',
    author: 'Mark Aurel',
    source: 'Selbstbetrachtungen',
  },
  {
    text: 'Lachen und Lächeln sind Tor und Pforte, durch die viel Gutes in den Menschen hineinhuschen kann.',
    author: 'Christian Morgenstern',
    source: 'Stufen',
  },
  {
    text: 'Wer Großes will, muss sich zusammenraffen; in der Beschränkung zeigt sich erst der Meister.',
    author: 'Johann Wolfgang von Goethe',
    source: 'Sonette',
  },
  {
    text: 'Und setzet ihr nicht das Leben ein, nie wird euch das Leben gewonnen sein.',
    author: 'Friedrich Schiller',
    source: 'Wallensteins Lager',
  },
  {
    text: 'Bewegung überwindet die Kälte.',
    author: 'Laotse',
    source: 'Tao te king',
  },
  {
    text: 'Was man weiß, als Wissen gelten lassen, was man nicht weiß, als Nichtwissen gelten lassen: das ist Wissen.',
    author: 'Konfuzius',
    source: 'Gespräche',
  },
  {
    text: 'Alles, was du jetzt auf Umwegen zu erreichen wünschest, könntest du schon besitzen, wenn du nicht missgünstig gegen dich selber wärest.',
    author: 'Mark Aurel',
    source: 'Selbstbetrachtungen',
  },
  {
    text: 'Für das Können gibt es nur einen Beweis: das Tun.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Das Hinausschieben ist der größte Verlust fürs Leben; es verzettelt immer den nächsten Tag, es entreißt die Gegenwart, indem es auf die Zukunft verweist.',
    author: 'Seneca',
    source: 'Von der Kürze des Lebens',
  },
  {
    text: 'Aber überlege zuerst, was solchem Werke vorangeht und was nachfolgt, dann greife es an.',
    author: 'Epiktet',
    source: 'Handbüchlein der Moral',
  },
  {
    text: 'Ich kann freilich nicht sagen, ob es besser werden wird, wenn es anders wird; aber so viel kann ich sagen, es muss anders werden, wenn es gut werden soll.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Der Worte sind genug gewechselt, lasst mich auch endlich Taten sehn!',
    author: 'Johann Wolfgang von Goethe',
    source: 'Faust. Der Tragödie erster Teil',
  },
  {
    text: 'Übung ist alles, und insofern ist Genie Charakter.',
    author: 'Christian Morgenstern',
    source: 'Stufen',
  },
  {
    text: 'Sogar die Bäume bedürfen, um zu gedeihen, der Bewegung durch den Wind.',
    author: 'Arthur Schopenhauer',
    source: 'Aphorismen zur Lebensweisheit',
  },
  {
    text: 'Was unser Werk aufhalten sollte, gestaltet sich selbst zum guten Werke, und ein Weg eröffnet sich eben da, wo uns der Weg versperrt ward.',
    author: 'Mark Aurel',
    source: 'Selbstbetrachtungen',
  },
  {
    text: 'Trau es dir doch endlich zu, wie ein erwachsener Mensch zu leben, der moralische Fortschritte macht; und alles, was dir als das Beste erscheint, sei dir ein unverbrüchliches Gesetz.',
    author: 'Epiktet',
    source: 'Handbüchlein der Moral',
  },
  {
    text: 'Aber hier, wie überhaupt, kommt es anders, als man glaubt.',
    author: 'Wilhelm Busch',
    source: 'Plisch und Plum',
  },
  {
    text: 'Mehr, als wir schon vollbracht haben, ist noch übrig, aber ein großer Teil des Fortschritts ist es schon, fortschreiten zu wollen.',
    author: 'Seneca',
    source: 'Briefe an Lucilius',
  },
  {
    text: 'Nichts ist erbärmlicher als die Resignation, die zu früh kommt.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Folglich sollten wir vor allem bestrebt sein, uns den hohen Grad vollkommener Gesundheit zu erhalten, als dessen Blüte die Heiterkeit sich einstellt.',
    author: 'Arthur Schopenhauer',
    source: 'Aphorismen zur Lebensweisheit',
  },
  {
    text: 'Denn was wir tun müssen, nachdem wir es gelernt haben, das lernen wir, indem wir es tun.',
    author: 'Aristoteles',
    source: 'Nikomachische Ethik',
  },
  {
    text: 'Es kann dich niemand kränken, wenn du es nicht willst.',
    author: 'Epiktet',
    source: 'Handbüchlein der Moral',
  },
  {
    text: 'Nur die ergangenen Gedanken haben Wert.',
    author: 'Friedrich Nietzsche',
    source: 'Götzen-Dämmerung',
  },
  {
    text: 'Ein Baum von einem Klafter Umfang entsteht aus einem haarfeinen Hälmchen. Ein neun Stufen hoher Turm entsteht aus einem Häufchen Erde. Eine tausend Meilen weite Reise beginnt vor deinen Füßen.',
    author: 'Laotse',
    source: 'Tao te king',
  },
  {
    text: 'Grau, teurer Freund, ist alle Theorie, und grün des Lebens goldner Baum.',
    author: 'Johann Wolfgang von Goethe',
    source: 'Faust. Der Tragödie erster Teil',
  },
  {
    text: 'Denn die freie Muße eines jeden ist so viel wert, wie er selbst noch ist.',
    author: 'Arthur Schopenhauer',
    source: 'Aphorismen zur Lebensweisheit',
  },
  {
    text: 'Der Edle pflegt die Wurzel; steht die Wurzel fest, so wächst der Weg.',
    author: 'Konfuzius',
    source: 'Gespräche',
  },
  {
    text: 'Dreifach ist der Schritt der Zeit: zögernd kommt die Zukunft hergezogen, pfeilschnell ist das Jetzt entflogen, ewig still steht die Vergangenheit.',
    author: 'Friedrich Schiller',
    source: 'Sprüche des Konfuzius',
  },
  {
    text: 'Hinken ist ein Hindernis des Beines, nicht des Willens.',
    author: 'Epiktet',
    source: 'Handbüchlein der Moral',
  },
  {
    text: 'Man mache nur Spielraum – indem man die Unlust wegnimmt –, so fahren von selber alle Kräfte empor.',
    author: 'Jean Paul',
    source: 'Levana oder Erziehlehre',
  },
  {
    text: 'Alles, mein Lucilius, ist fremdes Eigentum; nur die Zeit ist unser.',
    author: 'Seneca',
    source: 'Briefe an Lucilius',
  },
  {
    text: 'Es bildet ein Talent sich in der Stille, sich ein Charakter in dem Strom der Welt.',
    author: 'Johann Wolfgang von Goethe',
    source: 'Torquato Tasso',
  },
  {
    text: 'Freunde, der Boden ist arm, wir müssen reichlichen Samen ausstreun, dass uns doch nur mäßige Ernten gedeihn.',
    author: 'Novalis',
    source: 'Blütenstaub',
  },
  {
    text: 'Es ist der Schritt, der erobert.',
    author: 'Christian Morgenstern',
    source: 'Stufen',
  },
  {
    text: 'Der brave Mann denkt an sich selbst zuletzt.',
    author: 'Friedrich Schiller',
    source: 'Wilhelm Tell',
  },
  {
    text: 'Es ist so bequem, unmündig zu sein.',
    author: 'Immanuel Kant',
    source: 'Beantwortung der Frage: Was ist Aufklärung?',
  },
  {
    text: 'Was morgen annaht, meide vorauszuspähn: und welchen Tag auch gönnet das Los, empfah ihn als Gewinn.',
    author: 'Horaz',
    source: 'Oden',
  },
  {
    text: 'Einen Fehler machen und sich nicht bessern: das erst heißt fehlen.',
    author: 'Konfuzius',
    source: 'Gespräche',
  },
  {
    text: 'Und darum ist nicht wenig daran gelegen, ob man gleich von Jugend auf sich so oder so gewöhnt; vielmehr kommt hierauf sehr viel oder besser gesagt alles an.',
    author: 'Aristoteles',
    source: 'Nikomachische Ethik',
  },
  {
    text: 'Man könnte eine Diätetik schreiben für die Gesundheit des Verstandes.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Immer wandle den kürzesten Weg, den du zu gehen hast!',
    author: 'Mark Aurel',
    source: 'Selbstbetrachtungen',
  },
  {
    text: 'Ohne tägliche gehörige Bewegung kann man nicht gesund bleiben: alle Lebensprozesse erfordern, um gehörig vollzogen zu werden, Bewegung sowohl der Teile, darin sie vorgehen, als des Ganzen.',
    author: 'Arthur Schopenhauer',
    source: 'Aphorismen zur Lebensweisheit',
  },
  {
    text: 'Ungeduld hat häufig Schuld.',
    author: 'Wilhelm Busch',
    source: 'Aphorismen und Reime',
  },
  {
    text: 'Wer Geduld sagt, sagt Mut, Ausdauer, Kraft.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Wir haben nicht zu wenig Zeit, aber wir verschwenden zu viel davon.',
    author: 'Seneca',
    source: 'Von der Kürze des Lebens',
  },
  {
    text: 'Man sollte sich nicht schlafen legen, ohne sagen zu können, dass man an dem Tage etwas gelernt hätte.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Wer vieles leicht nimmt, hat sicher viele Schwierigkeiten.',
    author: 'Laotse',
    source: 'Tao te king',
  },
  {
    text: 'Du sollst der werden, der du bist.',
    author: 'Friedrich Nietzsche',
    source: 'Die fröhliche Wissenschaft',
  },
  {
    text: 'So meidet denn jeder Kundige das Übermaß und den Mangel und sucht und wählt die Mitte, nicht die Mitte der Sache nach, sondern die Mitte für uns.',
    author: 'Aristoteles',
    source: 'Nikomachische Ethik',
  },
  {
    text: 'Das Ziel muss man früher kennen als die Bahn.',
    author: 'Jean Paul',
    source: 'Levana oder Erziehlehre',
  },
  {
    text: 'Wo aber Gefahr ist, wächst das Rettende auch.',
    author: 'Friedrich Hölderlin',
    source: 'Patmos',
  },
  {
    text: 'Nichts muntert mich mehr auf, als wenn ich etwas Schweres verstanden habe, und doch suche ich so wenig Schweres verstehen zu lernen. Ich sollte es öfter versuchen.',
    author: 'Georg Christoph Lichtenberg',
    source: 'Sudelbücher',
  },
  {
    text: 'Lehrjahre im vorzüglichen Sinn sind die Lehrjahre der Kunst zu leben.',
    author: 'Novalis',
    source: 'Aphorismen',
  },
  {
    text: 'Der Genius weist den Weg, das Talent geht ihn.',
    author: 'Marie von Ebner-Eschenbach',
    source: 'Aphorismen',
  },
  {
    text: 'Die Alten sparten ihre Worte; denn sie schämten sich, mit ihrem Betragen hinter ihren Worten zurückzubleiben.',
    author: 'Konfuzius',
    source: 'Gespräche',
  },
  {
    text: 'Plane das Schwierige da, wo es noch leicht ist! Tue das Große da, wo es noch klein ist!',
    author: 'Laotse',
    source: 'Tao te king',
  },
  {
    text: 'Auch zur Vollbringung der größten Dinge ist das Leben lang genug, wenn es nur gut angewendet wird.',
    author: 'Seneca',
    source: 'Von der Kürze des Lebens',
  },
  {
    text: 'Besonders überwiegt die Gesundheit alle äußeren Güter so sehr, dass wahrlich ein gesunder Bettler glücklicher ist, als ein kranker König.',
    author: 'Arthur Schopenhauer',
    source: 'Aphorismen zur Lebensweisheit',
  },
  {
    text: 'Nicht wahr also, du weißt, dass der Anfang eines jeden Dinges das Größte ist, zumal bei allem, was jung und zart ist?',
    author: 'Platon',
    source: 'Der Staat',
  },
  {
    text: 'Du musst dein Leben ändern.',
    author: 'Rainer Maria Rilke',
    source: 'Archaischer Torso Apollos',
  },
  {
    text: 'Sapere aude! Habe Mut, dich deines eigenen Verstandes zu bedienen!',
    author: 'Immanuel Kant',
    source: 'Beantwortung der Frage: Was ist Aufklärung?',
  },
  {
    text: 'Hilf dir selber: dann hilft dir noch jedermann.',
    author: 'Friedrich Nietzsche',
    source: 'Götzen-Dämmerung',
  },
  {
    text: 'Nichts ist Sterblichen allzu schwer!',
    author: 'Horaz',
    source: 'Oden',
  },
  {
    text: 'Von der Stirne heiß rinnen muss der Schweiß, soll das Werk den Meister loben.',
    author: 'Friedrich Schiller',
    source: 'Das Lied von der Glocke',
  },
  {
    text: 'Nicht die Dinge selbst, sondern die Meinungen über dieselben beunruhigen die Menschen.',
    author: 'Epiktet',
    source: 'Handbüchlein der Moral',
  },
  {
    text: 'Musste erst mit dem Kopf gegen die Bäume rennen, ehe er merkte, dass er auf dem Holzweg war.',
    author: 'Wilhelm Busch',
    source: 'Aphorismen und Reime',
  },
  {
    text: 'Der Zweck der Reise liegt im Ziel, der Zweck der Spazierfahrt im Weg.',
    author: 'Franz Grillparzer',
    source: 'Aphorismen',
  },
  {
    text: 'Disziplin ist Abkürzung.',
    author: 'Christian Morgenstern',
    source: 'Stufen',
  },
  {
    text: 'Es irrt der Mensch, solang er strebt.',
    author: 'Johann Wolfgang von Goethe',
    source: 'Faust. Der Tragödie erster Teil',
  },
  {
    text: 'Was mich nicht umbringt, macht mich stärker.',
    author: 'Friedrich Nietzsche',
    source: 'Götzen-Dämmerung',
  },
  {
    text: 'Tu nur dein Mögliches! wie bei der Erstürmung einer Mauer jeder Soldat eben auch nur sein Möglichstes tun muss!',
    author: 'Mark Aurel',
    source: 'Selbstbetrachtungen',
  },
  {
    text: 'Es ist der Geist, der sich den Körper baut.',
    author: 'Friedrich Schiller',
    source: 'Wallensteins Tod',
  },
  {
    text: 'Die meisten wissen gar nicht, was sie für ein Tempo haben könnten, wenn sie sich nur einmal den Schlaf aus den Augen rieben.',
    author: 'Christian Morgenstern',
    source: 'Stufen',
  },
];

/** The sayings of the athletes are spread evenly between the classics, so they come up now and then from the first weeks on. */
function spread(classics: readonly Quote[], extra: readonly Quote[]): readonly Quote[] {
  const out: Quote[] = [];
  const gap = classics.length / (extra.length + 1);
  let next = 0;
  classics.forEach((quote, i) => {
    out.push(quote);
    if (next < extra.length && i + 1 >= Math.round((next + 1) * gap)) out.push(extra[next++]!);
  });
  while (next < extra.length) out.push(extra[next++]!);
  return out;
}

export const QUOTE_DATA: readonly Quote[] = spread(CLASSIC_QUOTES, SPORT_QUOTES);
