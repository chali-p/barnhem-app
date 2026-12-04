import * as XLSX from 'xlsx';
import {
  Nanny2027PolicyText,
  Nanny2027State,
  NannyClockRecord,
  NannyLeaveEntry,
  NannyLeaveType,
  NannyShiftCode,
  NannySpecialSchedule,
  NannyStaffMember,
} from '../types/nanny2027';
import { Language } from '../types/barnhem';

export const NANNY_SHIFT_DEFS: Record<
  NannyShiftCode,
  {
    code: NannyShiftCode;
    labelTh: string;
    labelEn: string;
    timeRange: string;
    startMins: number;
    endMins: number;
    badgeBg: string;
    badgeText: string;
  }
> = {
  A: {
    code: 'A',
    labelTh: 'กะ A (เช้าตรู่)',
    labelEn: 'Shift A (Early)',
    timeRange: '05:30–13:30',
    startMins: 5 * 60 + 30,
    endMins: 13 * 60 + 30,
    badgeBg: '#FFF0F4',
    badgeText: '#8A2945',
  },
  B: {
    code: 'B',
    labelTh: 'กะ B (เช้า)',
    labelEn: 'Shift B (Morning)',
    timeRange: '07:00–15:00',
    startMins: 7 * 60,
    endMins: 15 * 60,
    badgeBg: '#ECF6FD',
    badgeText: '#1D4D73',
  },
  C: {
    code: 'C',
    labelTh: 'กะ C (สาย)',
    labelEn: 'Shift C (Mid)',
    timeRange: '09:00–17:00',
    startMins: 9 * 60,
    endMins: 17 * 60,
    badgeBg: '#EBF9F3',
    badgeText: '#114A42',
  },
  D: {
    code: 'D',
    labelTh: 'กะ D (บ่าย–ดึก)',
    labelEn: 'Shift D (Evening)',
    timeRange: '15:00–23:00',
    startMins: 15 * 60,
    endMins: 23 * 60,
    badgeBg: '#F3EEFA',
    badgeText: '#4B3573',
  },
};

export const EARLY_CLOCK_IN_WINDOW_MINS = 15;

export function getEarlyClockInOpenMins(shiftCode: NannyShiftCode): number {
  return Math.max(0, NANNY_SHIFT_DEFS[shiftCode].startMins - EARLY_CLOCK_IN_WINDOW_MINS);
}

