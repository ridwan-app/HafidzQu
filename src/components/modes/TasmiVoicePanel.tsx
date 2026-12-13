import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  Mic,
  Square,
} from 'lucide-react';
import { UserProfile } from '../../types';
import { getThemeClasses } from '../../utils/themeTokens';
import {
  evaluateTasmiAudio,
  TasmiEvaluationResponse,
} from '../../services/tasmiService';

interface TasmiVoicePanelProps {
  ayahKey: string;
  surahName: string;
  ayahNumber: number;
  targetAyahArabic: string;
  expectedWords: string[];
  placedCount: number;
  ayahCompleted: boolean;
  disabled?: boolean;
  profile: UserProfile;
  lastResult: TasmiEvaluationResponse | null;
  onResult: (result: TasmiEvaluationResponse) => void;
}

const MAX_RECORD_SECONDS = 30;
const TARGET_WAV_SAMPLE_RATE = 16000;

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return undefined;
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

async function convertBlobToNormalizedWav(rawBlob: Blob): Promise<{
  blob: Blob;
  peakAmplitude: number;
}> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return { blob: rawBlob, peakAmplitude: 1 };
  }

  let decodeCtx: AudioContext | null = null;
  try {
    const arrayBuffer = await rawBlob.arrayBuffer();
    decodeCtx = new AudioCtx();
    const audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));

    // Downmix to mono
    const channels = audioBuffer.numberOfChannels;
    const srcLen = audioBuffer.length;
    const mono = new Float32Array(srcLen);
    for (let ch = 0; ch < channels; ch++) {
      const chData = audioBuffer.getChannelData(ch);
      for (let i = 0; i < srcLen; i++) {
        mono[i] += chData[i] / channels;
      }
    }

    // Linear resample to 16kHz for crisp, compact speech recognition
    const srcRate = audioBuffer.sampleRate;
    const ratio = srcRate / TARGET_WAV_SAMPLE_RATE;
    const dstLen = Math.max(1, Math.round(srcLen / ratio));
    const resampled = new Float32Array(dstLen);
    let peak = 0;
    for (let i = 0; i < dstLen; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = mono[Math.min(idx, srcLen - 1)] || 0;
      const s1 = mono[Math.min(idx + 1, srcLen - 1)] || 0;
      const val = s0 + (s1 - s0) * frac;
      resampled[i] = val;
      const abs = Math.abs(val);
      if (abs > peak) peak = abs;
    }

    // Gentle normalization for soft microphones (avoid amplifying pure floor noise)
    if (peak > 0.008 && peak < 0.65) {
      const gain = Math.min(4.5, 0.78 / peak);
      for (let i = 0; i < dstLen; i++) {
        resampled[i] = Math.max(-1, Math.min(1, resampled[i] * gain));
      }
    }

    return {
      blob: encodeMonoWav(resampled, TARGET_WAV_SAMPLE_RATE),
      peakAmplitude: peak,
    };
  } catch {
    return { blob: rawBlob, peakAmplitude: 1 };
  } finally {
    if (decodeCtx) {
      decodeCtx.close().catch(() => {});
    }
  }
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const TasmiVoicePanel: React.FC<TasmiVoicePanelProps> = ({
  ayahKey,
  surahName,
  ayahNumber,
  targetAyahArabic,
  expectedWords,
  placedCount,
  ayahCompleted,
  disabled = false,
  profile,
  lastResult,
  onResult,
}) => {
  const theme = getThemeClasses(profile.ageMode, profile.colorScheme);

  const [phase, setPhase] = useState<'idle' | 'recording' | 'evaluating'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micLevels, setMicLevels] = useState<number[]>(() => Array(12).fill(0.14));

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const activeAyahKeyRef = useRef<string>(ayahKey);

  const cleanupMedia = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setMicLevels(Array(12).fill(0.14));
  };

  // Reset cleanly whenever user navigates to a new ayah or unmounts
  useEffect(() => {
    activeAyahKeyRef.current = ayahKey;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    cleanupMedia();
    setPhase('idle');
    setElapsedSec(0);
    setErrorMsg(null);
  }, [ayahKey]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
      cleanupMedia();
    };
  }, []);

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    if (disabled || ayahCompleted || phase !== 'idle') return;
    setErrorMsg(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg(
        'Browser ini belum mendukung perekaman mikrofon (MediaRecorder). Gunakan Chrome, Safari, atau Edge versi terbaru.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      // Setup live Web Audio API microphone volume meter
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.68;
          source.connect(analyser);
          audioCtxRef.current = ctx;

          const freqData = new Uint8Array(analyser.frequencyBinCount);
          const sampleBins = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24];
          const tickLevels = () => {
            if (!audioCtxRef.current) return;
            analyser.getByteFrequencyData(freqData);
            const nextBars = sampleBins.map((bin) => {
              const val = freqData[Math.min(bin, freqData.length - 1)] || 0;
              return Math.min(1, Math.max(0.14, val / 160));
            });
            setMicLevels(nextBars);
            rafRef.current = window.requestAnimationFrame(tickLevels);
          };
          rafRef.current = window.requestAnimationFrame(tickLevels);
        }
      } catch {
        // Visualizer is optional; recording still proceeds seamlessly
      }

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      startedAtRef.current = Date.now();
      const capturedAyahKey = ayahKey;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        cleanupMedia();
        setPhase('idle');
        setErrorMsg('Perekaman terhenti karena kendala perangkat audio. Silakan coba lagi.');
      };

      recorder.onstop = async () => {
        const durationMs = Date.now() - startedAtRef.current;
        const blobType = recorder.mimeType || mimeType || 'audio/webm';
        const rawAudioBlob = new Blob(chunksRef.current, { type: blobType });
        cleanupMedia();

        // Ignore if user already moved away from this ayah
        if (activeAyahKeyRef.current !== capturedAyahKey) return;

        if (durationMs < 500 || rawAudioBlob.size < 400) {
          setPhase('idle');
          setErrorMsg(
            'Rekaman terlalu singkat. Ketuk mikrofon, bacakan ayat dengan jelas, lalu ketuk Selesai.'
          );
          return;
        }

        setPhase('evaluating');
        try {
          const { blob: audioBlob, peakAmplitude } = await convertBlobToNormalizedWav(rawAudioBlob);
          if (activeAyahKeyRef.current !== capturedAyahKey) return;

          if (peakAmplitude < 0.004) {
            setErrorMsg(
              'Suara mikrofon tidak masuk (hening). Pastikan mikrofon perangkat tidak mute dan izin mikrofon browser aktif.'
            );
            return;
          }

          const result = await evaluateTasmiAudio({
            audioBlob,
            targetAyahArabic,
            expectedWords,
            alreadyPlacedCount: placedCount,
            surahName,
            ayahNumber,
            ageMode: profile.ageMode,
          });
          if (activeAyahKeyRef.current !== capturedAyahKey) return;
          onResult(result);
        } catch (err) {
          if (activeAyahKeyRef.current !== capturedAyahKey) return;
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Gagal menghubungi layanan evaluasi suara. Silakan coba lagi.'
          );
        } finally {
          if (activeAyahKeyRef.current === capturedAyahKey) {
            setPhase('idle');
          }
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setPhase('recording');
      setElapsedSec(0);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORD_SECONDS) {
            stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      cleanupMedia();
      setPhase('idle');
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMsg(
          'Izin mikrofon belum diberikan. Izinkan akses mikrofon pada browser untuk menggunakan Mode Tasmi\' Suara.'
        );
      } else if (name === 'NotFoundError') {
        setErrorMsg('Mikrofon tidak ditemukan pada perangkat ini.');
      } else {
        setErrorMsg('Tidak dapat membuka mikrofon. Periksa izin audio perangkat Anda.');
      }
    }
  };

  return (
    <div className="p-4 sm:p-5 space-y-3.5 bg-white/92 backdrop-blur-md border-2 border-white rounded-3xl shadow-[0_4px_14px_rgba(24,84,132,0.10)]">
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <h3 className="text-sm font-black text-slate-900">
            Tasmi&apos; Suara (AI)
          </h3>
          <p className="text-xs font-semibold text-slate-600 leading-snug">
            {ayahCompleted
              ? 'Ayat selesai.'
              : placedCount > 0
              ? `Lanjutkan mulai kata ke-${placedCount + 1} atau baca dari awal.`
              : `Bacakan QS. ${surahName} ayat ${ayahNumber}.`}
          </p>
        </div>

        <span className="text-xs font-black tabular-nums shrink-0 text-[#1A8854] bg-[#E6F6EE] px-2.5 py-1 rounded-xl">
          {placedCount}/{expectedWords.length}
        </span>
      </div>

      {/* Main Microphone Action */}
      {!ayahCompleted && (
        <div className="flex flex-col items-center justify-center gap-2.5 py-1">
          {phase === 'idle' && (
            <button
              type="button"
              disabled={disabled}
              onClick={startRecording}
              className="w-full min-h-[54px] px-6 py-3 text-sm font-black inline-flex items-center justify-center gap-2.5 whitespace-nowrap disabled:opacity-45 bg-gradient-to-b from-[#55D684] via-[#34B865] to-[#21964C] border-2 border-[#94F3B5]/70 border-b-4 border-b-[#156C35] text-white rounded-2xl shadow-[0_4px_12px_rgba(21,108,53,0.25)] active:translate-y-0.5 active:border-b-2 transition-all"
            >
              <Mic className="w-5 h-5 shrink-0" />
              <span>Mulai Rekam Bacaan</span>
            </button>
          )}

          {phase === 'recording' && (
            <div className="flex flex-col items-center gap-2.5 w-full">
              <button
                type="button"
                onClick={stopRecording}
                className="w-full min-h-[54px] px-6 py-3 rounded-2xl bg-gradient-to-b from-rose-500 to-rose-600 border-2 border-rose-300/60 border-b-4 border-b-rose-800 text-white font-black text-sm inline-flex items-center justify-center gap-2.5 active:translate-y-0.5 transition-all whitespace-nowrap"
              >
                <Square className="w-4 h-4 fill-current shrink-0" />
                <span>Selesai &amp; Nilai Bacaan</span>
              </button>

              {/* Live Microphone Volume Waveform Meter */}
              <div
                aria-hidden="true"
                className="w-full h-9 px-4 rounded-xl bg-rose-50/90 border border-rose-200/80 flex items-center justify-center gap-1.5"
              >
                {micLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full bg-gradient-to-t from-rose-500 to-amber-400 transition-all duration-75"
                    style={{ height: `${Math.round(lvl * 26)}px` }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2 text-xs font-extrabold text-rose-600 tabular-nums">
                <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                <span>
                  Merekam... {formatSeconds(elapsedSec)} / {formatSeconds(MAX_RECORD_SECONDS)}
                </span>
              </div>
            </div>
          )}

          {phase === 'evaluating' && (
            <div
              role="status"
              className="w-full min-h-[54px] px-5 py-3 rounded-2xl bg-[#EAF6FD] border border-[#C6E2F3] inline-flex items-center justify-center gap-2.5 text-sm font-extrabold text-[#1E6A96]"
            >
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              <span>Menyimak &amp; mencocokkan bacaan...</span>
            </div>
          )}
        </div>
      )}

      {/* Error Notice */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Polite Tahsin & Hafalan Feedback Card */}
      {lastResult && (
        <div
          className={`p-3.5 space-y-2 rounded-2xl border ${
            lastResult.matched_words_count >= expectedWords.length
              ? 'bg-[#E9F9F0] border-[#A7E4C3]'
              : `${theme.cardSubtle}`
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  lastResult.matched_words_count > 0
                    ? 'text-[#1E9E63]'
                    : 'text-amber-600'
                }`}
              />
              <span className="text-xs font-black text-slate-900">
                Evaluasi Tasmi&apos;
              </span>
            </div>
            <span className="text-xs font-black tabular-nums text-[#1A8854]">
              {lastResult.matched_words_count}/{expectedWords.length} kata cocok
            </span>
          </div>

          <p className="text-xs sm:text-sm font-semibold leading-relaxed text-slate-800">
            {lastResult.feedback_id}
          </p>

          {lastResult.mispronounced_hint && (
            <div className="pt-2 border-t border-slate-200/80 flex items-start gap-2 text-xs font-semibold text-amber-900">
              <BookOpen className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                <strong>Catatan Tahsin:</strong> {lastResult.mispronounced_hint}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
