import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Loader2,
  Mic,
  RotateCcw,
  Sparkles,
  Square,
  Star,
  Zap,
} from 'lucide-react';
import { UserProfile } from '../../types';
import { getThemeClasses } from '../../utils/themeTokens';
import { GLOSSY_GREEN_CTA } from './GameplayChrome';
import {
  evaluateTasmiAudio,
  TasmiEvaluationResponse,
} from '../../services/tasmiService';
import {
  FlaggedLiveWord,
  matchSpokenArabicToAyah,
} from '../../utils/arabicSpeechMatcher';

interface TasmiVoicePanelProps {
  /** Stable key for the whole range/session (does NOT change between ayahs so live mic never drops). */
  sessionKey: string;
  surahName: string;
  rangeLabel: string;
  currentAyahNumber: number;
  currentAyahIndex: number;
  totalAyahs: number;
  /** Combined Arabic text for the full range (used for end-of-range AI Tahsin). */
  rangeArabicCombined: string;
  /** Flat list of all expected words across the entire range. */
  allRangeWords: string[];
  /** Number of words already matched across the entire range. */
  globalPlacedCount: number;
  /** Current single ayah Arabic + words (used when user chooses single-ayah AI Tahsin mode). */
  currentAyahArabic: string;
  currentAyahWords: string[];
  currentAyahPlacedCount: number;
  rangeCompleted: boolean;
  disabled?: boolean;
  profile: UserProfile;
  lastResult: TasmiEvaluationResponse | null;
  completionSummary?: {
    accuracy: number;
    starsEarned: number;
    xpEarned: number;
    unlockedHint?: string;
    nextActionLabel?: string;
    onNextAction?: () => void;
    onRepeat: () => void;
    onExit: () => void;
    flaggedWords?: FlaggedLiveWord[];
  };
  onLiveRangeProgress: (
    globalMatchedWordsCount: number,
    runFlaggedWords: FlaggedLiveWord[],
    runStartWordIndex: number
  ) => void;
  onSingleAyahAiResult: (result: TasmiEvaluationResponse) => void;
}

type TasmiEngineMode = 'live' | 'ai';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onaudiostart: (() => void) | null;
  onsoundstart: (() => void) | null;
  onsoundend: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const MAX_LIVE_SECONDS = 180;