export function formatMinutesToHHMM(totalMins: number): string {
  const safe = ((Math.floor(totalMins) % 1440) + 1440) % 1440;
  const h = String(Math.floor(safe / 60)).padStart(2, '0');
  const m = String(safe % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export const DAY_NAMES_TH = [
  'อาทิตย์',
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
  'เสาร์',
];

export const DAY_NAMES_SHORT_TH = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
export const DAY_NAMES_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_NAMES_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const DEFAULT_NANNY_POLICY: Nanny2027PolicyText = {
  linesTh: [
    'ระเบียบการลาและโควต้าวันหยุด · โควต้าวันหยุด 30 วันต่อปี (ไม่รวมวันหยุดปกติ) · วันนักขัตฤกษ์ พนักงานเข้างานปกตินับเป็นวันธรรมดา',
    'ลากิจและลาป่วยรวมอยู่ในโควต้า 30 วัน · แจ้งลาฉุกเฉินล่วงหน้าอย่างน้อย 8 ชั่วโมง · ใน 1 เดือน ไม่สามารถลางานยาวเกิน 14 วันติดต่อกัน',
    'แจ้งลาหยุดยาวต่อเนื่องล่วงหน้าอย่างน้อย 15 วัน (ผู้ที่แจ้งลาก่อนจะได้รับสิทธิ์วันลาก่อน)',
    '🔴 สำหรับผู้ใดไม่ใช้วันหยุดในปีทำงาน ไม่สามารถทบไปปีถัดไปได้ ถือว่าผู้นั้นยินยอมสละสิทธิ์วันลาโดยชอบธรรม',
  ],
  linesEn: [
    'Leave Policy & Holiday Quota · 30 annual leave days/year (excluding weekly days off) · Public holidays count as normal workdays.',
    'Personal & sick leave share the 30-day quota · Emergency leave requires at least 8 hours notice · Max 14 consecutive leave days per month.',
    'Extended continuous leave requires at least 15 days advance notice (first-come, first-served priority).',
    '🔴 Unused annual leave cannot be carried forward to the next work year and will be forfeited.',
  ],
};

export const INITIAL_NANNY_STAFF: NannyStaffMember[] = [
  {
    id: 'nanny_ek',
    nameTh: 'พี่เอก',
    nameEn: "P'Ek",
    pin: '1111',
    defaultShift: 'D',
    weeklyShifts: {
      1: 'D', // จันทร์ 15:00-23:00
      2: 'A', // อังคาร 05:30-13:30
      3: 'D', // พุธ 15:00-23:00
      4: 'D', // พฤหัส 15:00-23:00
      5: 'D', // ศุกร์ 15:00-23:00
      6: 'B', // เสาร์ 07:00-15:00
      0: 'D', // (วันหยุด Off อาทิตย์)
    },
    weeklyOffDay: 0, // อาทิตย์
    nightWatchDays: [1, 5], // จันทร์, ศุกร์
    annualQuotaDays: 30,
    adjustPersonalDays: 0,
    adjustSickDays: 0,
    adjustAbsentDays: 0,
    active: true,
  },
  {
    id: 'nanny_kade',
    nameTh: 'พี่เกด',
    nameEn: "P'Kade",
    pin: '2222',
    defaultShift: 'D',
    weeklyShifts: {
      1: 'D', // จันทร์ 15:00-23:00
      2: 'D', // อังคาร 15:00-23:00
      3: 'A', // พุธ 05:30-13:30
      4: 'D', // (วันหยุด Off พฤหัส)
      5: 'D', // ศุกร์ 15:00-23:00
      6: 'D', // เสาร์ 15:00-23:00
      0: 'B', // อาทิตย์ 07:00-15:00
    },
    weeklyOffDay: 4, // พฤหัสบดี
    nightWatchDays: [2, 6], // อังคาร, เสาร์
    annualQuotaDays: 30,
    adjustPersonalDays: 0,
    adjustSickDays: 0,
    adjustAbsentDays: 0,
    active: true,
  },
  {
    id: 'nanny_kik',
    nameTh: 'พี่กิ๊ก',
    nameEn: "P'Kik",
    pin: '3333',
    defaultShift: 'D',
    weeklyShifts: {
      1: 'D', // จันทร์ 15:00-23:00
      2: 'D', // อังคาร 15:00-23:00
      3: 'D', // พุธ 15:00-23:00
      4: 'A', // พฤหัส 05:30-13:30
      5: 'D', // (วันหยุด Off ศุกร์)
      6: 'C', // เสาร์ 09:00-17:00
      0: 'C', // อาทิตย์ 09:00-17:00
    },
    weeklyOffDay: 5, // ศุกร์
    nightWatchDays: [3], // พุธ
    annualQuotaDays: 30,
    adjustPersonalDays: 0,
    adjustSickDays: 0,
    adjustAbsentDays: 0,
    active: true,
  },
  {
    id: 'nanny_kuk',
    nameTh: 'พี่กุ๊ก',
    nameEn: "P'Kuk",
    pin: '4444',
    defaultShift: 'D',
    weeklyShifts: {
      1: 'A', // จันทร์ 05:30-13:30
      2: 'D', // อังคาร 15:00-23:00
      3: 'D', // พุธ 15:00-23:00
      4: 'D', // พฤหัส 15:00-23:00
      5: 'A', // ศุกร์ 05:30-13:30
      6: 'D', // (วันหยุด Off เสาร์)
      0: 'D', // อาทิตย์ 15:00-23:00
    },
    weeklyOffDay: 6, // เสาร์
    nightWatchDays: [4, 0], // พฤหัสบดี, อาทิตย์
    annualQuotaDays: 30,
    adjustPersonalDays: 0,
    adjustSickDays: 0,
    adjustAbsentDays: 0,
    active: true,
  },
];

export function getStaffBaseShiftForDow(
  staff: NannyStaffMember,
  dow: number
): NannyShiftCode {
  return staff.weeklyShifts?.[dow] ?? staff.defaultShift;
}

export function formatDateKeyLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatHHMMLocal(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function parseHHMMToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function createInitialNanny2027State(now: Date = new Date()): Nanny2027State {
  return {
    version: 2,
    staff: INITIAL_NANNY_STAFF.map((s) => ({
      ...s,
      nightWatchDays: [...s.nightWatchDays],
      weeklyShifts: s.weeklyShifts ? { ...s.weeklyShifts } : undefined,
    })),
    clockLogs: [],
    leaveEntries: [],
    specialSchedules: [],
    settings: {
      adminPin: '1234',
      dailySecretCode: '',
      dailySecretDateKey: null,
      testModeEnabled: false,
      testDateKey: formatDateKeyLocal(now),
      testTimeHHMM: formatHHMMLocal(now),
      policy: {
        linesTh: [...DEFAULT_NANNY_POLICY.linesTh],
        linesEn: [...DEFAULT_NANNY_POLICY.linesEn],
      },
    },
    lastUpdatedAt: new Date().toISOString(),
  };
}

export function getEffectiveNannyDateTime(state: Nanny2027State, realNow: Date): {
  effectiveDateKey: string;
  effectiveMinutes: number;
  effectiveHHMM: string;
  effectiveDateObj: Date;
} {
  if (
    state.settings.testModeEnabled &&
    /^\d{4}-\d{2}-\d{2}$/.test(state.settings.testDateKey) &&
    /^\d{2}:\d{2}$/.test(state.settings.testTimeHHMM)
  ) {
    const [y, m, d] = state.settings.testDateKey.split('-').map(Number);
    const [hh, mm] = state.settings.testTimeHHMM.split(':').map(Number);
    const simulated = new Date(y, m - 1, d, hh, mm, 0);
    return {
      effectiveDateKey: state.settings.testDateKey,
      effectiveMinutes: hh * 60 + mm,
      effectiveHHMM: state.settings.testTimeHHMM,
      effectiveDateObj: simulated,
    };
  }
  return {
    effectiveDateKey: formatDateKeyLocal(realNow),
    effectiveMinutes: realNow.getHours() * 60 + realNow.getMinutes(),
    effectiveHHMM: formatHHMMLocal(realNow),
    effectiveDateObj: realNow,
  };
}

export function parseDateKeyToDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function diffCalendarDays(fromDateKey: string, toDateKey: string): number {
  const from = parseDateKeyToDate(fromDateKey);
  const to = parseDateKeyToDate(toDateKey);
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / (24 * 60 * 60 * 1000));
}

export function expandDateRangeKeys(startDateKey: string, endDateKey: string): string[] {
  const start = startDateKey <= endDateKey ? startDateKey : endDateKey;
  const end = startDateKey <= endDateKey ? endDateKey : startDateKey;
  const result: string[] = [];
  const cur = parseDateKeyToDate(start);
  const endDate = parseDateKeyToDate(end);
  let guard = 0;
  while (cur.getTime() <= endDate.getTime() && guard < 120) {
    result.push(formatDateKeyLocal(cur));
    cur.setDate(cur.getDate() + 1);
    guard += 1;
  }
  return result;
}

export function getStaffActiveLeaveOnDate(
  staffId: string,
  dateKey: string,
  leaveEntries: NannyLeaveEntry[]
): NannyLeaveEntry | null {
  return (
    leaveEntries.find(
      (l) =>
        l.staffId === staffId &&
        l.status !== 'rejected' &&
        l.dates.includes(dateKey)
    ) ?? null
  );
}

export function getEffectiveDayScheduleForStaff(
  state: Nanny2027State,
  dateKey: string
): Array<{
  staff: NannyStaffMember;
  status: 'working' | 'off' | 'leave_approved' | 'leave_pending' | 'leave_admin';
  baseShift: NannyShiftCode;
  effectiveShift: NannyShiftCode;
  promotedToEarlyShift: boolean;
  isNightWatch: boolean;
  leaveEntry: NannyLeaveEntry | null;
}> {
  const dateObj = parseDateKeyToDate(dateKey);
  const dow = dateObj.getDay();
  const activeStaff = state.staff.filter((s) => s.active !== false);
  const isSemesterBreak = state.specialSchedules.some(
    (sp) =>
      sp.category === 'semester_close' &&
      sp.startDate <= dateKey &&
      dateKey <= sp.endDate
  );

  const initial = activeStaff.map((staff) => {
    const leaveEntry = getStaffActiveLeaveOnDate(staff.id, dateKey, state.leaveEntries);
    const isWeeklyOff = staff.weeklyOffDay === dow;
    let status: 'working' | 'off' | 'leave_approved' | 'leave_pending' | 'leave_admin' = 'working';
    if (leaveEntry) {
      if (leaveEntry.status === 'admin_direct') status = 'leave_admin';
      else if (leaveEntry.status === 'pending') status = 'leave_pending';
      else status = 'leave_approved';
    } else if (isWeeklyOff) {
      status = 'off';
    }
    const baseShift = getStaffBaseShiftForDow(staff, dow);
    // Rule #1 from schedule: during semester break / school holidays, Shift A moves to Shift B (07:00-15:00)
    const effectiveShift: NannyShiftCode =
      isSemesterBreak && baseShift === 'A' ? 'B' : baseShift;
    const isNightWatch = staff.nightWatchDays.includes(dow) && status === 'working';
    return {
      staff,
      status,
      baseShift,
      effectiveShift,
      promotedToEarlyShift: false,
      isNightWatch,
      leaveEntry,
    };
  });

  // Auto morning shift-up: only on days that actually schedule Shift A (and not semester break),
  // if the scheduled Shift A nanny is on leave/off, promote the earliest working staff (B -> C -> D) to Shift A.
  const dayHasScheduledShiftA = initial.some(
    (item) => item.status !== 'off' && item.baseShift === 'A'
  );
  const hasWorkingShiftA = initial.some(
    (item) => item.status === 'working' && item.effectiveShift === 'A'
  );
  if (!isSemesterBreak && dayHasScheduledShiftA && !hasWorkingShiftA) {
    const order: NannyShiftCode[] = ['B', 'C', 'D'];
    for (const candidateShift of order) {
      const target = initial.find(
        (item) => item.status === 'working' && item.effectiveShift === candidateShift
      );
      if (target) {
        target.effectiveShift = 'A';
        target.promotedToEarlyShift = true;
        break;
      }
    }
  }

  return initial;
}

export function getNanny2027OnDutyNow(
  state: Nanny2027State,
  realNow: Date
): {
  effectiveDateKey: string;
  effectiveHHMM: string;
  onDutyNamesTh: string[];
  onDutyNamesEn: string[];
  pendingLeaveCount: number;
  todayLeaveCount: number;
} {
  const effectiveDT = getEffectiveNannyDateTime(state, realNow);
  const mins = effectiveDT.effectiveMinutes;
  const todaySchedule = getEffectiveDayScheduleForStaff(state, effectiveDT.effectiveDateKey);

  const onDutyTh: string[] = [];
  const onDutyEn: string[] = [];
  const seen = new Set<string>();

  const pushStaff = (staff: NannyStaffMember) => {
    if (seen.has(staff.id)) return;
    seen.add(staff.id);
    onDutyTh.push(staff.nameTh);
    onDutyEn.push(staff.nameEn);
  };

  for (const item of todaySchedule) {
    if (item.status !== 'working') continue;
    const def = NANNY_SHIFT_DEFS[item.effectiveShift];
    if (mins >= def.startMins && mins < def.endMins) {
      pushStaff(item.staff);
    }
  }

  // Night Watch duty window (01:00-03:00) from scheduled Night Watch roster
  if (mins >= 1 * 60 && mins <= 3 * 60) {
    const prevDate = new Date(effectiveDT.effectiveDateObj);
    prevDate.setDate(prevDate.getDate() - 1);
    const prevKey = formatDateKeyLocal(prevDate);
    const prevSchedule = getEffectiveDayScheduleForStaff(state, prevKey);
    for (const item of prevSchedule) {
      if (item.status === 'working' && item.isNightWatch) {
        pushStaff(item.staff);
      }
    }
  }

  const pendingLeaveCount = state.leaveEntries.filter((l) => l.status === 'pending').length;
  const todayLeaveCount = todaySchedule.filter((x) => x.leaveEntry !== null).length;

  return {
    effectiveDateKey: effectiveDT.effectiveDateKey,
    effectiveHHMM: effectiveDT.effectiveHHMM,
    onDutyNamesTh: onDutyTh,
    onDutyNamesEn: onDutyEn,
    pendingLeaveCount,
    todayLeaveCount,
  };
}

export type TodayAttendanceStatusCode =
  | 'clocked_on_time'
  | 'clocked_late'
  | 'clocked_out'
  | 'pending_open'
  | 'not_open_yet'
  | 'not_clocked_late'
  | 'absent'
  | 'leave_approved'
  | 'leave_pending'
  | 'leave_admin'
  | 'off';

export function formatAttendanceDuration(totalMinutes: number, lang: Language): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (lang === 'en') {
    if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
    if (hours > 0) return `${hours}h`;
    return `${mins}m`;
  }
  if (hours > 0 && mins > 0) return `${hours} ชั่วโมง ${mins} นาที`;
  if (hours > 0) return `${hours} ชั่วโมง`;
  return `${mins} นาที`;
}

export interface TodayAttendanceItem {
  staff: NannyStaffMember;
  scheduleStatus: 'working' | 'off' | 'leave_approved' | 'leave_pending' | 'leave_admin';
  effectiveShift: NannyShiftCode;
  promotedToEarlyShift: boolean;
  isNightWatch: boolean;
  leaveEntry: NannyLeaveEntry | null;
  clockLog: NannyClockRecord | null;
  statusCode: TodayAttendanceStatusCode;
  lateMinutes: number;
  earlyMinutes: number;
  earlyOpenHHMM: string;
  shiftTimeRange: string;
}

export interface TodayTransactionItem {
  id: string;
  kind: 'clock_in' | 'clock_out' | 'leave';
  timeLabel: string;
  sortMinutes: number;
  staff: NannyStaffMember;
  shift: NannyShiftCode;
  lateMinutes: number;
  leaveStatus?: NannyLeaveEntry['status'];
  leaveType?: NannyLeaveType;
  note?: string;
}

export function getTodayAttendanceSnapshot(
  state: Nanny2027State,
  effectiveDateKey: string,
  effectiveMinutes: number
): {
  items: TodayAttendanceItem[];
  counts: {
    clockedIn: number;
    late: number;
    onLeave: number;
    absent: number;
  };
  transactions: TodayTransactionItem[];
} {
  const schedule = getEffectiveDayScheduleForStaff(state, effectiveDateKey);
  const todayLogs = state.clockLogs.filter((c) => c.dateKey === effectiveDateKey);
  const staffMap = new Map(state.staff.map((s) => [s.id, s]));

  let clockedIn = 0;
  let late = 0;
  let onLeave = 0;
  let absent = 0;

  const items: TodayAttendanceItem[] = schedule.map((row) => {
    const def = NANNY_SHIFT_DEFS[row.effectiveShift];
    const earlyOpenMins = getEarlyClockInOpenMins(row.effectiveShift);
    const earlyOpenHHMM = formatMinutesToHHMM(earlyOpenMins);
    const clockLog = todayLogs.find((c) => c.staffId === row.staff.id) ?? null;

    let statusCode: TodayAttendanceStatusCode = 'not_open_yet';
    let lateMinutes = 0;
    let earlyMinutes = 0;

    if (row.leaveEntry) {
      onLeave += 1;
      statusCode =
        row.leaveEntry.status === 'admin_direct'
          ? 'leave_admin'
          : row.leaveEntry.status === 'pending'
          ? 'leave_pending'
          : 'leave_approved';
      if (clockLog) {
        clockedIn += 1;
      }
    } else if (row.status === 'off') {
      if (clockLog) {
        clockedIn += 1;
        statusCode = clockLog.clockOutTime ? 'clocked_out' : 'clocked_on_time';
      } else {
        statusCode = 'off';
      }
    } else {
      if (clockLog) {
        clockedIn += 1;
        lateMinutes = Math.max(0, clockLog.clockInMinutes - def.startMins);
        earlyMinutes = Math.max(0, def.startMins - clockLog.clockInMinutes);
        if (lateMinutes > 0) {
          late += 1;
        }
        statusCode = clockLog.clockOutTime
          ? 'clocked_out'
          : lateMinutes > 0
          ? 'clocked_late'
          : 'clocked_on_time';
      } else if (effectiveMinutes < earlyOpenMins) {
        statusCode = 'not_open_yet';
      } else if (effectiveMinutes <= def.startMins) {
        statusCode = 'pending_open';
      } else if (effectiveMinutes < def.endMins) {
        lateMinutes = effectiveMinutes - def.startMins;
        late += 1;
        statusCode = 'not_clocked_late';
      } else {
        absent += 1;
        statusCode = 'absent';
      }
    }

    return {
      staff: row.staff,
      scheduleStatus: row.status,
      effectiveShift: row.effectiveShift,
      promotedToEarlyShift: row.promotedToEarlyShift,
      isNightWatch: row.isNightWatch,
      leaveEntry: row.leaveEntry,
      clockLog,
      statusCode,
      lateMinutes,
      earlyMinutes,
      earlyOpenHHMM,
      shiftTimeRange: def.timeRange,
    };
  });

  const transactions: TodayTransactionItem[] = [];

  for (const log of todayLogs) {
    const staff = staffMap.get(log.staffId);
    if (!staff) continue;
    const def = NANNY_SHIFT_DEFS[log.shift];
    const lateMins = Math.max(0, log.clockInMinutes - def.startMins);
    transactions.push({
      id: `${log.id}_in`,
      kind: 'clock_in',
      timeLabel: log.clockInTime,
      sortMinutes: log.clockInMinutes,
      staff,
      shift: log.shift,
      lateMinutes: lateMins,
      note: log.note,
    });
    if (log.clockOutTime) {
      transactions.push({
        id: `${log.id}_out`,
        kind: 'clock_out',
        timeLabel: log.clockOutTime,
        sortMinutes: log.clockOutMinutes ?? parseHHMMToMinutes(log.clockOutTime),
        staff,
        shift: log.shift,
        lateMinutes: 0,
        note: log.note,
      });
    }
  }

  for (const item of items) {
    if (!item.leaveEntry) continue;
    transactions.push({
      id: `lv_${item.leaveEntry.id}`,
      kind: 'leave',
      timeLabel: '—',
      sortMinutes: -1,
      staff: item.staff,
      shift: item.effectiveShift,
      lateMinutes: 0,
      leaveStatus: item.leaveEntry.status,
      leaveType: item.leaveEntry.leaveType,
      note: item.leaveEntry.reason,
    });
  }

  transactions.sort((a, b) => b.sortMinutes - a.sortMinutes);

  return {
    items,
    counts: {
      clockedIn,
      late,
      onLeave,
      absent,
    },
    transactions,
  };
}

export function getLeaveTypeLabel(type: NannyLeaveType, lang: Language): string {
  switch (type) {
    case 'annual':
      return lang === 'th' ? 'ใช้วันหยุด 30 วัน' : 'Annual Leave (30d)';
    case 'personal':
      return lang === 'th' ? 'ลากิจ' : 'Personal Leave';
    case 'sick_cert':
      return lang === 'th' ? 'ลาป่วย (มีใบรับรองแพทย์)' : 'Sick Leave (Med Cert)';
    case 'sick_nocert':
      return lang === 'th' ? 'ลาป่วย (ไม่มีใบรับรองแพทย์)' : 'Sick Leave (No Cert)';
  }
}

export function countWorkingDaysExcludingOff(
  dates: string[],
  weeklyOffDay: number
): number {
  const unique = Array.from(new Set(dates));
  return unique.filter((dk) => parseDateKeyToDate(dk).getDay() !== weeklyOffDay).length;
}

export function getMaxConsecutiveDaysInSameMonth(dates: string[]): number {
  if (dates.length === 0) return 0;
  const sorted = Array.from(new Set(dates)).sort();
  let best = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (prev.slice(0, 7) === curr.slice(0, 7) && diffCalendarDays(prev, curr) === 1) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }
  return best;
}

