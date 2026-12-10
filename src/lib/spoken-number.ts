/**
 * Amounts as people say them, in Gujarati, Hindi and English. Speech recognition often writes
 * numbers as words — "એકસો વીસ", "पाँच सौ", "દોઢ હજાર", "five hundred" — or mixes digits and
 * words ("5 હજાર", "2.5 lakh"). This reads the first amount said and gives rupees, plus the words
 * that made it up (so they can be left out of the note).
 */

const GU_1_99 = "એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ અગિયાર બાર તેર ચૌદ પંદર સોળ સત્તર અઢાર ઓગણીસ વીસ એકવીસ બાવીસ ત્રેવીસ ચોવીસ પચ્ચીસ છવ્વીસ સત્તાવીસ અઠ્ઠાવીસ ઓગણત્રીસ ત્રીસ એકત્રીસ બત્રીસ તેત્રીસ ચોત્રીસ પાંત્રીસ છત્રીસ સાડત્રીસ આડત્રીસ ઓગણચાલીસ ચાલીસ એકતાલીસ બેતાલીસ તેતાલીસ ચુમ્માલીસ પિસ્તાલીસ છેતાલીસ સુડતાલીસ અડતાલીસ ઓગણપચાસ પચાસ એકાવન બાવન ત્રેપન ચોપન પંચાવન છપ્પન સત્તાવન અઠ્ઠાવન ઓગણસાઠ સાઠ એકસઠ બાસઠ ત્રેસઠ ચોસઠ પાંસઠ છાસઠ સડસઠ અડસઠ અગણોસિત્તેર સિત્તેર એકોતેર બોતેર તોતેર ચુમોતેર પંચોતેર છોતેર સિત્યોતેર ઇઠ્યોતેર ઓગણાએંસી એંસી એક્યાસી બ્યાસી ત્યાસી ચોર્યાસી પંચાસી છ્યાસી સિત્યાસી અઠ્યાસી નેવ્યાસી નેવું એકાણું બાણું ત્રાણું ચોરાણું પંચાણું છન્નું સત્તાણું અઠ્ઠાણું નવ્વાણું";
const HI_1_99 = "एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे";
const EN_1_19 = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen";
const EN_TENS = "twenty thirty forty fifty sixty seventy eighty ninety";

const WORDS = new Map<string, number>();
GU_1_99.split(" ").forEach((w, i) => WORDS.set(w, i + 1));
HI_1_99.split(" ").forEach((w, i) => WORDS.set(w, i + 1));
EN_1_19.split(" ").forEach((w, i) => WORDS.set(w, i + 1));
EN_TENS.split(" ").forEach((w, i) => WORDS.set(w, (i + 2) * 10));
// spellings speech recognition also writes
for (const [w, n] of Object.entries({
  // (never "છે" / "છે" — it also means "is", said after nearly every amount)
  પાચ: 5, નેવુ: 90, છન્નુ: 96, સીત્તેર: 70, બસો: 200, બસ્સો: 200,
  पांच: 5, छः: 6, छ: 6, पन्द्रह: 15, उन्यासी: 79, निन्नानवे: 99, अठ्ठाईस: 28,
  // Gujarati / Hindi numbers as an English recognizer writes them (when the phone has no Gujarati voice)
  ek: 1, teen: 3, tin: 3, tran: 3, chaar: 4, panch: 5, paanch: 5, saat: 7, aath: 8, dus: 10,
  vees: 20, vis: 20, bees: 20, bis: 20, tees: 30, tris: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50,
  sattar: 70, sitter: 70, assi: 80, enshi: 80, nevu: 90, nabbe: 90,
})) WORDS.set(w, n);

