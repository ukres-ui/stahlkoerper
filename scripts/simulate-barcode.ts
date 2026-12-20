/** Checks package sizes as written on products, drinks and water, barcode spellings, the lookup routes and the cache. Run: npm run simulate:barcode */
import { BARCODE_CACHE, barcodeVariants, cacheGet, cachePut, checkDigit, expandUpcE, isValidGtin, type BarcodeCache } from '../src/domain/barcode';
import { normalize, searchFoods } from '../src/domain/food-search';
import { amountUnit, isWater, parseQuantity, pickFor, productAmounts, suggestAmount } from '../src/domain/quantity';
import { isTrustedRead } from '../src/services/barcode';
import { lookupBarcode, mapProduct, type JsonGetter } from '../src/services/off';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};

// ---------- Sizes as written on real products ----------
/** text, amount, unit, count, each */
const SIZES: [string, number | undefined, string?, number?, number?][] = [
  ['1,5 L', 1500, 'ml'],
  ['1.5l', 1500, 'ml'],
  ['1,5 l e', 1500, 'ml'],
  ['500 ml', 500, 'ml'],
  ['500ML', 500, 'ml'],
  ['0,5 Liter', 500, 'ml'],
  ['0.33 l', 330, 'ml'],
  ['33 cl', 330, 'ml'],
  ['33cl', 330, 'ml'],
  ['75 cl', 750, 'ml'],
  ['2 dl', 200, 'ml'],
  ['1 Litre', 1000, 'ml'],
  ['1L', 1000, 'ml'],
  ['250 mL ℮', 250, 'ml'],
  ['250 g', 250, 'g'],
  ['250g', 250, 'g'],
  ['400 g e', 400, 'g'],
  ['500 g ℮', 500, 'g'],
  ['1 kg', 1000, 'g'],
  ['1,25 kg', 1250, 'g'],
  ['0,750 kg', 750, 'g'],
  ['1.000 g', 1000, 'g'],
  ['1.500 ml', 1500, 'ml'],
  ['125 Gramm', 125, 'g'],
  ['200 gr', 200, 'g'],
  ['7,5 g', 7.5, 'g'],
  ['6 x 330 ml', 1980, 'ml', 6, 330],
  ['6x0,33l', 1980, 'ml', 6, 330],
  ['6 × 1,5 L', 9000, 'ml', 6, 1500],
  ['4 x 125 g', 500, 'g', 4, 125],
  ['4x125g', 500, 'g', 4, 125],
  ['460 g (2 x 230 g)', 460, 'g', 2, 230],
  ['3 x 200 ml = 600 ml', 600, 'ml', 3, 200],
  ['24 x 0,33 l', 7920, 'ml', 24, 330],
  ['330 ml x 6', 1980, 'ml', 6, 330],
  ['10 Stück à 20 g', 200, 'g', 10, 20],
  ['2 * 100 g', 200, 'g', 2, 100],
  ['1 portion (330 ml)', 330, 'ml'],
  ['1 Glas (200 ml)', 200, 'ml'],
  ['30g', 30, 'g'],
  ['15 g', 15, 'g'],
  ['1 L', 1000, 'ml'],
  ['12 fl oz (355 ml)', 355, 'ml'],
  ['12 fl oz', 355, 'ml'],
  ['16 oz', 454, 'g'],
  ['1 lb', 454, 'g'],
  ['330ml / 11.2 fl oz', 330, 'ml'],
  ['1,5 l (6 x 0,25)', 1500, 'ml'],
  ['Abtropfgewicht 140 g', 140, 'g'],
  ['ca. 180 g', 180, 'g'],
  ['6 Stück', undefined],
  ['2 Lasagneplatten', undefined],
  ['500', undefined],
  ['', undefined],
  ['Familienpackung', undefined],
  ['999 kg', undefined],
];
for (const [text, amount, unit, count, each] of SIZES) {
  const q = parseQuantity(text);
  const ok = amount === undefined ? q === undefined : !!q && q.amount === amount && q.unit === unit && q.count === count && q.each === each;
  check(`size "${text}"`, ok, JSON.stringify(q));
}
check('not a text gives nothing', parseQuantity(undefined) === undefined && parseQuantity(42) === undefined);

