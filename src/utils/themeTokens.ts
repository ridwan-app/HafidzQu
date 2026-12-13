import { AgeMode, ArabicFontFamily, ColorScheme } from '../types';

export interface ThemeClasses {
  pageBg: string;
  headerBg: string;
  bottomNavBg: string;
  card: string;
  cardInteractive: string;
  cardSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentText: string;
  accentBg: string;
  primaryBtn: string;
  secondaryBtn: string;
  tileBtn: string;
  tileSelected: string;
  slotEmpty: string;
  slotFilled: string;
  divider: string;
  mushafPaper: string;
  inputField: string;
}

/**
 * Unified HafidzQu Signature Theme (Light Mint #F4F9F9 + Crisp White Tactile Cards
 * + Emerald Glossy CTAs + Warm Cream Mushaf Paper for Qur'an Verses).
 * Parameters are retained for backwards compatibility with existing callers.
 */
const UNIFIED_THEME: ThemeClasses = {
  pageBg: 'bg-[#F4F9F9] text-slate-900',
  headerBg: 'bg-[#F4F9F9]/95 backdrop-blur-md border-b border-[#DCEBE8]',
  bottomNavBg: 'bg-white/95 backdrop-blur-md border-t border-[#DCEBE8]',
  card: 'bg-white border-2 border-[#DCEBE8] rounded-3xl shadow-[0_3px_0_0_#D2E4E0]',
  cardInteractive:
    'bg-white border-2 border-[#DCEBE8] rounded-3xl shadow-[0_3px_0_0_#D2E4E0] hover:border-[#34C77B] active:translate-y-0.5 active:shadow-[0_1px_0_0_#D2E4E0] transition-all',
  cardSubtle: 'bg-[#E9F3F1] border border-[#D4E6E2] rounded-2xl',
  textPrimary: 'text-slate-900',
  textSecondary: 'text-slate-600',
  textMuted: 'text-slate-500',
  accentText: 'text-[#188652]',
  accentBg: 'bg-[#E6F6EE]',
  primaryBtn:
    'bg-gradient-to-b from-[#34C77B] via-[#24B068] to-[#1A9354] border-2 border-[#7CEFB3]/50 border-b-4 border-b-[#116E3D] shadow-[0_4px_12px_rgba(17,110,61,0.22)] active:translate-y-0.5 active:border-b-2 text-white font-extrabold rounded-2xl transition-all',
  secondaryBtn:
    'bg-white hover:bg-[#F2FAF6] text-slate-800 font-extrabold rounded-2xl border-2 border-[#D4E6E2] border-b-4 border-b-[#BBD6D0] active:border-b-2 active:translate-y-0.5 transition-all',
  tileBtn:
    'bg-white hover:bg-[#F2FAF6] text-slate-900 border-2 border-[#D4E6E2] border-b-4 border-b-[#BBD6D0] rounded-2xl active:border-b-2 active:translate-y-0.5 transition-all',
  tileSelected:
    'bg-[#E8F8F0] text-[#0F5132] border-2 border-[#22A96B] rounded-2xl',
  slotEmpty:
    'bg-[#F0F7F5] border-2 border-dashed border-[#B7D6CE] rounded-2xl text-[#6C9A8E]',
  slotFilled:
    'bg-[#E8F8F0] border-2 border-[#22A96B] rounded-2xl text-[#0F5132]',
  divider: 'border-[#DCEBE8]',
  mushafPaper:
    'bg-[#FFFDF7] border-2 border-[#EAD9B0] rounded-3xl shadow-[0_3px_0_0_#E6D09C]',
  inputField:
    'bg-white border-2 border-[#D4E6E2] focus:border-[#1E9E63] rounded-2xl text-slate-900 placeholder:text-slate-400 outline-none shadow-xs',
};

export function getThemeClasses(
  _ageMode?: AgeMode,
  _colorScheme?: ColorScheme
): ThemeClasses {
  return UNIFIED_THEME;
}

export function getArabicFontClass(family: ArabicFontFamily): string {
  return family === 'scheherazade' ? 'font-arabic-scheherazade' : 'font-arabic-amiri';
}
