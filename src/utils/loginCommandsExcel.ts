import * as XLSX from 'xlsx';
import {
  AppSettings,
  CommandAccessRule,
  CommandAuthMode,
  CommandDaySchedule,
  CustomQuickCommand,
  Language,
  LoginCommandType,
  Member,
  TimedScheduleSlot,
} from '../types/barnhem';
import {
  compareLoginCommandsByTime,
  formatCommandDayScheduleBadge,
  getCommandAuthMode,
  getDefaultCoreCommandDaySchedule,
  getEffectiveCustomQuickCommands,
  getEffectiveHomeQuickActions,
  getPenaltyPresetMeta,
  HOME_QUICK_ACTIONS,
  HomeQuickActionId,
  minsToHHMM,
  normalizeCommandDaySchedule,
  PENALTY_PRESET_OPTIONS,
} from './expressKiosk';

export interface ExportableCommandRow {
  id: string;
  isCore: boolean;
  emoji: string;
  titleTh: string;
  titleEn: string;
  descriptionTh: string;
  descriptionEn: string;
  startMins: number;
  endMins: number;
  earlyGraceMins: number;
  deadlineMins: number;
  rewardStars: number;
  penaltyPreset: string;
  penaltyNote: string;
  commandType: LoginCommandType;
  authMode: CommandAuthMode;
  daySchedule: CommandDaySchedule;
  enabled: boolean;
  eligibleKidIds: string[];
  customKind?: CustomQuickCommand['kind'];
  alwaysOpen?: boolean;
  defaultNote?: string;
}

const SCOPE_TO_TH: Record<CommandDaySchedule['scope'], string> = {
  all_days: 'ทุกวัน',
  school_days: 'วันไปโรงเรียน (จ-ศ)',
  friday_freeday: 'วันเสาร์ Free Day',
  weekends_holidays: 'วันหยุด (ส-อา/นักขัตฤกษ์)',
  custom_days: 'เลือกรายวันเอง',
};

const AUTH_TO_TH: Record<CommandAuthMode, string> = {
  self_tap: 'กดชื่อได้เลย',
  kid_pin: 'น้องใส่ PIN เอง',
  staff_pin: 'พี่เลี้ยงใส่ PIN',
};

const DAY_NUM_TO_TH: Record<number, string> = {
  1: 'จ',
  2: 'อ',
  3: 'พ',
  4: 'พฤ',
  5: 'ศ',
  6: 'ส',
  0: 'อา',
};

function formatCustomDaysCell(schedule: CommandDaySchedule): string {
  if (schedule.scope !== 'custom_days') return '';
  const parts = (schedule.daysOfWeek ?? [])
    .slice()
    .sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
    .map((d) => DAY_NUM_TO_TH[d] ?? String(d));
  if (schedule.includePublicHoliday) {
    parts.push('นักขัตฤกษ์');
  }
  return parts.join(', ');
}

function formatPenaltyCell(presetId: string): string {
  const meta = getPenaltyPresetMeta(presetId);
  return meta ? meta.labelTh : presetId;
}

function formatEligibleKidsCell(
  eligibleKidIds: string[],
  kids: Member[]
): string {
  if (kids.length === 0) return 'ทั้งหมด';
  const eligibleSet = new Set(eligibleKidIds);
  if (kids.every((k) => eligibleSet.has(k.id))) {
    return 'ทั้งหมด';
  }
  const names = kids
    .filter((k) => eligibleSet.has(k.id))
    .map((k) => k.nickname);
  return names.join(', ');
}

function formatKindCell(item: ExportableCommandRow): string {
  if (item.isCore) return 'มาตรฐาน';
  if (item.commandType === 'penalty' || item.customKind === 'penalty') {
    return 'บทลงโทษ';
  }
  if (item.customKind === 'homework_permission') {
    return 'ขออนุญาตทำการบ้าน';
  }
  return 'เช็คชื่อสร้างเอง';
}