// ---------- The size fields of Open Food Facts (shapes taken from real answers) ----------
const volvic = { quantity: '1,5 L', serving_size: '1 L', serving_quantity: 1000, serving_quantity_unit: 'ml', product_quantity: 1500, product_quantity_unit: 'ml' };
const cola = { quantity: '330 ml', serving_size: '1 portion (330 ml)', serving_quantity: 330, serving_quantity_unit: 'ml', product_quantity: 330, product_quantity_unit: 'ml' };
const colaGramServing = { quantity: '330 ml', serving_size: '330 g', serving_quantity: 330, serving_quantity_unit: 'g', product_quantity: 330, product_quantity_unit: 'ml' };
const spread = { quantity: '450 g', serving_size: '15 g', serving_quantity: 15, serving_quantity_unit: 'g', product_quantity: 450, product_quantity_unit: 'g' };
const spreadNoServing = { quantity: '400 g e', serving_quantity_unit: 'g', product_quantity: 400, product_quantity_unit: 'g' };
const pastry = { quantity: '460 g (2 x 230 g)', serving_size: '30g', serving_quantity: 30, product_quantity: 460, product_quantity_unit: 'g' };
const sixPack = { quantity: '6 x 330 ml', serving_size: '250 ml', serving_quantity: 250, product_quantity: 1980, product_quantity_unit: 'ml' };

let a = productAmounts(volvic);
check('water bottle: 1500 ml package, 1000 ml serving', a.unit === 'ml' && a.packageAmount === 1500 && a.servingAmount === 1000, JSON.stringify(a));
a = productAmounts(cola);
check('can: serving equal to the package is no extra choice', a.unit === 'ml' && a.packageAmount === 330 && a.servingAmount === undefined, JSON.stringify(a));
a = productAmounts(colaGramServing);
check('serving entered in grams does not turn a drink into grams', a.unit === 'ml', JSON.stringify(a));
a = productAmounts(spread);
check('jar: 450 g with 15 g serving', a.unit === 'g' && a.packageAmount === 450 && a.servingAmount === 15, JSON.stringify(a));
a = productAmounts(spreadNoServing);
check('jar without serving', a.unit === 'g' && a.packageAmount === 400 && a.servingAmount === undefined, JSON.stringify(a));
a = productAmounts(pastry);
check('two rolls: a clearly smaller serving stays', a.packageAmount === 460 && a.servingAmount === 30 && a.count === 2 && a.each === 230, JSON.stringify(a));
a = productAmounts(sixPack);
check('six-pack: one can is the portion', a.packageAmount === 1980 && a.servingAmount === 330 && a.count === 6, JSON.stringify(a));
a = productAmounts({ quantity: '', product_quantity: '750', product_quantity_unit: 'ml' });
check('numbers as text and no quantity text', a.unit === 'ml' && a.packageAmount === 750, JSON.stringify(a));
a = productAmounts({ serving_size: '2 Stück (25 g)' });
check('only a serving', a.unit === 'g' && a.packageAmount === undefined && a.servingAmount === 25, JSON.stringify(a));
a = productAmounts({});
check('nothing known', a.unit === undefined && a.packageAmount === undefined && a.servingAmount === undefined);
a = productAmounts({ quantity: '1 l', serving_quantity: 5000, product_quantity: 99999 });
check('absurd numbers are dropped', a.packageAmount === undefined && a.servingAmount === undefined, JSON.stringify(a));

// ---------- Drinks and water ----------
const zero = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
check('unit on file wins', amountUnit('g', ['en:beverages'], 40) === 'g' && amountUnit('ml', [], 400) === 'ml');
check('drink category without size is ml', amountUnit(undefined, ['en:beverages', 'en:sodas'], 42) === 'ml');
check('drink powder stays in grams', amountUnit(undefined, ['en:beverages', 'en:instant-coffees'], 350) === 'g');
check('food without size is grams', amountUnit(undefined, ['en:spreads'], 539) === 'g');
check('water by category', isWater({ name: 'Volvic', per100: zero, categories: ['en:beverages', 'en:waters', 'en:mineral-waters'] }));
for (const name of ['Mineralwasser Classic', 'Stilles Wasser', 'Quellwasser medium', 'Eau Minérale Naturelle', 'Sparkling Water', 'Acqua Panna', 'Sprudel', 'Tafelwasser still']) {
  check(`water by name: ${name}`, isWater({ name, per100: zero }));
}
for (const name of ['Cola Zero', 'Wassermelone', 'Eistee Pfirsich', 'Wasserkefir Limette']) {
  check(`no water: ${name}`, !isWater({ name, per100: zero }));
}
check('coconut water has energy, so it is no water', !isWater({ name: 'Kokoswasser', per100: { kcal: 19, protein: 0, carbs: 4.5, fat: 0 } }));
check('flavoured water with sugar is no water', !isWater({ name: 'Wasser Zitrone', per100: { kcal: 18, protein: 0, carbs: 4.3, fat: 0 }, categories: ['en:waters'] }));

