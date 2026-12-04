export type NannyShiftCode = 'A' | 'B' | 'C' | 'D';

export type NannyLeaveType =
  | 'annual'
  | 'personal'
  | 'sick_cert'
  | 'sick_nocert';

export type NannyLeaveStatus = 'approved' | 'pending' | 'rejected' | 'admin_direct';

export interface NannyStaffMember {
  id: string;
  nameTh: string;
  nameEn: string;
  pin: string; // 4-digit PIN
  defaultShift: NannyShiftCode;
  weeklyShifts?: Record<number, NannyShiftCode>; // 0 = Sun .. 6 = Sat
  weeklyOffDay: number; // 0 = Sun .. 6 = Sat
  nightWatchDays: number[]; // 0 = Sun .. 6 = Sat
  annualQuotaDays: number; // default 30
  adjustPersonalDays: number;
  adjustSickDays: number;
  adjustAbsentDays: number;
  active: boolean;
}

export interface NannyClockRecord {
  id: string;
  dateKey: string; // YYYY-MM-DD
  staffId: string;
  shift: NannyShiftCode;
  clockInTime: string; // HH:mm
  clockOutTime?: string; // HH:mm
  clockInMinutes: number;
  clockOutMinutes?: number;
  note?: string;
  usedEarlyInCode?: boolean;
  usedEarlyOutCode?: boolean;
  updatedByAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NannyLeaveEntry {
  id: string;
  staffId: string;
  leaveType: NannyLeaveType;
  dates: string[]; // sorted YYYY-MM-DD list
  workingDaysDeducted: number; // excludes weeklyOffDay
  advanceNoticeDays: number; // >= 0
  reason: string;
  status: NannyLeaveStatus;
  source: 'advance_request' | 'admin_direct';
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface NannySpecialSchedule {
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  titleTh: string;
  titleEn: string;
  category: 'semester_open' | 'semester_close' | 'trip' | 'other';
  createdAt: string;
}

export interface Nanny2027PolicyText {
  linesTh: string[];
  linesEn: string[];
}

export interface Nanny2027Settings {
  adminPin: string; // default '1234'
  dailySecretCode: string; // 4-digit daily code for early clock-in / early clock-out
  dailySecretDateKey: string | null; // YYYY-MM-DD when active
  testModeEnabled: boolean;
  testDateKey: string; // YYYY-MM-DD
  testTimeHHMM: string; // HH:mm
  policy: Nanny2027PolicyText;
}

export interface Nanny2027State {
  version: number;
  staff: NannyStaffMember[];
  clockLogs: NannyClockRecord[];
  leaveEntries: NannyLeaveEntry[];
  specialSchedules: NannySpecialSchedule[];
  settings: Nanny2027Settings;
  lastUpdatedAt: string;
}
