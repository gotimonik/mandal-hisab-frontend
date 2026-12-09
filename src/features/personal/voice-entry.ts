import { spokenNumber } from "@/lib/spoken-number";
import type { PCategory, PWallet } from "./types";

/**
 * Quick add by voice: "doodh 120 cash", "દૂધ 120 રોકડ", "पेट्रोल 500 UPI", "salary 25000 bank".
 * The phone's speech recognition gives text (in Gujarati / Hindi letters when spoken in those);
 * here it is read for an amount, money in or out, a category and a wallet. Whatever is not
 * understood stays for the person to pick, and the rest of the words become the note.
 */

/** words that say "money came in" */
const IN_WORDS = ["salary", "pagar", "પગાર", "वेतन", "तनख्वाह", "सैलरी", "received", "got", "mila", "મળ્યા", "આવ્યા", "मिले", "मिला", "आए", "income", "આવક", "आमदनी", "refund", "રિફંડ", "रिफंड", "byaj", "વ્યાજ", "ब्याज", "interest"];

/** a few everyday words for each starter category (English, Hinglish, Gujarati, Hindi) */
const CATEGORY_WORDS: Record<string, string[]> = {
  food: ["food", "khana", "khaana", "nasta", "nashta", "hotel", "restaurant", "chai", "tea", "coffee", "lunch", "dinner", "breakfast", "jamvanu", "જમવાનું", "નાસ્તો", "ચા", "હોટલ", "खाना", "नाश्ता", "चाय", "होटल"],
  groceries: ["milk", "doodh", "dudh", "grocery", "groceries", "kirana", "sabji", "sabzi", "vegetable", "vegetables", "fruit", "fruits", "rashan", "atta", "દૂધ", "દુધ", "શાક", "શાકભાજી", "કરિયાણું", "ફળ", "દૂધવાળો", "दूध", "सब्ज़ी", "सब्जी", "किराना", "राशन", "फल"],
  transport: ["petrol", "diesel", "fuel", "auto", "rickshaw", "bus", "train", "taxi", "uber", "ola", "cng", "toll", "parking", "પેટ્રોલ", "ડીઝલ", "રિક્ષા", "બસ", "ટ્રેન", "भाड़ा", "पेट्रोल", "डीज़ल", "डीजल", "रिक्शा", "बस", "ट्रेन"],
  bills: ["bill", "light", "electricity", "recharge", "mobile", "wifi", "internet", "gas", "cylinder", "dth", "water", "બિલ", "લાઇટ", "રિચાર્જ", "ગેસ", "બાટલો", "बिल", "बिजली", "रिचार्ज", "गैस", "सिलेंडर"],
  home: ["rent", "bhadu", "bhada", "kiraya", "maintenance", "repair", "ભાડું", "મેન્ટેનન્સ", "किराया", "मेंटेनेंस"],
  shopping: ["shopping", "clothes", "kapda", "kapde", "shoes", "amazon", "flipkart", "કપડાં", "ખરીદી", "कपड़े", "शॉपिंग"],
  health: ["medicine", "dawa", "dava", "doctor", "hospital", "medical", "test", "દવા", "ડૉક્ટર", "ડોક્ટર", "દવાખાનું", "दवा", "डॉक्टर", "अस्पताल"],
  education: ["school", "fees", "fee", "tuition", "books", "college", "સ્કૂલ", "ફી", "ટ્યુશન", "ચોપડી", "स्कूल", "फीस", "ट्यूशन", "किताब"],
  family: ["gift", "family", "chandlo", "shagun", "ચાંદલો", "ભેટ", "गिफ्ट", "शगुन", "तोहफा"],
  festival: ["diwali", "puja", "pooja", "temple", "mandir", "festival", "navratri", "દિવાળી", "પૂજા", "મંદિર", "તહેવાર", "दिवाली", "पूजा", "मंदिर", "त्योहार"],
  savings: ["hapta", "mandal", "savings", "bachat", "હપ્તો", "મંડળ", "બચત", "हप्ता", "मंडल", "बचत"],
  loan: ["emi", "loan", "installment", "kist", "હપ્તા", "લોન", "ईएमआई", "लोन", "किस्त"],
  salary: IN_WORDS.slice(0, 6),
  business: ["business", "dhandho", "dukan", "sale", "ધંધો", "દુકાન", "વકરો", "धंधा", "दुकान", "बिक्री"],
  interest: ["interest", "byaj", "વ્યાજ", "ब्याज"],
  gift: ["gift", "shagun", "ચાંદલો", "ભેટ", "शगुन"],
  refund: ["refund", "cashback", "રિફંડ", "रिफंड"],
};