// ---------- The preselected amount ----------
const pick = (o: Parameters<typeof suggestAmount>[0]) => suggestAmount(o);
check('small bottle: whole package', pick({ packageG: 500, unit: 'ml' }).pick === 'pack' && pick({ packageG: 500, unit: 'ml' }).amount === 500);
check('big bottle without serving: a glass', pick({ packageG: 1500, unit: 'ml' }).pick === 'custom' && pick({ packageG: 1500, unit: 'ml' }).amount === 250);
check('jar with serving: the serving', pick({ packageG: 450, servingG: 15 }).pick === 'portion' && pick({ packageG: 450, servingG: 15 }).amount === 15);
check('yoghurt cup: whole package', pick({ packageG: 150 }).pick === 'pack');
check('package barely larger than the serving: whole package', pick({ packageG: 180, servingG: 150 }).pick === 'pack');
check('big pack without serving: 100 g', pick({ packageG: 1000 }).pick === 'custom' && pick({ packageG: 1000 }).amount === 100);
check('nothing known: 100 g or a glass', pick({}).amount === 100 && pick({ unit: 'ml' }).amount === 250);
check('the amount used last time wins', pick({ packageG: 450, servingG: 15, last: 30 }).amount === 30 && pick({ packageG: 450, servingG: 15, last: 30 }).pick === 'custom');
check('last amount equal to the package marks the package', pick({ packageG: 330, last: 330, unit: 'ml' }).pick === 'pack');
check('pickFor', pickFor(15, { packageG: 450, servingG: 15 }) === 'portion' && pickFor(undefined, { packageG: 450 }) === 'custom');

// ---------- Barcode numbers ----------
check('check digits', checkDigit('400638133393') === 1 && checkDigit('03600029145') === 2 && checkDigit('7351353') === 7);
check('valid: EAN-13, UPC-A, EAN-8, GTIN-14', isValidGtin('4006381333931') && isValidGtin('036000291452') && isValidGtin('73513537') && isValidGtin('04006381333931'));
check('invalid: wrong digit, wrong length, letters', !isValidGtin('4006381333932') && !isValidGtin('12345') && !isValidGtin('40063813339a1'));
check('UPC-E expands to UPC-A', expandUpcE('01234565') === '012345000065' && expandUpcE('04252614') === '042100005264' && expandUpcE('123456') !== undefined);
check('UPC-E with a wrong check digit is refused', expandUpcE('01234560') === undefined);
// What the camera reader lets through: real EAN/UPC, and an 8 digit UPC-E (its check digit is not the EAN-8 one).
check('reader: EAN-13, UPC-A and EAN-8 pass', isTrustedRead('4006381333931') && isTrustedRead('036000291452') && isTrustedRead('73513537'));
check('reader: a real UPC-E passes although it is no EAN-8', !isValidGtin('04252614') && isTrustedRead('04252614') && isTrustedRead('01234565'));
check('reader: a misread number is refused', !isTrustedRead('4006381333932') && !isTrustedRead('73513538') && !isTrustedRead('04252611'));

const variants = (c: string) => barcodeVariants(c);
const has = (c: string, ...wanted: string[]) => wanted.every((w) => variants(c).includes(w));
check('the scanned code comes first', variants('4006381333931')[0] === '4006381333931' && variants(' 4006381-333931 ')[0] === '4006381333931');
check('EAN-13 with leading zero also as UPC-A', has('0036000291452', '036000291452'), variants('0036000291452').join(' '));
check('UPC-A also as EAN-13', variants('036000291452')[1] === '0036000291452', variants('036000291452').join(' '));
check('EAN-8 stays as it is', variants('73513537').join() === '73513537', variants('73513537').join(' '));
check('short codes are padded to 8 digits', has('123456', '00123456') && has('0073513537', '73513537'), variants('0073513537').join(' '));
check('UPC-E also as UPC-A and EAN-13', has('01234565', '012345000065', '0012345000065'), variants('01234565').join(' '));
check('typed without check digit: UPC-A', has('03600029145', '036000291452', '0036000291452'), variants('03600029145').join(' '));
check('typed without check digit: EAN-8', has('7351353', '73513537'), variants('7351353').join(' '));
check('GTIN-14 with leading zero', has('04006381333931', '4006381333931'));
check('too short, too long, empty', variants('12345').length === 0 && variants('123456789012345').length === 0 && variants('').length === 0);
check('no doubles', ['4006381333931', '036000291452', '73513537', '01234565', '00012345'].every((c) => new Set(variants(c)).size === variants(c).length));

