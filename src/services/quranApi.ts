import { AyahData, QariId, SurahContent } from '../types';
import { getSurahMeta } from '../data/surahCatalog';
import { OFFLINE_SEED_SURAHS } from '../data/mufradatBank';
import { stripLeadingBismillah } from '../utils/arabicTokenizer';

const DB_NAME = 'hafidzqu_quran_cache';
const DB_VERSION = 1;
const STORE_NAME = 'surahs';
const LOCAL_CACHE_PREFIX = 'hafidzqu_surah_v2_';

function getCacheKey(surahNumber: number, qari: QariId): string {
  return `${surahNumber}_${qari}`;
}

function buildFallbackAudioUrl(globalNumber: number, qari: QariId): string {
  return `https://cdn.islamic.network/quran/audio/128/${qari}/${globalNumber}.mp3`;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readFromCache(surahNumber: number, qari: QariId): Promise<SurahContent | null> {
  const key = getCacheKey(surahNumber, qari);

  // 1. Try IndexedDB first
  const db = await openCacheDb();
  if (db) {
    try {
      const item = await new Promise<SurahContent | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve((req.result as SurahContent) || null);
        req.onerror = () => resolve(null);
      });
      if (item && item.ayahs?.length > 0) {
        return item;
      }
    } catch {
      // Fallback to localStorage
    }
  }

  // 2. Fallback to localStorage
  try {
    const raw = localStorage.getItem(`${LOCAL_CACHE_PREFIX}${key}`);
    if (raw) {
      const parsed = JSON.parse(raw) as SurahContent;
      if (parsed && parsed.ayahs?.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read issues
  }

  return null;
}

async function writeToCache(content: SurahContent): Promise<void> {
  const key = getCacheKey(content.meta.number, content.qari);

  // Save in IndexedDB
  const db = await openCacheDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(content, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore IDB quota errors
    }
  }

  // Also cache smaller surahs in localStorage for instant cold boot
  if (content.ayahs.length <= 45) {
    try {
      localStorage.setItem(`${LOCAL_CACHE_PREFIX}${key}`, JSON.stringify(content));
    } catch {
      // Ignore localStorage quota exceeded
    }
  }
}

interface AlQuranEditionAyah {
  number: number;
  numberInSurah: number;
  text: string;
  audio?: string;
}

interface AlQuranResponse {
  code: number;
  status: string;
  data: Array<{
    number: number;
    ayahs: AlQuranEditionAyah[];
  }>;
}

/**
 * Fetches a surah with Uthmani Arabic, Indonesian translation, and selected Qari audio
 * from AlQuran.cloud API with IndexedDB + localStorage caching and offline seed resilience.
 */
export async function fetchSurahContent(
  surahNumber: number,
  qari: QariId
): Promise<SurahContent> {
  const cached = await readFromCache(surahNumber, qari);
  if (cached) {
    return cached;
  }

  const meta = getSurahMeta(surahNumber);
  const url = `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,id.indonesian,${qari}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`API HTTP ${response.status}`);
    }
    const json = (await response.json()) as AlQuranResponse;
    if (json.code !== 200 || !Array.isArray(json.data) || json.data.length < 3) {
      throw new Error('Struktur data AlQuran.cloud tidak lengkap.');
    }

    const uthmaniAyahs = json.data[0].ayahs;
    const indoAyahs = json.data[1].ayahs;
    const audioAyahs = json.data[2].ayahs;

    const ayahs: AyahData[] = uthmaniAyahs.map((ayah, idx) => {
      const cleanedArabic = stripLeadingBismillah(
        ayah.text,
        surahNumber,
        ayah.numberInSurah
      );
      const audioEntry = audioAyahs[idx];
      return {
        numberInSurah: ayah.numberInSurah,
        globalNumber: ayah.number,
        arabic: cleanedArabic,
        translationId: indoAyahs[idx]?.text || '',
        audioUrl: audioEntry?.audio || buildFallbackAudioUrl(ayah.number, qari),
      };
    });

    const content: SurahContent = {
      meta,
      ayahs,
      qari,
      fetchedAt: Date.now(),
    };

    await writeToCache(content);
    return content;
  } catch (err) {
    // Graceful offline seed fallback for core surahs
    const seed = OFFLINE_SEED_SURAHS[surahNumber];
    if (seed) {
      return {
        meta,
        ayahs: seed.map((a) => ({
          ...a,
          audioUrl: buildFallbackAudioUrl(a.globalNumber, qari),
        })),
        qari,
        fetchedAt: Date.now(),
      };
    }

    throw new Error(
      err instanceof Error
        ? `Gagal memuat Surah ${meta.nameLatin}. Pastikan koneksi internet aktif untuk unduhan pertama.`
        : 'Gagal memuat data surah.'
    );
  }
}

export async function getCachedSurahNumbers(): Promise<number[]> {
  const cachedSet = new Set<number>(Object.keys(OFFLINE_SEED_SURAHS).map(Number));
  const db = await openCacheDb();
  if (db) {
    try {
      const keys = await new Promise<IDBValidKey[]>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAllKeys();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
      for (const k of keys) {
        const num = Number(String(k).split('_')[0]);
        if (!Number.isNaN(num)) cachedSet.add(num);
      }
    } catch {
      // Ignore
    }
  }
  return Array.from(cachedSet);
}
