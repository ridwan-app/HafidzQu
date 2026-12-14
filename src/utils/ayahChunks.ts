import { LevelProgressRecord, SurahMeta } from '../types';

export interface AyahChunk {
  label: string;
  start: number;
  end: number;
}

/**
 * Splits a surah into standard sequential practice chunks (10 ayahs per chunk,
 * merging a trailing 1-ayah remainder so Sambung Ayat always has >= 2 ayahs).
 */
export function buildChunksForSurah(surah: SurahMeta): AyahChunk[] {
  if (surah.ayahCount <= 12) {
    return [
      {
        label: `Semua Ayat (1–${surah.ayahCount})`,
        start: 1,
        end: surah.ayahCount,
      },
    ];
  }
  const chunks: AyahChunk[] = [];
  let start = 1;
  while (start <= surah.ayahCount) {
    let end = Math.min(surah.ayahCount, start + 9);
    if (surah.ayahCount - end === 1) {
      end = surah.ayahCount;
    }
    chunks.push({ label: `Ayat ${start}–${end}`, start, end });
    start = end + 1;
  }
  return chunks;
}

/**
 * Collects all completed ayah numbers for a given surah in Susun Ayat mode.
 */
export function getSusunCompletedAyahSet(
  progressRecords: LevelProgressRecord[],
  surahNumber: number
): Set<number> {
  const doneSet = new Set<number>();
  for (const r of progressRecords) {
    if (r.surahNumber !== surahNumber || r.mode !== 'susun_ayat') continue;
    if (Array.isArray(r.completedAyahNumbers) && r.completedAyahNumbers.length > 0) {
      for (const n of r.completedAyahNumbers) doneSet.add(n);
    } else {
      for (let i = 1; i <= r.completedAyahs; i++) doneSet.add(i);
    }
  }
  return doneSet;
}

/**
 * Returns whether every ayah inside a chunk is completed.
 */
export function isChunkCompleted(chunk: AyahChunk, doneSet: Set<number>): boolean {
  if (doneSet.size === 0) return false;
  for (let n = chunk.start; n <= chunk.end; n++) {
    if (!doneSet.has(n)) return false;
  }
  return true;
}

/**
 * Returns the highest chunk index (0-based) currently unlocked for Susun Ayat.
 * Chunk 0 (e.g. Ayat 1-10) is always unlocked. Chunk N unlocks once chunks 0..N-1 are all completed.
 */
export function getMaxUnlockedChunkIndex(
  chunks: AyahChunk[],
  susunDoneSet: Set<number>
): number {
  let maxUnlocked = 0;
  for (let i = 0; i < chunks.length - 1; i++) {
    if (isChunkCompleted(chunks[i], susunDoneSet)) {
      maxUnlocked = i + 1;
    } else {
      break;
    }
  }
  return maxUnlocked;
}

/**
 * Checks whether a specific ayah number is unlocked inside Susun Ayat sequential chunk progression.
 */
export function isSusunAyahUnlocked(
  surah: SurahMeta,
  ayahNumber: number,
  progressRecords: LevelProgressRecord[]
): boolean {
  const chunks = buildChunksForSurah(surah);
  const doneSet = getSusunCompletedAyahSet(progressRecords, surah.number);
  const maxUnlockedIdx = getMaxUnlockedChunkIndex(chunks, doneSet);
  const maxUnlockedAyah = chunks[maxUnlockedIdx]?.end ?? surah.ayahCount;
  return ayahNumber <= maxUnlockedAyah;
}