// ---------- Product mapping (shapes of real answers) ----------
const water = mapProduct({
  code: '3057640257773',
  product_name: 'Eau Minérale Naturelle',
  product_name_de: 'Volvic',
  brands: 'Volvic',
  ...volvic,
  categories_tags: ['en:beverages', 'en:waters', 'en:spring-waters', 'en:mineral-waters'],
  nutriments: { 'energy-kcal_100g': 0, energy_100g: 0, proteins_100g: 0 },
});
check('water: ml, 1,5 l package, flagged as water', !!water && water.unit === 'ml' && water.packageG === 1500 && water.servingG === 1000 && water.water === true && water.per100.kcal === 0, JSON.stringify(water));
const waterBare = mapProduct({ code: '1', product_name: 'Naturell', quantity: '0,75 l', categories_tags: ['en:waters'] });
check('water without any nutrition values is still found', !!waterBare && waterBare.water === true && waterBare.packageG === 750 && waterBare.per100.kcal === 0, JSON.stringify(waterBare));
const soda = mapProduct({ code: '5449000000996', product_name: 'Coca-Cola', brands: 'COCA-COLA SERVICES SA/NV', ...cola, categories_tags: ['en:beverages', 'en:sodas'], nutriments: { 'energy-kcal_100g': 44, carbohydrates_100g: 10.6 } });
check('soda: ml, whole can, no water', !!soda && soda.unit === 'ml' && soda.packageG === 330 && soda.servingG === undefined && !soda.water, JSON.stringify(soda));
const jar = mapProduct({ code: '4008400401621', product_name: 'Nutella', brands: 'Ferrero, Nutella', ...spread, nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } });
check('jar: grams, no unit stored, first brand only', !!jar && jar.unit === undefined && jar.packageG === 450 && jar.servingG === 15 && jar.brand === 'Ferrero', JSON.stringify(jar));
const perServing = mapProduct({ code: '2', product_name: 'Riegel', serving_size: '40 g', nutriments: { 'energy-kcal_serving': 160, proteins_serving: 8 } });
check('values per serving are converted to 100 g', !!perServing && perServing.per100.kcal === 400 && perServing.per100.protein === 20, JSON.stringify(perServing));
const kjOnly = mapProduct({ code: '3', product_name: 'Saft', quantity: '1 l', nutriments: { energy_100g: 188 } });
check('kJ only is converted', !!kjOnly && kjOnly.per100.kcal === 45 && kjOnly.unit === 'ml', JSON.stringify(kjOnly));
check('brand stands in for a missing name', mapProduct({ code: '4', brands: 'Hofgut', nutriments: { 'energy-kcal_100g': 60 } })?.name === 'Hofgut');
check('no values and no water: not usable', mapProduct({ code: '5', product_name: 'Keks' }) === undefined);

// ---------- Lookup routes ----------
type Reply = { status: number; body?: Record<string, unknown> } | 'down';
const found = (extra: Record<string, unknown> = {}): Reply => ({ status: 200, body: { status: 1, product: { product_name: 'Testkeks', quantity: '200 g', nutriments: { 'energy-kcal_100g': 480 }, ...extra } } });
const missing: Reply = { status: 404 };
function net(rule: (host: 'world' | 'de', code: string) => Reply) {
  const calls: string[] = [];
  const get: JsonGetter = async (url) => {
    const m = /^https:\/\/(world|de)\.openfoodfacts\.org\/api\/v2\/product\/(\d+)\.json\?fields=([a-z_,]+)$/.exec(url);
    if (!m) throw new Error(`unexpected url ${url}`);
    calls.push(`${m[1]}:${m[2]}`);
    const reply = rule(m[1] as 'world' | 'de', m[2]!);
    if (reply === 'down') throw new Error('down');
    return reply;
  };
  return { get, calls };
}

let n = net(() => found());
let r = await lookupBarcode('4006381333931', n.get);
check('found at once: one request, only the needed fields', r.status === 'found' && n.calls.join() === 'world:4006381333931', n.calls.join());
check('the product keeps the scanned code', r.status === 'found' && r.product.barcode === '4006381333931' && r.product.packageG === 200);

n = net((host) => (host === 'world' ? 'down' : found()));
r = await lookupBarcode('4006381333931', n.get);
check('first host down: the second one answers', r.status === 'found' && n.calls.join() === 'world:4006381333931,de:4006381333931', n.calls.join());

