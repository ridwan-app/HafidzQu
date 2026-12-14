/**
 * 3-Tier "Guru Tahfidz" Qur'anic Arabic speech-to-text alignment matcher.
 *
 * Design principles:
 * - Tier 1 (Exact / Hijau):
 *   Normalizes ONLY genuine Uthmani vs Imla'i orthographic equivalents that sound identical
 *   (diacritics, alef forms, Uthmani dagger alif, single-lam al-layl, waqf ta marbutah,
 *   and Uthmani defective medial/trailing alifs). 100% exact consonants.
 *
 * - Tier 2 (Soft-Warning / Kuning):
 *   Allows flow to continue without stalling when a longer word (target >= 4 chars,
 *   orthographic skeleton >= 3 chars) matches 100% EXCEPT for a single makhraj-neighbor
 *   consonant commonly conflated by Google Voice MSA (e.g. ثَجَّاجًا heard as سجاجا / زجاجا,
 *   or ص/س, ذ/ز/ظ, د/ض, ت/ط, ح/ه). Word is flagged as AMBER so the reciter sees it
 *   clearly in the Mushaf and end-of-session review without breaking flow.
 *   Short/critical words (e.g. قُلْ vs كُلْ, عَمَّ) remain strictly blocked.
 *
 * - Tier 3 (Anti-Macet Rescue / Kuning):
 *   If Google Voice completely mangles 1 rare Qur'anic word (user genuinely spoke a word
 *   at that position) AND the user fluently recites the next 2 consecutive words with
 *   STRICT Tier-1 exact accuracy, the stuck word is released with an AMBER flag so
 *   recitation never deadlocks anywhere across the 30 Juz.
 *
 * - Strict Memorization Guard:
 *   Wrong words, skipped ayahs, or unattempted words are NEVER accepted.
 */

// Exclude U+06E5 (small waw ۥ) and U+06E6 (small ya ۦ) from blind stripping so medial occurrences
// (e.g. ٱلْمَوْءُۥدَةُ -> المووده, إِۦلَٰفِهِمْ -> ايلافهم) are preserved before final-shilah cleanup.
const HARAKAT_AND_MARKS_REGEX =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06E4\u06E7-\u06ED\u0640\u06DD\u06DE\u06E9\uFD3E\uFD3F\u200B-\u200F\u202A-\u202E]/g;

const NON_ARABIC_REGEX = /[^\u0621-\u064A\s]/g;

/**
 * Symmetric map of closely adjacent Arabic makhraj / Google-Voice-MSA confusable letters.
 * ONLY used in Tier 2 (Soft-Warning AMBER) on longer words where all other consonants match 100%.
 */
const MAKHRAJ_NEIGHBORS: Record<string, string> = {
  ث: 'سصز',
  س: 'ثص',
  ص: 'سث',
  ذ: 'زظد',
  ز: 'ذظث',
  ظ: 'ذزض',
  ض: 'دظ',
  د: 'ضتذ',
  ت: 'طده',
  ط: 'ت',
  ح: 'هخ',
  ه: 'حت',
  خ: 'حغ',
  ق: 'كغ',
  ك: 'ق',
  غ: 'خق',
};

function areMakhrajNeighbors(a: string, b: string): boolean {
  if (a === b) return true;
  const neighbors = MAKHRAJ_NEIGHBORS[a];
  return Boolean(neighbors && neighbors.includes(b));
}

/**
 * Normalizes Uthmani Mushaf text and Google Voice MSA Arabic into a clean
 * diacritic-free Arabic letter sequence while preserving EVERY distinct consonant.
 */