/** "hundred" and the like: multiply what was said before */
const HUNDRED = new Set(["સો", "सौ", "hundred", "sau", "so"]);
const BIG = new Map<string, number>([
  ["હજાર", 1_000], ["हज़ार", 1_000], ["हजार", 1_000], ["thousand", 1_000], ["hazar", 1_000], ["hajar", 1_000], ["hazaar", 1_000], ["hajaar", 1_000],
  ["લાખ", 100_000], ["लाख", 100_000], ["lakh", 100_000], ["lac", 100_000], ["lakhs", 100_000],
  ["કરોડ", 10_000_000], ["करोड़", 10_000_000], ["करोड", 10_000_000], ["crore", 10_000_000], ["crores", 10_000_000],
]);
/** "દોઢ" = 1½, "અઢી" = 2½ — numbers on their own */
const HALVES = new Map<string, number>([
  ["દોઢ", 1.5], ["डेढ़", 1.5], ["डेढ", 1.5], ["dedh", 1.5], ["dodh", 1.5],
  ["અઢી", 2.5], ["ढाई", 2.5], ["dhai", 2.5], ["adhi", 2.5],
]);
/** "સવા પાંચ" = 5¼, "સાડા પાંચ" = 5½, "પોણા પાંચ" = 4¾ (on the number that follows) */
const MODIFIERS = new Map<string, number>([
  ["સવા", 0.25], ["सवा", 0.25], ["sava", 0.25], ["savva", 0.25],
  ["સાડા", 0.5], ["साढ़े", 0.5], ["साढे", 0.5], ["sadha", 0.5], ["sadhe", 0.5], ["sade", 0.5],
  ["પોણા", -0.25], ["पौने", -0.25], ["pone", -0.25], ["pona", -0.25],
]);
/** said around an amount, never part of it */
const FILLER = new Set(["and", "rupees", "rupee", "rs", "rupiya", "rupaye", "rupaya", "₹", "રૂપિયા", "રૂપિયો", "રૂ", "रुपये", "रुपए", "रुपया", "रु", "ને", "और"]);

const toAscii = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).replace(/[૦-૯]/g, (d) => String(d.charCodeAt(0) - 0x0ae6));

export interface SpokenNumber {
  rupees: number;
  /** the words (as said) that made up the amount */
  words: string[];
}

const tokenize = (text: string) =>
  toAscii(text)
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/₹/g, " ₹ ")
    .replace(/(\d)([^\d\s.])/g, "$1 $2") // "5હજાર" → "5 હજાર"
    .split(/\s+/)
    .map((w) => w.replace(/^[,.!?।:;]+|[,.!?।:;]+$/g, ""))
    .filter(Boolean);

/** Read one amount starting at token `from`: where it starts and ends, or null if none starts there or later. */
function scan(tokens: string[], from: number): (SpokenNumber & { start: number; end: number }) | null {
  let total = 0;
  let current = 0;
  let modifier = 0;
  let found = false;
  let start = -1;
  let end = tokens.length;
  const used: string[] = [];
  for (let i = from; i < tokens.length; i++) {
    const raw = tokens[i];
    const w = raw.toLocaleLowerCase();
    let n: number | undefined;
    if (/^\d+(\.\d+)?$/.test(w)) n = Number(w);
    else if (WORDS.has(w)) n = WORDS.get(w);
    // "એકસો", "પાંચસો", "पाँचसौ": a number and "hundred" written as one word
    else if (/(સો|सौ)$/.test(w) && WORDS.has(w.slice(0, -2))) n = WORDS.get(w.slice(0, -2))! * 100;
    else if (HALVES.has(w)) n = HALVES.get(w);
    if (n !== undefined) {
      if (modifier) {
        n = n + modifier;
        modifier = 0;
      }
      // "one twenty" = 120, "two fifty" = 250: in Indian English a digit then a tens word is hundreds
      const prev = i > from ? tokens[i - 1].toLocaleLowerCase() : "";
      if (/^[a-z]+$/.test(w) && /^[a-z]+$/.test(prev) && WORDS.has(prev) && current >= 1 && current <= 9 && n >= 10 && n <= 99 && used.length === 1) current = current * 100;
      // "એકસો" style words already mean 100+: they add like any number
      current += n;
      if (!found) start = start < 0 ? i : start;
      found = true;
      used.push(raw);
      continue;
    }
    if (MODIFIERS.has(w)) {
      // "સવા સો" = 125: a modifier straight before "hundred" works on 1
      modifier = MODIFIERS.get(w)!;
      if (start < 0) start = i;
      used.push(raw);
      continue;
    }
    if (HUNDRED.has(w) && (found || modifier)) {
      current = ((current || 1) + (current ? 0 : modifier)) * 100;
      modifier = 0;
      found = true;
      used.push(raw);
      continue;
    }
    if (BIG.has(w) && (found || modifier)) {
      total += ((current || 1) + (current ? 0 : modifier)) * BIG.get(w)!;
      current = 0;
      modifier = 0;
      found = true;
      used.push(raw);
      continue;
    }
    if (FILLER.has(w)) {
      if (found) used.push(raw);
      continue;
    }
    // another word: the amount (if one started) is over
    if (found) {
      end = i;
      break;
    }
    modifier = 0;
    start = -1;
    used.length = 0;
  }
  const rupees = Math.round((total + current) * 100) / 100;
  return found && rupees > 0 ? { rupees, words: [...used], start, end } : null;
}