n = net((_, code) => (code === '0036000291452' ? found() : missing));
r = await lookupBarcode('036000291452', n.get);
check('UPC-A unknown, found as EAN-13', r.status === 'found' && n.calls.join() === 'world:036000291452,world:0036000291452' && r.product.barcode === '036000291452', n.calls.join());

n = net((host, code) => (host === 'world' ? 'down' : code === '0036000291452' ? found() : missing));
r = await lookupBarcode('036000291452', n.get);
check('after a failure the working host is asked first', r.status === 'found' && n.calls.join() === 'world:036000291452,de:036000291452,de:0036000291452', n.calls.join());

n = net(() => missing);
r = await lookupBarcode('01234565', n.get);
check('unknown everywhere: not found after at most three spellings', r.status === 'notFound' && n.calls.length === 3 && n.calls.every((c) => c.startsWith('world:')), n.calls.join());

n = net(() => 'down');
r = await lookupBarcode('4006381333931', n.get);
check('no host reachable: offline after two requests', r.status === 'offline' && n.calls.length === 2, n.calls.join());

n = net(() => ({ status: 200, body: { status: 1, product: { product_name: 'Bio Limo', brands: 'Hofgut, X', quantity: '0,5 l' } } }));
r = await lookupBarcode('4006381333931', n.get);
check('known without values: name, brand and size are kept for the own entry', r.status === 'incomplete' && r.name === 'Bio Limo' && r.brand === 'Hofgut' && r.packageG === 500 && r.unit === 'ml', JSON.stringify(r));

n = net(() => ({ status: 200, body: { status: 0 } }));
r = await lookupBarcode('4006381333931', n.get);
check('status 0 in the answer counts as not found', r.status === 'notFound');

n = net(() => found());
r = await lookupBarcode('12ab', n.get);
check('no usable number: no request', r.status === 'notFound' && n.calls.length === 0);

// ---------- Cache ----------
const now = 1_800_000_000_000;
let cache: BarcodeCache<string> = cachePut(undefined, '111111', 'A', now);
cache = cachePut(cache, '222222', undefined, now);
check('hit and miss are remembered', cacheGet(cache, ['111111'], now)?.value === 'A' && cacheGet(cache, ['222222'], now)?.miss === true);
check('any spelling finds the entry', cacheGet(cache, ['999999', '111111'], now)?.value === 'A' && cacheGet(cache, ['999999'], now) === undefined);
check('a miss is forgotten after a day, a hit stays', cacheGet(cache, ['222222'], now + BARCODE_CACHE.missMs + 1) === undefined && cacheGet(cache, ['111111'], now + BARCODE_CACHE.missMs + 1)?.value === 'A');
check('a hit is forgotten after two months', cacheGet(cache, ['111111'], now + BARCODE_CACHE.hitMs + 1) === undefined);
check('a miss may carry what was known', cacheGet(cachePut(cache, '333333', 'partial', now, true), ['333333'], now + BARCODE_CACHE.missMs + 1) === undefined);
check('a clock set back does not serve entries from the future', cacheGet(cache, ['111111'], now - 5) === undefined);
for (let i = 0; i < BARCODE_CACHE.maxEntries + 20; i++) cache = cachePut(cache, `c${i}`, 'x', now + 10 + i);
check('the cache stays small, newest entries win', Object.keys(cache).length === BARCODE_CACHE.maxEntries && !('111111' in cache) && `c${BARCODE_CACHE.maxEntries + 19}` in cache);
check('names of object internals are no entries', cacheGet({} as BarcodeCache<string>, ['constructor', 'toString'], now) === undefined);

// ---------- Search in the food list ----------
const SEARCH_FOODS = [
  { id: 'a', name: 'Crème fraîche' },
  { id: 'b', name: 'Chicorée' },
  { id: 'c', name: 'Käse, Gouda' },
];
check('accents do not hide a food (creme finds Crème fraîche)', searchFoods(SEARCH_FOODS, 'creme fraiche')[0]?.id === 'a');
check('accents typed by the user match too', searchFoods(SEARCH_FOODS, 'Chicorée')[0]?.id === 'b' && searchFoods(SEARCH_FOODS, 'chicoree')[0]?.id === 'b');
check('umlauts and ae still match each other', searchFoods(SEARCH_FOODS, 'kaese')[0]?.id === 'c' && searchFoods(SEARCH_FOODS, 'Käse')[0]?.id === 'c' && normalize('Käse') === normalize('kaese'));

console.log(failed ? `\n${failed} FAILED` : '\nall barcode checks passed');
process.exit(failed ? 1 : 0);
