import {
  BirthdayCakeCandleStyle,
  BirthdayCakeConfig,
  BirthdayCakeFlavor,
  BirthdayCakeFrosting,
  BirthdayCakePlateStyle,
  BirthdayCakeTopping,
  Language,
  Member,
} from '../types/barnhem';

export const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

export const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const BIRTHDAY_CAKE_FLAVORS: Array<{
  id: BirthdayCakeFlavor;
  emoji: string;
  labelTh: string;
  labelEn: string;
  baseHex: string;
  layerHex: string;
  shadeHex: string;
}> = [
  {
    id: 'strawberry',
    emoji: '🍓',
    labelTh: 'สตรอว์เบอร์รีชมพู',
    labelEn: 'Strawberry Pink',
    baseHex: '#FFC2D1',
    layerHex: '#FFE5EC',
    shadeHex: '#F39CB2',
  },
  {
    id: 'vanilla',
    emoji: '🧁',
    labelTh: 'วานิลลาครีม',
    labelEn: 'Vanilla Butter',
    baseHex: '#FDE8B4',
    layerHex: '#FFF6DC',
    shadeHex: '#ECCE86',
  },
  {
    id: 'chocolate',
    emoji: '🍫',
    labelTh: 'ช็อกโกแลต',
    labelEn: 'Chocolate Fudge',
    baseHex: '#8C5843',
    layerHex: '#C28A70',
    shadeHex: '#6E402E',
  },
  {
    id: 'matcha',
    emoji: '🍵',
    labelTh: 'ชาเขียวมัทฉะ',
    labelEn: 'Matcha Mint',
    baseHex: '#B6E2BA',
    layerHex: '#E0F5E2',
    shadeHex: '#8BC991',
  },
  {
    id: 'taro',
    emoji: '🍠',
    labelTh: 'เผือกละมุน',
    labelEn: 'Sweet Taro',
    baseHex: '#D8C4F0',
    layerHex: '#EFE6FA',
    shadeHex: '#B79BDD',
  },
  {
    id: 'rainbow',
    emoji: '🌈',
    labelTh: 'สายรุ้งพาสเทล',
    labelEn: 'Pastel Rainbow',
    baseHex: '#FFD1DC',
    layerHex: '#BFEAF5',
    shadeHex: '#FFF1B8',
  },
];

export const BIRTHDAY_CAKE_FROSTINGS: Array<{
  id: BirthdayCakeFrosting;
  labelTh: string;
  labelEn: string;
  icingHex: string;
  highlightHex: string;
  outlineHex: string;
}> = [
  {
    id: 'cream',
    labelTh: 'วิปครีมขาว',
    labelEn: 'Whipped Cream',
    icingHex: '#FFFDF8',
    highlightHex: '#FFFFFF',
    outlineHex: '#E7D8C5',
  },
  {
    id: 'pink',
    labelTh: 'ครีมชมพู',
    labelEn: 'Pink Frosting',
    icingHex: '#FFAEC4',
    highlightHex: '#FFD9E3',
    outlineHex: '#DF7A96',
  },
  {
    id: 'sky',
    labelTh: 'ครีมฟ้ามิ้นท์',
    labelEn: 'Sky Cream',
    icingHex: '#AEE6EC',
    highlightHex: '#DCF7FA',
    outlineHex: '#6DBBC5',
  },
  {
    id: 'choco',
    labelTh: 'ช็อกโกแลตดริป',
    labelEn: 'Choco Drip',
    icingHex: '#6C4233',
    highlightHex: '#93614F',
    outlineHex: '#4E2B1E',
  },
  {
    id: 'lemon',
    labelTh: 'เลมอนพาสเทล',
    labelEn: 'Lemon Glaze',
    icingHex: '#FFE98F',
    highlightHex: '#FFF5C4',
    outlineHex: '#D8B74B',
  },
  {
    id: 'lavender',
    labelTh: 'ลาเวนเดอร์',
    labelEn: 'Lavender Icing',
    icingHex: '#CEB8F5',
    highlightHex: '#EAE0FC',
    outlineHex: '#9E82D1',
  },
];