export function getStaffQuotaSummary(
  staff: NannyStaffMember,
  leaveEntries: NannyLeaveEntry[],
  yearFilter?: number
) {
  const relevant = leaveEntries.filter((l) => {
    if (l.staffId !== staff.id) return false;
    if (l.status !== 'approved' && l.status !== 'admin_direct') return false;
    if (!yearFilter) return true;
    return l.dates.some((d) => d.startsWith(`${yearFilter}-`));
  });

  let annualUsed = 0;
  let personalFromLeaves = 0;
  let sickFromLeaves = 0;

  for (const l of relevant) {
    const days =
      yearFilter !== undefined
        ? countWorkingDaysExcludingOff(
            l.dates.filter((d) => d.startsWith(`${yearFilter}-`)),
            staff.weeklyOffDay
          )
        : l.workingDaysDeducted;
    if (l.leaveType === 'annual') annualUsed += days;
    else if (l.leaveType === 'personal') personalFromLeaves += days;
    else sickFromLeaves += days;
  }

  const personalTotal = personalFromLeaves + (staff.adjustPersonalDays || 0);
  const sickTotal = sickFromLeaves + (staff.adjustSickDays || 0);
  const absentTotal = staff.adjustAbsentDays || 0;
  const totalUsed = annualUsed + personalTotal + sickTotal + absentTotal;
  const remaining = Math.max(0, (staff.annualQuotaDays || 30) - totalUsed);

  return {
    quota: staff.annualQuotaDays || 30,
    annualUsed,
    personalFromLeaves,
    sickFromLeaves,
    personalTotal,
    sickTotal,
    absentTotal,
    totalUsed,
    remaining,
  };
}

