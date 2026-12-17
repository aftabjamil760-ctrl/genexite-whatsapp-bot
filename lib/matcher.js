// The "brain" of the bot. No AI and no external API: it scores every Q&A row from
// MongoDB against the client's message and picks the best one.
import { EXTRA_KEYWORDS } from './extraKeywords.js';

export const FALLBACK_ID = 'QA045';
const MIN_SCORE = 1.5;

// Words too common to show what the client wants.
const STOPWORDS = new Set(('a an the is are am i you u we me my your our it to of for on in do does can could will would ' +
  'and or please plz pls sir madam ka ki ke ko hai hain ho se me mein kya aap ap hum').split(' '));
// Keywords that are real clues but weak alone.
const WEAK = new Set(('how what where show work start time best form edit phone website type call talk why offer build make ' +
  'design patient owner later think open content details support change issue problem search rank feel free kind').split(' '));
// Words that mean "yes" only when they are (almost) the whole message.
const AFFIRMATIVE = new Set(['yes', 'haan', 'han', 'jee', 'ji']);
const POLITE_ONLY = new Set(['greeting']);

// Spellings clients often use.
const ALIASES = {
  websites: 'website', web: 'website', site: 'website', webiste: 'website', prices: 'price', pricing: 'price',
  charge: 'charges', packges: 'packages', kitny: 'kitne', kitni: 'kitna', btao: 'batao', thnx: 'thanks',
  thx: 'thanks', asslam: 'assalam', walaikum: 'alaikum', nhi: 'nahi', nai: 'nahi', chahye: 'chahiye',
};

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .map((w) => ALIASES[w] || w)
    .join(' ');
}

const hasPhrase = (haystack, phrase) => ` ${haystack} `.includes(` ${phrase} `);

// true if the two words differ by one typo (one letter added, removed or changed)
function oneTypo(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

function scoreRow(row, message, words) {
  const samples = (row.sampleQuestions || []).map(normalize).filter(Boolean);
  if (row.qaId !== FALLBACK_ID && samples.includes(message)) return 100;

  const keywords = new Set([...(row.keywords || []), ...(EXTRA_KEYWORDS[row.qaId] || [])].map(normalize).filter(Boolean));
  let score = 0;
  const used = new Set();
  // longest phrases first, so "monthly charges" counts once, not three times
  for (const kw of [...keywords].sort((a, b) => b.length - a.length)) {
    const parts = kw.split(' ');
    if (AFFIRMATIVE.has(kw)) {
      if (words.length <= 3 && words.includes(kw) && words.every((w) => AFFIRMATIVE.has(w) || ['sir', 'g'].includes(w))) score += 3;
      continue;
    }
    if (hasPhrase(message, kw)) {
      if (parts.every((p) => used.has(p))) continue;
      parts.forEach((p) => used.add(p));
      score += parts.length > 1 ? parts.length * 2.5 : WEAK.has(kw) || STOPWORDS.has(kw) ? 0.8 : 2;
    } else if (parts.length === 1 && kw.length >= 5 && !WEAK.has(kw)) {
      if (words.some((w) => w.length >= 5 && !used.has(w) && oneTypo(w, kw))) score += 1.6;
    }
  }

  // similarity with the sample questions (helps when no keyword is decisive)
  const meaningful = words.filter((w) => !STOPWORDS.has(w));
  let best = 0;
  for (const sample of samples) {
    const tokens = sample.split(' ').filter((w) => !STOPWORDS.has(w));
    if (!tokens.length || !meaningful.length) continue;
    const common = tokens.filter((t) => meaningful.includes(t)).length;
    best = Math.max(best, (2 * common) / (tokens.length + meaningful.length));
  }
  // "clinic website ki price" is a price question, not a clinic question
  if (row.category === 'pricing' && score >= 2) score += 2;
  return score + best * 3;
}

/** Returns { row, score, matched } where row is the fallback row when nothing fits. */
export function findAnswer(text, rows) {
  const fallback = rows.find((r) => r.qaId === FALLBACK_ID) || null;
  const message = normalize(text);
  if (!message) return { row: fallback, score: 0, matched: false };
  const words = message.split(' ');

  const scored = rows
    .filter((r) => r.qaId !== FALLBACK_ID)
    .map((row) => ({ row, score: scoreRow(row, message, words) }))
    .filter((s) => s.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.row.qaId.localeCompare(b.row.qaId));

  // "not interested" / "stop" always wins: never argue with an opt-out
  const optOut = scored.find((s) => s.row.intent === 'not_interested' && s.score >= 2);
  if (optOut) return { ...optOut, matched: true };

  // "salam, price kya hai" must answer the price, not only say hello
  const real = scored.find((s) => !POLITE_ONLY.has(s.row.category));
  const top = real || scored[0];
  return top ? { ...top, matched: true } : { row: fallback, score: 0, matched: false };
}

// Many businesses have their own auto-reply. Answering it creates a bot-to-bot loop.
const AUTO_REPLY = [
  /thank(s| you) for (contacting|messaging|reaching|your message)/i,
  /how (can|may) (we|i) (help|assist) you/i,
  /(we are|were|we're) (currently )?(unavailable|away|closed)/i,
  /(will|shall) (get back|respond|reply) (to you )?(as soon|shortly|soon)/i,
  /automated (message|reply|response)/i,
  /رابطہ کرنے کا شکریہ/,
];
export const looksLikeAutoReply = (text) => AUTO_REPLY.some((re) => re.test(String(text || '')));