export const BIRTHDAY_CAKE_TOPPINGS: Array<{
  id: BirthdayCakeTopping;
  emoji: string;
  labelTh: string;
  labelEn: string;
}> = [
  { id: 'berries', emoji: '🍓', labelTh: 'สตรอว์เบอร์รี', labelEn: 'Fresh Berries' },
  { id: 'sprinkles', emoji: '🎉', labelTh: 'เกล็ดสายรุ้ง', labelEn: 'Rainbow Sprinkles' },
  { id: 'stars', emoji: '⭐', labelTh: 'ดาวทองวิ้ง', labelEn: 'Golden Stars' },
  { id: 'hearts', emoji: '💖', labelTh: 'หัวใจชมพู', labelEn: 'Pink Hearts' },
  { id: 'choco_chips', emoji: '🍪', labelTh: 'ช็อกโกแลตชิป', labelEn: 'Choco Chips' },
  { id: 'cherry', emoji: '🍒', labelTh: 'เชอร์รีหวาน', labelEn: 'Sweet Cherries' },
];

export const BIRTHDAY_CAKE_CANDLE_STYLES: Array<{
  id: BirthdayCakeCandleStyle;
  emoji: string;
  labelTh: string;
  labelEn: string;
}> = [
  { id: 'pastel_stripes', emoji: '🕯️', labelTh: 'เทียนลายพาสเทล', labelEn: 'Pastel Stripes' },
  { id: 'classic', emoji: '✨', labelTh: 'เทียนสีทอง', labelEn: 'Golden Classic' },
  { id: 'star_candles', emoji: '🌟', labelTh: 'เทียนดาววิ้ง', labelEn: 'Star Toppers' },
];

export const BIRTHDAY_CAKE_PLATES: Array<{
  id: BirthdayCakePlateStyle;
  labelTh: string;
  labelEn: string;
  fillHex: string;
  rimHex: string;
}> = [
  { id: 'gold', labelTh: 'จานทอง', labelEn: 'Gold', fillHex: '#FFF3C4', rimHex: '#DFB64B' },
  { id: 'pink', labelTh: 'จานชมพู', labelEn: 'Pink', fillHex: '#FFE4EC', rimHex: '#E594AA' },
  { id: 'mint', labelTh: 'จานมิ้นท์', labelEn: 'Mint', fillHex: '#DDF6F2', rimHex: '#7CC6B8' },
  { id: 'cream', labelTh: 'จานครีม', labelEn: 'Cream', fillHex: '#FAF3E8', rimHex: '#D5C3AE' },
];

export const BIRTHDAY_BANNER_EMOJIS = ['🎂', '🎉', '👑', '🌸', '⭐', '🦋', '🧸', '💖'];

export function getMaxDaysInMonth(month: number, year?: number): number {
  if (month === 2) {
    if (year && Number.isFinite(year)) {
      const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      return isLeap ? 29 : 28;
    }
    return 29;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }
  return 31;
}

export function isKidBirthdayOnDate(
  kid: Pick<Member, 'role' | 'birthMonth' | 'birthDay'>,
  date: Date
): boolean {
  if (kid.role !== 'kid') return false;
  if (!kid.birthMonth || !kid.birthDay) return false;
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return kid.birthMonth === month && kid.birthDay === day;
}

export function getBirthdayKidsOnDate(members: Member[], date: Date): Member[] {
  return members.filter((m) => isKidBirthdayOnDate(m, date));
}

export function computeAgeOnDate(
  kid: Pick<Member, 'birthMonth' | 'birthDay' | 'birthYear'>,
  date: Date
): number | null {
  if (!kid.birthYear || !Number.isFinite(kid.birthYear)) return null;
  const age = date.getFullYear() - kid.birthYear;
  if (age < 1 || age > 40) return null;
  return age;
}

