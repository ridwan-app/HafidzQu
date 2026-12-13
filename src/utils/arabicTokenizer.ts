/**
 * Smart Arabic Mushaf Tokenizer for HafidzQu.
 * - Preserves full Uthmani tashkeel.
 * - NEVER splits Qur'anic waqaf / pause marks (ۖ ۗ ۘ ۙ ۚ ۛ ۜ ۞ ۩) into standalone clickable tiles;
 *   attaches trailing waqaf marks to the preceding word and leading rub-el-hizb marks (۞) to the following word.
 * - Cleanly separates Bismillah prefix returned by AlQuran.cloud on Ayah 1 (except Surah 1 & 9).
 */

// Unicode range covering Qur'anic annotation signs: ۖ ۗ ۘ ۙ ۚ ۛ ۜ ۝ ۞ ۟ ۠ ۡ ۢ ۣ ۤ ۥ ۦ ۧ ۨ ۩ ۪ ۫ ۬ ۭ
const STANDALONE_WAQAF_REGEX = /^[\u06D6-\u06ED\u06DD\u06DE\u06E9\u200C\u200D]+$/;
const LEADING_RUB_HIZB_REGEX = /^[\u06DE\u06E9]+$/;

const BISMILLAH_PREFIXES = [
  'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
  'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
  'بسم الله الرحمن الرحيم',
];

export function stripLeadingBismillah(
  arabicText: string,
  surahNumber: number,
  ayahNumber: number
): string {
  const trimmed = arabicText.trim();
  if (surahNumber === 1 || surahNumber === 9 || ayahNumber !== 1) {
    return trimmed;
  }

  for (const prefix of BISMILLAH_PREFIXES) {
    if (trimmed.startsWith(prefix)) {
      const stripped = trimmed.slice(prefix.length).trim();
      if (stripped.length > 0) {
        return stripped;
      }
    }
  }

  // Fallback: compare normalized first 4 tokens against Bismillah
  const rawTokens = trimmed.split(/\s+/);
  if (rawTokens.length > 4) {
    const firstFour = rawTokens.slice(0, 4).map(normalizeArabic).join(' ');
    if (firstFour === 'بسم الله الرحمن الرحيم') {
      return rawTokens.slice(4).join(' ').trim();
    }
  }

  return trimmed;
}

/**
 * Splits an Arabic ayah into authentic clickable word tiles.
 * Never produces a standalone waqaf or pause mark token.
 */
export function tokenizeArabicAyah(arabicText: string): string[] {
  const cleaned = arabicText.replace(/\uFEFF/g, '').trim();
  if (!cleaned) return [];

  const rawParts = cleaned.split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  let pendingLeadingMark = '';

  for (let i = 0; i < rawParts.length; i++) {
    const part = rawParts[i];

    // If this token is ONLY a leading Rub el Hizb (۞) or Sajdah sign at the start
    if (LEADING_RUB_HIZB_REGEX.test(part) && tokens.length === 0) {
      pendingLeadingMark = pendingLeadingMark ? `${pendingLeadingMark} ${part}` : part;
      continue;
    }

    // If this token is ONLY Qur'anic waqaf / annotation marks (ۖ ۗ ۚ ۛ ۞ etc.)
    if (STANDALONE_WAQAF_REGEX.test(part)) {
      if (tokens.length > 0) {
        // Attach waqaf mark cleanly to the preceding Arabic word
        tokens[tokens.length - 1] = `${tokens[tokens.length - 1]} ${part}`;
      } else {
        pendingLeadingMark = pendingLeadingMark ? `${pendingLeadingMark} ${part}` : part;
      }
      continue;
    }

    if (pendingLeadingMark) {
      tokens.push(`${pendingLeadingMark} ${part}`);
      pendingLeadingMark = '';
    } else {
      tokens.push(part);
    }
  }

  if (pendingLeadingMark && tokens.length > 0) {
    tokens[tokens.length - 1] = `${tokens[tokens.length - 1]} ${pendingLeadingMark}`;
  }

  return tokens;
}

/**
 * Strips diacritics & waqaf marks for structural comparison (never shown to user).
 */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Converts Western digits to Arabic-Indic Mushaf numerals (١٢٣...).
 */
export function toArabicIndicDigits(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? digits[Number(ch)] : ch))
    .join('');
}

const FALLBACK_MUTQIN_DISTRACTORS = [
  'ٱلَّذِينَ',
  'إِنَّ',
  'وَمَا',
  'عَلَيْهِمْ',
  'رَبِّكَ',
  'يَوْمَئِذٍ',
  'ٱلْحَقِّ',
  'ٱلْعَٰلَمِينَ',
  'قُلْ',
  'فَإِنَّ',
  'لَا',
  'ٱلنَّاسِ',
  'ٱلْفَلَقِ',
  'بِرَبِّ',
  'مِنْ',
  'شَرِّ',
];

/**
 * Generates N smart distractor words for Level 3 (Mutqin) from other ayahs
 * in the same surah (preferred because they sound/look similar in context),
 * falling back to curated Qur'anic words if the surah is very short.
 */
export function pickSmartDistractors(
  currentTokens: string[],
  otherAyahsArabic: string[],
  count = 2
): string[] {
  const existingNorm = new Set(currentTokens.map(normalizeArabic));
  const candidatePool: string[] = [];

  for (const ayahText of otherAyahsArabic) {
    const words = tokenizeArabicAyah(ayahText);
    for (const w of words) {
      const norm = normalizeArabic(w);
      if (norm.length >= 2 && !existingNorm.has(norm)) {
        candidatePool.push(w);
      }
    }
  }

  // Deduplicate candidates by normalized form
  const uniqueCandidates: string[] = [];
  const seen = new Set<string>();
  for (const cand of [...candidatePool, ...FALLBACK_MUTQIN_DISTRACTORS]) {
    const norm = normalizeArabic(cand);
    if (!existingNorm.has(norm) && !seen.has(norm)) {
      seen.add(norm);
      uniqueCandidates.push(cand);
    }
  }

  // Deterministic-feeling shuffle using Fisher-Yates
  const pool = [...uniqueCandidates];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  return pool.slice(0, count);
}

/**
 * Splits Indonesian translation into balanced readable chunks (4 to 8 tiles)
 * for Tadabbur (Susun Arti) so long sentences stay ergonomic on mobile screens.
 */
export function tokenizeIndonesianTranslation(translation: string): string[] {
  const words = translation.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 7) {
    return words;
  }

  // Group into balanced 2-3 word meaningful phrases
  const targetChunks = Math.min(8, Math.max(5, Math.ceil(words.length / 2.5)));
  const chunkSize = Math.ceil(words.length / targetChunks);
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize).join(' '));
  }
  return chunks;
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
