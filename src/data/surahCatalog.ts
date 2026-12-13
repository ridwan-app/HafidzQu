import { QariId, SurahMeta } from '../types';

/**
 * Complete 114-Surah catalog mapped to primary Juz (1–30).
 * Juz 30 (An-Naba - An-Nas) & Juz 29 (Al-Mulk - Al-Mursalat) are unlocked by default,
 * with seamless extensibility to all 30 Juz.
 */
export const SURAH_CATALOG: SurahMeta[] = [
  { number: 1, nameArabic: 'الفاتحة', nameLatin: 'Al-Fatihah', meaningId: 'Pembukaan', ayahCount: 7, juz: 1, revelationType: 'Makkiyah' },
  { number: 2, nameArabic: 'البقرة', nameLatin: 'Al-Baqarah', meaningId: 'Sapi Betina', ayahCount: 286, juz: 1, revelationType: 'Madaniyah' },
  { number: 3, nameArabic: 'آل عمران', nameLatin: 'Ali Imran', meaningId: 'Keluarga Imran', ayahCount: 200, juz: 3, revelationType: 'Madaniyah' },
  { number: 4, nameArabic: 'النساء', nameLatin: 'An-Nisa', meaningId: 'Wanita', ayahCount: 176, juz: 4, revelationType: 'Madaniyah' },
  { number: 5, nameArabic: 'المائدة', nameLatin: 'Al-Maidah', meaningId: 'Hidangan', ayahCount: 120, juz: 6, revelationType: 'Madaniyah' },
  { number: 6, nameArabic: 'الأنعام', nameLatin: 'Al-An\'am', meaningId: 'Binatang Ternak', ayahCount: 165, juz: 7, revelationType: 'Makkiyah' },
  { number: 7, nameArabic: 'الأعراف', nameLatin: 'Al-A\'raf', meaningId: 'Tempat Tertinggi', ayahCount: 206, juz: 8, revelationType: 'Makkiyah' },
  { number: 8, nameArabic: 'الأنفال', nameLatin: 'Al-Anfal', meaningId: 'Harta Rampasan Perang', ayahCount: 75, juz: 9, revelationType: 'Madaniyah' },
  { number: 9, nameArabic: 'التوبة', nameLatin: 'At-Taubah', meaningId: 'Pengampunan', ayahCount: 129, juz: 10, revelationType: 'Madaniyah' },
  { number: 10, nameArabic: 'يونس', nameLatin: 'Yunus', meaningId: 'Nabi Yunus', ayahCount: 109, juz: 11, revelationType: 'Makkiyah' },
  { number: 11, nameArabic: 'هود', nameLatin: 'Hud', meaningId: 'Nabi Hud', ayahCount: 123, juz: 11, revelationType: 'Makkiyah' },
  { number: 12, nameArabic: 'يوسف', nameLatin: 'Yusuf', meaningId: 'Nabi Yusuf', ayahCount: 111, juz: 12, revelationType: 'Makkiyah' },
  { number: 13, nameArabic: 'الرعد', nameLatin: 'Ar-Ra\'d', meaningId: 'Guruh', ayahCount: 43, juz: 13, revelationType: 'Madaniyah' },
  { number: 14, nameArabic: 'إبراهيم', nameLatin: 'Ibrahim', meaningId: 'Nabi Ibrahim', ayahCount: 52, juz: 13, revelationType: 'Makkiyah' },
  { number: 15, nameArabic: 'الحجر', nameLatin: 'Al-Hijr', meaningId: 'Al-Hijr', ayahCount: 99, juz: 14, revelationType: 'Makkiyah' },
  { number: 16, nameArabic: 'النحل', nameLatin: 'An-Nahl', meaningId: 'Lebah', ayahCount: 128, juz: 14, revelationType: 'Makkiyah' },
  { number: 17, nameArabic: 'الإسراء', nameLatin: 'Al-Isra', meaningId: 'Perjalanan Malam', ayahCount: 111, juz: 15, revelationType: 'Makkiyah' },
  { number: 18, nameArabic: 'الكهف', nameLatin: 'Al-Kahf', meaningId: 'Penghuni Gua', ayahCount: 110, juz: 15, revelationType: 'Makkiyah' },
  { number: 19, nameArabic: 'مريم', nameLatin: 'Maryam', meaningId: 'Maryam', ayahCount: 98, juz: 16, revelationType: 'Makkiyah' },
  { number: 20, nameArabic: 'طه', nameLatin: 'Taha', meaningId: 'Taha', ayahCount: 135, juz: 16, revelationType: 'Makkiyah' },
  { number: 21, nameArabic: 'الأنبياء', nameLatin: 'Al-Anbiya', meaningId: 'Para Nabi', ayahCount: 112, juz: 17, revelationType: 'Makkiyah' },
  { number: 22, nameArabic: 'الحج', nameLatin: 'Al-Hajj', meaningId: 'Haji', ayahCount: 78, juz: 17, revelationType: 'Madaniyah' },
  { number: 23, nameArabic: 'المؤمنون', nameLatin: 'Al-Mu\'minun', meaningId: 'Orang-Orang Mukmin', ayahCount: 118, juz: 18, revelationType: 'Makkiyah' },
  { number: 24, nameArabic: 'النور', nameLatin: 'An-Nur', meaningId: 'Cahaya', ayahCount: 64, juz: 18, revelationType: 'Madaniyah' },
  { number: 25, nameArabic: 'الفرقان', nameLatin: 'Al-Furqan', meaningId: 'Pembeda', ayahCount: 77, juz: 18, revelationType: 'Makkiyah' },
  { number: 26, nameArabic: 'الشعراء', nameLatin: 'Asy-Syu\'ara', meaningId: 'Para Penyair', ayahCount: 227, juz: 19, revelationType: 'Makkiyah' },
  { number: 27, nameArabic: 'النمل', nameLatin: 'An-Naml', meaningId: 'Semut', ayahCount: 93, juz: 19, revelationType: 'Makkiyah' },
  { number: 28, nameArabic: 'القصص', nameLatin: 'Al-Qasas', meaningId: 'Kisah-Kisah', ayahCount: 88, juz: 20, revelationType: 'Makkiyah' },
  { number: 29, nameArabic: 'العنكبوت', nameLatin: 'Al-Ankabut', meaningId: 'Laba-Laba', ayahCount: 69, juz: 20, revelationType: 'Makkiyah' },
  { number: 30, nameArabic: 'الروم', nameLatin: 'Ar-Rum', meaningId: 'Bangsa Romawi', ayahCount: 60, juz: 21, revelationType: 'Makkiyah' },
  { number: 31, nameArabic: 'لقمان', nameLatin: 'Luqman', meaningId: 'Luqman', ayahCount: 34, juz: 21, revelationType: 'Makkiyah' },
  { number: 32, nameArabic: 'السجدة', nameLatin: 'As-Sajdah', meaningId: 'Sujud', ayahCount: 30, juz: 21, revelationType: 'Makkiyah' },
  { number: 33, nameArabic: 'الأحزاب', nameLatin: 'Al-Ahzab', meaningId: 'Golongan Bersekutu', ayahCount: 73, juz: 21, revelationType: 'Madaniyah' },
  { number: 34, nameArabic: 'سبإ', nameLatin: 'Saba', meaningId: 'Kaum Saba', ayahCount: 54, juz: 22, revelationType: 'Makkiyah' },
  { number: 35, nameArabic: 'فاطر', nameLatin: 'Fatir', meaningId: 'Pencipta', ayahCount: 45, juz: 22, revelationType: 'Makkiyah' },
  { number: 36, nameArabic: 'يس', nameLatin: 'Yasin', meaningId: 'Yasin', ayahCount: 83, juz: 22, revelationType: 'Makkiyah' },
  { number: 37, nameArabic: 'الصافات', nameLatin: 'As-Saffat', meaningId: 'Barisan-Barisan', ayahCount: 182, juz: 23, revelationType: 'Makkiyah' },
  { number: 38, nameArabic: 'ص', nameLatin: 'Sad', meaningId: 'Sad', ayahCount: 88, juz: 23, revelationType: 'Makkiyah' },
  { number: 39, nameArabic: 'الزمر', nameLatin: 'Az-Zumar', meaningId: 'Rombongan', ayahCount: 75, juz: 23, revelationType: 'Makkiyah' },
  { number: 40, nameArabic: 'غافر', nameLatin: 'Ghafir', meaningId: 'Maha Pengampun', ayahCount: 85, juz: 24, revelationType: 'Makkiyah' },
  { number: 41, nameArabic: 'فصلت', nameLatin: 'Fussilat', meaningId: 'Yang Dijelaskan', ayahCount: 54, juz: 24, revelationType: 'Makkiyah' },
  { number: 42, nameArabic: 'الشورى', nameLatin: 'Asy-Syura', meaningId: 'Musyawarah', ayahCount: 53, juz: 25, revelationType: 'Makkiyah' },
  { number: 43, nameArabic: 'الزخرف', nameLatin: 'Az-Zukhruf', meaningId: 'Perhiasan', ayahCount: 89, juz: 25, revelationType: 'Makkiyah' },
  { number: 44, nameArabic: 'الدخان', nameLatin: 'Ad-Dukhan', meaningId: 'Kabut', ayahCount: 59, juz: 25, revelationType: 'Makkiyah' },
  { number: 45, nameArabic: 'الجاثية', nameLatin: 'Al-Jasiyah', meaningId: 'Yang Bertekuk Lutut', ayahCount: 37, juz: 25, revelationType: 'Makkiyah' },
  { number: 46, nameArabic: 'الأحقاف', nameLatin: 'Al-Ahqaf', meaningId: 'Bukit Pasir', ayahCount: 35, juz: 26, revelationType: 'Makkiyah' },
  { number: 47, nameArabic: 'محمد', nameLatin: 'Muhammad', meaningId: 'Nabi Muhammad', ayahCount: 38, juz: 26, revelationType: 'Madaniyah' },
  { number: 48, nameArabic: 'الفتح', nameLatin: 'Al-Fath', meaningId: 'Kemenangan', ayahCount: 29, juz: 26, revelationType: 'Madaniyah' },
  { number: 49, nameArabic: 'الحجرات', nameLatin: 'Al-Hujurat', meaningId: 'Kamar-Kamar', ayahCount: 18, juz: 26, revelationType: 'Madaniyah' },
  { number: 50, nameArabic: 'ق', nameLatin: 'Qaf', meaningId: 'Qaf', ayahCount: 45, juz: 26, revelationType: 'Makkiyah' },
  { number: 51, nameArabic: 'الذاريات', nameLatin: 'Az-Zariyat', meaningId: 'Angin yang Menerbangkan', ayahCount: 60, juz: 26, revelationType: 'Makkiyah' },
  { number: 52, nameArabic: 'الطور', nameLatin: 'At-Tur', meaningId: 'Bukit Tursina', ayahCount: 49, juz: 27, revelationType: 'Makkiyah' },
  { number: 53, nameArabic: 'النجم', nameLatin: 'An-Najm', meaningId: 'Bintang', ayahCount: 62, juz: 27, revelationType: 'Makkiyah' },
  { number: 54, nameArabic: 'القمر', nameLatin: 'Al-Qamar', meaningId: 'Bulan', ayahCount: 55, juz: 27, revelationType: 'Makkiyah' },
  { number: 55, nameArabic: 'الرحمن', nameLatin: 'Ar-Rahman', meaningId: 'Yang Maha Pengasih', ayahCount: 78, juz: 27, revelationType: 'Madaniyah' },
  { number: 56, nameArabic: 'الواقعة', nameLatin: 'Al-Waqi\'ah', meaningId: 'Hari Kiamat', ayahCount: 96, juz: 27, revelationType: 'Makkiyah' },
  { number: 57, nameArabic: 'الحديد', nameLatin: 'Al-Hadid', meaningId: 'Besi', ayahCount: 29, juz: 27, revelationType: 'Madaniyah' },
  { number: 58, nameArabic: 'المجادلة', nameLatin: 'Al-Mujadalah', meaningId: 'Gugatan', ayahCount: 22, juz: 28, revelationType: 'Madaniyah' },
  { number: 59, nameArabic: 'الحشر', nameLatin: 'Al-Hasyr', meaningId: 'Pengusiran', ayahCount: 24, juz: 28, revelationType: 'Madaniyah' },
  { number: 60, nameArabic: 'الممتحنة', nameLatin: 'Al-Mumtahanah', meaningId: 'Wanita yang Diuji', ayahCount: 13, juz: 28, revelationType: 'Madaniyah' },
  { number: 61, nameArabic: 'الصف', nameLatin: 'As-Saff', meaningId: 'Barisan', ayahCount: 14, juz: 28, revelationType: 'Madaniyah' },
  { number: 62, nameArabic: 'الجمعة', nameLatin: 'Al-Jumu\'ah', meaningId: 'Jumat', ayahCount: 11, juz: 28, revelationType: 'Madaniyah' },
  { number: 63, nameArabic: 'المنافقون', nameLatin: 'Al-Munafiqun', meaningId: 'Orang-Orang Munafik', ayahCount: 11, juz: 28, revelationType: 'Madaniyah' },
  { number: 64, nameArabic: 'التغابن', nameLatin: 'At-Taghabun', meaningId: 'Pengungkapan Kesalahan', ayahCount: 18, juz: 28, revelationType: 'Madaniyah' },
  { number: 65, nameArabic: 'الطلاق', nameLatin: 'At-Talaq', meaningId: 'Talak', ayahCount: 12, juz: 28, revelationType: 'Madaniyah' },
  { number: 66, nameArabic: 'التحريم', nameLatin: 'At-Tahrim', meaningId: 'Pengharaman', ayahCount: 12, juz: 28, revelationType: 'Madaniyah' },
  // Juz 29 (Tabarak)
  { number: 67, nameArabic: 'الملك', nameLatin: 'Al-Mulk', meaningId: 'Kerajaan', ayahCount: 30, juz: 29, revelationType: 'Makkiyah' },
  { number: 68, nameArabic: 'القلم', nameLatin: 'Al-Qalam', meaningId: 'Pena', ayahCount: 52, juz: 29, revelationType: 'Makkiyah' },
  { number: 69, nameArabic: 'الحاقة', nameLatin: 'Al-Haqqah', meaningId: 'Hari Kiamat', ayahCount: 52, juz: 29, revelationType: 'Makkiyah' },
  { number: 70, nameArabic: 'المعارج', nameLatin: 'Al-Ma\'arij', meaningId: 'Tempat Naik', ayahCount: 44, juz: 29, revelationType: 'Makkiyah' },
  { number: 71, nameArabic: 'نوح', nameLatin: 'Nuh', meaningId: 'Nabi Nuh', ayahCount: 28, juz: 29, revelationType: 'Makkiyah' },
  { number: 72, nameArabic: 'الجن', nameLatin: 'Al-Jinn', meaningId: 'Jin', ayahCount: 28, juz: 29, revelationType: 'Makkiyah' },
  { number: 73, nameArabic: 'المزمل', nameLatin: 'Al-Muzzammil', meaningId: 'Orang yang Berselimut', ayahCount: 20, juz: 29, revelationType: 'Makkiyah' },
  { number: 74, nameArabic: 'المدثر', nameLatin: 'Al-Muddassir', meaningId: 'Orang yang Berkemul', ayahCount: 56, juz: 29, revelationType: 'Makkiyah' },
  { number: 75, nameArabic: 'القيامة', nameLatin: 'Al-Qiyamah', meaningId: 'Hari Kiamat', ayahCount: 40, juz: 29, revelationType: 'Makkiyah' },
  { number: 76, nameArabic: 'الإنسان', nameLatin: 'Al-Insan', meaningId: 'Manusia', ayahCount: 31, juz: 29, revelationType: 'Madaniyah' },
  { number: 77, nameArabic: 'المرسلات', nameLatin: 'Al-Mursalat', meaningId: 'Malaikat yang Diutus', ayahCount: 50, juz: 29, revelationType: 'Makkiyah' },
  // Juz 30 (Amma)
  { number: 78, nameArabic: 'النبإ', nameLatin: 'An-Naba', meaningId: 'Berita Besar', ayahCount: 40, juz: 30, revelationType: 'Makkiyah' },
  { number: 79, nameArabic: 'النازعات', nameLatin: 'An-Nazi\'at', meaningId: 'Malaikat Pencabut', ayahCount: 46, juz: 30, revelationType: 'Makkiyah' },
  { number: 80, nameArabic: 'عبس', nameLatin: 'Abasa', meaningId: 'Bermuka Masam', ayahCount: 42, juz: 30, revelationType: 'Makkiyah' },
  { number: 81, nameArabic: 'التكوير', nameLatin: 'At-Takwir', meaningId: 'Penggulungan', ayahCount: 29, juz: 30, revelationType: 'Makkiyah' },
  { number: 82, nameArabic: 'الانفطار', nameLatin: 'Al-Infithar', meaningId: 'Terbelah', ayahCount: 19, juz: 30, revelationType: 'Makkiyah' },
  { number: 83, nameArabic: 'المطففين', nameLatin: 'Al-Mutaffifin', meaningId: 'Orang-Orang Curang', ayahCount: 36, juz: 30, revelationType: 'Makkiyah' },
  { number: 84, nameArabic: 'الانشقاق', nameLatin: 'Al-Insyiqaq', meaningId: 'Terbelah', ayahCount: 25, juz: 30, revelationType: 'Makkiyah' },
  { number: 85, nameArabic: 'البروج', nameLatin: 'Al-Buruj', meaningId: 'Gugusan Bintang', ayahCount: 22, juz: 30, revelationType: 'Makkiyah' },
  { number: 86, nameArabic: 'الطارق', nameLatin: 'At-Tariq', meaningId: 'Yang Datang di Malam Hari', ayahCount: 17, juz: 30, revelationType: 'Makkiyah' },
  { number: 87, nameArabic: 'الأعلى', nameLatin: 'Al-A\'la', meaningId: 'Yang Maha Tinggi', ayahCount: 19, juz: 30, revelationType: 'Makkiyah' },
  { number: 88, nameArabic: 'الغاشية', nameLatin: 'Al-Ghasyiyah', meaningId: 'Hari Pembalasan', ayahCount: 26, juz: 30, revelationType: 'Makkiyah' },
  { number: 89, nameArabic: 'الفجر', nameLatin: 'Al-Fajr', meaningId: 'Fajar', ayahCount: 30, juz: 30, revelationType: 'Makkiyah' },
  { number: 90, nameArabic: 'البلد', nameLatin: 'Al-Balad', meaningId: 'Negeri', ayahCount: 20, juz: 30, revelationType: 'Makkiyah' },
  { number: 91, nameArabic: 'الشمس', nameLatin: 'Asy-Syams', meaningId: 'Matahari', ayahCount: 15, juz: 30, revelationType: 'Makkiyah' },
  { number: 92, nameArabic: 'الليل', nameLatin: 'Al-Lail', meaningId: 'Malam', ayahCount: 21, juz: 30, revelationType: 'Makkiyah' },
  { number: 93, nameArabic: 'الضحى', nameLatin: 'Ad-Duha', meaningId: 'Waktu Duha', ayahCount: 11, juz: 30, revelationType: 'Makkiyah' },
  { number: 94, nameArabic: 'الشرح', nameLatin: 'Al-Insyirah', meaningId: 'Kelapangan', ayahCount: 8, juz: 30, revelationType: 'Makkiyah' },
  { number: 95, nameArabic: 'التين', nameLatin: 'At-Tin', meaningId: 'Buah Tin', ayahCount: 8, juz: 30, revelationType: 'Makkiyah' },
  { number: 96, nameArabic: 'العلق', nameLatin: 'Al-Alaq', meaningId: 'Segumpal Darah', ayahCount: 19, juz: 30, revelationType: 'Makkiyah' },
  { number: 97, nameArabic: 'القدر', nameLatin: 'Al-Qadr', meaningId: 'Kemuliaan', ayahCount: 5, juz: 30, revelationType: 'Makkiyah' },
  { number: 98, nameArabic: 'البينة', nameLatin: 'Al-Bayyinah', meaningId: 'Bukti Nyata', ayahCount: 8, juz: 30, revelationType: 'Madaniyah' },
  { number: 99, nameArabic: 'الزلزلة', nameLatin: 'Az-Zalzalah', meaningId: 'Guncangan', ayahCount: 8, juz: 30, revelationType: 'Madaniyah' },
  { number: 100, nameArabic: 'العاديات', nameLatin: 'Al-Adiyat', meaningId: 'Kuda Perang', ayahCount: 11, juz: 30, revelationType: 'Makkiyah' },
  { number: 101, nameArabic: 'القارعة', nameLatin: 'Al-Qari\'ah', meaningId: 'Hari Kiamat', ayahCount: 11, juz: 30, revelationType: 'Makkiyah' },
  { number: 102, nameArabic: 'التكاثر', nameLatin: 'At-Takasur', meaningId: 'Bermegah-Megahan', ayahCount: 8, juz: 30, revelationType: 'Makkiyah' },
  { number: 103, nameArabic: 'العصر', nameLatin: 'Al-Asr', meaningId: 'Masa', ayahCount: 3, juz: 30, revelationType: 'Makkiyah' },
  { number: 104, nameArabic: 'الهمزة', nameLatin: 'Al-Humazah', meaningId: 'Pengumpat', ayahCount: 9, juz: 30, revelationType: 'Makkiyah' },
  { number: 105, nameArabic: 'الفيل', nameLatin: 'Al-Fil', meaningId: 'Gajah', ayahCount: 5, juz: 30, revelationType: 'Makkiyah' },
  { number: 106, nameArabic: 'قريش', nameLatin: 'Quraisy', meaningId: 'Suku Quraisy', ayahCount: 4, juz: 30, revelationType: 'Makkiyah' },
  { number: 107, nameArabic: 'الماعون', nameLatin: 'Al-Ma\'un', meaningId: 'Barang Berguna', ayahCount: 7, juz: 30, revelationType: 'Makkiyah' },
  { number: 108, nameArabic: 'الكوثر', nameLatin: 'Al-Kautsar', meaningId: 'Nikmat Berlimpah', ayahCount: 3, juz: 30, revelationType: 'Makkiyah' },
  { number: 109, nameArabic: 'الكافرون', nameLatin: 'Al-Kafirun', meaningId: 'Orang-Orang Kafir', ayahCount: 6, juz: 30, revelationType: 'Makkiyah' },
  { number: 110, nameArabic: 'النصر', nameLatin: 'An-Nasr', meaningId: 'Pertolongan', ayahCount: 3, juz: 30, revelationType: 'Madaniyah' },
  { number: 111, nameArabic: 'المسد', nameLatin: 'Al-Lahab', meaningId: 'Gejolak Api', ayahCount: 5, juz: 30, revelationType: 'Makkiyah' },
  { number: 112, nameArabic: 'الإخلاص', nameLatin: 'Al-Ikhlas', meaningId: 'Memurnikan Keesaan Allah', ayahCount: 4, juz: 30, revelationType: 'Makkiyah' },
  { number: 113, nameArabic: 'الفلق', nameLatin: 'Al-Falaq', meaningId: 'Waktu Subuh', ayahCount: 5, juz: 30, revelationType: 'Makkiyah' },
  { number: 114, nameArabic: 'الناس', nameLatin: 'An-Nas', meaningId: 'Manusia', ayahCount: 6, juz: 30, revelationType: 'Makkiyah' },
];