const MAX_AI_RECORD_SECONDS = 90;
const LIVE_WAVE_WEIGHTS = [0.42, 0.72, 0.95, 0.64, 0.88, 1, 0.78, 0.92, 0.62, 0.84, 0.56, 0.4];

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

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const TasmiVoicePanel: React.FC<TasmiVoicePanelProps> = ({
  sessionKey,
  surahName,
  rangeLabel,
  currentAyahNumber,
  currentAyahIndex,
  totalAyahs,
  rangeArabicCombined,
  allRangeWords,
  globalPlacedCount,
  currentAyahArabic,
  currentAyahWords,
  currentAyahPlacedCount,
  rangeCompleted,
  disabled = false,
  profile,
  lastResult,
  completionSummary,
  onLiveRangeProgress,
  onSingleAyahAiResult,
}) => {
  const theme = getThemeClasses(profile.ageMode, profile.colorScheme);
  const supportsWebSpeech = Boolean(getSpeechRecognitionCtor());

  const [engineMode, setEngineMode] = useState<TasmiEngineMode>(() =>
    supportsWebSpeech ? 'live' : 'ai'
  );
  const [phase, setPhase] = useState<'idle' | 'recording' | 'evaluating'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [suggestSwitchToAi, setSuggestSwitchToAi] = useState(false);
  const [micLevels, setMicLevels] = useState<number[]>(() => Array(12).fill(0.16));

  // Honest Live Speech status states
  const [liveStatus, setLiveStatus] = useState<'connecting' | 'listening' | 'hearing'>('connecting');
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [liveMismatch, setLiveMismatch] = useState<boolean>(false);
  const [liveUnmatchedTail, setLiveUnmatchedTail] = useState<string>('');
  const [liveSilentHint, setLiveSilentHint] = useState<boolean>(false);
  const [liveLatestFlagged, setLiveLatestFlagged] = useState<FlaggedLiveWord | null>(null);

  // End-of-range AI Tahsin states
  const [rangeTahsinResult, setRangeTahsinResult] = useState<TasmiEvaluationResponse | null>(null);
  const [isEvaluatingRangeTahsin, setIsEvaluatingRangeTahsin] = useState(false);
  const [isRecordingEndTahsin, setIsRecordingEndTahsin] = useState(false);

  // Direct AI MediaRecorder refs (never opened simultaneously with SpeechRecognition!)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const maxPeakRef = useRef<number>(0);

  // Live Web Speech refs (exclusive mic access — zero getUserMedia contention!)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const liveDesiredRef = useRef<boolean>(false);
  const liveRunStartPlacedRef = useRef<number>(0);
  const liveAccumulatedPrefixRef = useRef<string>('');
  const liveCurrentSessionFinalRef = useRef<string>('');
  const liveRestartCountRef = useRef<number>(0);
  const liveRestartTimerRef = useRef<number | null>(null);
  const liveWaveIntervalRef = useRef<number | null>(null);
  const liveSpeechActiveRef = useRef<boolean>(false);
  const liveGotAnyResultRef = useRef<boolean>(false);

  // Dual-layer Keep-Awake: Screen Wake Lock API + silent looping <video> fallback (NoSleep)
  // Prevents mobile screens from dimming even in iframes or browsers where Wake Lock is restricted.
  const wakeLockRef = useRef<{
    release: () => Promise<void>;
    addEventListener?: (type: string, listener: () => void) => void;
  } | null>(null);
  const wantWakeLockRef = useRef<boolean>(false);
  const noSleepVideoRef = useRef<HTMLVideoElement | null>(null);
  const wakeHeartbeatRef = useRef<number | null>(null);

  // Latest prop refs to avoid stale closures
  const activeSessionKeyRef = useRef<string>(sessionKey);
  const globalPlacedRef = useRef<number>(globalPlacedCount);
  const allRangeWordsRef = useRef<string[]>(allRangeWords);
  const onLiveRangeProgressRef = useRef(onLiveRangeProgress);

  const ensureNoSleepVideo = (): HTMLVideoElement | null => {
    if (typeof document === 'undefined') return null;
    if (noSleepVideoRef.current) return noSleepVideoRef.current;

    const video = document.createElement('video');
    video.src = '/keepawake.mp4';
    video.loop = true;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.setAttribute('muted', '');
    video.setAttribute('aria-hidden', 'true');
    if ('disablePictureInPicture' in video) {
      (video as HTMLVideoElement & { disablePictureInPicture: boolean }).disablePictureInPicture =
        true;
    }
    // Keep 1x1 near-invisible (NOT display:none) so mobile Chrome/Safari treats it as active playback
    video.style.position = 'fixed';
    video.style.top = '0';
    video.style.left = '0';
    video.style.width = '1px';
    video.style.height = '1px';
    video.style.opacity = '0.001';
    video.style.pointerEvents = 'none';
    video.style.zIndex = '-1';
    document.body.appendChild(video);
    noSleepVideoRef.current = video;
    return video;
  };

  const requestNativeWakeLock = async () => {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: {
          request: (type: 'screen') => Promise<{
            release: () => Promise<void>;
            addEventListener?: (type: string, listener: () => void) => void;
          }>;
        };
      };
      if (nav.wakeLock && typeof nav.wakeLock.request === 'function') {
        if (wakeLockRef.current) return;
        const sentinel = await nav.wakeLock.request('screen');
        if (!wantWakeLockRef.current) {
          await sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        sentinel.addEventListener?.('release', () => {
          if (wakeLockRef.current === sentinel) {
            wakeLockRef.current = null;
          }
          if (wantWakeLockRef.current && document.visibilityState === 'visible') {
            void requestNativeWakeLock();
          }
        });
      }
    } catch {
      // Silently rely on NoSleep looping video fallback when Wake Lock API is blocked/unsupported
    }
  };

  const acquireWakeLock = () => {
    wantWakeLockRef.current = true;

    // Layer 1 (Synchronous inside user gesture): Silent muted looping MP4 prevents dimming on Android/iOS
    const video = ensureNoSleepVideo();
    if (video && video.paused) {
      video.play().catch(() => {});
    }

    // Layer 2: Standard Screen Wake Lock API with auto-reacquire on OS release
    void requestNativeWakeLock();

    // Heartbeat every 12s to re-assert keep-awake if mobile OS tried to pause or drop lock
    if (wakeHeartbeatRef.current === null) {
      wakeHeartbeatRef.current = window.setInterval(() => {
        if (!wantWakeLockRef.current || document.visibilityState !== 'visible') return;
        if (noSleepVideoRef.current && noSleepVideoRef.current.paused) {
          noSleepVideoRef.current.play().catch(() => {});
        }
        if (!wakeLockRef.current) {
          void requestNativeWakeLock();
        }
      }, 12000);
    }
  };

  const releaseWakeLock = () => {
    wantWakeLockRef.current = false;
    if (wakeHeartbeatRef.current !== null) {
      window.clearInterval(wakeHeartbeatRef.current);
      wakeHeartbeatRef.current = null;
    }
    if (noSleepVideoRef.current) {
      try {
        noSleepVideoRef.current.pause();
      } catch {
        // Ignore pause errors
      }
    }
    if (wakeLockRef.current) {
      const sentinel = wakeLockRef.current;
      wakeLockRef.current = null;
      sentinel.release().catch(() => {});
    }
  };

  // Re-acquire dual Keep-Awake if user returns to the tab while still reciting
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && wantWakeLockRef.current) {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    globalPlacedRef.current = globalPlacedCount;
  }, [globalPlacedCount]);

  useEffect(() => {
    allRangeWordsRef.current = allRangeWords;
  }, [allRangeWords]);

  useEffect(() => {
    onLiveRangeProgressRef.current = onLiveRangeProgress;
  }, [onLiveRangeProgress]);

  const stopLiveEngine = (abort = false) => {
    liveDesiredRef.current = false;
    liveSpeechActiveRef.current = false;

    if (liveRestartTimerRef.current !== null) {
      window.clearTimeout(liveRestartTimerRef.current);
      liveRestartTimerRef.current = null;
    }
    if (liveWaveIntervalRef.current !== null) {
      window.clearInterval(liveWaveIntervalRef.current);
      liveWaveIntervalRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      rec.onaudiostart = null;
      rec.onsoundstart = null;
      rec.onsoundend = null;
      rec.onspeechstart = null;
      rec.onspeechend = null;
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      recognitionRef.current = null;
      try {
        if (abort) rec.abort();
        else rec.stop();
      } catch {
        // Ignore already-stopped errors
      }
    }
    setMicLevels(Array(12).fill(0.16));
    releaseWakeLock();
  };

  const cleanupAiMedia = () => {
    releaseWakeLock();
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
    setMicLevels(Array(12).fill(0.16));
  };

  const stopAllRecording = (abort = false) => {
    stopLiveEngine(abort);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      if (abort) {
        mediaRecorderRef.current.onstop = null;
      }
      mediaRecorderRef.current.stop();
    }
    if (abort) {
      cleanupAiMedia();
    }
  };

  // Stop live mic automatically when the whole range completes
  useEffect(() => {
    if (rangeCompleted && phase === 'recording') {
      stopLiveEngine(false);
      setPhase('idle');
    }
  }, [rangeCompleted, phase]);

  // Reset ONLY when the whole session/range resets (NOT between Ayah 1 -> Ayah 2!)
  useEffect(() => {
    activeSessionKeyRef.current = sessionKey;
    stopAllRecording(true);
    setPhase('idle');
    setElapsedSec(0);
    setErrorMsg(null);
    setSuggestSwitchToAi(false);
    setLiveStatus('connecting');
    setLiveTranscript('');
    setLiveMismatch(false);
    setLiveUnmatchedTail('');
    setLiveSilentHint(false);
    setLiveLatestFlagged(null);
    setRangeTahsinResult(null);
    setIsEvaluatingRangeTahsin(false);
    setIsRecordingEndTahsin(false);
    liveAccumulatedPrefixRef.current = '';
    liveCurrentSessionFinalRef.current = '';
    liveRestartCountRef.current = 0;
    liveGotAnyResultRef.current = false;
  }, [sessionKey]);

  useEffect(() => {
    return () => {
      stopAllRecording(true);
      if (noSleepVideoRef.current) {
        try {
          noSleepVideoRef.current.pause();
          noSleepVideoRef.current.removeAttribute('src');
          noSleepVideoRef.current.load();
          noSleepVideoRef.current.remove();
        } catch {
          // Ignore cleanup errors
        }
        noSleepVideoRef.current = null;
      }
    };
  }, []);

  const handleSwitchEngine = (nextMode: TasmiEngineMode) => {
    if (nextMode === engineMode) return;
    if (nextMode === 'live' && !supportsWebSpeech) return;
    stopAllRecording(true);
    setPhase('idle');
    setElapsedSec(0);
    setErrorMsg(null);
    setSuggestSwitchToAi(false);
    setLiveTranscript('');
    setLiveMismatch(false);
    setLiveUnmatchedTail('');
    setLiveSilentHint(false);
    setLiveLatestFlagged(null);
    liveAccumulatedPrefixRef.current = '';
    liveCurrentSessionFinalRef.current = '';
    setEngineMode(nextMode);
  };

  // =========================================================================
  // ENGINE 1: EXCLUSIVE-MIC CONTINUOUS LIVE SPEECH RECOGNITION (Strict Makhraj)
  // =========================================================================
  const launchLiveRecognizer = (capturedSessionKey: string) => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setEngineMode('ai');
      setPhase('idle');
      setErrorMsg(
        'Browser ini belum mendukung suara live. Otomatis beralih ke mode Cek Tahsin AI.'
      );
      return;
    }

    const recognition = new Ctor();
    recognition.lang = 'ar-SA';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      if (activeSessionKeyRef.current !== capturedSessionKey || !liveDesiredRef.current) return;
      setPhase('recording');
      setLiveStatus((prev) => (prev === 'hearing' ? 'hearing' : 'listening'));
    };

    recognition.onaudiostart = () => {
      if (activeSessionKeyRef.current !== capturedSessionKey || !liveDesiredRef.current) return;
      setLiveStatus((prev) => (prev === 'hearing' ? 'hearing' : 'listening'));
    };

    recognition.onsoundstart = () => {
      if (activeSessionKeyRef.current !== capturedSessionKey) return;
      liveSpeechActiveRef.current = true;
      setLiveStatus('hearing');
      setLiveSilentHint(false);
    };

    recognition.onspeechstart = () => {
      if (activeSessionKeyRef.current !== capturedSessionKey) return;
      liveSpeechActiveRef.current = true;
      setLiveStatus('hearing');
      setLiveSilentHint(false);
    };

    recognition.onspeechend = () => {
      if (activeSessionKeyRef.current !== capturedSessionKey) return;
      liveSpeechActiveRef.current = false;
      setLiveStatus('listening');
    };

    recognition.onsoundend = () => {
      if (activeSessionKeyRef.current !== capturedSessionKey) return;
      liveSpeechActiveRef.current = false;
      setLiveStatus('listening');
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      if (activeSessionKeyRef.current !== capturedSessionKey || !liveDesiredRef.current) return;
      liveSpeechActiveRef.current = true;
      liveGotAnyResultRef.current = true;
      setLiveStatus('hearing');
      setLiveSilentHint(false);

      // Rebuild cleanly from event.results[0..length-1] to prevent Android Chrome duplication bugs
      let sessionFinal = '';
      const interimParts: string[][] = [];

      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (!res || res.length === 0) continue;

        if (res.isFinal) {
          let bestAlt = res[0]?.transcript || '';
          let bestScore = -1;
          let bestFlagCount = Number.POSITIVE_INFINITY;
          const altCount = Math.min(res.length, 3);
          for (let a = 0; a < altCount; a++) {
            const altText = res[a]?.transcript || '';
            const trial = `${liveAccumulatedPrefixRef.current} ${sessionFinal} ${altText}`.trim();
            const matchRes = matchSpokenArabicToAyah(
              trial,
              allRangeWordsRef.current,
              liveRunStartPlacedRef.current
            );
            if (
              matchRes.matchedCount > bestScore ||
              (matchRes.matchedCount === bestScore &&
                matchRes.flaggedWords.length < bestFlagCount)
            ) {
              bestScore = matchRes.matchedCount;
              bestFlagCount = matchRes.flaggedWords.length;
              bestAlt = altText;
            }
          }
          sessionFinal = `${sessionFinal} ${bestAlt}`.trim();
        } else {
          const alts: string[] = [];
          const altCount = Math.min(res.length, 3);
          for (let a = 0; a < altCount; a++) {
            const t = (res[a]?.transcript || '').trim();
            if (t) alts.push(t);
          }
          if (alts.length > 0) {
            interimParts.push(alts);
          }
        }
      }

      liveCurrentSessionFinalRef.current = sessionFinal;
      const baseTranscript = `${liveAccumulatedPrefixRef.current} ${sessionFinal}`.trim();

      // Build up to 3 candidate transcripts from the latest interim alternatives
      const candidates: string[] = [];
      if (interimParts.length === 0) {
        if (baseTranscript) candidates.push(baseTranscript);
      } else {
        const fixedInterimPrefix = interimParts
          .slice(0, -1)
          .map((alts) => alts[0])
          .join(' ');
        const lastAlts = interimParts[interimParts.length - 1];
        for (const alt of lastAlts) {
          const full = `${baseTranscript} ${fixedInterimPrefix} ${alt}`.trim();
          if (full) candidates.push(full);
        }
      }

      let bestMatchedCount = globalPlacedRef.current;
      let bestFlaggedWords: FlaggedLiveWord[] = [];
      let bestFlagCount = Number.POSITIVE_INFINITY;
      let bestHasMismatch = false;
      let bestUnmatchedTail = '';
      let displayTranscript = candidates[0] || baseTranscript;
      let foundEvaluated = false;

      for (const candidate of candidates) {
        const result = matchSpokenArabicToAyah(
          candidate,
          allRangeWordsRef.current,
          liveRunStartPlacedRef.current
        );
        const isBetterMatch =
          !foundEvaluated ||
          result.matchedCount > bestMatchedCount ||
          (result.matchedCount === bestMatchedCount &&
            result.flaggedWords.length < bestFlagCount);

        if (isBetterMatch) {
          foundEvaluated = true;
          bestMatchedCount = Math.max(globalPlacedRef.current, result.matchedCount);
          bestFlaggedWords = result.flaggedWords;
          bestFlagCount = result.flaggedWords.length;
          bestHasMismatch = result.hasMismatch;
          bestUnmatchedTail = result.unmatchedSpokenTail;
          displayTranscript = candidate;
        }
      }

      if (displayTranscript) {
        setLiveTranscript(displayTranscript);
      }

      if (bestMatchedCount > globalPlacedRef.current) {
        globalPlacedRef.current = bestMatchedCount;
        setLiveMismatch(false);
        setLiveUnmatchedTail('');
        const latestFlag =
          bestFlaggedWords.length > 0
            ? bestFlaggedWords[bestFlaggedWords.length - 1]
            : null;
        if (latestFlag && latestFlag.wordIndex >= bestMatchedCount - 3) {
          setLiveLatestFlagged(latestFlag);
        } else {
          setLiveLatestFlagged(null);
        }
        onLiveRangeProgressRef.current(
          bestMatchedCount,
          bestFlaggedWords,
          liveRunStartPlacedRef.current
        );

        if (bestMatchedCount >= allRangeWordsRef.current.length) {
          stopLiveEngine(false);
          setPhase('idle');
        }
      } else {
        if (foundEvaluated && bestMatchedCount > liveRunStartPlacedRef.current) {
          // Reconcile amber flags in case a finalized result upgraded an interim amber word back to exact green
          onLiveRangeProgressRef.current(
            bestMatchedCount,
            bestFlaggedWords,
            liveRunStartPlacedRef.current
          );
        }
        if (bestHasMismatch) {
          setLiveMismatch(true);
          setLiveUnmatchedTail(bestUnmatchedTail);
        }
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (activeSessionKeyRef.current !== capturedSessionKey) return;
      const errCode = event?.error || '';

      if (errCode === 'no-speech' && liveDesiredRef.current) {
        return;
      }
      if (errCode === 'aborted') {
        return;
      }

      stopLiveEngine(true);
      setPhase('idle');

      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        setErrorMsg(
          'Izin mikrofon atau layanan suara browser ditolak. Aktifkan izin mikrofon atau gunakan tab Cek Tahsin AI.'
        );
        setSuggestSwitchToAi(true);
      } else if (errCode === 'audio-capture') {
        setErrorMsg(
          'Mikrofon sedang dipakai aplikasi lain atau tidak terdeteksi. Pastikan mikrofon aktif lalu coba lagi.'
        );
        setSuggestSwitchToAi(true);
      } else if (errCode === 'network' || errCode === 'language-not-supported') {
        setErrorMsg(
          'Layanan suara live browser sedang terkendala jaringan. Anda bisa langsung pakai tab Cek Tahsin AI.'
        );
        setSuggestSwitchToAi(true);
      } else {
        setErrorMsg('Pengenalan suara live terhenti. Coba lagi atau gunakan tab Cek Tahsin AI.');
        setSuggestSwitchToAi(true);
      }
    };

    recognition.onend = () => {
      if (activeSessionKeyRef.current !== capturedSessionKey) return;
      recognitionRef.current = null;
      liveSpeechActiveRef.current = false;

      // Save finalized transcript from the session that just ended before restarting
      if (liveCurrentSessionFinalRef.current) {
        liveAccumulatedPrefixRef.current =
          `${liveAccumulatedPrefixRef.current} ${liveCurrentSessionFinalRef.current}`.trim();
        liveCurrentSessionFinalRef.current = '';
      }

      if (
        liveDesiredRef.current &&
        globalPlacedRef.current < allRangeWordsRef.current.length &&
        liveRestartCountRef.current < 25
      ) {
        liveRestartCountRef.current += 1;
        liveRestartTimerRef.current = window.setTimeout(() => {
          if (
            liveDesiredRef.current &&
            activeSessionKeyRef.current === capturedSessionKey &&
            globalPlacedRef.current < allRangeWordsRef.current.length
          ) {
            launchLiveRecognizer(capturedSessionKey);
          }
        }, 120);
        return;
      }

      stopLiveEngine(false);
      setPhase('idle');
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      stopLiveEngine(true);
      setPhase('idle');
      setErrorMsg('Gagal memulai mikrofon live. Coba ulangi atau gunakan tab Cek Tahsin AI.');
      setSuggestSwitchToAi(true);
    }
  };

  const startLiveRecitation = () => {
    if (disabled || rangeCompleted || phase !== 'idle') return;
    setErrorMsg(null);
    setSuggestSwitchToAi(false);
    setLiveTranscript('');
    setLiveMismatch(false);
    setLiveUnmatchedTail('');
    setLiveSilentHint(false);
    setLiveLatestFlagged(null);
    setLiveStatus('connecting');
    liveRunStartPlacedRef.current = globalPlacedRef.current;
    liveAccumulatedPrefixRef.current = '';
    liveCurrentSessionFinalRef.current = '';
    liveRestartCountRef.current = 0;
    liveGotAnyResultRef.current = false;
    liveSpeechActiveRef.current = false;
    liveDesiredRef.current = true;
    setElapsedSec(0);
    setPhase('recording');
    void acquireWakeLock();

    const capturedSessionKey = sessionKey;

    // Honest visual bar: calm low idle bars until SpeechRecognition actually hears sound/speech
    liveWaveIntervalRef.current = window.setInterval(() => {
      const active = liveSpeechActiveRef.current;
      setMicLevels(
        LIVE_WAVE_WEIGHTS.map((w) => {
          if (!active) return 0.18;
          const jitter = 0.4 + Math.random() * 0.6;
          return Math.min(1, Math.max(0.28, w * jitter));
        })
      );
    }, 140);

    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        if (next === 6 && !liveGotAnyResultRef.current && !liveSpeechActiveRef.current) {
          setLiveSilentHint(true);
        }
        if (next >= MAX_LIVE_SECONDS) {
          stopLiveEngine(false);
          setPhase('idle');
        }
        return next;
      });
    }, 1000);

    // Call recognition.start() synchronously inside user gesture with ZERO competing getUserMedia!
    launchLiveRecognizer(capturedSessionKey);
  };

  const stopLiveRecitation = () => {
    stopLiveEngine(false);
    setPhase('idle');
  };

  // =========================================================================
  // ENGINE 2: FAST AI TAHSIN EVALUATION (Single Ayah OR End-of-Range Full)
  // =========================================================================
  const evaluateFullRangeWithBlob = async (audioBlob: Blob) => {
    const capturedSessionKey = sessionKey;
    setIsEvaluatingRangeTahsin(true);
    setErrorMsg(null);
    try {
      const result = await evaluateTasmiAudio({
        audioBlob,
        targetAyahArabic: rangeArabicCombined,
        expectedWords: allRangeWords,
        alreadyPlacedCount: 0,
        surahName: `${surahName} (${rangeLabel})`,
        ayahNumber: currentAyahNumber,
        ageMode: profile.ageMode,
      });
      if (activeSessionKeyRef.current !== capturedSessionKey) return;
      setRangeTahsinResult(result);
    } catch (err) {
      if (activeSessionKeyRef.current !== capturedSessionKey) return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menganalisis tahsin dengan AI. Silakan coba lagi.'
      );
    } finally {
      if (activeSessionKeyRef.current === capturedSessionKey) {
        setIsEvaluatingRangeTahsin(false);
      }
    }
  };

  const stopAiRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const startAiRecording = async (forCompletedRange = false) => {
    if (disabled || (!forCompletedRange && rangeCompleted) || phase !== 'idle') return;
    setErrorMsg(null);
    setSuggestSwitchToAi(false);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg(
        'Browser ini belum mendukung perekaman mikrofon. Gunakan Chrome, Safari, atau Edge versi terbaru.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;
      maxPeakRef.current = 0;
      void acquireWakeLock();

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
          analyser.smoothingTimeConstant = 0.65;
          source.connect(analyser);
          audioCtxRef.current = ctx;

          const freqData = new Uint8Array(analyser.frequencyBinCount);
          const timeData = new Uint8Array(analyser.fftSize);
          const sampleBins = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24];

          const tickLevels = () => {
            if (!audioCtxRef.current) return;
            analyser.getByteFrequencyData(freqData);
            analyser.getByteTimeDomainData(timeData);

            let framePeak = 0;
            for (let i = 0; i < timeData.length; i++) {
              const amp = Math.abs(timeData[i] - 128) / 128;
              if (amp > framePeak) framePeak = amp;
            }
            if (framePeak > maxPeakRef.current) {
              maxPeakRef.current = framePeak;
            }

            const nextBars = sampleBins.map((bin) => {
              const val = freqData[Math.min(bin, freqData.length - 1)] || 0;
              return Math.min(1, Math.max(0.14, val / 160));
            });
            setMicLevels(nextBars);
            rafRef.current = window.requestAnimationFrame(tickLevels);
          };
          rafRef.current = window.requestAnimationFrame(tickLevels);
        } else {
          maxPeakRef.current = 1;
        }
      } catch {
        maxPeakRef.current = 1;
      }

      const mimeType = pickSupportedMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
      } catch {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      }

      chunksRef.current = [];
      startedAtRef.current = Date.now();
      const capturedSessionKey = sessionKey;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        cleanupAiMedia();
        setPhase('idle');
        setIsRecordingEndTahsin(false);
        setErrorMsg('Perekaman terhenti karena kendala perangkat audio. Silakan coba lagi.');
      };

      recorder.onstop = async () => {
        const durationMs = Date.now() - startedAtRef.current;
        const peakObserved = maxPeakRef.current;
        const blobType = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: blobType });
        cleanupAiMedia();
        setIsRecordingEndTahsin(false);

        if (activeSessionKeyRef.current !== capturedSessionKey) return;

        if (durationMs < 450 || audioBlob.size < 350) {
          setPhase('idle');
          setErrorMsg(
            'Rekaman terlalu singkat. Ketuk mikrofon, bacakan dengan jelas, lalu ketuk Selesai.'
          );
          return;
        }

        if (peakObserved < 0.008) {
          setPhase('idle');
          setErrorMsg(
            'Suara mikrofon tidak masuk (hening). Pastikan mikrofon tidak mute dan bacalah cukup dekat.'
          );
          return;
        }

        if (forCompletedRange) {
          setPhase('idle');
          await evaluateFullRangeWithBlob(audioBlob);
          return;
        }

        setPhase('evaluating');
        try {
          const result = await evaluateTasmiAudio({
            audioBlob,
            targetAyahArabic: currentAyahArabic,
            expectedWords: currentAyahWords,
            alreadyPlacedCount: currentAyahPlacedCount,
            surahName,
            ayahNumber: currentAyahNumber,
            ageMode: profile.ageMode,
          });
          if (activeSessionKeyRef.current !== capturedSessionKey) return;
          onSingleAyahAiResult(result);
        } catch (err) {
          if (activeSessionKeyRef.current !== capturedSessionKey) return;
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Gagal menghubungi layanan evaluasi suara. Silakan coba lagi.'
          );
        } finally {
          if (activeSessionKeyRef.current === capturedSessionKey) {
            setPhase('idle');
          }
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setPhase('recording');
      if (forCompletedRange) {
        setIsRecordingEndTahsin(true);
      }
      setElapsedSec(0);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= MAX_AI_RECORD_SECONDS) {
            stopAiRecording();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      cleanupAiMedia();
      setPhase('idle');
      setIsRecordingEndTahsin(false);
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMsg(
          "Izin mikrofon belum diberikan. Izinkan akses mikrofon pada browser untuk menggunakan Mode Tasmi' Suara."
        );
      } else if (name === 'NotFoundError') {
        setErrorMsg('Mikrofon tidak ditemukan pada perangkat ini.');
      } else {
        setErrorMsg('Tidak dapat membuka mikrofon. Periksa izin audio perangkat Anda.');
      }
    }
  };

  const isLiveMode = engineMode === 'live' && supportsWebSpeech;

  // =========================================================================
  // COMPLETED RANGE VIEW: Celebration + End-of-Session AI Tahsin Check
  // =========================================================================
  if (rangeCompleted && completionSummary) {
    return (
      <div className="p-4 sm:p-5 space-y-3 bg-white/95 backdrop-blur-md border-2 border-[#BFE6D1] rounded-3xl shadow-[0_8px_24px_rgba(20,90,62,0.12)] celebrate-card-in">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((idx) => (
                <Star
                  key={idx}
                  className={`w-4 h-4 ${
                    idx <= completionSummary.starsEarned
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-slate-200 fill-slate-200'
                  }`}
                />
              ))}
              <span className="text-xs font-black text-[#1A8854] ml-1">
                +{completionSummary.xpEarned} XP
              </span>
            </div>
            <h3 className="text-base font-black text-slate-900">
              Alhamdulillah! {rangeLabel} Tuntas
            </h3>
            {completionSummary.unlockedHint && (
              <p className="text-xs font-bold text-[#1A8854]">
                {completionSummary.unlockedHint}
              </p>
            )}
          </div>
        </div>

        {/* Soft-Warning (Amber) Review Summary if any word passed with makhraj/unclear flag */}
        {completionSummary.flaggedWords && completionSummary.flaggedWords.length > 0 && (
          <div className="p-3 rounded-2xl bg-amber-50/95 border border-amber-300/90 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-900">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>
                  Perlu Cek Ulang Makhraj ({completionSummary.flaggedWords.length} lafadz)
                </span>
              </span>
            </div>
            <div dir="rtl" className="flex flex-wrap gap-1.5">
              {completionSummary.flaggedWords.map((fw) => (
                <span
                  key={`fw-${fw.wordIndex}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-amber-300 text-amber-950 font-arabic-amiri text-base font-bold shadow-[0_1px_2px_rgba(180,83,9,0.08)]"
                >
                  <span>{fw.expectedWord}</span>
                </span>
              ))}
            </div>
            <p className="text-[11px] font-semibold text-amber-900/90 leading-snug">
              Lafadz bertanda kuning di atas tetap dilanjutkan agar bacaan mengalir — periksa ulang
              makhrajnya atau jalankan Cek Tahsin AI di bawah.
            </p>
          </div>
        )}

        {/* Clean Direct Actions: AI Makhraj/Tajwid + Next Range/Level + Repeat/Back */}
        <div className="space-y-2.5 pt-0.5">
          {isEvaluatingRangeTahsin ? (
            <div className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#EAF6FD] border border-[#C6E2F3] inline-flex items-center justify-center gap-2 text-sm font-extrabold text-[#1E6A96]">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Memeriksa makhraj &amp; tajwid...</span>
            </div>
          ) : isRecordingEndTahsin ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={stopAiRecording}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-gradient-to-b from-rose-500 to-rose-600 border-2 border-rose-300/60 border-b-4 border-b-rose-800 text-white font-black text-sm inline-flex items-center justify-center gap-2 active:translate-y-0.5 transition-all whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>Selesai &amp; Nilai Tahsin ({formatSeconds(elapsedSec)})</span>
              </button>
              <div className="w-full h-8 px-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center gap-1">
                {micLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full bg-gradient-to-t from-rose-500 to-amber-400 transition-all duration-75"
                    style={{ height: `${Math.round(lvl * 22)}px` }}
                  />
                ))}
              </div>
            </div>
          ) : rangeTahsinResult ? (
            <div className="p-3 rounded-2xl bg-[#F4FAFD] border border-[#C6E2F3] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-slate-900">
                  <CheckCircle2 className="w-4 h-4 text-[#1E9E63]" />
                  <span>Hasil Tahsin AI</span>
                </span>
                <span className="text-[11px] font-black text-[#1A8854] tabular-nums">
                  {rangeTahsinResult.matched_words_count}/{allRangeWords.length} kata akurat
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-800 leading-relaxed">
                {rangeTahsinResult.feedback_id}
              </p>
              {rangeTahsinResult.mispronounced_hint && (
                <div className="pt-1.5 border-t border-[#DCEEF8] flex items-start gap-1.5 text-xs font-semibold text-amber-900">
                  <BookOpen className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    <strong>Catatan Makhraj/Tajwid:</strong>{' '}
                    {rangeTahsinResult.mispronounced_hint}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void startAiRecording(true)}
              className="w-full min-h-[46px] px-5 py-2.5 text-sm font-black inline-flex items-center justify-center gap-2 whitespace-nowrap bg-gradient-to-b from-[#2E95D3] to-[#1D73AB] border-2 border-[#72C2F0]/80 border-b-4 border-b-[#13537D] text-white rounded-2xl shadow-[0_4px_12px_rgba(19,83,125,0.2)] active:translate-y-0.5 transition-all"
            >
              <Mic className="w-4 h-4 shrink-0" />
              <span>Cek Makhraj &amp; Tajwid AI</span>
            </button>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {completionSummary.nextActionLabel && completionSummary.onNextAction && (
            <button
              type="button"
              onClick={completionSummary.onNextAction}
              className={`w-full min-h-[46px] px-5 py-2.5 text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap ${GLOSSY_GREEN_CTA}`}
            >
              <span>{completionSummary.nextActionLabel}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={completionSummary.onRepeat}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 font-black text-xs inline-flex items-center justify-center gap-1.5 hover:bg-slate-200/70 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ulangi</span>
            </button>
            <button
              type="button"
              onClick={completionSummary.onExit}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-black text-xs inline-flex items-center justify-center hover:bg-slate-50 transition-colors"
            >
              <span>Kembali</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE RECITATION VIEW (Clean, Slim, No Clutter)
  // =========================================================================
  return (
    <div className="space-y-2">
      {/* Compact Hybrid Mode Switcher */}
      {supportsWebSpeech && (
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-white/85 backdrop-blur-sm border border-[#C6E1F0] shadow-[0_2px_8px_rgba(24,84,132,0.06)]">
          <button
            type="button"
            disabled={phase === 'evaluating'}
            onClick={() => handleSwitchEngine('live')}
            className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition-all ${
              isLiveMode
                ? 'bg-[#E8F8EF] text-[#1A8854] border border-[#BFE6D1]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>Live Mengalir</span>
          </button>

          <button
            type="button"
            disabled={phase === 'evaluating'}
            onClick={() => handleSwitchEngine('ai')}
            className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition-all ${
              !isLiveMode
                ? 'bg-[#EAF6FD] text-[#1E6A96] border border-[#C6E2F3]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Cek Tahsin AI</span>
          </button>
        </div>
      )}

      {/* Main Microphone Action */}
      <div className="flex flex-col items-center justify-center gap-2">
        {phase === 'idle' && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => (isLiveMode ? startLiveRecitation() : void startAiRecording(false))}
            className="w-full min-h-[50px] px-5 py-2.5 text-sm font-black inline-flex items-center justify-center gap-2.5 whitespace-nowrap disabled:opacity-45 bg-gradient-to-b from-[#55D684] via-[#34B865] to-[#21964C] border-2 border-[#94F3B5]/70 border-b-4 border-b-[#156C35] text-white rounded-2xl shadow-[0_4px_12px_rgba(21,108,53,0.25)] active:translate-y-0.5 active:border-b-2 transition-all"
          >
            <Mic className="w-5 h-5 shrink-0" />
            <span>
              {isLiveMode
                ? globalPlacedCount > 0
                  ? `Lanjutkan Ngaji (Ayat ${currentAyahNumber})`
                  : 'Mulai Ngaji'
                : 'Rekam & Cek Tahsin AI'}
            </span>
          </button>
        )}

        {phase === 'recording' && (
          <div className="flex flex-col items-center gap-2 w-full">
            <button
              type="button"
              onClick={isLiveMode ? stopLiveRecitation : stopAiRecording}
              className="w-full min-h-[50px] px-5 py-2.5 rounded-2xl bg-gradient-to-b from-rose-500 to-rose-600 border-2 border-rose-300/60 border-b-4 border-b-rose-800 text-white font-black text-sm inline-flex items-center justify-center gap-2.5 active:translate-y-0.5 transition-all whitespace-nowrap"
            >
              <Square className="w-4 h-4 fill-current shrink-0" />
              <span>{isLiveMode ? 'Berhenti Ngaji' : 'Selesai & Nilai Tahsin'}</span>
            </button>

            {/* Honest Live Waveform Meter */}
            <div
              aria-hidden="true"
              className={`w-full h-8 px-4 rounded-xl border flex items-center justify-center gap-1.5 ${
                isLiveMode
                  ? liveMismatch
                    ? 'bg-amber-50/90 border-amber-200/90'
                    : 'bg-emerald-50/90 border-emerald-200/80'
                  : 'bg-rose-50/90 border-rose-200/80'
              }`}
            >
              {micLevels.map((lvl, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full transition-all duration-100 ${
                    isLiveMode
                      ? liveMismatch
                        ? 'bg-gradient-to-t from-amber-500 to-amber-300'
                        : 'bg-gradient-to-t from-[#1E9E63] to-[#55D684]'
                      : 'bg-gradient-to-t from-rose-500 to-amber-400'
                  }`}
                  style={{ height: `${Math.round(lvl * 22)}px` }}
                />
              ))}
            </div>

            <div className="w-full flex items-center justify-between gap-2 text-xs font-extrabold tabular-nums text-slate-700 px-1">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full animate-pulse ${
                    isLiveMode
                      ? liveStatus === 'hearing'
                        ? 'bg-[#1E9E63]'
                        : 'bg-sky-500'
                      : 'bg-rose-600'
                  }`}
                />
                <span>
                  {isLiveMode
                    ? liveStatus === 'connecting'
                      ? 'Menghubungkan mikrofon...'
                      : `Ayat ${currentAyahNumber} (${currentAyahIndex + 1}/${totalAyahs}) · ${formatSeconds(
                          elapsedSec
                        )}`
                    : `Merekam... ${formatSeconds(elapsedSec)} / ${formatSeconds(
                        MAX_AI_RECORD_SECONDS
                      )}`}
                </span>
              </span>
            </div>

            {/* Live Strict Arabic Transcript Preview & Mismatch Indicator */}
            {isLiveMode && (
              <div
                className={`w-full px-3.5 py-2 rounded-xl border space-y-1 transition-colors ${
                  liveMismatch
                    ? 'bg-amber-50/90 border-amber-300'
                    : 'bg-white/90 border-slate-200/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-right min-h-[24px]">
                  <span className="text-[11px] font-bold text-slate-500 shrink-0">
                    Terdengar:
                  </span>
                  <p
                    dir="rtl"
                    className="text-sm font-bold text-slate-800 truncate flex-1 font-arabic-amiri"
                  >
                    {liveTranscript || 'Silakan mulai membaca ayat...'}
                  </p>
                </div>

                {liveMismatch ? (
                  <p className="text-[11px] font-extrabold text-amber-800 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    <span>
                      Lafadz belum sesuai
                      {liveUnmatchedTail ? ` ("${liveUnmatchedTail}")` : ''} — ulangi dengan jelas.
                    </span>
                  </p>
                ) : liveLatestFlagged ? (
                  <p className="text-[11px] font-bold text-amber-800 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                    <span>
                      Ditandai kuning untuk dicek ulang:{' '}
                      <span dir="rtl" className="font-arabic-amiri text-sm font-bold text-amber-950">
                        {liveLatestFlagged.expectedWord}
                      </span>
                    </span>
                  </p>
                ) : null}

                {liveSilentHint && !liveTranscript && (
                  <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-800">
                      Belum ada suara masuk ke layanan suara browser.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSwitchEngine('ai')}
                      className="text-[11px] font-black text-[#1E6A96] underline shrink-0"
                    >
                      Pakai Tahsin AI
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {phase === 'evaluating' && (
          <div
            role="status"
            className="w-full min-h-[50px] px-5 py-2.5 rounded-2xl bg-[#EAF6FD] border border-[#C6E2F3] inline-flex items-center justify-center gap-2.5 text-sm font-extrabold text-[#1E6A96]"
          >
            <Loader2 className="w-5 h-5 animate-spin shrink-0" />
            <span>Menilai makhraj &amp; kecocokan bacaan...</span>
          </div>
        )}
      </div>

      {/* Error Notice + Optional 1-Tap Switch to AI */}
      {errorMsg && (
        <div
          role="alert"
          className="space-y-2 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{errorMsg}</span>
          </div>
          {suggestSwitchToAi && isLiveMode && (
            <button
              type="button"
              onClick={() => handleSwitchEngine('ai')}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 font-black text-xs inline-flex items-center justify-center gap-1.5 hover:bg-amber-100/60 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Pindah ke Mode Tahsin AI</span>
            </button>
          )}
        </div>
      )}

      {/* Single-Ayah AI Tahsin Feedback Card (shown when using Tahsin AI mode mid-session) */}
      {lastResult && !isLiveMode && (
        <div
          className={`p-3.5 space-y-2 rounded-2xl border ${
            lastResult.matched_words_count >= currentAyahWords.length
              ? 'bg-[#E9F9F0] border-[#A7E4C3]'
              : `${theme.cardSubtle}`
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  lastResult.matched_words_count > 0 ? 'text-[#1E9E63]' : 'text-amber-600'
                }`}
              />
              <span className="text-xs font-black text-slate-900">Evaluasi Tahsin AI</span>
            </div>
            <span className="text-xs font-black tabular-nums text-[#1A8854]">
              {lastResult.matched_words_count}/{currentAyahWords.length} kata cocok
            </span>
          </div>

          <p className="text-xs sm:text-sm font-semibold leading-relaxed text-slate-800">
            {lastResult.feedback_id}
          </p>

          {lastResult.mispronounced_hint && (
            <div className="pt-2 border-t border-slate-200/80 flex items-start gap-2 text-xs font-semibold text-amber-900">
              <BookOpen className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                <strong>Catatan Makhraj/Tajwid:</strong> {lastResult.mispronounced_hint}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