export function getSpecialSchedulesForDate(
  schedules: NannySpecialSchedule[],
  dateKey: string
): NannySpecialSchedule[] {
  return schedules.filter((s) => s.startDate <= dateKey && dateKey <= s.endDate);
}

export function getActiveDailySecretCode(
  settings: Nanny2027State['settings'],
  effectiveDateKey: string
): string | null {
  const code = (settings.dailySecretCode ?? '').trim();
  if (!/^\d{4}$/.test(code)) return null;
  if (settings.dailySecretDateKey !== effectiveDateKey) return null;
  return code;
}

export function exportClockLogsToXlsx(
  logs: NannyClockRecord[],
  staffList: NannyStaffMember[],
  lang: Language,
  filenameLabel: string
): void {
  const staffMap = new Map(staffList.map((s) => [s.id, s]));
  const rows = logs.map((log) => {
    const staff = staffMap.get(log.staffId);
    const staffName = staff
      ? lang === 'th'
        ? staff.nameTh
        : staff.nameEn
      : log.staffId;
    return {
      [lang === 'th' ? 'วันที่' : 'Date']: log.dateKey,
      [lang === 'th' ? 'ชื่อพนักงาน' : 'Staff']: staffName,
      [lang === 'th' ? 'กะงาน' : 'Shift']: `${log.shift} (${NANNY_SHIFT_DEFS[log.shift].timeRange})`,
      [lang === 'th' ? 'เวลาเข้างาน' : 'Clock In']: log.clockInTime,
      [lang === 'th' ? 'เวลาออกงาน' : 'Clock Out']: log.clockOutTime || '-',
      [lang === 'th' ? 'หมายเหตุ' : 'Note']: log.note || '',
    };
  });
  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0
      ? rows
      : [{ [lang === 'th' ? 'ข้อความ' : 'Info']: lang === 'th' ? 'ไม่มีบันทึกเข้า-ออกงาน' : 'No clock records' }]
  );
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Clock_History');
  XLSX.writeFile(wb, `barnhem_nanny_clock_${filenameLabel}.xlsx`);
}