/** The first amount in what was said, or null. */
export function spokenNumber(text: string): SpokenNumber | null {
  const r = scan(tokenize(text), 0);
  return r ? { rupees: r.rupees, words: r.words } : null;
}

/** "litre", "kilo", "packet" … after a number: a quantity, not the money */
const UNITS = new Set(["litre", "liter", "litres", "liters", "ltr", "l", "kg", "kilo", "kilos", "kgs", "gram", "grams", "gm", "g", "packet", "packets", "pack", "dozen", "piece", "pieces", "pcs", "bottle", "bottles", "box", "plate", "plates", "cup", "cups", "din", "days", "day", "month", "months", "mahina", "tarikh",
  "લીટર", "લિટર", "કિલો", "ગ્રામ", "પેકેટ", "ડઝન", "નંગ", "બોટલ", "દિવસ", "મહિના", "તારીખ", "થેલી",
  "लीटर", "किलो", "ग्राम", "पैकेट", "दर्जन", "पीस", "बोतल", "दिन", "महीने", "तारीख", "थैली"]);
/** said right next to the money */
const MONEY = new Set(["₹", "rs", "rupees", "rupee", "rupiya", "rupaye", "rupaya", "રૂપિયા", "રૂપિયો", "રૂ", "रुपये", "रुपए", "रुपया", "रु"]);

/**
 * The amount of money in what was said, when more than one number is said ("milk 2 litre 120",
 * "2 kilo sugar 90 rupees"): a number with "rupees" / ₹ by it wins; a number followed by a
 * quantity word (litre, kilo, packet …) is skipped; otherwise the largest. Null when none.
 */
export function spokenAmount(text: string): SpokenNumber | null {
  const tokens = tokenize(text);
  const all: (SpokenNumber & { start: number; end: number })[] = [];
  for (let i = 0; i < tokens.length; ) {
    const r = scan(tokens, i);
    if (!r) break;
    all.push(r);
    i = Math.max(r.end, i + 1);
  }
  if (!all.length) return null;
  const word = (i: number) => tokens[i]?.toLocaleLowerCase() ?? "";
  const money = all.filter((r) => r.words.some((w) => MONEY.has(w.toLocaleLowerCase())) || MONEY.has(word(r.start - 1)) || MONEY.has(word(r.end)));
  const pick = (list: typeof all) => list.reduce((a, b) => (b.rupees > a.rupees ? b : a));
  const chosen = money.length ? pick(money) : (() => {
    const notQty = all.filter((r) => !UNITS.has(word(r.end)));
    return pick(notQty.length ? notQty : all);
  })();
  // the quantities said too ("2 litre") stay in the note; only the money's own words are left out
  return { rupees: chosen.rupees, words: chosen.words };
}
