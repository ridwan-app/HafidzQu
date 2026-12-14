import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Loader2,
  LogIn,
  MessageCircle,
  UserPlus,
} from 'lucide-react';
import { signInWithEmail, signUpWithEmail } from '../services/supabaseClient';
import { getThemeClasses } from '../utils/themeTokens';
import { buildAdminWhatsAppUrl, buildApprovalRequestMessage } from '../utils/adminContact';
import islamicHeroBanner from '../assets/images/islamic_hero_clean_1797170905608.jpg';

interface WelcomeAuthModalProps {
  supabaseAvailable: boolean;
  defaultDisplayName: string;
  onContinueAsGuest: () => void;
  onAuthComplete: (displayName?: string) => void;
}

type ModalStep = 'choose' | 'auth';
type AuthMode = 'register' | 'login';

export const WelcomeAuthModal: React.FC<WelcomeAuthModalProps> = ({
  supabaseAvailable,
  defaultDisplayName,
  onContinueAsGuest,
  onAuthComplete,
}) => {
  const theme = getThemeClasses();
  const [step, setStep] = useState<ModalStep>('choose');
  const [authMode, setAuthMode] = useState<AuthMode>('register');
  const [displayNameInput, setDisplayNameInput] = useState(
    defaultDisplayName && defaultDisplayName !== 'Hafidz' ? defaultDisplayName : ''
  );
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [registeredDone, setRegisteredDone] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const openAuthStep = (mode: AuthMode) => {
    setAuthMode(mode);
    setFeedback(null);
    setRegisteredDone(false);
    setStep('auth');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseAvailable) {
      setFeedback({
        ok: false,
        message: 'Layanan akun sedang offline. Anda bisa memilih Coba Dulu (Tamu).',
      });
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      if (authMode === 'login') {
        const res = await signInWithEmail(emailInput, passwordInput);
        if (!res.ok) {
          setFeedback({ ok: false, message: res.error || 'Gagal masuk ke akun.' });
        } else {
          setPasswordInput('');
          onAuthComplete();
        }
      } else {
        const cleanName = displayNameInput.trim() || defaultDisplayName || 'Hafidz';
        const res = await signUpWithEmail(emailInput, passwordInput, cleanName);
        if (!res.ok) {
          setFeedback({ ok: false, message: res.error || 'Gagal mendaftar.' });
        } else if (res.needsEmailConfirm) {
          setPasswordInput('');
          setRegisteredDone(true);
          setFeedback({
            ok: true,
            message:
              'Pendaftaran terkirim! Cek email Anda untuk konfirmasi, lalu tunggu persetujuan Admin.',
          });
        } else {
          setPasswordInput('');
          setRegisteredDone(true);
          setFeedback({
            ok: true,
            message:
              'Akun berhasil dibuat! Sambil menunggu persetujuan Admin, Anda sudah bisa mulai latihan Juz 30.',
          });
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-sm rounded-3xl overflow-hidden bg-white border-2 border-[#DCEBE8] shadow-2xl">
        {/* Clean Sunlit Mosque Top Header */}
        <div className="relative h-28 w-full overflow-hidden bg-[#D5EFEA]">
          <img
            src={islamicHeroBanner}
            alt="Latar Masjid HafidzQu"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-white via-white/15 to-transparent" />
        </div>

        <div className="px-5 pb-5 -mt-7 relative">
          {/* Emblem */}
          <div className="w-14 h-14 mx-auto rounded-2xl bg-white border-2 border-[#DCEBE8] shadow-sm flex items-center justify-center">
            <BookOpen className="w-7 h-7 text-[#1E9E63]" />
          </div>

          {step === 'choose' ? (
            <div className="mt-3 text-center space-y-4">
              <div className="space-y-1">
                <h2
                  id="welcome-modal-title"
                  className="text-lg font-black tracking-tight text-slate-900 text-balance"
                >
                  HafidzQu
                </h2>
                <p className="text-xs font-bold text-[#188652]">
                  Kunci Hafal Qur&apos;an
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => openAuthStep('register')}
                    className={`w-full min-h-[48px] px-4 py-2.5 text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap ${theme.primaryBtn}`}
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>Gabung HafidzQu</span>
                  </button>
                  <p className="text-[11px] font-semibold text-slate-500">
                    Simpan progres cloud · 30 Juz · Tasmi&apos; AI · Mabar
                  </p>
                </div>

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={onContinueAsGuest}
                    className={`w-full min-h-[46px] px-4 py-2.5 text-sm whitespace-nowrap ${theme.secondaryBtn}`}
                  >
                    Coba Dulu (Tamu)
                  </button>
                  <p className="text-[10.5px] font-semibold text-slate-400">
                    Progres mode tamu tersimpan sementara 3 hari
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-[#E6F0EE]">
                <p className="text-xs font-semibold text-slate-500">
                  Sudah punya akun?{' '}
                  <button
                    type="button"
                    onClick={() => openAuthStep('login')}
                    className="font-black text-[#188652] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E9E63] rounded"
                  >
                    Masuk
                  </button>
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep('choose');
                    setFeedback(null);
                  }}
                  className="min-h-[36px] px-2 -ml-2 rounded-xl text-xs font-extrabold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali</span>
                </button>

                <h2
                  id="welcome-modal-title"
                  className="text-sm font-black text-slate-900 whitespace-nowrap"
                >
                  {authMode === 'register' ? 'Gabung HafidzQu' : 'Masuk Akun'}
                </h2>

                <div className="w-16" aria-hidden="true" />
              </div>

              {/* Segmented Toggle */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#E9F2F2] border border-[#D4E4E2]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setFeedback(null);
                    setRegisteredDone(false);
                  }}
                  className={`min-h-[34px] rounded-full text-xs font-extrabold whitespace-nowrap transition-colors ${
                    authMode === 'register'
                      ? 'bg-[#22A96B] text-white shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Daftar Baru
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setFeedback(null);
                    setRegisteredDone(false);
                  }}
                  className={`min-h-[34px] rounded-full text-xs font-extrabold whitespace-nowrap transition-colors ${
                    authMode === 'login'
                      ? 'bg-[#22A96B] text-white shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Masuk
                </button>
              </div>

              {registeredDone ? (
                <div className="space-y-2.5 pt-1">
                  {feedback && (
                    <div
                      role="status"
                      className="p-3 rounded-2xl text-xs font-bold flex items-start gap-2 bg-[#E8F8F0] border border-[#A7E3C6] text-[#14653D]"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{feedback.message}</span>
                    </div>
                  )}
                  <a
                    href={buildAdminWhatsAppUrl(
                      buildApprovalRequestMessage(emailInput.trim(), displayNameInput.trim())
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-full min-h-[46px] px-4 py-2.5 text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap ${theme.primaryBtn}`}
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Konfirmasi ke Admin via WA</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onAuthComplete(displayNameInput.trim() || undefined)}
                    className={`w-full min-h-[44px] px-4 py-2 text-sm whitespace-nowrap ${theme.secondaryBtn}`}
                  >
                    Lanjut ke Beranda
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-2.5">
                  {authMode === 'register' && (
                    <input
                      type="text"
                      value={displayNameInput}
                      onChange={(e) => setDisplayNameInput(e.target.value)}
                      placeholder="Nama panggilan (mis. Ahmad)"
                      autoComplete="name"
                      className={`w-full min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-bold ${theme.inputField}`}
                    />
                  )}
                  <input
                    type="text"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="Username atau email (mis. ahmad)"
                    autoComplete="username"
                    autoCapitalize="none"
                    className={`w-full min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-bold ${theme.inputField}`}
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Kata sandi (minimal 6 karakter)"
                    autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                    className={`w-full min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-bold ${theme.inputField}`}
                  />

                  {feedback && (
                    <div
                      role="status"
                      className={`p-2.5 rounded-xl text-xs font-bold flex items-start gap-2 border ${
                        feedback.ok
                          ? 'bg-[#E8F8F0] border-[#A7E3C6] text-[#14653D]'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      {feedback.ok ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>{feedback.message}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className={`w-full min-h-[46px] px-4 py-2.5 text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap ${theme.primaryBtn}`}
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : authMode === 'login' ? (
                      <LogIn className="w-4 h-4" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    <span>
                      {authMode === 'login' ? 'Masuk ke HafidzQu' : 'Gabung Sekarang'}
                    </span>
                  </button>

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={onContinueAsGuest}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 py-1 px-2"
                    >
                      Coba Dulu (Tamu)
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