/** words for each kind of wallet */
const WALLET_WORDS: Record<string, string[]> = {
  cash: ["cash", "rokda", "rokad", "nakad", "naqad", "રોકડ", "રોકડા", "કેશ", "नकद", "कैश", "नगद"],
  upi: ["upi", "gpay", "googlepay", "phonepe", "paytm", "bhim", "યુપીઆઈ", "ગૂગલ", "ફોનપે", "पेटीएम", "फोनपे", "यूपीआई"],
  bank: ["bank", "account", "બેંક", "ખાતું", "बैंक", "खाता"],
  card: ["card", "credit", "debit", "કાર્ડ", "कार्ड"],
};
const UPI_APP_WORDS: Record<string, string[]> = { gpay: ["gpay", "googlepay", "google", "ગૂગલ"], phonepe: ["phonepe", "ફોનપે", "फोनपे"], paytm: ["paytm", "पेटीएम", "પેટીએમ"], bhim: ["bhim"] };

const norm = (s: string) => s.toLocaleLowerCase().replace(/[.,!?।]/g, " ").replace(/\s+/g, " ").trim();
const words = (s: string) => norm(s).split(" ").filter(Boolean);
const has = (ws: string[], list: string[]) => ws.some((w) => list.includes(w)) || list.some((x) => x.includes(" ") && ws.join(" ").includes(x));

export interface SpokenEntry {
  amountPaise: number | null;
  type: "expense" | "income";
  categoryId: string | null;
  walletId: string | null;
  note: string;
}

export function parseSpokenEntry(text: string, book: { wallets: PWallet[]; categories: PCategory[] }, label: (c: PCategory) => string, walletLabel: (w: PWallet) => string): SpokenEntry {
  const ws = words(text);
  const spoken = spokenNumber(text);
  const amountPaise = spoken ? Math.round(spoken.rupees * 100) : null;
  const amountWords = new Set((spoken?.words ?? []).map((w) => norm(w)));
  const type: "expense" | "income" = has(ws, IN_WORDS) ? "income" : "expense";

  // a category: its own name said, else an everyday word for one of the starter ones
  const cats = book.categories.filter((c) => !c.isArchived && c.kind === type);
  let category: PCategory | undefined = cats.find((c) => [c.name, label(c)].some((n) => n.trim() && norm(text).includes(norm(n))));
  if (!category) {
    for (const c of cats) {
      const list = c.key ? CATEGORY_WORDS[c.key] : undefined;
      const hit = list && ws.find((w) => list.includes(w));
      if (hit) {
        category = c;
        break;
      }
    }
  }
  // the same word may name a custom category ("doodhwala"): look at its name's words too
  if (!category) category = cats.find((c) => words(c.name).some((w) => w.length >= 3 && ws.includes(w)));

  // a wallet: its name said, else a word for its kind (and UPI app)
  const live = book.wallets.filter((w) => !w.isArchived);
  let wallet: PWallet | undefined = live.find((w) => [w.name, walletLabel(w)].some((n) => n.trim() && norm(text).includes(norm(n))));
  if (!wallet) {
    for (const [app, list] of Object.entries(UPI_APP_WORDS)) {
      if (has(ws, list)) wallet = live.find((w) => w.kind === "upi" && w.upiApp === app);
      if (wallet) break;
    }
  }
  if (!wallet) {
    for (const [kind, list] of Object.entries(WALLET_WORDS)) {
      const hit = ws.find((w) => list.includes(w));
      if (!hit) continue;
      // UPI money usually sits in the bank: a bank wallet if there is no UPI one
      wallet = live.find((w) => w.kind === kind) ?? (kind === "upi" ? live.find((w) => w.kind === "bank") : undefined);
      if (wallet) break;
    }
  }

  // the note: what was said, without the amount and the words that named the wallet
  const walletWords = new Set([...Object.values(WALLET_WORDS).flat(), ...Object.values(UPI_APP_WORDS).flat(), ...(wallet ? [...words(wallet.name), ...words(walletLabel(wallet))] : [])]);
  const note = text
    .split(/\s+/)
    .filter((w) => w && !amountWords.has(norm(w)) && !/^[₹\d०-९૦-૯][\d,.०-९૦-૯]*$/.test(w) && !(wallet && walletWords.has(norm(w))))
    .join(" ")
    .trim();

  return { amountPaise, type, categoryId: category?._id ?? null, walletId: wallet?._id ?? null, note: note.slice(0, 120) };
}