export function exportMonthReportToXlsx(
  state: Nanny2027State,
  year: number,
  monthZeroIdx: number,
  lang: Language
): void {
  const monthKey = `${year}-${String(monthZeroIdx + 1).padStart(2, '0')}`;
  const daysInMonth = new Date(year, monthZeroIdx + 1, 0).getDate();
  const staffMap = new Map(state.staff.map((s) => [s.id, s]));

  // Sheet 1: Monthly Calendar Overview
  const calRows: Array<Record<string, string | number>> = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dk = `${monthKey}-${String(d).padStart(2, '0')}`;
    const daySchedule = getEffectiveDayScheduleForStaff(state, dk);
    const offNames = daySchedule
      .filter((x) => x.status === 'off')
      .map((x) => (lang === 'th' ? x.staff.nameTh : x.staff.nameEn))
      .join(', ');
    const nwNames = daySchedule
      .filter((x) => x.isNightWatch)
      .map((x) => (lang === 'th' ? x.staff.nameTh : x.staff.nameEn))
      .join(', ');
    const leavesText = daySchedule
      .filter((x) => x.leaveEntry)
      .map((x) => {
        const nm = lang === 'th' ? x.staff.nameTh : x.staff.nameEn;
        return `${nm} (${lang === 'th' ? `แจ้งล่วงหน้า ${x.leaveEntry?.advanceNoticeDays ?? 0} วัน` : `${x.leaveEntry?.advanceNoticeDays ?? 0}d notice`})`;
      })
      .join(', ');
    const clockCount = state.clockLogs.filter((c) => c.dateKey === dk).length;
    const special = getSpecialSchedulesForDate(state.specialSchedules, dk)
      .map((s) => (lang === 'th' ? s.titleTh : s.titleEn))
      .join(', ');

    calRows.push({
      [lang === 'th' ? 'วันที่' : 'Date']: dk,
      [lang === 'th' ? 'วันหยุด (Off)' : 'Weekly Off']: offNames || '-',
      [lang === 'th' ? 'ไนท์วอช' : 'Night Watch']: nwNames || '-',
      [lang === 'th' ? 'วันลา' : 'Leaves']: leavesText || '-',
      [lang === 'th' ? 'จำนวนคนลงเวลา' : 'Clock Count']: clockCount,
      [lang === 'th' ? 'กำหนดการพิเศษ' : 'Special Schedule']: special || '-',
    });
  }

  // Sheet 2: Clock Logs
  const monthLogs = state.clockLogs
    .filter((c) => c.dateKey.startsWith(monthKey))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const clockRows = monthLogs.map((log) => {
    const st = staffMap.get(log.staffId);
    return {
      [lang === 'th' ? 'วันที่' : 'Date']: log.dateKey,
      [lang === 'th' ? 'พนักงาน' : 'Staff']: st ? (lang === 'th' ? st.nameTh : st.nameEn) : log.staffId,
      [lang === 'th' ? 'กะ' : 'Shift']: log.shift,
      [lang === 'th' ? 'เข้างาน' : 'In']: log.clockInTime,
      [lang === 'th' ? 'ออกงาน' : 'Out']: log.clockOutTime || '-',
      [lang === 'th' ? 'หมายเหตุ' : 'Note']: log.note || '',
    };
  });

  // Sheet 3: Quota Summary
  const quotaRows = state.staff.map((s) => {
    const q = getStaffQuotaSummary(s, state.leaveEntries, year);
    return {
      [lang === 'th' ? 'พนักงาน' : 'Staff']: lang === 'th' ? s.nameTh : s.nameEn,
      [lang === 'th' ? 'โควตาปี' : 'Annual Quota']: q.quota,
      [lang === 'th' ? 'ใช้วันหยุด' : 'Annual Used']: q.annualUsed,
      [lang === 'th' ? 'ลากิจ' : 'Personal']: q.personalTotal,
      [lang === 'th' ? 'ลาป่วย' : 'Sick']: q.sickTotal,
      [lang === 'th' ? 'ขาดงาน' : 'Absent']: q.absentTotal,
      [lang === 'th' ? 'รวมใช้ไป' : 'Total Used']: q.totalUsed,
      [lang === 'th' ? 'คงเหลือ' : 'Remaining']: q.remaining,
    };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(calRows), 'Calendar');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      clockRows.length > 0 ? clockRows : [{ Info: lang === 'th' ? 'ไม่มีรายการ' : 'No records' }]
    ),
    'Clock_Logs'
  );
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(quotaRows), 'Leave_Quota');
  XLSX.writeFile(wb, `Barnhem_Nanny_2027_${monthKey}.xlsx`);
}

