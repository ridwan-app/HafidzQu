import { AgeMode } from '../types';

export interface TasmiEvaluationResponse {
  matched_words_count: number;
  feedback_id: string;
  mispronounced_hint: string;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Gagal membaca berkas rekaman audio.'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Gagal memproses audio rekaman.'));
    reader.readAsDataURL(blob);
  });
}

export async function evaluateTasmiAudio(params: {
  audioBlob: Blob;
  targetAyahArabic: string;
  expectedWords: string[];
  alreadyPlacedCount?: number;
  surahName: string;
  ayahNumber: number;
  ageMode: AgeMode;
}): Promise<TasmiEvaluationResponse> {
  const audioBase64 = await blobToBase64(params.audioBlob);

  const response = await fetch('/api/tasmi', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      audioBase64,
      mimeType: params.audioBlob.type || 'audio/webm',
      targetAyahArabic: params.targetAyahArabic,
      expectedWords: params.expectedWords,
      alreadyPlacedCount: params.alreadyPlacedCount ?? 0,
      surahName: params.surahName,
      ayahNumber: params.ayahNumber,
      ageMode: params.ageMode,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<TasmiEvaluationResponse> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || 'Gagal mengevaluasi bacaan suara.');
  }

  return {
    matched_words_count:
      typeof data.matched_words_count === 'number' ? data.matched_words_count : 0,
    feedback_id:
      typeof data.feedback_id === 'string'
        ? data.feedback_id
        : 'Bacaan telah dievaluasi.',
    mispronounced_hint:
      typeof data.mispronounced_hint === 'string' ? data.mispronounced_hint : '',
  };
}