export function normalizeArabicForSpeech(raw: string): string {
  if (!raw) return '';

  return raw
    // 1) Medial alef-maqsurah + dagger alif (e.g. أَتَىٰكَ -> أتاك, ضُحَىٰهَا -> ضحاها, أَدْرَىٰكَ -> أدراك)
    .replace(/\u0649\u0670(?=[\u0621-\u064A\u0671])/g, 'ا')
    // 2) Word-final alef-maqsurah + dagger alif (e.g. عَلَىٰ -> علي, مُوسَىٰ -> موسي)
    .replace(/\u0649\u0670/g, 'ي')
    // 3) Uthmani waw + dagger alif (e.g. الصَّلَوٰةَ -> الصلاة, الزَّكَوٰةَ -> الزكاة)
    .replace(/\u0648\u0670/g, 'ا')
    // 4) Medial small waw / small ya in Uthmani (e.g. ٱلْمَوْءُۥدَةُ, إِۦلَٰفِهِمْ);
    //    strip word-final shilah marks (e.g. بِهِۦ, لَهُۥ)
    .replace(/\u06E5(?=[\u0621-\u064A\u0671])/g, 'و')
    .replace(/\u06E6(?=[\u0621-\u064A\u0671])/g, 'ي')
    .replace(/[\u06E5\u06E6]/g, '')
    // 5) Strip diacritics & pause marks
    .replace(HARAKAT_AND_MARKS_REGEX, '')
    // 6) Unify alef & orthographic equivalents (keep ئ and ؤ distinct as hamzah seats until comparison!)
    .replace(/[إأآٱٲٳٵ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ء/g, '')
    .replace(NON_ARABIC_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips ONLY non-initial alif ("ا") and hamzah-seats ("ئ", "ؤ") plus Uthmani double-lam / double-ya
 * spelling differences while preserving 100% of all distinct Arabic consonants in exact order.
 */
function toUthmaniOrthographicForm(normWord: string): string {
  if (!normWord) return '';
  let w = normWord.replace(/[ئؤ]/g, '');
  // Normalize Uthmani single-lam definite article before lam (e.g. ٱلَّيْلَ "اليل" vs MSA "الليل",
  // وَٱلَّيْلِ "واليل" vs "والليل", ٱلَّوَّامَةِ "الوامه" vs "اللوامة") without touching "الله"
  if (w !== 'الله' && w !== 'والله' && w !== 'بالله' && w !== 'تالله' && w !== 'فالله') {
    w = w.replace(/^([وفبك]?ا)لل/, '$1ل');
  }
  // Normalize Uthmani single-ya vs Imla'i double-ya at word end (e.g. يُحْىِ vs يحيي, يَسْتَحْىِۦٓ vs يستحيي)
  if (w.length >= 4 && w.endsWith('يي')) {
    w = w.slice(0, -1);
  }
  // Normalize Uthmani silent plural alef after waw (e.g. امنوا vs امنو)
  if (w.length >= 3 && w.endsWith('وا')) {
    w = w.slice(0, -1);
  }
  // Normalize final alif vs alif-maqsurah (e.g. طَغَا vs طغى, دَعَا vs دعى) for words >= 3 chars
  if (w.length >= 3 && w.endsWith('ي')) {
    w = w.slice(0, -1) + 'ا';
  }
  // Strip non-initial alif when remaining consonant skeleton has >= 2 letters
  if (w.length > 2) {
    const stripped = w[0] + w.slice(1).replace(/ا/g, '');
    if (stripped.length >= 2) {
      w = stripped;
    }
  }
  return w;
}

/**
 * Tier 1: Strict makhraj-faithful equality check between a spoken Arabic token and a target Qur'an word.
 * Rejects any substituted, added, or missing consonant (e.g. ق vs ك, س vs ث/ص, ع vs ا, ح vs ه, ذ vs ز vs ظ).
 */
export function isStrictQuranWordMatch(spokenNorm: string, targetNorm: string): boolean {
  if (!spokenNorm || !targetNorm) return false;

  // 1) Exact normalized letter-for-letter match
  if (spokenNorm === targetNorm) return true;

  // 2) Exact Rasm Utsmani <-> Imla'i orthographic match (100% exact consonants)
  const orthoSpoken = toUthmaniOrthographicForm(spokenNorm);
  const orthoTarget = toUthmaniOrthographicForm(targetNorm);
  if (orthoSpoken && orthoSpoken === orthoTarget) {
    return true;
  }

  // Also check ؤ treated as و (e.g. ٱلْمَوْءُۥدَةُ "المووده" vs "الموءودة" "المووده")
  const wawSpoken = toUthmaniOrthographicForm(spokenNorm.replace(/ؤ/g, 'و'));
  const wawTarget = toUthmaniOrthographicForm(targetNorm.replace(/ؤ/g, 'و'));
  if (wawSpoken && wawSpoken === wawTarget) {
    return true;
  }

  // 3) Authentic Qur'anic idgham/contraction equivalents transcribed expanded by MSA STT
  //    e.g. عَمَّ (from عَنْ مَا) -> "عم", "عما", or "عن ما" ("عنما"); أَلَّوِ -> "أن لو" ("انلو")
  if (
    (targetNorm === 'عم' && (spokenNorm === 'عما' || spokenNorm === 'عنما')) ||
    (targetNorm === 'فيما' && spokenNorm === 'فيم') ||
    (targetNorm === 'مما' && (spokenNorm === 'مم' || spokenNorm === 'منما')) ||
    (targetNorm === 'بما' && spokenNorm === 'بم') ||
    (targetNorm === 'والو' && spokenNorm === 'وانلو') ||
    (targetNorm === 'الو' && spokenNorm === 'انلو')
  ) {
    return true;
  }

  return false;
}

/**
 * Tier 2: Soft-warning makhraj-neighbor match (AMBER flag).
 * Only triggers for longer words (target >= 4 normalized letters AND consonant skeleton >= 3 letters)
 * where EVERY consonant matches EXCEPT exactly 1 makhraj-neighbor letter (e.g. ثَجَّاجًا <-> سجاجا/زجاجا).
 * Short/critical words (e.g. قل vs كل, عم vs ام) are NEVER accepted here.
 */
export function isSoftMakhrajQuranWordMatch(spokenNorm: string, targetNorm: string): boolean {
  if (!spokenNorm || !targetNorm) return false;
  if (targetNorm.length < 4 || spokenNorm.length < 3) return false;

  const orthoSpoken = toUthmaniOrthographicForm(spokenNorm);
  const orthoTarget = toUthmaniOrthographicForm(targetNorm);
  if (orthoTarget.length < 3 || orthoSpoken.length !== orthoTarget.length) {
    return false;
  }

  let diffCount = 0;
  for (let i = 0; i < orthoTarget.length; i++) {
    const sChar = orthoSpoken[i];
    const tChar = orthoTarget[i];
    if (sChar === tChar) continue;
    if (!areMakhrajNeighbors(sChar, tChar)) {
      return false;
    }
    diffCount += 1;
    if (diffCount > 1) return false;
  }

  return diffCount === 1;
}

export interface FlaggedLiveWord {
  /** Global 0-based index inside expectedWords (full range). */
  wordIndex: number;
  /** Original Mushaf word with harakat. */
  expectedWord: string;
  /** What Google Voice heard (if available). */
  heardText?: string;
  /** 'makhraj' = Tier 2 single makhraj-neighbor mismatch; 'unclear' = Tier 3 anti-macet 2-word-ahead rescue. */
  reason: 'makhraj' | 'unclear';
}

const ISTIADZAH_PREFIX = ['اعوذ', 'بالله', 'من', 'الشيطان', 'الرجيم'];
const BASMALAH_PREFIX = ['بسم', 'الله', 'الرحمن', 'الرحيم'];

function stripOptionalPrefix(
  spokenTokens: string[],
  targetTokens: string[],
  prefix: string[]
): string[] {
  if (spokenTokens.length <= prefix.length) return spokenTokens;
  if (
    targetTokens.length >= 2 &&
    isStrictQuranWordMatch(targetTokens[0], prefix[0]) &&
    isStrictQuranWordMatch(targetTokens[1], prefix[1])
  ) {
    return spokenTokens;
  }

  let matched = 0;
  for (let i = 0; i < prefix.length && i < spokenTokens.length; i++) {
    if (isStrictQuranWordMatch(spokenTokens[i], prefix[i])) {
      matched++;
    }
  }
  if (matched === prefix.length) {
    return spokenTokens.slice(prefix.length);
  }
  return spokenTokens;
}

/**
 * Attempts a single STRICT (Tier 1) match step at (sIdx, tIdx).
 * Returns consumed counts { sStep, tStep } if matched, else null.
 */
function tryStrictStep(
  spokenTokens: string[],
  targetTokens: string[],
  sIdx: number,
  tIdx: number
): { sStep: number; tStep: number } | null {
  if (sIdx >= spokenTokens.length || tIdx >= targetTokens.length) return null;
  const spoken = spokenTokens[sIdx];
  const target = targetTokens[tIdx];

  if (isStrictQuranWordMatch(spoken, target)) {
    return { sStep: 1, tStep: 1 };
  }
  if (sIdx + 1 < spokenTokens.length) {
    const mergedSpoken = spoken + spokenTokens[sIdx + 1];
    if (isStrictQuranWordMatch(mergedSpoken, target)) {
      return { sStep: 2, tStep: 1 };
    }
  }
  if (tIdx + 1 < targetTokens.length) {
    const mergedTarget = target + targetTokens[tIdx + 1];
    if (isStrictQuranWordMatch(spoken, mergedTarget)) {
      return { sStep: 1, tStep: 2 };
    }
  }
  return null;
}

/**
 * Attempts a single SOFT-WARNING (Tier 2) match step at (sIdx, tIdx).
 * Returns consumed counts + heard text if matched, else null.
 */
function trySoftStep(
  spokenTokens: string[],
  targetTokens: string[],
  sIdx: number,
  tIdx: number
): { sStep: number; tStep: number; heard: string } | null {
  if (sIdx >= spokenTokens.length || tIdx >= targetTokens.length) return null;
  const spoken = spokenTokens[sIdx];
  const target = targetTokens[tIdx];

  if (isSoftMakhrajQuranWordMatch(spoken, target)) {
    return { sStep: 1, tStep: 1, heard: spoken };
  }
  if (sIdx + 1 < spokenTokens.length) {
    const mergedSpoken = spoken + spokenTokens[sIdx + 1];
    if (isSoftMakhrajQuranWordMatch(mergedSpoken, target)) {
      return { sStep: 2, tStep: 1, heard: `${spoken} ${spokenTokens[sIdx + 1]}` };
    }
  }
  return null;
}

function runThreeTierAlignment(
  spokenTokens: string[],
  targetTokens: string[],
  rawExpectedWords: string[],
  startTargetIndex: number
): {
  nextTargetIndex: number;
  lastMatchedSpokenIndex: number;
  flaggedWords: FlaggedLiveWord[];
} {
  let tIdx = startTargetIndex;
  let sIdx = 0;
  let lastMatchedSpokenIndex = -1;
  const flaggedWords: FlaggedLiveWord[] = [];

  while (tIdx < targetTokens.length && sIdx < spokenTokens.length) {
    // 1) Tier 1: Strict exact match (GREEN)
    const strictStep = tryStrictStep(spokenTokens, targetTokens, sIdx, tIdx);
    if (strictStep) {
      lastMatchedSpokenIndex = sIdx + strictStep.sStep - 1;
      tIdx += strictStep.tStep;
      sIdx += strictStep.sStep;
      continue;
    }

    // 2) Tier 2: Soft-warning single makhraj-neighbor match on longer words (AMBER)
    const softStep = trySoftStep(spokenTokens, targetTokens, sIdx, tIdx);
    if (softStep) {
      flaggedWords.push({
        wordIndex: tIdx,
        expectedWord: rawExpectedWords[tIdx] || targetTokens[tIdx],
        heardText: softStep.heard,
        reason: 'makhraj',
      });
      lastMatchedSpokenIndex = sIdx + softStep.sStep - 1;
      tIdx += softStep.tStep;
      sIdx += softStep.sStep;
      continue;
    }

    // 3) Tier 3: Anti-Macet 2-Word-Ahead Rescue (AMBER)
    //    Only triggers if:
    //    a) There are at least 2 target words after tIdx, AND
    //    b) The reciter genuinely spoke at least 1 word attempt for tIdx (sIdx > lastMatchedSpokenIndex + 1),
    //       so skipped words like "ثُمَّ" in An-Naba' 5 are NEVER bypassed without speaking them, AND
    //    c) The next 2 consecutive target words BOTH match STRICTLY (Tier 1)!
    const spokeAttemptForCurrent = sIdx > lastMatchedSpokenIndex + 1;
    if (spokeAttemptForCurrent && tIdx + 2 < targetTokens.length) {
      const nextOne = tryStrictStep(spokenTokens, targetTokens, sIdx, tIdx + 1);
      if (nextOne) {
        const nextTwo = tryStrictStep(
          spokenTokens,
          targetTokens,
          sIdx + nextOne.sStep,
          tIdx + 1 + nextOne.tStep
        );
        if (nextTwo) {
          const attemptedText = spokenTokens
            .slice(lastMatchedSpokenIndex + 1, sIdx)
            .slice(-2)
            .join(' ');
          flaggedWords.push({
            wordIndex: tIdx,
            expectedWord: rawExpectedWords[tIdx] || targetTokens[tIdx],
            heardText: attemptedText || undefined,
            reason: 'unclear',
          });
          lastMatchedSpokenIndex = sIdx + nextOne.sStep + nextTwo.sStep - 1;
          tIdx = tIdx + 1 + nextOne.tStep + nextTwo.tStep;
          sIdx = sIdx + nextOne.sStep + nextTwo.sStep;
          continue;
        }
      }
    }

    // Wrong or repeated word: DO NOT skip target word!
    // Wait at tIdx and check if a later spoken word corrects/retries tIdx.
    sIdx += 1;
  }

  return { nextTargetIndex: tIdx, lastMatchedSpokenIndex, flaggedWords };
}

export interface LiveSpeechMatchResult {
  matchedCount: number;
  spokenTokensCount: number;
  normalizedTranscript: string;
  /** True when user spoke new words after the last matched position that did NOT match the expected word. */
  hasMismatch: boolean;
  /** Latest unmatched spoken Arabic token(s) so UI can show what was heard instead. */
  unmatchedSpokenTail: string;
  /** Words in this listening run that passed via Tier 2 (makhraj soft-warning) or Tier 3 (anti-macet rescue). */
  flaggedWords: FlaggedLiveWord[];
}

/**
 * Aligns a live Arabic transcript strictly and monotonically against a flat list of expected
 * Qur'an words (single ayah or continuous multi-ayah range) using the 3-Tier Guru Tahfidz model.
 *
 * CRITICAL: `runStartTargetIndex` MUST be the target word index when the current continuous
 * listening run started (NOT the dynamically advancing current placedCount!). This guarantees
 * spoken tokens from earlier ayahs (e.g. An-Naba' 4 "كلا سيعلمون") are NEVER re-scanned and
 * falsely reused to auto-complete later repeated phrases (e.g. An-Naba' 5 "ثم كلا سيعلمون").
 */
export function matchSpokenArabicToAyah(
  spokenText: string,
  expectedWords: string[],
  runStartTargetIndex = 0
): LiveSpeechMatchResult {
  const normalizedTranscript = normalizeArabicForSpeech(spokenText);
  if (!normalizedTranscript || expectedWords.length === 0) {
    return {
      matchedCount: runStartTargetIndex,
      spokenTokensCount: 0,
      normalizedTranscript,
      hasMismatch: false,
      unmatchedSpokenTail: '',
      flaggedWords: [],
    };
  }

  const targetTokens = expectedWords.map((w) => normalizeArabicForSpeech(w));
  let spokenTokens = normalizedTranscript.split(' ').filter(Boolean);

  // Strip optional Isti'adzah / Basmalah ONLY when starting from word 0
  if (runStartTargetIndex === 0) {
    spokenTokens = stripOptionalPrefix(spokenTokens, targetTokens, ISTIADZAH_PREFIX);
    spokenTokens = stripOptionalPrefix(spokenTokens, targetTokens, BASMALAH_PREFIX);
  }

  const clampedStart = Math.max(0, Math.min(targetTokens.length, runStartTargetIndex));

  // Monotonic alignment from where THIS listening run started (each spoken token consumed at most once!)
  const fromRunStart = runThreeTierAlignment(
    spokenTokens,
    targetTokens,
    expectedWords,
    clampedStart
  );

  // If the user resumed mid-range (clampedStart > 0) and chose to re-recite from the very
  // beginning of the range, also evaluate a monotonic pass from index 0 — it only wins if they
  // genuinely re-recited all prior words AND progressed further than fromRunStart.
  const fromBeginning =
    clampedStart > 0
      ? runThreeTierAlignment(spokenTokens, targetTokens, expectedWords, 0)
      : fromRunStart;

  const chosen =
    fromBeginning.nextTargetIndex > fromRunStart.nextTargetIndex
      ? fromBeginning
      : fromRunStart;

  const bestMatched = Math.min(
    targetTokens.length,
    Math.max(clampedStart, chosen.nextTargetIndex)
  );

  // Detect whether there are trailing unmatched spoken words after the last matched spoken token
  const trailingTokens =
    bestMatched < targetTokens.length
      ? spokenTokens.slice(chosen.lastMatchedSpokenIndex + 1)
      : [];
  const hasMismatch = trailingTokens.length > 0 && bestMatched < targetTokens.length;
  const unmatchedSpokenTail = trailingTokens.slice(-3).join(' ');

  return {
    matchedCount: bestMatched,
    spokenTokensCount: spokenTokens.length,
    normalizedTranscript,
    hasMismatch,
    unmatchedSpokenTail,
    flaggedWords: chosen.flaggedWords,
  };
}