export function formatKidBirthdayLabel(
  kid: Pick<Member, 'birthMonth' | 'birthDay' | 'birthYear'>,
  lang: Language
): string {
  if (!kid.birthMonth || !kid.birthDay) {
    return lang === 'th' ? 'ยังไม่ระบุวันเกิด' : 'Birthday not set';
  }
  const monthIdx = Math.max(0, Math.min(11, kid.birthMonth - 1));
  if (lang === 'th') {
    const yearSuffix =
      kid.birthYear && Number.isFinite(kid.birthYear) ? ` ${kid.birthYear + 543}` : '';
    return `${kid.birthDay} ${THAI_MONTHS_SHORT[monthIdx]}${yearSuffix}`;
  }
  const yearSuffix =
    kid.birthYear && Number.isFinite(kid.birthYear) ? `, ${kid.birthYear}` : '';
  return `${EN_MONTHS_SHORT[monthIdx]} ${kid.birthDay}${yearSuffix}`;
}

export function createDefaultBirthdayCake(
  kid: Pick<Member, 'nickname' | 'gender' | 'birthMonth' | 'birthDay' | 'birthYear'>,
  now?: Date
): BirthdayCakeConfig {
  const age = now ? computeAgeOnDate(kid, now) : null;
  return {
    flavor: kid.gender === 'M' ? 'vanilla' : 'strawberry',
    frosting: kid.gender === 'M' ? 'sky' : 'cream',
    topping: 'berries',
    candleStyle: 'pastel_stripes',
    candleCount: age ? Math.min(12, Math.max(1, age)) : 5,
    candlesLit: true,
    plateStyle: kid.gender === 'M' ? 'mint' : 'pink',
    bannerEmoji: '🎂',
    customMessage: `Happy Birthday น้อง${kid.nickname}`,
  };
}

export function getEffectiveBirthdayCake(
  kid: Pick<Member, 'nickname' | 'gender' | 'birthMonth' | 'birthDay' | 'birthYear' | 'birthdayCake'>,
  now?: Date
): BirthdayCakeConfig {
  const fallback = createDefaultBirthdayCake(kid, now);
  const raw = kid.birthdayCake;
  if (!raw) return fallback;
  return {
    flavor: raw.flavor || fallback.flavor,
    frosting: raw.frosting || fallback.frosting,
    topping: raw.topping || fallback.topping,
    candleStyle: raw.candleStyle || fallback.candleStyle,
    candleCount:
      typeof raw.candleCount === 'number' && Number.isFinite(raw.candleCount)
        ? Math.max(1, Math.min(12, Math.round(raw.candleCount)))
        : fallback.candleCount,
    candlesLit: raw.candlesLit !== undefined ? Boolean(raw.candlesLit) : true,
    plateStyle: raw.plateStyle || fallback.plateStyle,
    bannerEmoji: raw.bannerEmoji || fallback.bannerEmoji,
    customMessage:
      typeof raw.customMessage === 'string' && raw.customMessage.trim().length > 0
        ? raw.customMessage
        : fallback.customMessage,
    updatedDateKey: raw.updatedDateKey,
  };
}

export const KID_BIRTHDAYS_BATCH_DEC03_STORAGE_KEY = 'barnhem_kid_birthdays_batch_dec03_v1';

export function applyDefaultKidBirthdaysMigration(
  members: Member[],
  presetMap: Record<string, { birthDay: number; birthMonth: number; birthYear?: number }>
): { members: Member[]; changed: boolean } {
  let changed = false;
  const nextMembers = members.map((m) => {
    if (m.role !== 'kid') return m;
    const preset = presetMap[m.id];
    if (!preset) return m;

    const missingDate = !m.birthMonth || !m.birthDay;
    const matchesPresetDayMonthButMissingYear =
      m.birthMonth === preset.birthMonth &&
      m.birthDay === preset.birthDay &&
      m.birthYear === undefined &&
      preset.birthYear !== undefined;

    if (!missingDate && !matchesPresetDayMonthButMissingYear) {
      return m;
    }

    changed = true;
    return {
      ...m,
      birthDay: preset.birthDay,
      birthMonth: preset.birthMonth,
      ...(preset.birthYear !== undefined ? { birthYear: preset.birthYear } : {}),
    };
  });

  return { members: changed ? nextMembers : members, changed };
}

