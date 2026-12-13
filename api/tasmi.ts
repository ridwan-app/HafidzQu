import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

interface VercelRequestLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (body: unknown) => void;
}

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/flac',
]);

function normalizeAudioMimeType(rawMime?: string): string {
  if (!rawMime || typeof rawMime !== 'string') return 'audio/wav';
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIME_TYPES.has(base)) {
    return base === 'audio/x-wav' ? 'audio/wav' : base;
  }
  return 'audio/wav';
}

interface TasmiRequestBody {
  audioBase64?: string;
  mimeType?: string;
  targetAyahArabic?: string;
  expectedWords?: string[];
  alreadyPlacedCount?: number;
  surahName?: string;
  ayahNumber?: number;
  ageMode?: 'anak' | 'remaja' | 'dewasa';
}

interface TasmiResult {
  matched_words_count: number;
  feedback_id: string;
  mispronounced_hint: string;
}

const TASMI_RATE_WINDOW_MS = 60_000;
const TASMI_RATE_MAX_REQUESTS = 20;
const tasmiRateBuckets = new Map<string, number[]>();

function isTasmiRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const cutoff = now - TASMI_RATE_WINDOW_MS;
  const timestamps = (tasmiRateBuckets.get(clientKey) || []).filter((ts) => ts > cutoff);
  if (timestamps.length >= TASMI_RATE_MAX_REQUESTS) {
    tasmiRateBuckets.set(clientKey, timestamps);
    return true;
  }
  timestamps.push(now);
  tasmiRateBuckets.set(clientKey, timestamps);
  if (tasmiRateBuckets.size > 500) {
    for (const [k, arr] of tasmiRateBuckets.entries()) {
      const fresh = arr.filter((ts) => ts > cutoff);
      if (fresh.length === 0) tasmiRateBuckets.delete(k);
      else tasmiRateBuckets.set(k, fresh);
    }
  }
  return false;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function evaluateTasmiWithRetry(
  ai: GoogleGenAI,
  params: {
    audioBase64: string;
    mimeType: string;
    targetAyahArabic: string;
    expectedWords: string[];
    alreadyPlacedCount: number;
    surahName: string;
    ayahNumber: number;
    ageMode: 'anak' | 'remaja' | 'dewasa';
  }
): Promise<TasmiResult> {
  const totalWords = params.expectedWords.length;
  const alreadyPlaced = Math.max(0, Math.min(totalWords, params.alreadyPlacedCount));
  const indexedWordList = params.expectedWords
    .map((word, idx) => `${idx + 1}. ${word}${idx < alreadyPlaced ? ' [sudah terpasang]' : ''}`)
    .join('\n');

  const toneInstruction =
    params.ageMode === 'anak'
      ? 'Gunakan bahasa Indonesia yang sangat ramah, hangat, dan menyemangati untuk anak usia 6–12 tahun.'
      : params.ageMode === 'remaja'
      ? 'Gunakan bahasa Indonesia yang santun, modern, ringkas, dan memotivasi untuk remaja.'
      : 'Gunakan bahasa Indonesia yang tenang, santun, dan berwibawa layaknya pembimbing tahsin untuk dewasa.';

  const continuationRule =
    alreadyPlaced > 0 && alreadyPlaced < totalWords
      ? `2b. PENYAMBUNGAN BACAAN: Pengguna sudah memasang ${alreadyPlaced} kata pertama (kata 1 sampai ${alreadyPlaced}). Pengguna BOLEH membaca ulang dari kata ke-1 ATAU langsung menyambung dari kata ke-${alreadyPlaced + 1} (${params.expectedWords[alreadyPlaced]}). Jika pengguna langsung menyambung dari kata ke-${alreadyPlaced + 1} dengan benar sejumlah K kata, kembalikan matched_words_count = ${alreadyPlaced} + K.`
      : '2b. Nilai kecocokan kata berurutan dari kata ke-1 hingga kata terakhir yang terbaca benar.';

  const systemInstruction = [
    'Anda adalah Guru Tahfidz dan Tahsin Al-Qur\'an profesional untuk aplikasi HafidzQu.',
    'Tugas Anda: dengarkan audio rekaman bacaan Al-Qur\'an pengguna secara teliti, lalu bandingkan bacaan Arab tersebut dengan ayat target Utsmani yang diberikan.',
    'ATURAN PENILAIAN KETAT:',
    `1. Target ayat memiliki tepat ${totalWords} kata berurutan (1 sampai ${totalWords}).`,
    '2. Hitung "matched_words_count" sebagai total posisi kata kumulatif dari awal ayat (0 hingga jumlah total kata) yang berhasil dibaca benar dan sesuai urutan.',
    continuationRule,
    '3. Jika audio hening, terlalu pelan/tidak terdengar bacaan Arab, hanya suara bising, atau bukan bacaan ayat target, WAJIB kembalikan matched_words_count = 0. Jangan pernah menebak atau memberi nilai jika kata tidak benar-benar terucapkan.',
    '4. Jika pengguna berhenti di tengah ayat (misal hanya membaca 3 kata pertama dengan benar), kembalikan matched_words_count sesuai jumlah kata kumulatif yang benar tersebut (misal 3).',
    '5. Toleransi ringan untuk perbedaan kualitas mikrofon atau logat non-Arab, namun tetap jujur jika ada kata yang terlewat, tertukar harakat utama, atau salah makhraj yang mengubah makna.',
    `6. "feedback_id": berikan umpan balik tahsin & hafalan yang santun dan menyemangati dalam bahasa Indonesia (1–2 kalimat singkat). ${toneInstruction}`,
    '7. "mispronounced_hint": berikan petunjuk perbaikan tahsin/makhraj/mad/harakat atau kata yang terlewat secara spesifik dan lembut dalam bahasa Indonesia. Jika seluruh ayat sudah terbaca benar dan jelas, kembalikan string kosong "".',
    '8. Keluarkan HANYA objek JSON valid sesuai skema: { "matched_words_count": number, "feedback_id": string, "mispronounced_hint": string }.',
  ].join('\n');

  const userPrompt = [
    `Surah: ${params.surahName}, Ayat ke-${params.ayahNumber}`,
    `Target Ayat Lengkap (Utsmani): ${params.targetAyahArabic}`,
    alreadyPlaced > 0
      ? `Status Mushaf: ${alreadyPlaced} dari ${totalWords} kata pertama sudah terpasang (pengguna boleh membaca penuh dari awal atau melanjutkan mulai kata ke-${alreadyPlaced + 1}).`
      : `Status Mushaf: 0 dari ${totalWords} kata terpasang.`,
    `Daftar ${totalWords} Kata Target Berurutan:`,
    indexedWordList,
    '',
    'Silakan dengarkan audio terlampir dan nilai bacaan pengguna terhadap target ayat di atas dalam format JSON.',
  ].join('\n');

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: params.mimeType,
                data: params.audioBase64,
              },
            },
            { text: userPrompt },
          ],
        },
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matched_words_count: {
                type: Type.INTEGER,
                description: `Jumlah kata Arab berurutan dari awal ayat yang terbaca benar (0 sampai ${totalWords}).`,
              },
              feedback_id: {
                type: Type.STRING,
                description:
                  'Umpan balik tahsin dan hafalan yang santun dan menyemangati dalam Bahasa Indonesia.',
              },
              mispronounced_hint: {
                type: Type.STRING,
                description:
                  'Petunjuk lembut untuk kata yang kurang tepat pelafalannya atau terlewat (kosong jika sudah benar semua).',
              },
            },
            required: ['matched_words_count', 'feedback_id', 'mispronounced_hint'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Model tidak mengembalikan hasil evaluasi.');
      }

      const parsed = JSON.parse(rawText) as Partial<TasmiResult>;
      const rawCount = Number(parsed.matched_words_count);
      const clampedCount = Number.isFinite(rawCount)
        ? Math.max(0, Math.min(totalWords, Math.floor(rawCount)))
        : 0;

      return {
        matched_words_count: clampedCount,
        feedback_id:
          typeof parsed.feedback_id === 'string' && parsed.feedback_id.trim()
            ? parsed.feedback_id.trim()
            : clampedCount === totalWords
            ? 'Alhamdulillah, bacaan ayat Anda sudah sesuai dengan target.'
            : 'Terus semangat, silakan ulangi perlahan mengikuti irama murottal.',
        mispronounced_hint:
          typeof parsed.mispronounced_hint === 'string'
            ? parsed.mispronounced_hint.trim()
            : '',
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('DEADLINE_EXCEEDED') ||
        msg.includes('fetch failed');
      if (attempt === 0 && isTransient) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const rawForwarded = req.headers['x-forwarded-for'];
    const forwardedStr = Array.isArray(rawForwarded) ? rawForwarded[0] : rawForwarded || '';
    const clientKey = forwardedStr.split(',')[0].trim() || 'unknown';
    if (isTasmiRateLimited(clientKey)) {
      res.status(429).json({
        error:
          'Terlalu banyak permintaan evaluasi suara dalam 1 menit. Tunggu sebentar lalu coba lagi.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY belum terkonfigurasi di server. Tambahkan variabel GEMINI_API_KEY di Environment Variables Vercel lalu Redeploy.',
      });
      return;
    }

    let body: TasmiRequestBody = {};
    if (typeof req.body === 'string') {
      try {
        body = JSON.parse(req.body) as TasmiRequestBody;
      } catch {
        body = {};
      }
    } else if (req.body && typeof req.body === 'object') {
      body = req.body as TasmiRequestBody;
    }

    const {
      audioBase64,
      mimeType,
      targetAyahArabic,
      expectedWords,
      alreadyPlacedCount = 0,
      surahName = "Al-Qur'an",
      ayahNumber = 1,
      ageMode = 'dewasa',
    } = body;

    if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 100) {
      res.status(400).json({
        error: 'Rekaman suara terlalu singkat atau kosong. Silakan rekam bacaan ayat dengan jelas.',
      });
      return;
    }

    if (audioBase64.length > 5_500_000) {
      res.status(413).json({
        error: 'Durasi rekaman terlalu panjang. Mohon baca satu ayat aktif saja.',
      });
      return;
    }

    if (
      !targetAyahArabic ||
      typeof targetAyahArabic !== 'string' ||
      !Array.isArray(expectedWords) ||
      expectedWords.length === 0 ||
      expectedWords.length > 120
    ) {
      res.status(400).json({ error: 'Data target ayat tidak valid.' });
      return;
    }

    const cleanWords = expectedWords
      .map((w) => (typeof w === 'string' ? w.trim() : ''))
      .filter(Boolean);

    if (cleanWords.length === 0) {
      res.status(400).json({ error: 'Daftar kata target ayat kosong.' });
      return;
    }

    const cleanMime = normalizeAudioMimeType(mimeType);
    const safeAgeMode: 'anak' | 'remaja' | 'dewasa' =
      ageMode === 'anak' || ageMode === 'remaja' || ageMode === 'dewasa'
        ? ageMode
        : 'dewasa';
    const safeAlreadyPlaced = Number.isFinite(Number(alreadyPlacedCount))
      ? Math.max(0, Math.min(cleanWords.length, Math.floor(Number(alreadyPlacedCount))))
      : 0;

    const result = await evaluateTasmiWithRetry(ai, {
      audioBase64,
      mimeType: cleanMime,
      targetAyahArabic: targetAyahArabic.trim(),
      expectedWords: cleanWords,
      alreadyPlacedCount: safeAlreadyPlaced,
      surahName: String(surahName).slice(0, 80),
      ayahNumber: Number(ayahNumber) || 1,
      ageMode: safeAgeMode,
    });

    res.status(200).json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat menilai bacaan.';
    console.error('[/api/tasmi] Evaluation error:', message);

    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(403).json({
        error: 'Kunci Gemini API tidak valid atau tidak memiliki izin. Periksa GEMINI_API_KEY di Vercel.',
      });
      return;
    }

    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'Kuota evaluasi suara sedang penuh. Tunggu beberapa saat lalu coba lagi.',
      });
      return;
    }

    res.status(500).json({
      error: 'Gagal menganalisis rekaman suara. Silakan coba rekam ulang dengan suara jelas.',
    });
  }
}