export function getSurahMeta(surahNumber: number): SurahMeta {
  return SURAH_CATALOG.find((s) => s.number === surahNumber) || SURAH_CATALOG[SURAH_CATALOG.length - 1];
}

export function isSurahUnlocked(surah: SurahMeta, allJuzUnlocked: boolean): boolean {
  if (allJuzUnlocked) return true;
  return surah.juz === 30 || surah.juz === 29 || surah.number === 1;
}

/**
 * Computes the 1-indexed global Qur'an ayah number (1–6236) from Surah & Ayah number.
 */
export function getGlobalAyahNumber(surahNumber: number, ayahNumber: number): number {
  let offset = 0;
  for (const s of SURAH_CATALOG) {
    if (s.number >= surahNumber) break;
    offset += s.ayahCount;
  }
  return offset + Math.max(1, ayahNumber);
}

/**
 * Dynamically builds the AlQuran.cloud CDN MP3 URL for a given Surah, Ayah, and active Qari.
 */
export function buildAyahAudioUrl(
  surahNumber: number,
  ayahNumber: number,
  qari: QariId
): string {
  const globalNum = getGlobalAyahNumber(surahNumber, ayahNumber);
  return `https://cdn.islamic.network/quran/audio/128/${qari}/${globalNum}.mp3`;
}