export function exportLeaveHistoryFile(
  leaveEntries: NannyLeaveEntry[],
  staffList: NannyStaffMember[],
  lang: Language,
  format: 'xlsx' | 'csv'
): void {
  const staffMap = new Map(staffList.map((s) => [s.id, s]));
  const rows = leaveEntries.map((l) => {
    const st = staffMap.get(l.staffId);
    const statusLabel =
      l.status === 'approved'
        ? lang === 'th'
          ? 'อนุมัติแล้ว'
          : 'Approved'
        : l.status === 'pending'
        ? lang === 'th'
          ? 'รออนุมัติ'
          : 'Pending'
        : l.status === 'admin_direct'
        ? lang === 'th'
          ? 'แอดมินบันทึก'
          : 'Admin Direct'
        : lang === 'th'
        ? 'ไม่อนุมัติ'
        : 'Rejected';
    return {
      [lang === 'th' ? 'พนักงาน' : 'Staff']: st ? (lang === 'th' ? st.nameTh : st.nameEn) : l.staffId,
      [lang === 'th' ? 'ประเภทการลา' : 'Type']: getLeaveTypeLabel(l.leaveType, lang),
      [lang === 'th' ? 'วันที่ลา' : 'Dates']: l.dates.join(', '),
      [lang === 'th' ? 'หักโควตา (วัน)' : 'Deducted Days']: l.workingDaysDeducted,
      [lang === 'th' ? 'แจ้งล่วงหน้า (วัน)' : 'Notice (Days)']: l.advanceNoticeDays,
      [lang === 'th' ? 'สถานะ' : 'Status']: statusLabel,
      [lang === 'th' ? 'เหตุผล' : 'Reason']: l.reason || '',
    };
  });
  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0 ? rows : [{ Info: lang === 'th' ? 'ไม่มีประวัติการลา' : 'No leave records' }]
  );
  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `barnhem_nanny_leave_history.csv`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Leave_History');
  XLSX.writeFile(wb, `barnhem_nanny_leave_history.xlsx`);
}