export function exportLoginCommandsToExcel(
  commands: ExportableCommandRow[],
  kids: Member[],
  settings: Partial<AppSettings>,
  now: Date = new Date()
): string {
  const wb = XLSX.utils.book_new();

  const headers = [
    'รหัสปุ่ม (System ID)',
    'ประเภทปุ่ม',
    'สถานะ',
    'อีโมจิ',
    'ชื่อปุ่มคำสั่ง',
    'รายละเอียด',
    'โซนวันใช้งาน',
    'วันเอง (จ,อ,พ,พฤ,ศ,ส,อา,นักขัต)',
    'เวลาเปิด (HH:MM)',
    'กดก่อนเวลา (นาที)',
    'เส้นตาย (HH:MM)',
    'เวลาปิด (HH:MM)',
    'วิธียืนยัน',
    'ดาวรางวัล',
    'เงื่อนไขบทลงโทษ',
    'หมายเหตุบทลงโทษ',
    'รายชื่อน้องที่มีสิทธิ์กด',
  ];

  const dataRows = commands.map((cmd) => [
    cmd.id,
    formatKindCell(cmd),
    cmd.enabled ? 'เปิด' : 'ปิด',
    cmd.emoji,
    cmd.titleTh,
    cmd.descriptionTh,
    SCOPE_TO_TH[cmd.daySchedule.scope] ?? 'ทุกวัน',
    formatCustomDaysCell(cmd.daySchedule),
    minsToHHMM(cmd.startMins),
    cmd.earlyGraceMins,
    minsToHHMM(cmd.deadlineMins),
    minsToHHMM(cmd.endMins),
    AUTH_TO_TH[cmd.authMode] ?? 'กดชื่อได้เลย',
    cmd.rewardStars,
    formatPenaltyCell(cmd.penaltyPreset),
    cmd.penaltyNote,
    formatEligibleKidsCell(cmd.eligibleKidIds, kids),
  ]);

  const wsMain = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
  wsMain['!cols'] = [
    { wch: 24 }, // ID
    { wch: 16 }, // Type
    { wch: 8 },  // Status
    { wch: 7 },  // Emoji
    { wch: 26 }, // Title
    { wch: 42 }, // Description
    { wch: 26 }, // Zone
    { wch: 22 }, // Custom days
    { wch: 14 }, // Open time
    { wch: 16 }, // Early grace
    { wch: 14 }, // Deadline
    { wch: 14 }, // Close time
    { wch: 18 }, // Auth mode
    { wch: 10 }, // Stars
    { wch: 36 }, // Penalty preset
    { wch: 34 }, // Penalty note
    { wch: 42 }, // Eligible kids
  ];

  // Ensure time cells remain formatted as text when possible
  for (let r = 1; r <= dataRows.length; r++) {
    for (const colIdx of [8, 10, 11]) {
      const addr = XLSX.utils.encode_cell({ r, c: colIdx });
      if (wsMain[addr]) {
        wsMain[addr].t = 's';
      }
    }
  }

  XLSX.utils.book_append_sheet(wb, wsMain, 'คำสั่งหน้าล็อคอิน');

  // Sheet 2: Guide & Kid Roster Reference
  const withoutPhoneSet = new Set(settings.kidsWithoutPhoneIds ?? []);
  const customPresets = Array.isArray(settings.customPenaltyPresets)
    ? settings.customPenaltyPresets
    : [];

  const guideRows: (string | number)[][] = [
    ['คู่มือการแก้ไขและนำเข้าข้อมูลปุ่มคำสั่งหน้าล็อคอิน', '', '', ''],
    [
      '1. แก้ไขในชีต "คำสั่งหน้าล็อคอิน" แล้วบันทึกเป็นไฟล์ .xlsx หรือ .csv จากนั้นให้ผู้สร้างกด "นำเข้าจาก Excel" เพื่ออัปเดตทั้งหมดในครั้งเดียว',
      '',
      '',
      '',
    ],
    [
      '2. ถ้าต้องการเพิ่มปุ่มคำสั่งใหม่ ให้เพิ่มแถวใหม่ในชีตแรก โดยปล่อยคอลัมน์ "รหัสปุ่ม (System ID)" ว่างไว้หรือพิมพ์ NEW (รองรับคำสั่งสร้างเองสูงสุด 20 ปุ่ม)',
      '',
      '',
      '',
    ],
    ['3. ช่อง "รายชื่อน้องที่มีสิทธิ์กด" ให้ใส่คำว่า ทั้งหมด หรือใส่ชื่อเล่นคั่นด้วยลูกน้ำ เช่น นโม, ไตเติ้ล หรือ กลุ่ม 1 / กลุ่ม 2 / กลุ่ม 3 / กลุ่ม 2+3', '', '', ''],
    ['', '', '', ''],
    ['ค่ามาตรฐานสำหรับคอลัมน์ "โซนวันใช้งาน"', 'ค่ามาตรฐานสำหรับ "วิธียืนยัน"', 'ค่ามาตรฐานสำหรับ "ประเภทปุ่ม"', 'ค่ามาตรฐานสำหรับ "สถานะ"'],
    ['ทุกวัน', 'กดชื่อได้เลย', 'เช็คชื่อสร้างเอง', 'เปิด'],
    ['วันไปโรงเรียน (จ-ศ)', 'น้องใส่ PIN เอง', 'บทลงโทษ', 'ปิด'],
    ['วันเสาร์ Free Day', 'พี่เลี้ยงใส่ PIN', 'ขออนุญาตทำการบ้าน', ''],
    ['วันหยุด (ส-อา/นักขัตฤกษ์)', '', 'มาตรฐาน', ''],
    ['เลือกรายวันเอง', '', '', ''],
    ['', '', '', ''],
    ['เงื่อนไขบทลงโทษมาตรฐาน (เลือกใช้ได้)', 'รหัสบทลงโทษ', '', ''],
    ...PENALTY_PRESET_OPTIONS.map((opt) => [opt.labelTh, opt.id, '', '']),
    ...customPresets.map((cp) => [cp, cp, 'บทลงโทษที่ตั้งเพิ่มเอง', '']),
    ['', '', '', ''],
    ['รายชื่อน้องในระบบ (สำหรับอ้างอิงชื่อเล่น)', 'ชื่อ-นามสกุล', 'กลุ่ม', 'สถานะมือถือ'],
    ...kids.map((k) => [
      k.nickname,
      k.fullName,
      `กลุ่ม ${k.group ?? 1}`,
      withoutPhoneSet.has(k.id) ? 'ไม่มีมือถือ' : 'มีมือถือ',
    ]),
  ];

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [
    { wch: 46 },
    { wch: 30 },
    { wch: 24 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'คู่มือและรายชื่อน้อง');

  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const filename = `barnhem-login-commands-${yyyy}-${mm}-${dd}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

// ==========================================
// IMPORT PARSER & BUILDER
// ==========================================

export interface ParsedImportedCommandRow {
  rowIndex: number;
  id: string;
  isCore: boolean;
  isNewCustom: boolean;
  commandType: LoginCommandType;
  customKind: CustomQuickCommand['kind'];
  enabled: boolean;
  emoji: string;
  titleTh: string;
  descriptionTh: string;
  daySchedule: CommandDaySchedule;
  startMins: number;
  earlyGraceMins: number;
  deadlineMins: number;
  endMins: number;
  authMode: CommandAuthMode;
  rewardStars: number;
  penaltyPreset: string;
  penaltyNote: string;
  allowedKidIds: string[];
  isAllKids: boolean;
}

export interface ParsedExcelImportResult {
  sheetName: string;
  rows: ParsedImportedCommandRow[];
  warnings: string[];
  errors: string[];
  coreCount: number;
  customUpdateCount: number;
  customNewCount: number;
}

function normalizeHeaderKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function pickCell(
  record: Record<string, unknown>,
  matchers: string[]
): unknown {
  const entries = Object.entries(record);
  for (const matcher of matchers) {
    const m = matcher.toLowerCase();
    const exact = entries.find(([k]) => normalizeHeaderKey(k) === m);
    if (exact !== undefined) return exact[1];
  }
  for (const matcher of matchers) {
    const m = matcher.toLowerCase();
    const partial = entries.find(([k]) => normalizeHeaderKey(k).includes(m));
    if (partial !== undefined) return partial[1];
  }
  return '';
}

function asTrimmedString(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function parseExcelTimeToMins(val: unknown, fallbackMins: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    if (val >= 0 && val < 1) {
      const totalMins = Math.round(val * 24 * 60) % 1440;
      return Math.max(0, Math.min(1439, totalMins));
    }
    if (val >= 1 && val < 100000) {
      const frac = val - Math.floor(val);
      if (frac > 0) {
        const totalMins = Math.round(frac * 24 * 60) % 1440;
        return Math.max(0, Math.min(1439, totalMins));
      }
    }
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.getHours() * 60 + val.getMinutes();
  }

  const raw = asTrimmedString(val)
    .replace(/น\.?/g, '')
    .trim();
  if (!raw) return fallbackMins;

  // Handle "6:30 PM" / "08:15 AM"
  const ampmMatch = /^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(am|pm)$/i.exec(raw);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const min = Math.min(59, Math.max(0, Number(ampmMatch[2])));
    const meridiem = ampmMatch[3].toLowerCase();
    if (meridiem === 'pm' && h < 12) h += 12;
    if (meridiem === 'am' && h === 12) h = 0;
    return Math.min(23, Math.max(0, h)) * 60 + min;
  }

  // Handle "06:00", "6:00", "08.15", "06:00:00"
  const hmMatch = /^(\d{1,2})[:.](\d{2})(?::\d{2})?$/.exec(raw);
  if (hmMatch) {
    const h = Math.min(23, Math.max(0, Number(hmMatch[1])));
    const min = Math.min(59, Math.max(0, Number(hmMatch[2])));
    return h * 60 + min;
  }

  return fallbackMins;
}

function parseEnabledCell(raw: string): boolean {
  const s = raw.trim().toLowerCase();
  if (!s) return true;
  if (
    s === 'ปิด' ||
    s === 'false' ||
    s === '0' ||
    s === 'no' ||
    s === 'off' ||
    s === 'disabled' ||
    s.includes('ไม่เปิด')
  ) {
    return false;
  }
  return true;
}

function parseDayScheduleCells(
  zoneRaw: string,
  customDaysRaw: string,
  fallbackSchedule: CommandDaySchedule
): CommandDaySchedule {
  const z = zoneRaw.trim().toLowerCase();
  const c = customDaysRaw.trim().toLowerCase();

  let scope: CommandDaySchedule['scope'] = fallbackSchedule.scope;
  if (z) {
    if (
      z === 'all_days' ||
      z.includes('ทุกวัน') ||
      z === 'all' ||
      z.includes('everyday')
    ) {
      scope = 'all_days';
    } else if (
      z === 'school_days' ||
      z.includes('ไปโรงเรียน') ||
      z.includes('จ-ศ') ||
      z.includes('จ–ศ') ||
      z.includes('school')
    ) {
      scope = 'school_days';
    } else if (
      z === 'friday_freeday' ||
      z === 'saturday_freeday' ||
      z.includes('free day') ||
      z.includes('ฟรีเดย์') ||
      z.includes('ศุกร์') ||
      z.includes('friday')
    ) {
      scope = 'friday_freeday';
    } else if (
      z === 'weekends_holidays' ||
      z.includes('วันหยุด') ||
      z.includes('ส-อา') ||
      z.includes('ส–อา') ||
      z.includes('นักขัต') ||
      z.includes('weekend') ||
      z.includes('holiday')
    ) {
      scope = 'weekends_holidays';
    } else if (
      z === 'custom_days' ||
      z.includes('เลือกรายวัน') ||
      z.includes('กำหนดวัน') ||
      z.includes('custom')
    ) {
      scope = 'custom_days';
    }
  }

  if (scope !== 'custom_days') {
    return { scope };
  }

  const tokens = c
    .split(/[,/|\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const days = new Set<number>();
  let includeHoliday = false;

  for (const t of tokens) {
    if (t === 'จ' || t === 'จันทร์' || t.startsWith('mon') || t === '1') days.add(1);
    else if (t === 'อ' || t === 'อังคาร' || t.startsWith('tue') || t === '2') days.add(2);
    else if (t === 'พ' || t === 'พุธ' || t.startsWith('wed') || t === '3') days.add(3);
    else if (t === 'พฤ' || t === 'พฤหัส' || t === 'พฤหัสบดี' || t.startsWith('thu') || t === '4') days.add(4);
    else if (t === 'ศ' || t === 'ศุกร์' || t.startsWith('fri') || t === '5') days.add(5);
    else if (t === 'ส' || t === 'เสาร์' || t.startsWith('sat') || t === '6') days.add(6);
    else if (t === 'อา' || t === 'อาทิตย์' || t.startsWith('sun') || t === '0' || t === '7') days.add(0);
    else if (t.includes('นักขัต') || t.includes('holiday')) includeHoliday = true;
  }

  if (days.size === 0 && !includeHoliday) {
    return normalizeCommandDaySchedule(fallbackSchedule, { scope: 'school_days' });
  }

  return {
    scope: 'custom_days',
    daysOfWeek: Array.from(days).sort((a, b) => a - b),
    includePublicHoliday: includeHoliday,
  };
}

function parseAuthModeCell(raw: string, fallback: CommandAuthMode): CommandAuthMode {
  const s = raw.trim().toLowerCase();
  if (!s) return fallback;
  if (s === 'self_tap' || s.includes('กดชื่อ') || s.includes('direct') || s.includes('no pin')) {
    return 'self_tap';
  }
  if (s === 'kid_pin' || s.includes('น้องใส่') || s.includes('kid')) {
    return 'kid_pin';
  }
  if (s === 'staff_pin' || s.includes('พี่เลี้ยง') || s.includes('staff')) {
    return 'staff_pin';
  }
  return fallback;
}

function parsePenaltyCell(
  raw: string,
  fallbackPreset: string
): { presetId: string; isCustomPreset: boolean } {
  const clean = raw.trim();
  if (!clean) return { presetId: fallbackPreset, isCustomPreset: false };
  const lower = clean.toLowerCase();

  const byId = PENALTY_PRESET_OPTIONS.find((p) => p.id.toLowerCase() === lower);
  if (byId) return { presetId: byId.id, isCustomPreset: false };

  const byLabel = PENALTY_PRESET_OPTIONS.find(
    (p) =>
      p.labelTh.toLowerCase() === lower ||
      p.labelEn.toLowerCase() === lower ||
      p.defaultNoteTh.toLowerCase() === lower
  );
  if (byLabel) return { presetId: byLabel.id, isCustomPreset: false };

  return { presetId: clean.slice(0, 120), isCustomPreset: true };
}

function parseEligibleKidsCell(
  raw: string,
  kids: Member[],
  rowLabel: string,
  warnings: string[]
): { allowedKidIds: string[]; isAllKids: boolean } {
  const clean = raw.trim();
  const allKidIds = kids.map((k) => k.id);
  if (!clean) {
    return { allowedKidIds: allKidIds, isAllKids: true };
  }
  const lower = clean.toLowerCase();
  if (
    lower === 'ทั้งหมด' ||
    lower === 'ทุกคน' ||
    lower === 'all' ||
    lower === 'all kids'
  ) {
    return { allowedKidIds: allKidIds, isAllKids: true };
  }

  if (lower === 'กลุ่ม 1' || lower === 'group 1') {
    return {
      allowedKidIds: kids.filter((k) => k.group === 1).map((k) => k.id),
      isAllKids: false,
    };
  }
  if (lower === 'กลุ่ม 2' || lower === 'group 2') {
    return {
      allowedKidIds: kids.filter((k) => k.group === 2).map((k) => k.id),
      isAllKids: false,
    };
  }
  if (lower === 'กลุ่ม 3' || lower === 'group 3') {
    return {
      allowedKidIds: kids.filter((k) => k.group === 3).map((k) => k.id),
      isAllKids: false,
    };
  }
  if (lower === 'กลุ่ม 2+3' || lower === 'กลุ่ม 2, 3' || lower === 'group 2+3') {
    return {
      allowedKidIds: kids
        .filter((k) => k.group === 2 || k.group === 3)
        .map((k) => k.id),
      isAllKids: false,
    };
  }

  const tokens = clean
    .split(/[,;|/\n]+/)
    .map((t) => t.replace(/^\d+\.\s*/, '').trim())
    .filter(Boolean);

  const matchedIds: string[] = [];
  const unknownNames: string[] = [];

  for (const token of tokens) {
    const tLow = token.toLowerCase();
    const match = kids.find(
      (k) =>
        k.id.toLowerCase() === tLow ||
        k.nickname.toLowerCase() === tLow ||
        k.fullName.toLowerCase() === tLow
    );
    if (match) {
      if (!matchedIds.includes(match.id)) matchedIds.push(match.id);
    } else {
      unknownNames.push(token);
    }
  }

  if (unknownNames.length > 0) {
    warnings.push(
      `แถว "${rowLabel}": ไม่พบชื่อน้อง "${unknownNames.join(', ')}" (ระบบข้ามชื่อที่ไม่ตรงไว้ให้ค่ะ)`
    );
  }

  return {
    allowedKidIds: matchedIds,
    isAllKids: allKidIds.length > 0 && allKidIds.every((id) => matchedIds.includes(id)),
  };
}

export function parseLoginCommandsFromWorkbook(
  buffer: ArrayBuffer,
  kids: Member[],
  currentSettings: Partial<AppSettings>,
  lang: Language
): ParsedExcelImportResult {
  const warnings: string[] = [];
  const errors: string[] = [];

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  } catch {
    return {
      sheetName: '',
      rows: [],
      warnings: [],
      errors: [
        lang === 'th'
          ? 'ไม่สามารถอ่านไฟล์ Excel/CSV นี้ได้ กรุณาตรวจสอบรูปแบบไฟล์ค่ะ'
          : 'Unable to parse Excel/CSV file.',
      ],
      coreCount: 0,
      customUpdateCount: 0,
      customNewCount: 0,
    };
  }

  const sheetName =
    wb.SheetNames.find((n) => n.includes('คำสั่ง')) ?? wb.SheetNames[0];
  if (!sheetName) {
    return {
      sheetName: '',
      rows: [],
      warnings: [],
      errors: [lang === 'th' ? 'ไม่พบชีตข้อมูลในไฟล์ค่ะ' : 'No worksheet found.'],
      coreCount: 0,
      customUpdateCount: 0,
      customNewCount: 0,
    };
  }

  const sheet = wb.Sheets[sheetName];
  const rawRecords = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });

  if (rawRecords.length === 0) {
    return {
      sheetName,
      rows: [],
      warnings: [],
      errors: [
        lang === 'th'
          ? 'ไม่พบแถวข้อมูลคำสั่งในไฟล์ Excel ค่ะ'
          : 'No command rows found in worksheet.',
      ],
      coreCount: 0,
      customUpdateCount: 0,
      customNewCount: 0,
    };
  }

  const coreIdsSet = new Set<string>(HOME_QUICK_ACTIONS.map((a) => a.id));
  const currentCoreList = getEffectiveHomeQuickActions(currentSettings, false);
  const currentCustoms = getEffectiveCustomQuickCommands(currentSettings);
  const currentCustomIdsSet = new Set(currentCustoms.map((c) => c.id));

  const parsedRows: ParsedImportedCommandRow[] = [];
  let coreCount = 0;
  let customUpdateCount = 0;
  let customNewCount = 0;
  const nowStamp = Date.now();

  rawRecords.forEach((rec, idx) => {
    const rawId = asTrimmedString(
      pickCell(rec, ['รหัสปุ่ม (system id)', 'รหัสปุ่ม', 'system id', 'id'])
    );
    const kindCell = asTrimmedString(
      pickCell(rec, ['ประเภทปุ่ม', 'ประเภท', 'type', 'kind'])
    );
    const titleCell = asTrimmedString(
      pickCell(rec, ['ชื่อปุ่มคำสั่ง', 'ชื่อปุ่ม', 'title'])
    );
    const descCell = asTrimmedString(
      pickCell(rec, ['รายละเอียด', 'คำอธิบาย', 'description'])
    );
    const emojiCell = asTrimmedString(pickCell(rec, ['อีโมจิ', 'emoji']));

    // Skip blank trailing rows
    if (!rawId && !titleCell) return;

    const cleanTitle = titleCell.slice(0, 60);
    if (!cleanTitle) {
      warnings.push(`แถวที่ ${idx + 2}: ไม่มีชื่อปุ่มคำสั่ง จึงข้ามแถวนี้ค่ะ`);
      return;
    }

    // Determine if Core or Custom
    let matchedCoreId: HomeQuickActionId | null = null;
    if (rawId && coreIdsSet.has(rawId)) {
      matchedCoreId = rawId as HomeQuickActionId;
    } else if (!rawId && kindCell.includes('มาตรฐาน')) {
      const byTitle = HOME_QUICK_ACTIONS.find(
        (a) => a.titleTh === cleanTitle || a.titleEn === cleanTitle
      );
      if (byTitle) matchedCoreId = byTitle.id;
    }

    const isCore = matchedCoreId !== null;
    const coreDefault = matchedCoreId
      ? currentCoreList.find((c) => c.id === matchedCoreId) ??
        HOME_QUICK_ACTIONS.find((c) => c.id === matchedCoreId)!
      : null;

    let finalId = rawId;
    let isNewCustom = false;
    if (matchedCoreId) {
      finalId = matchedCoreId;
      coreCount += 1;
    } else if (!rawId || rawId.toUpperCase() === 'NEW') {
      finalId = `cmd_${nowStamp}_${idx}`;
      isNewCustom = true;
      customNewCount += 1;
    } else if (currentCustomIdsSet.has(rawId)) {
      customUpdateCount += 1;
    } else {
      isNewCustom = true;
      customNewCount += 1;
    }

    const existingCustom = !isCore
      ? currentCustoms.find((c) => c.id === finalId)
      : undefined;

    const statusCell = asTrimmedString(
      pickCell(rec, ['สถานะ', 'เปิดใช้งาน', 'enabled', 'status'])
    );
    const enabled = statusCell
      ? parseEnabledCell(statusCell)
      : coreDefault
      ? coreDefault.enabled
      : existingCustom?.enabled ?? true;

    const zoneCell = asTrimmedString(
      pickCell(rec, ['โซนวันใช้งาน', 'โซน', 'day zone', 'zone'])
    );
    const customDaysCell = asTrimmedString(
      pickCell(rec, ['วันเอง', 'custom days'])
    );
    const fallbackSchedule = isCore && matchedCoreId
      ? normalizeCommandDaySchedule(
          coreDefault?.daySchedule,
          getDefaultCoreCommandDaySchedule(matchedCoreId)
        )
      : normalizeCommandDaySchedule(existingCustom?.daySchedule, { scope: 'all_days' });
    const daySchedule = parseDayScheduleCells(zoneCell, customDaysCell, fallbackSchedule);

    const openRaw = pickCell(rec, ['เวลาเปิด', 'open time', 'start']);
    const graceRaw = pickCell(rec, ['กดก่อนเวลา', 'early grace', 'grace']);
    const deadlineRaw = pickCell(rec, ['เส้นตาย', 'deadline']);
    const closeRaw = pickCell(rec, ['เวลาปิด', 'close time', 'end']);

    const startMins = parseExcelTimeToMins(
      openRaw,
      coreDefault?.startMins ?? existingCustom?.startMins ?? 8 * 60
    );
    const endMins = parseExcelTimeToMins(
      closeRaw,
      coreDefault?.endMins ?? existingCustom?.endMins ?? 23 * 60 + 59
    );
    const deadlineMins = parseExcelTimeToMins(
      deadlineRaw,
      coreDefault?.deadlineMins ?? existingCustom?.deadlineMins ?? endMins
    );
    const earlyGraceNum = Number(graceRaw);
    const earlyGraceMins = Number.isFinite(earlyGraceNum) && String(graceRaw).trim() !== ''
      ? Math.max(0, Math.min(120, Math.round(earlyGraceNum)))
      : coreDefault?.earlyGraceMins ?? existingCustom?.earlyGraceMins ?? 0;

    const kindLow = kindCell.toLowerCase();
    const commandType: LoginCommandType =
      kindLow.includes('บทลงโทษ') || kindLow.includes('penalty')
        ? 'penalty'
        : coreDefault?.commandType ??
          (existingCustom?.kind === 'penalty' ? 'penalty' : 'routine');

    const customKind: CustomQuickCommand['kind'] =
      commandType === 'penalty'
        ? 'penalty'
        : kindLow.includes('ทำการบ้าน') || kindLow.includes('homework')
        ? 'homework_permission'
        : existingCustom?.kind ?? 'custom_checkin';

    const authCell = asTrimmedString(
      pickCell(rec, ['วิธียืนยัน', 'วิธีเช็คอิน', 'auth'])
    );
    const authMode = parseAuthModeCell(
      authCell,
      getCommandAuthMode(finalId, currentSettings)
    );

    const starsRaw = pickCell(rec, ['ดาวรางวัล', 'ดาว', 'stars']);
    const starsNum = Number(starsRaw);
    const rewardStars =
      Number.isFinite(starsNum) && String(starsRaw).trim() !== ''
        ? Math.max(0, Math.min(50, Math.round(starsNum)))
        : coreDefault?.rewardStars ?? existingCustom?.starsDelta ?? 0;

    const penaltyCell = asTrimmedString(
      pickCell(rec, ['เงื่อนไขบทลงโทษ', 'บทลงโทษ', 'penalty preset'])
    );
    const penaltyParsed = parsePenaltyCell(
      penaltyCell,
      coreDefault?.penaltyPreset ??
        existingCustom?.penaltyPreset ??
        (commandType === 'penalty' ? 'deduct_free_day' : 'no_fine_zero_stars')
    );

    const penaltyNoteCell = asTrimmedString(
      pickCell(rec, ['หมายเหตุบทลงโทษ', 'penalty note'])
    );
    const fallbackNote =
      getPenaltyPresetMeta(penaltyParsed.presetId)?.defaultNoteTh ??
      (penaltyParsed.isCustomPreset
        ? penaltyParsed.presetId
        : coreDefault?.penaltyNote ?? existingCustom?.penaltyNote ?? '');
    const penaltyNote = (penaltyNoteCell || fallbackNote).slice(0, 120);

    const kidsCell = asTrimmedString(
      pickCell(rec, ['รายชื่อน้องที่มีสิทธิ์กด', 'รายชื่อน้อง', 'eligible kids'])
    );
    const kidsParsed = parseEligibleKidsCell(kidsCell, kids, cleanTitle, warnings);

    parsedRows.push({
      rowIndex: idx + 2,
      id: finalId,
      isCore,
      isNewCustom,
      commandType,
      customKind,
      enabled,
      emoji: (emojiCell || coreDefault?.emoji || existingCustom?.emoji || (commandType === 'penalty' ? '⚖️' : '⚡')).slice(0, 8),
      titleTh: cleanTitle,
      descriptionTh: (descCell || coreDefault?.descriptionTh || existingCustom?.descriptionTh || '').slice(0, 140),
      daySchedule,
      startMins,
      earlyGraceMins,
      deadlineMins,
      endMins,
      authMode,
      rewardStars,
      penaltyPreset: penaltyParsed.presetId,
      penaltyNote,
      allowedKidIds: kidsParsed.allowedKidIds,
      isAllKids: kidsParsed.isAllKids,
    });
  });

  if (parsedRows.length === 0 && errors.length === 0) {
    errors.push(
      lang === 'th'
        ? 'ไม่พบปุ่มคำสั่งที่นำเข้าได้ในไฟล์นี้ กรุณาตรวจสอบหัวตารางค่ะ'
        : 'No valid command rows found in file.'
    );
  }

  const totalCustomAfter =
    parsedRows.filter((r) => !r.isCore).length;
  if (totalCustomAfter > 20) {
    warnings.push(
      `พบปุ่มคำสั่งสร้างเอง ${totalCustomAfter} ปุ่ม (ระบบรองรับสูงสุด 20 ปุ่ม จึงนำเข้า 20 ปุ่มแรกค่ะ)`
    );
  }

  return {
    sheetName,
    rows: parsedRows,
    warnings,
    errors,
    coreCount,
    customUpdateCount,
    customNewCount,
  };
}

export function buildSettingsPatchFromImport(
  parsed: ParsedExcelImportResult,
  currentSettings: Partial<AppSettings>,
  kids: Member[],
  replaceCustomCommands: boolean
): Partial<AppSettings> {
  const nextSchedule: Record<string, TimedScheduleSlot> = {
    ...(currentSettings.timedCommandSchedule ?? {}),
  };
  const nextPerms: Record<string, CommandAccessRule> = {
    ...(currentSettings.commandPermissions ?? {}),
  };
  const existingCustoms = getEffectiveCustomQuickCommands(currentSettings);
  const customMap = new Map<string, CustomQuickCommand>(
    replaceCustomCommands ? [] : existingCustoms.map((c) => [c.id, c])
  );
  const customPresetsSet = new Set<string>(
    Array.isArray(currentSettings.customPenaltyPresets)
      ? currentSettings.customPenaltyPresets
      : []
  );

  const allKidIds = kids.map((k) => k.id);

  for (const row of parsed.rows) {
    if (!getPenaltyPresetMeta(row.penaltyPreset) && row.penaltyPreset.trim()) {
      customPresetsSet.add(row.penaltyPreset.trim().slice(0, 120));
    }

    nextPerms[row.id] = {
      phoneFilter: 'all',
      restrictToKidIds: !row.isAllKids,
      allowedKidIds: row.isAllKids ? allKidIds : row.allowedKidIds,
      authMode: row.authMode,
    };

    if (row.isCore) {
      const prevSlot = nextSchedule[row.id];
      const coreDef = HOME_QUICK_ACTIONS.find((a) => a.id === row.id);
      nextSchedule[row.id] = {
        ...(prevSlot ?? {}),
        startMins: row.startMins,
        endMins: row.endMins,
        earlyGraceMins: row.earlyGraceMins,
        deadlineMins: row.deadlineMins,
        emoji: row.emoji,
        titleTh: row.titleTh,
        titleEn: coreDef?.titleEn ?? row.titleTh,
        descriptionTh: row.descriptionTh,
        descriptionEn: coreDef?.descriptionEn ?? row.descriptionTh,
        rewardStars: row.rewardStars,
        penaltyPreset: row.penaltyPreset,
        penaltyNote: row.penaltyNote,
        commandType: row.commandType,
        daySchedule: row.daySchedule,
        enabled: row.enabled,
        hidden: false,
      };
    } else {
      const prevCustom = customMap.get(row.id);
      customMap.set(row.id, {
        id: row.id,
        emoji: row.emoji,
        titleTh: row.titleTh,
        titleEn: prevCustom?.titleEn || row.titleTh,
        descriptionTh: row.descriptionTh,
        descriptionEn: prevCustom?.descriptionEn || row.descriptionTh,
        kind: row.customKind,
        alwaysOpen: false,
        startMins: row.startMins,
        endMins: row.endMins,
        earlyGraceMins: row.earlyGraceMins,
        deadlineMins: row.deadlineMins,
        starsDelta: row.rewardStars,
        penaltyPreset: row.penaltyPreset,
        penaltyNote: row.penaltyNote,
        daySchedule: row.daySchedule,
        enabled: row.enabled,
        defaultNote: row.descriptionTh || prevCustom?.defaultNote || '',
      });
    }
  }

  const nextCustoms = Array.from(customMap.values())
    .sort(compareLoginCommandsByTime)
    .slice(0, 20);

  // Keep commandPermissions within Firestore <= 40 keys limit & drop deleted custom keys
  const validIds = new Set<string>([
    ...HOME_QUICK_ACTIONS.map((a) => a.id),
    ...nextCustoms.map((c) => c.id),
  ]);
  const cleanedPerms: Record<string, CommandAccessRule> = {};
  for (const [k, v] of Object.entries(nextPerms)) {
    if (validIds.has(k) && Object.keys(cleanedPerms).length < 40) {
      cleanedPerms[k] = v;
    }
  }

  // Keep timedCommandSchedule within Firestore <= 15 keys limit
  const cleanedSchedule: Record<string, TimedScheduleSlot> = {};
  for (const [k, v] of Object.entries(nextSchedule)) {
    if (Object.keys(cleanedSchedule).length < 15) {
      cleanedSchedule[k] = v;
    }
  }

  return {
    timedCommandSchedule: cleanedSchedule,
    customQuickCommands: nextCustoms,
    commandPermissions: cleanedPerms,
    customPenaltyPresets: Array.from(customPresetsSet).slice(0, 30),
  };
}

export function formatImportDayBadge(schedule: CommandDaySchedule, lang: Language): string {
  const badge = formatCommandDayScheduleBadge(schedule, lang);
  return `${badge.icon} ${badge.label}`;
}
