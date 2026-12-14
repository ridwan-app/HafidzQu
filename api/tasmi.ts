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
      ? 'Nada ramah & menyemangati untuk anak.'
      : params.ageMode === 'remaja'
      ? 'Nada santun, ringkas, dan memotivasi untuk remaja.'
      : 'Nada tenang dan santun untuk dewasa.';

  const continuationRule =
    alreadyPlaced > 0 && alreadyPlaced < totalWords
      ? `Kata 1..${alreadyPlaced} sudah terpasang; pengguna boleh membaca dari kata 1 atau menyambung dari kata ${alreadyPlaced + 1} (${params.expectedWords[alreadyPlaced]}). Jika menyambung K kata benar, kembalikan ${alreadyPlaced} + K.`
      : 'Hitung jumlah kata berurutan yang terbaca benar mulai dari kata ke-1.';

  const systemInstruction = [
    'Anda Guru Tahfidz & Tahsin Al-Qur\'an HafidzQu. Dengarkan audio bacaan dengan teliti dan bandingkan dengan target ayat Utsmani.',
    `Target memiliki ${totalWords} kata berurutan. ${continuationRule}`,
    'Jika audio hening/bising/bukan bacaan target, kembalikan matched_words_count = 0.',
    'KETAT PADA HARAKAT & MAKHRAJ: periksa fathah/kasrah/dhammah/sukun/tasydid serta huruf mirip (ق/ك, س/ث/ص, ذ/ز/ظ, ت/ط, د/ض, ح/ه, ع/ا). Jika ada salah harakat atau salah makhraj pada suatu kata, HENTIKAN hitungan matched_words_count tepat sebelum kata yang salah tersebut dan sebutkan letak kesalahan harakat/hurufnya di mispronounced_hint.',
    `feedback_id: 1 kalimat singkat bahasa Indonesia. ${toneInstruction}`,
    'mispronounced_hint: petunjuk perbaikan harakat/makhraj/mad/ghunnah spesifik dalam bahasa Indonesia, atau "" jika bacaan sudah benar semua.',
  ].join('\n');

  const userPrompt = [
    `QS. ${params.surahName}:${params.ayahNumber}`,
    `Ayat: ${params.targetAyahArabic}`,
    `Kata (${totalWords}):`,
    indexedWordList,
  ].join('\n');

  const modelAttempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
  ];

  let lastError: unknown;
  for (let attempt = 0; attempt < modelAttempts.length; attempt++) {
    const { model, thinkingLevel } = modelAttempts[attempt];
    try {
      const response = await ai.models.generateContent({
        model,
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
            thinkingLevel,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matched_words_count: {
                type: Type.INTEGER,
                description: `Jumlah kata Arab berurutan yang cocok (0 sampai ${totalWords}).`,
              },
              feedback_id: {
                type: Type.STRING,
                description: 'Umpan balik singkat 1 kalimat dalam Bahasa Indonesia.',
              },
              mispronounced_hint: {
                type: Type.STRING,
                description: 'Catatan tahsin singkat jika ada kekeliruan, kosong jika sudah benar.',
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
      const isAuthOrQuota =
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('429');
      if (attempt === 0 && !isAuthOrQuota) {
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
      expectedWords.length > 400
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
