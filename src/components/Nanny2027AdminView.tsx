import React, { useMemo, useRef, useState } from 'react';
import {
  Nanny2027State,
  NannyClockRecord,
  NannyLeaveEntry,
  NannyLeaveType,
  NannyShiftCode,
  NannySpecialSchedule,
  NannyStaffMember,
} from '../types/nanny2027';
import { Language, ModalAlertPayload } from '../types/barnhem';
import { CloudUser, isSupabaseConfigured, signInWithGoogleCloud } from '../supabase';
import {
  countWorkingDaysExcludingOff,
  DAY_NAMES_SHORT_EN,
  DAY_NAMES_SHORT_TH,
  DEFAULT_NANNY_POLICY,
  diffCalendarDays,
  expandDateRangeKeys,
  exportLeaveHistoryFile,
  getLeaveTypeLabel,
  getStaffQuotaSummary,
  NANNY_SHIFT_DEFS,
  parseHHMMToMinutes,
} from '../utils/nanny2027Logic';
import {
  downloadNanny2027JsonBackup,
  normalizeNanny2027State,
} from '../utils/nanny2027Storage';

interface Nanny2027AdminViewProps {
  state: Nanny2027State;
  effectiveDateKey: string;
  effectiveYear: number;
  lang: Language;
  cloudUser: CloudUser | null;
  cloudSyncing: boolean;
  onUpdateState: (updater: (prev: Nanny2027State) => Nanny2027State) => void;
  onPushCloud: () => Promise<void>;
  onPullCloud: () => Promise<void>;
  onShowAlert: (payload: ModalAlertPayload) => void;
  onExitAdmin: () => void;
}

export const Nanny2027AdminView: React.FC<Nanny2027AdminViewProps> = ({
  state,
  effectiveDateKey,
  effectiveYear,
  lang,
  cloudUser,
  cloudSyncing,
  onUpdateState,
  onPushCloud,
  onPullCloud,
  onShowAlert,
  onExitAdmin,
}) => {
  const [activeTab, setActiveTab] = useState<'manage' | 'settings'>('manage');
  const [manageSection, setManageSection] = useState<
    'approvals' | 'staff' | 'quota' | 'backdate'
  >('approvals');

  // --- Staff Form State ---
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffNameTh, setStaffNameTh] = useState('');
  const [staffNameEn, setStaffNameEn] = useState('');
  const [staffPin, setStaffPin] = useState('');
  const [staffShift, setStaffShift] = useState<NannyShiftCode>('D');
  const [staffWeeklyShifts, setStaffWeeklyShifts] = useState<Record<number, NannyShiftCode>>({
    1: 'D',
    2: 'D',
    3: 'D',
    4: 'D',
    5: 'D',
    6: 'D',
    0: 'D',
  });
  const [staffOffDay, setStaffOffDay] = useState<number>(0);
  const [staffNightWatch, setStaffNightWatch] = useState<number[]>([]);
  const [staffQuota, setStaffQuota] = useState<number>(30);
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null);

  // --- Daily Secret Code State ---
  const [dailyCodeInput, setDailyCodeInput] = useState<string>(
    state.settings.dailySecretDateKey === effectiveDateKey
      ? state.settings.dailySecretCode
      : ''
  );

  // --- Direct Admin Leave State ---
  const [directStaffId, setDirectStaffId] = useState<string>(state.staff[0]?.id ?? '');
  const [directLeaveType, setDirectLeaveType] = useState<NannyLeaveType>('annual');
  const [directStartDate, setDirectStartDate] = useState<string>(effectiveDateKey);
  const [directEndDate, setDirectEndDate] = useState<string>(effectiveDateKey);
  const [directReason, setDirectReason] = useState<string>('');

  // --- Backdate Clock Editor State ---
  const [editingClockId, setEditingClockId] = useState<string | null>(null);
  const [clockDateKey, setClockDateKey] = useState<string>(effectiveDateKey);
  const [clockStaffId, setClockStaffId] = useState<string>(state.staff[0]?.id ?? '');
  const [clockShift, setClockShift] = useState<NannyShiftCode>('A');
  const [clockInTime, setClockInTime] = useState<string>('05:30');
  const [clockOutTime, setClockOutTime] = useState<string>('13:30');
  const [clockNote, setClockNote] = useState<string>('');

  // --- Special Schedule State ---
  const [specStart, setSpecStart] = useState<string>(effectiveDateKey);
  const [specEnd, setSpecEnd] = useState<string>(effectiveDateKey);
  const [specTitleTh, setSpecTitleTh] = useState<string>('');
  const [specTitleEn, setSpecTitleEn] = useState<string>('');
  const [specCat, setSpecCat] = useState<NannySpecialSchedule['category']>('semester_open');

  // --- Leave History Filter ---
  const [leaveFilterStaff, setLeaveFilterStaff] = useState<string>('all');

  // --- Settings Tab State ---
  const [newAdminPin, setNewAdminPin] = useState<string>(state.settings.adminPin);
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const s of state.staff) map[s.id] = s.pin;
    return map;
  });
  const [policyThDraft, setPolicyThDraft] = useState<string[]>(() => [
    ...state.settings.policy.linesTh,
  ]);
  const [policyEnDraft, setPolicyEnDraft] = useState<string[]>(() => [
    ...state.settings.policy.linesEn,
  ]);
  const [confirmClearStep, setConfirmClearStep] = useState<boolean>(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const staffMap = useMemo(
    () => new Map(state.staff.map((s) => [s.id, s])),
    [state.staff]
  );

  const pendingLeaves = useMemo(
    () =>
      state.leaveEntries
        .filter((l) => l.status === 'pending')
        .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)),
    [state.leaveEntries]
  );

  const filteredLeaveHistory = useMemo(() => {
    return state.leaveEntries
      .filter((l) => (leaveFilterStaff === 'all' ? true : l.staffId === leaveFilterStaff))
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  }, [state.leaveEntries, leaveFilterStaff]);

  const sortedClockLogs = useMemo(() => {
    return [...state.clockLogs]
      .sort((a, b) => {
        if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
        return b.clockInTime.localeCompare(a.clockInTime);
      })
      .slice(0, 60);
  }, [state.clockLogs]);

  const resetStaffForm = () => {
    setEditingStaffId(null);
    setStaffNameTh('');
    setStaffNameEn('');
    setStaffPin('');
    setStaffShift('D');
    setStaffWeeklyShifts({ 1: 'D', 2: 'D', 3: 'D', 4: 'D', 5: 'D', 6: 'D', 0: 'D' });
    setStaffOffDay(0);
    setStaffNightWatch([]);
    setStaffQuota(30);
  };

  const handleEditStaff = (s: NannyStaffMember) => {
    setEditingStaffId(s.id);
    setStaffNameTh(s.nameTh);
    setStaffNameEn(s.nameEn);
    setStaffPin(s.pin);
    setStaffShift(s.defaultShift);
    setStaffWeeklyShifts({
      1: s.weeklyShifts?.[1] ?? s.defaultShift,
      2: s.weeklyShifts?.[2] ?? s.defaultShift,
      3: s.weeklyShifts?.[3] ?? s.defaultShift,
      4: s.weeklyShifts?.[4] ?? s.defaultShift,
      5: s.weeklyShifts?.[5] ?? s.defaultShift,
      6: s.weeklyShifts?.[6] ?? s.defaultShift,
      0: s.weeklyShifts?.[0] ?? s.defaultShift,
    });
    setStaffOffDay(s.weeklyOffDay);
    setStaffNightWatch([...s.nightWatchDays]);
    setStaffQuota(s.annualQuotaDays);
  };

  const handleSaveStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTh = staffNameTh.trim();
    const cleanEn = staffNameEn.trim() || cleanTh;
    const cleanPin = staffPin.trim();
    if (!cleanTh) {
      onShowAlert({
        icon: '👤',
        title: lang === 'th' ? 'กรุณาใส่ชื่อพนักงาน' : 'Staff Name Required',
        message: lang === 'th' ? 'กรุณากรอกชื่อภาษาไทยของพนักงานค่ะ' : 'Please enter a staff name.',
        tone: 'yellow',
      });
      return;
    }
    if (!/^\d{4}$/.test(cleanPin)) {
      onShowAlert({
        icon: '🔐',
        title: lang === 'th' ? 'PIN ต้องเป็นตัวเลข 4 หลัก' : '4-Digit PIN Required',
        message: lang === 'th' ? 'กรุณากำหนดรหัส PIN ตัวเลข 4 หลักค่ะ' : 'PIN must be exactly 4 digits.',
        tone: 'pink',
      });
      return;
    }
    const pinDup = state.staff.find(
      (s) => s.id !== editingStaffId && s.pin === cleanPin
    );
    if (pinDup || cleanPin === state.settings.adminPin) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'รหัส PIN ซ้ำในระบบ' : 'Duplicate PIN',
        message:
          lang === 'th'
            ? 'รหัส PIN นี้ซ้ำกับพนักงานอื่นหรือรหัสแอดมิน กรุณาเลือกเลขอื่นค่ะ'
            : 'This PIN conflicts with another staff member or Admin PIN.',
        tone: 'pink',
      });
      return;
    }

    onUpdateState((prev) => {
      if (editingStaffId) {
        return {
          ...prev,
          staff: prev.staff.map((s) =>
            s.id === editingStaffId
              ? {
                  ...s,
                  nameTh: cleanTh,
                  nameEn: cleanEn,
                  pin: cleanPin,
                  defaultShift: staffShift,
                  weeklyShifts: { ...staffWeeklyShifts },
                  weeklyOffDay: staffOffDay,
                  nightWatchDays: [...staffNightWatch].sort(),
                  annualQuotaDays: Math.max(1, Math.min(365, Number(staffQuota) || 30)),
                }
              : s
          ),
        };
      }
      const newStaff: NannyStaffMember = {
        id: `nanny_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        nameTh: cleanTh,
        nameEn: cleanEn,
        pin: cleanPin,
        defaultShift: staffShift,
        weeklyShifts: { ...staffWeeklyShifts },
        weeklyOffDay: staffOffDay,
        nightWatchDays: [...staffNightWatch].sort(),
        annualQuotaDays: Math.max(1, Math.min(365, Number(staffQuota) || 30)),
        adjustPersonalDays: 0,
        adjustSickDays: 0,
        adjustAbsentDays: 0,
        active: true,
      };
      return {
        ...prev,
        staff: [...prev.staff, newStaff],
      };
    });
    setPinDrafts((prev) => ({ ...prev, [editingStaffId ?? 'new']: cleanPin }));
    resetStaffForm();
  };

  const handleSaveDailyCode = () => {
    const clean = dailyCodeInput.trim();
    if (!/^\d{4}$/.test(clean)) {
      onShowAlert({
        icon: '🔐',
        title: lang === 'th' ? 'รหัสต้องเป็นเลข 4 หลัก' : '4-Digit Code Required',
        message:
          lang === 'th'
            ? 'กรุณากรอกหรือสุ่มรหัสฉุกเฉิน 4 หลักสำหรับวันนี้ค่ะ'
            : 'Enter or generate a 4-digit code for today.',
        tone: 'yellow',
      });
      return;
    }
    onUpdateState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        dailySecretCode: clean,
        dailySecretDateKey: effectiveDateKey,
      },
    }));
    onShowAlert({
      icon: '🔑',
      title: lang === 'th' ? 'บันทึกรหัสรายวันแล้ว' : 'Daily Code Saved',
      message:
        lang === 'th'
          ? `รหัส "${clean}" ใช้ได้ตลอดวันที่ ${effectiveDateKey} สำหรับเข้ากะล่วงหน้าหรือออกงานก่อนครบ 8 ชม.`
          : `Code "${clean}" is now active for ${effectiveDateKey}.`,
      tone: 'mint',
    });
  };

  const handleCreateDirectLeave = (e: React.FormEvent) => {
    e.preventDefault();
    const targetStaff = staffMap.get(directStaffId);
    if (!targetStaff) return;
    const dates = expandDateRangeKeys(directStartDate, directEndDate);
    if (dates.length === 0) return;
    const workingDaysDeducted = countWorkingDaysExcludingOff(dates, targetStaff.weeklyOffDay);
    const noticeDays = Math.max(0, diffCalendarDays(effectiveDateKey, dates[0]));

    const entry: NannyLeaveEntry = {
      id: `nleave_adm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      staffId: targetStaff.id,
      leaveType: directLeaveType,
      dates,
      workingDaysDeducted,
      advanceNoticeDays: noticeDays,
      reason: directReason.trim() || (lang === 'th' ? 'แอดมินบันทึกโดยตรง' : 'Direct admin entry'),
      status: 'admin_direct',
      source: 'admin_direct',
      requestedAt: new Date().toISOString(),
      reviewedAt: new Date().toISOString(),
      reviewedBy: 'Admin',
    };

    onUpdateState((prev) => ({
      ...prev,
      leaveEntries: [entry, ...prev.leaveEntries],
    }));
    setDirectReason('');
    onShowAlert({
      icon: '💙',
      title: lang === 'th' ? 'บันทึกวันลาโดยแอดมินเรียบร้อย' : 'Direct Admin Leave Recorded',
      message:
        lang === 'th'
          ? `บันทึกวันลาให้ ${targetStaff.nameTh} (${workingDaysDeducted} วันทำงาน) และแสดงเป็นสีน้ำเงินบนปฏิทินแล้วค่ะ`
          : `Recorded ${workingDaysDeducted} workday(s) for ${targetStaff.nameEn} in blue on the calendar.`,
      tone: 'blue',
    });
  };

  const handleSaveBackdateClock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clockStaffId || !clockDateKey || !/^\d{2}:\d{2}$/.test(clockInTime)) return;
    const inMins = parseHHMMToMinutes(clockInTime);
    const hasOut = /^\d{2}:\d{2}$/.test(clockOutTime.trim());
    const outMins = hasOut ? parseHHMMToMinutes(clockOutTime.trim()) : undefined;

    onUpdateState((prev) => {
      if (editingClockId) {
        return {
          ...prev,
          clockLogs: prev.clockLogs.map((c) =>
            c.id === editingClockId
              ? {
                  ...c,
                  dateKey: clockDateKey,
                  staffId: clockStaffId,
                  shift: clockShift,
                  clockInTime,
                  clockInMinutes: inMins,
                  clockOutTime: hasOut ? clockOutTime.trim() : undefined,
                  clockOutMinutes: outMins,
                  note: clockNote.trim(),
                  updatedByAdmin: true,
                  updatedAt: new Date().toISOString(),
                }
              : c
          ),
        };
      }
      const nextLog: NannyClockRecord = {
        id: `nclock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        dateKey: clockDateKey,
        staffId: clockStaffId,
        shift: clockShift,
        clockInTime,
        clockInMinutes: inMins,
        clockOutTime: hasOut ? clockOutTime.trim() : undefined,
        clockOutMinutes: outMins,
        note: clockNote.trim() || (lang === 'th' ? 'บันทึกย้อนหลังโดยแอดมิน' : 'Added by Admin'),
        updatedByAdmin: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        clockLogs: [nextLog, ...prev.clockLogs],
      };
    });
    setEditingClockId(null);
    setClockNote('');
    onShowAlert({
      icon: '🕒',
      title: lang === 'th' ? 'บันทึกเวลาเข้า–ออกงานแล้ว' : 'Clock Record Saved',
      message:
        lang === 'th'
          ? 'อัปเดตประวัติเข้า–ออกงานเรียบร้อยแล้วค่ะ'
          : 'Attendance log updated.',
      tone: 'mint',
    });
  };

  const handleAddSpecialSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const th = specTitleTh.trim();
    const en = specTitleEn.trim() || th;
    if (!th) return;
    const item: NannySpecialSchedule = {
      id: `nspec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      startDate: specStart <= specEnd ? specStart : specEnd,
      endDate: specStart <= specEnd ? specEnd : specStart,
      titleTh: th,
      titleEn: en,
      category: specCat,
      createdAt: new Date().toISOString(),
    };
    onUpdateState((prev) => ({
      ...prev,
      specialSchedules: [item, ...prev.specialSchedules],
    }));
    setSpecTitleTh('');
    setSpecTitleEn('');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = normalizeNanny2027State(JSON.parse(text));
      onUpdateState(() => parsed);
      setPolicyThDraft([...parsed.settings.policy.linesTh]);
      setPolicyEnDraft([...parsed.settings.policy.linesEn]);
      setNewAdminPin(parsed.settings.adminPin);
      const nextPins: Record<string, string> = {};
      for (const s of parsed.staff) nextPins[s.id] = s.pin;
      setPinDrafts(nextPins);
      onShowAlert({
        icon: '📥',
        title: lang === 'th' ? 'กู้คืนข้อมูลสำเร็จ' : 'Backup Restored',
        message:
          lang === 'th'
            ? 'นำเข้าข้อมูลทั้งหมดจากไฟล์สำรองเรียบร้อยแล้วค่ะ'
            : `All Barnhem Nanny ${effectiveYear} data has been restored.`,
        tone: 'mint',
      });
    } catch {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'ไฟล์สำรองไม่ถูกต้อง' : 'Invalid Backup File',
        message:
          lang === 'th'
            ? 'ไม่สามารถอ่านไฟล์ JSON ได้ กรุณาเลือกไฟล์สำรองของระบบค่ะ'
            : 'Unable to parse backup JSON file.',
        tone: 'pink',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Admin Header Strip */}
      <div className="rounded-3xl border border-[#DFD3F2] bg-white p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-[#4B3573]">
            {lang === 'th'
              ? `โหมดแอดมิน · Barnhem Nanny ${effectiveYear}`
              : `Admin Mode · Barnhem Nanny ${effectiveYear}`}
          </h2>
          <p className="text-xs text-[#6E5C52]">
            {lang === 'th'
              ? 'จัดการพนักงาน ตารางกะ อนุมัติวันลา ปรับแก้เวลาเข้า-ออก และการตั้งค่าระบบทั้งหมด'
              : 'Manage staff roster, shifts, leave approvals, attendance edits, and system settings.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-2xl bg-[#F4EFFB] p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('manage')}
              className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                activeTab === 'manage'
                  ? 'bg-white text-[#4B3573] shadow-2xs'
                  : 'text-[#6E5C52] hover:text-[#3D322C]'
              }`}
            >
              {lang === 'th' ? 'จัดการ & สรุปวันลา' : 'Manage & Leave Summary'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap ${
                activeTab === 'settings'
                  ? 'bg-white text-[#4B3573] shadow-2xs'
                  : 'text-[#6E5C52] hover:text-[#3D322C]'
              }`}
            >
              {lang === 'th' ? 'ตั้งค่า' : 'Settings'}
            </button>
          </div>

          <button
            type="button"
            onClick={onExitAdmin}
            className="min-h-[40px] rounded-2xl border border-[#F2BAC7] bg-[#FFF0F4] hover:bg-[#FADADD] px-4 py-1.5 text-xs sm:text-sm font-bold text-[#8A2945] cursor-pointer whitespace-nowrap"
          >
            ← {lang === 'th' ? 'กลับหน้าปฏิทิน' : 'Back to Calendar'}
          </button>
        </div>
      </div>

      {activeTab === 'manage' ? (
        <div className="space-y-5">
          {/* Sub-navigation for Admin Management */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                {
                  id: 'approvals',
                  th: `คำขอลา (${pendingLeaves.length}) & รหัสรายวัน`,
                  en: `Approvals (${pendingLeaves.length}) & Daily Code`,
                },
                {
                  id: 'staff',
                  th: `พนักงาน (${state.staff.length}) & ตารางกะ/ไนท์วอช`,
                  en: `Staff (${state.staff.length}) & Shifts`,
                },
                {
                  id: 'quota',
                  th: 'สรุปวันลา 30 วัน & ประวัติ/Export',
                  en: '30-Day Quota & History/Export',
                },
                {
                  id: 'backdate',
                  th: 'แก้เวลาเข้า-ออก · ลาโดยตรง · กำหนดการพิเศษ',
                  en: 'Backdate Clock · Direct Leave · Special Dates',
                },
              ] as const
            ).map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setManageSection(sec.id)}
                className={`min-h-[40px] rounded-2xl border px-4 py-2 text-xs sm:text-sm font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  manageSection === sec.id
                    ? 'border-[#4B3573] bg-[#4B3573] text-white'
                    : 'border-[#E6DCD2] bg-white hover:bg-[#FAF6F2] text-[#5C4E46]'
                }`}
              >
                {lang === 'th' ? sec.th : sec.en}
              </button>
            ))}
          </div>

          {/* SECTION 1: Pending Approvals + Daily Secret Code */}
          {manageSection === 'approvals' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Pending Leave Queue */}
              <div className="lg:col-span-2 rounded-3xl border border-[#EFE7DF] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#3D322C]">
                    {lang === 'th'
                      ? 'รายการแจ้งลาล่วงหน้ารออนุมัติ (สีส้มบนปฏิทิน)'
                      : 'Pending Advance Leave Requests'}
                  </h3>
                  <span className="text-xs font-bold text-amber-600 tabular-nums">
                    {pendingLeaves.length} {lang === 'th' ? 'รายการ' : 'pending'}
                  </span>
                </div>

                {pendingLeaves.length === 0 ? (
                  <div className="rounded-2xl bg-[#FAF8F5] py-10 text-center text-sm text-[#7B695F]">
                    {lang === 'th'
                      ? 'ไม่มีคำขอแจ้งลาล่วงหน้าที่รอพิจารณาในขณะนี้ค่ะ'
                      : 'No pending leave requests right now.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pendingLeaves.map((entry) => {
                      const st = staffMap.get(entry.staffId);
                      return (
                        <div
                          key={entry.id}
                          className="rounded-2xl border border-[#F3D7AD] bg-[#FFFDF7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-[#3D322C]">
                                {st ? (lang === 'th' ? st.nameTh : st.nameEn) : entry.staffId}
                              </span>
                              <span className="text-xs font-semibold text-[#4B3573]">
                                · {getLeaveTypeLabel(entry.leaveType, lang)}
                              </span>
                              <span className="text-xs font-bold text-amber-600 tabular-nums">
                                ·{' '}
                                {lang === 'th'
                                  ? `แจ้งล่วงหน้า ${entry.advanceNoticeDays} วัน`
                                  : `${entry.advanceNoticeDays}d notice`}
                              </span>
                            </div>
                            <div className="text-xs text-[#5C4E46] tabular-nums">
                              {lang === 'th' ? 'วันที่ขอลา:' : 'Dates:'}{' '}
                              <span className="font-semibold">{entry.dates.join(', ')}</span> (
                              {entry.workingDaysDeducted}{' '}
                              {lang === 'th' ? 'วันทำงาน' : 'workdays'})
                            </div>
                            {entry.reason && (
                              <div className="text-xs text-[#7B695F]">
                                {lang === 'th' ? 'เหตุผล:' : 'Reason:'} {entry.reason}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateState((prev) => ({
                                  ...prev,
                                  leaveEntries: prev.leaveEntries.map((l) =>
                                    l.id === entry.id
                                      ? {
                                          ...l,
                                          status: 'approved',
                                          reviewedAt: new Date().toISOString(),
                                          reviewedBy: 'Admin',
                                        }
                                      : l
                                  ),
                                }));
                              }}
                              className="min-h-[38px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
                            >
                              {lang === 'th' ? '✓ อนุมัติ' : '✓ Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateState((prev) => ({
                                  ...prev,
                                  leaveEntries: prev.leaveEntries.map((l) =>
                                    l.id === entry.id
                                      ? {
                                          ...l,
                                          status: 'rejected',
                                          reviewedAt: new Date().toISOString(),
                                          reviewedBy: 'Admin',
                                        }
                                      : l
                                  ),
                                }));
                              }}
                              className="min-h-[38px] rounded-xl border border-[#EE9CAF] bg-white hover:bg-[#FFF0F4] text-[#8A2945] px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                            >
                              {lang === 'th' ? '✕ ไม่อนุมัติ' : '✕ Reject'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Daily Secret Code Generator */}
              <div className="rounded-3xl border border-[#DCEEF8] bg-[#F7FBFF] p-5 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-[#1D4D73]">
                    {lang === 'th'
                      ? 'รหัสฉุกเฉินรายวัน 4 หลัก'
                      : 'Daily 4-Digit Admin Secret Code'}
                  </h3>
                  <p className="text-xs text-[#5E7487] mt-1">
                    {lang === 'th'
                      ? `ใช้สำหรับพนักงานที่ต้องเข้ากะก่อนเวลาเกิน 15 นาที หรือออกงานก่อนครบ 8 ชั่วโมง ในวันที่ ${effectiveDateKey}`
                      : `Used on ${effectiveDateKey} for early clock-in (>15m) or early clock-out (<8h).`}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#C9E3F8] bg-white p-3.5 text-center">
                  <div className="text-[11px] font-semibold text-[#5E7487]">
                    {lang === 'th' ? 'รหัสที่ใช้งานอยู่วันนี้' : 'Active Code Today'}
                  </div>
                  <div className="text-2xl font-mono font-extrabold tracking-[0.35em] text-[#1D4D73] mt-1">
                    {state.settings.dailySecretDateKey === effectiveDateKey &&
                    /^\d{4}$/.test(state.settings.dailySecretCode)
                      ? state.settings.dailySecretCode
                      : '— — — —'}
                  </div>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={dailyCodeInput}
                    onChange={(e) =>
                      setDailyCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    placeholder="0000"
                    className="w-full rounded-xl border border-[#C9E3F8] bg-white px-3 py-2.5 text-center font-mono text-lg font-bold tracking-[0.3em] text-[#1D4D73]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDailyCodeInput(String(Math.floor(1000 + Math.random() * 9000)))
                      }
                      className="min-h-[38px] rounded-xl border border-[#A8D0F0] bg-white hover:bg-[#ECF6FD] text-xs font-bold text-[#1D4D73] cursor-pointer"
                    >
                      {lang === 'th' ? 'สุ่มรหัสใหม่' : 'Randomize'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveDailyCode}
                      className="min-h-[38px] rounded-xl bg-[#1D4D73] hover:bg-[#143957] text-white text-xs font-bold cursor-pointer"
                    >
                      {lang === 'th' ? 'บันทึกรหัสวันนี้' : 'Activate Code'}
                    </button>
                  </div>
                  {state.settings.dailySecretDateKey === effectiveDateKey &&
                    state.settings.dailySecretCode && (
                      <button
                        type="button"
                        onClick={() => {
                          setDailyCodeInput('');
                          onUpdateState((prev) => ({
                            ...prev,
                            settings: {
                              ...prev.settings,
                              dailySecretCode: '',
                              dailySecretDateKey: null,
                            },
                          }));
                        }}
                        className="w-full min-h-[34px] rounded-xl text-xs font-semibold text-[#8A2945] hover:bg-[#FFF0F4] cursor-pointer"
                      >
                        {lang === 'th' ? 'ยกเลิกรหัสรายวันนี้' : 'Clear Today’s Code'}
                      </button>
                    )}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: Staff CRUD + Shifts + Night Watch */}
          {manageSection === 'staff' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Add / Edit Staff Form */}
              <form
                onSubmit={handleSaveStaff}
                className="rounded-3xl border border-[#EFE7DF] bg-white p-5 space-y-3.5 h-fit"
              >
                <h3 className="text-base font-bold text-[#3D322C]">
                  {editingStaffId
                    ? lang === 'th'
                      ? 'แก้ไขข้อมูลพนักงาน'
                      : 'Edit Staff Member'
                    : lang === 'th'
                    ? '+ เพิ่มพนักงานใหม่'
                    : '+ Add New Staff'}
                </h3>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#5C4E46]">
                    {lang === 'th' ? 'ชื่อภาษาไทย' : 'Thai Name'}
                  </label>
                  <input
                    type="text"
                    value={staffNameTh}
                    onChange={(e) => setStaffNameTh(e.target.value)}
                    placeholder="เช่น พี่เมย์"
                    className="w-full rounded-xl border border-[#DFD3C8] px-3 py-2 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#5C4E46]">
                    {lang === 'th' ? 'ชื่อภาษาอังกฤษ' : 'English Name'}
                  </label>
                  <input
                    type="text"
                    value={staffNameEn}
                    onChange={(e) => setStaffNameEn(e.target.value)}
                    placeholder="e.g., P'May"
                    className="w-full rounded-xl border border-[#DFD3C8] px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#5C4E46]">
                      {lang === 'th' ? 'รหัส PIN 4 หลัก' : '4-Digit PIN'}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={staffPin}
                      onChange={(e) => setStaffPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="5555"
                      className="w-full rounded-xl border border-[#DFD3C8] px-3 py-2 text-sm font-mono font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#5C4E46]">
                      {lang === 'th' ? 'โควตาลา/ปี (วัน)' : 'Annual Quota'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={staffQuota}
                      onChange={(e) => setStaffQuota(Number(e.target.value) || 30)}
                      className="w-full rounded-xl border border-[#DFD3C8] px-3 py-2 text-sm font-bold tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#5C4E46]">
                      {lang === 'th' ? 'กะงานหลัก' : 'Default Shift'}
                    </label>
                    <select
                      value={staffShift}
                      onChange={(e) => setStaffShift(e.target.value as NannyShiftCode)}
                      className="w-full rounded-xl border border-[#DFD3C8] bg-white px-2.5 py-2 text-xs font-semibold"
                    >
                      {(['A', 'B', 'C', 'D'] as const).map((code) => (
                        <option key={code} value={code}>
                          {code} ({NANNY_SHIFT_DEFS[code].timeRange})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#5C4E46]">
                      {lang === 'th' ? 'วันหยุด (Off)' : 'Weekly Off'}
                    </label>
                    <select
                      value={staffOffDay}
                      onChange={(e) => setStaffOffDay(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#DFD3C8] bg-white px-2.5 py-2 text-xs font-semibold"
                    >
                      {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                        <option key={d} value={d}>
                          {lang === 'th' ? DAY_NAMES_SHORT_TH[d] : DAY_NAMES_SHORT_EN[d]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#5C4E46]">
                    {lang === 'th' ? 'กะงานรายวัน (จ–อา)' : 'Daily Shifts (Mon–Sun)'}
                  </label>
                  <div className="grid grid-cols-7 gap-1">
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                      const isOff = staffOffDay === d;
                      return (
                        <div key={`ws_${d}`} className="text-center space-y-0.5">
                          <div className="text-[10px] font-bold text-[#6E5C52]">
                            {lang === 'th' ? DAY_NAMES_SHORT_TH[d] : DAY_NAMES_SHORT_EN[d]}
                          </div>
                          {isOff ? (
                            <div className="rounded-lg border border-[#F2BAC7] bg-[#FFF0F4] py-1.5 text-[10px] font-bold text-[#8A2945]">
                              Off
                            </div>
                          ) : (
                            <select
                              value={staffWeeklyShifts[d] ?? staffShift}
                              onChange={(e) =>
                                setStaffWeeklyShifts((prev) => ({
                                  ...prev,
                                  [d]: e.target.value as NannyShiftCode,
                                }))
                              }
                              className="w-full rounded-lg border border-[#DFD3C8] bg-white py-1 text-center text-[11px] font-bold"
                            >
                              {(['A', 'B', 'C', 'D'] as const).map((code) => (
                                <option key={code} value={code}>
                                  {code}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#5C4E46]">
                    {lang === 'th' ? 'วันเวรไนท์วอช (Night Watch)' : 'Night Watch Days'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                      const active = staffNightWatch.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            setStaffNightWatch((prev) =>
                              prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
                            )
                          }
                          className={`min-h-[34px] rounded-xl border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                            active
                              ? 'border-[#4B3573] bg-[#EAE4F2] text-[#4B3573]'
                              : 'border-[#E6DCD2] bg-white text-[#6E5C52]'
                          }`}
                        >
                          {lang === 'th' ? DAY_NAMES_SHORT_TH[d] : DAY_NAMES_SHORT_EN[d]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    className="flex-1 min-h-[42px] rounded-xl bg-[#4B3573] hover:bg-[#3A275C] text-white text-sm font-bold cursor-pointer"
                  >
                    {editingStaffId
                      ? lang === 'th'
                        ? 'บันทึกการแก้ไข'
                        : 'Save Changes'
                      : lang === 'th'
                      ? 'เพิ่มพนักงาน'
                      : 'Add Staff'}
                  </button>
                  {editingStaffId && (
                    <button
                      type="button"
                      onClick={resetStaffForm}
                      className="min-h-[42px] rounded-xl border border-[#DFD3C8] bg-white px-3.5 text-xs font-bold text-[#6E5C52] cursor-pointer"
                    >
                      {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
                    </button>
                  )}
                </div>
              </form>

              {/* Staff List Table */}
              <div className="lg:col-span-2 rounded-3xl border border-[#EFE7DF] bg-white p-5 space-y-3">
                <h3 className="text-base font-bold text-[#3D322C]">
                  {lang === 'th'
                    ? 'รายชื่อพนักงาน ตารางกะ & ไนท์วอช'
                    : 'Staff Roster, Shifts & Night Watch'}
                </h3>

                <div className="space-y-2.5">
                  {state.staff.map((st) => {
                    return (
                      <div
                        key={st.id}
                        className="rounded-2xl border border-[#EFE7DF] bg-[#FFFDFB] p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#3D322C]">
                              {st.nameTh} / {st.nameEn}
                            </span>
                            <span className="text-xs font-mono text-[#6E5C52]">
                              PIN: {st.pin}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1 text-[11px] tabular-nums">
                            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                              const isOff = st.weeklyOffDay === d;
                              const code = st.weeklyShifts?.[d] ?? st.defaultShift;
                              const def = NANNY_SHIFT_DEFS[code];
                              return (
                                <span
                                  key={`card_${st.id}_${d}`}
                                  className="rounded-md px-1.5 py-0.5 font-bold"
                                  style={
                                    isOff
                                      ? { backgroundColor: '#FFF0F4', color: '#8A2945' }
                                      : { backgroundColor: def.badgeBg, color: def.badgeText }
                                  }
                                >
                                  {lang === 'th' ? DAY_NAMES_SHORT_TH[d] : DAY_NAMES_SHORT_EN[d]}:{' '}
                                  {isOff ? 'Off' : code}
                                </span>
                              );
                            })}
                          </div>
                          <div className="text-xs text-[#6E5C52] flex flex-wrap gap-3">
                            <span>
                              Off:{' '}
                              <strong className="text-[#8A2945]">
                                {lang === 'th'
                                  ? DAY_NAMES_SHORT_TH[st.weeklyOffDay]
                                  : DAY_NAMES_SHORT_EN[st.weeklyOffDay]}
                              </strong>
                            </span>
                            <span>
                              🌙 {lang === 'th' ? 'ไนท์วอช:' : 'Night Watch:'}{' '}
                              <strong className="text-[#4B3573]">
                                {st.nightWatchDays.length > 0
                                  ? st.nightWatchDays
                                      .map((d) =>
                                        lang === 'th' ? DAY_NAMES_SHORT_TH[d] : DAY_NAMES_SHORT_EN[d]
                                      )
                                      .join(', ')
                                  : '—'}
                              </strong>
                            </span>
                            <span className="tabular-nums">
                              {lang === 'th' ? 'โควตา:' : 'Quota:'} {st.annualQuotaDays} {lang === 'th' ? 'วัน' : 'd'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleEditStaff(st)}
                            className="min-h-[36px] rounded-xl border border-[#DFD3F2] bg-white hover:bg-[#F6F2FC] px-3 py-1 text-xs font-bold text-[#4B3573] cursor-pointer"
                          >
                            {lang === 'th' ? 'แก้ไข' : 'Edit'}
                          </button>
                          {confirmDeleteStaffId === st.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    staff: prev.staff.filter((x) => x.id !== st.id),
                                  }));
                                  setConfirmDeleteStaffId(null);
                                  if (editingStaffId === st.id) resetStaffForm();
                                }}
                                className="min-h-[36px] rounded-xl bg-[#8A2945] text-white px-2.5 py-1 text-xs font-bold cursor-pointer"
                              >
                                {lang === 'th' ? 'ยืนยันลบ' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteStaffId(null)}
                                className="min-h-[36px] rounded-xl border border-[#DFD3C8] bg-white px-2.5 py-1 text-xs font-semibold cursor-pointer"
                              >
                                {lang === 'th' ? 'ยกเลิก' : 'No'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStaffId(st.id)}
                              className="min-h-[36px] rounded-xl border border-[#F2BAC7] bg-white hover:bg-[#FFF0F4] px-3 py-1 text-xs font-bold text-[#8A2945] cursor-pointer"
                            >
                              {lang === 'th' ? 'ลบ' : 'Delete'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: 30-Day Quota Summary + +/- Adjustments + Full Leave History + Export */}
          {manageSection === 'quota' && (
            <div className="space-y-5">
              {/* 30-Day Quota Table */}
              <div className="rounded-3xl border border-[#EFE7DF] bg-white p-5 space-y-3">
                <div>
                  <h3 className="text-base font-bold text-[#3D322C]">
                    {lang === 'th'
                      ? `สรุปวันหยุดคงเหลือ 30 วัน & ปรับปรุงยอด (ปี ${effectiveYear})`
                      : `30-Day Annual Quota & Adjustments (${effectiveYear})`}
                  </h3>
                  <p className="text-xs text-[#6E5C52]">
                    {lang === 'th'
                      ? 'กดปุ่ม +/- เพื่อปรับแก้จำนวนวันลากิจ ลาป่วย หรือขาดงานเพิ่มเติมได้โดยตรง'
                      : 'Use +/- controls to manually adjust personal, sick, or absent day deductions.'}
                  </p>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#EFE7DF]">
                  <table className="w-full text-left text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#FAF6F2] border-b border-[#EFE7DF] text-[#5C4E46]">
                        <th className="py-2.5 px-3 font-bold">{lang === 'th' ? 'พนักงาน' : 'Staff'}</th>
                        <th className="py-2.5 px-3 font-bold text-center">{lang === 'th' ? 'โควตา' : 'Quota'}</th>
                        <th className="py-2.5 px-3 font-bold text-center">{lang === 'th' ? 'ใช้วันหยุด' : 'Annual'}</th>
                        <th className="py-2.5 px-3 font-bold text-center">{lang === 'th' ? 'ลากิจ (+/-)' : 'Personal (+/-)'}</th>
                        <th className="py-2.5 px-3 font-bold text-center">{lang === 'th' ? 'ลาป่วย (+/-)' : 'Sick (+/-)'}</th>
                        <th className="py-2.5 px-3 font-bold text-center">{lang === 'th' ? 'ขาดงาน (+/-)' : 'Absent (+/-)'}</th>
                        <th className="py-2.5 px-3 font-bold text-center">{lang === 'th' ? 'รวมใช้' : 'Used'}</th>
                        <th className="py-2.5 px-3 font-bold text-center">{lang === 'th' ? 'คงเหลือ' : 'Remaining'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3ECE6] tabular-nums">
                      {state.staff.map((st) => {
                        const q = getStaffQuotaSummary(st, state.leaveEntries, effectiveYear);
                        const adjustField = (
                          field: 'adjustPersonalDays' | 'adjustSickDays' | 'adjustAbsentDays',
                          delta: number
                        ) => {
                          onUpdateState((prev) => ({
                            ...prev,
                            staff: prev.staff.map((item) =>
                              item.id === st.id
                                ? { ...item, [field]: Math.max(0, (item[field] || 0) + delta) }
                                : item
                            ),
                          }));
                        };
                        return (
                          <tr key={st.id} className="hover:bg-[#FFFDF9]">
                            <td className="py-2.5 px-3 font-bold text-[#3D322C] whitespace-nowrap">
                              {lang === 'th' ? st.nameTh : st.nameEn}
                            </td>
                            <td className="py-2.5 px-3 text-center font-semibold">{q.quota}</td>
                            <td className="py-2.5 px-3 text-center font-semibold text-emerald-700">
                              {q.annualUsed}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => adjustField('adjustPersonalDays', -1)}
                                  className="h-6 w-6 rounded-md border border-[#DFD3C8] bg-white font-bold cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="min-w-[20px] font-bold">{q.personalTotal}</span>
                                <button
                                  type="button"
                                  onClick={() => adjustField('adjustPersonalDays', 1)}
                                  className="h-6 w-6 rounded-md border border-[#DFD3C8] bg-white font-bold cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => adjustField('adjustSickDays', -1)}
                                  className="h-6 w-6 rounded-md border border-[#DFD3C8] bg-white font-bold cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="min-w-[20px] font-bold">{q.sickTotal}</span>
                                <button
                                  type="button"
                                  onClick={() => adjustField('adjustSickDays', 1)}
                                  className="h-6 w-6 rounded-md border border-[#DFD3C8] bg-white font-bold cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => adjustField('adjustAbsentDays', -1)}
                                  className="h-6 w-6 rounded-md border border-[#DFD3C8] bg-white font-bold cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="min-w-[20px] font-bold text-[#8A2945]">
                                  {q.absentTotal}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustField('adjustAbsentDays', 1)}
                                  className="h-6 w-6 rounded-md border border-[#DFD3C8] bg-white font-bold cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center font-bold">{q.totalUsed}</td>
                            <td className="py-2.5 px-3 text-center font-extrabold text-[#114A42]">
                              {q.remaining}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Leave History + Export */}
              <div className="rounded-3xl border border-[#EFE7DF] bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#3D322C]">
                      {lang === 'th' ? 'ประวัติการลาทั้งหมด' : 'Full Leave History'}
                    </h3>
                    <p className="text-xs text-[#6E5C52] tabular-nums">
                      {filteredLeaveHistory.length} {lang === 'th' ? 'รายการ' : 'entries'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={leaveFilterStaff}
                      onChange={(e) => setLeaveFilterStaff(e.target.value)}
                      className="min-h-[38px] rounded-xl border border-[#DFD3C8] bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="all">{lang === 'th' ? 'ทุกคน' : 'All Staff'}</option>
                      {state.staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {lang === 'th' ? s.nameTh : s.nameEn}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        exportLeaveHistoryFile(filteredLeaveHistory, state.staff, lang, 'xlsx')
                      }
                      className="min-h-[38px] rounded-xl bg-[#114A42] hover:bg-[#0C3832] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportLeaveHistoryFile(filteredLeaveHistory, state.staff, lang, 'csv')
                      }
                      className="min-h-[38px] rounded-xl border border-[#114A42] bg-white hover:bg-[#EBF9F3] text-[#114A42] px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      CSV (.csv)
                    </button>
                  </div>
                </div>

                {filteredLeaveHistory.length === 0 ? (
                  <div className="py-8 text-center text-sm text-[#7B695F]">
                    {lang === 'th' ? 'ยังไม่มีรายการลาในระบบ' : 'No leave records yet.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-[#EFE7DF]">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#FAF6F2] border-b border-[#EFE7DF] text-[#5C4E46]">
                          <th className="py-2.5 px-3 font-bold">{lang === 'th' ? 'พนักงาน' : 'Staff'}</th>
                          <th className="py-2.5 px-3 font-bold">{lang === 'th' ? 'ประเภท' : 'Type'}</th>
                          <th className="py-2.5 px-3 font-bold">{lang === 'th' ? 'วันที่' : 'Dates'}</th>
                          <th className="py-2.5 px-3 font-bold text-center">{lang === 'th' ? 'วันทำงาน' : 'Days'}</th>
                          <th className="py-2.5 px-3 font-bold">{lang === 'th' ? 'การแจ้ง' : 'Notice'}</th>
                          <th className="py-2.5 px-3 font-bold">{lang === 'th' ? 'สถานะ' : 'Status'}</th>
                          <th className="py-2.5 px-3 font-bold">{lang === 'th' ? 'เหตุผล' : 'Reason'}</th>
                          <th className="py-2.5 px-3 font-bold text-right">{lang === 'th' ? 'จัดการ' : 'Action'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3ECE6] tabular-nums">
                        {filteredLeaveHistory.map((entry) => {
                          const st = staffMap.get(entry.staffId);
                          const statusColor =
                            entry.status === 'approved'
                              ? 'text-emerald-700'
                              : entry.status === 'pending'
                              ? 'text-amber-600'
                              : entry.status === 'admin_direct'
                              ? 'text-sky-700'
                              : 'text-rose-700';
                          const statusText =
                            entry.status === 'approved'
                              ? lang === 'th'
                                ? 'อนุมัติแล้ว'
                                : 'Approved'
                              : entry.status === 'pending'
                              ? lang === 'th'
                                ? 'รออนุมัติ'
                                : 'Pending'
                              : entry.status === 'admin_direct'
                              ? lang === 'th'
                                ? 'แอดมินบันทึก'
                                : 'Admin Direct'
                              : lang === 'th'
                              ? 'ไม่อนุมัติ'
                              : 'Rejected';
                          return (
                            <tr key={entry.id} className="hover:bg-[#FFFDF9]">
                              <td className="py-2.5 px-3 font-bold whitespace-nowrap">
                                {st ? (lang === 'th' ? st.nameTh : st.nameEn) : entry.staffId}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {getLeaveTypeLabel(entry.leaveType, lang)}
                              </td>
                              <td className="py-2.5 px-3 font-mono">{entry.dates.join(', ')}</td>
                              <td className="py-2.5 px-3 text-center font-bold">
                                {entry.workingDaysDeducted}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {lang === 'th'
                                  ? `แจ้งล่วงหน้า ${entry.advanceNoticeDays} วัน`
                                  : `${entry.advanceNoticeDays}d notice`}
                              </td>
                              <td className={`py-2.5 px-3 font-bold whitespace-nowrap ${statusColor}`}>
                                {statusText}
                              </td>
                              <td className="py-2.5 px-3 text-[#6E5C52]">{entry.reason || '—'}</td>
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateState((prev) => ({
                                      ...prev,
                                      leaveEntries: prev.leaveEntries.filter((l) => l.id !== entry.id),
                                    }))
                                  }
                                  className="text-xs font-bold text-[#8A2945] hover:underline cursor-pointer"
                                >
                                  {lang === 'th' ? 'ลบ' : 'Delete'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 4: Backdate Clock Editor + Direct Admin Leave + Special Schedules */}
          {manageSection === 'backdate' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Direct Admin Leave Entry (Blue on calendar) */}
                <form
                  onSubmit={handleCreateDirectLeave}
                  className="rounded-3xl border border-[#C9E3F8] bg-white p-5 space-y-3"
                >
                  <h3 className="text-base font-bold text-sky-800">
                    {lang === 'th'
                      ? 'บันทึกวันลาให้พนักงานโดยตรง (แสดงสีน้ำเงิน)'
                      : 'Admin Direct Leave Entry (Blue on Calendar)'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#5C4E46]">
                        {lang === 'th' ? 'พนักงาน' : 'Staff'}
                      </label>
                      <select
                        value={directStaffId}
                        onChange={(e) => setDirectStaffId(e.target.value)}
                        className="w-full rounded-xl border border-[#DFD3C8] bg-white px-3 py-2 text-xs font-semibold"
                      >
                        {state.staff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {lang === 'th' ? s.nameTh : s.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#5C4E46]">
                        {lang === 'th' ? 'ประเภทการลา' : 'Leave Type'}
                      </label>
                      <select
                        value={directLeaveType}
                        onChange={(e) => setDirectLeaveType(e.target.value as NannyLeaveType)}
                        className="w-full rounded-xl border border-[#DFD3C8] bg-white px-3 py-2 text-xs font-semibold"
                      >
                        <option value="annual">{getLeaveTypeLabel('annual', lang)}</option>
                        <option value="personal">{getLeaveTypeLabel('personal', lang)}</option>
                        <option value="sick_cert">{getLeaveTypeLabel('sick_cert', lang)}</option>
                        <option value="sick_nocert">{getLeaveTypeLabel('sick_nocert', lang)}</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#5C4E46]">
                        {lang === 'th' ? 'ตั้งแต่วันที่' : 'Start Date'}
                      </label>
                      <input
                        type="date"
                        value={directStartDate}
                        onChange={(e) => setDirectStartDate(e.target.value)}
                        className="w-full rounded-xl border border-[#DFD3C8] px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#5C4E46]">
                        {lang === 'th' ? 'ถึงวันที่' : 'End Date'}
                      </label>
                      <input
                        type="date"
                        value={directEndDate}
                        onChange={(e) => setDirectEndDate(e.target.value)}
                        className="w-full rounded-xl border border-[#DFD3C8] px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={directReason}
                    onChange={(e) => setDirectReason(e.target.value)}
                    placeholder={
                      lang === 'th' ? 'เหตุผล / หมายเหตุแอดมิน' : 'Reason / Admin Note'
                    }
                    className="w-full rounded-xl border border-[#DFD3C8] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="w-full min-h-[42px] rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    {lang === 'th' ? 'บันทึกวันลา (สีน้ำเงิน)' : 'Save Direct Leave (Blue)'}
                  </button>
                </form>

                {/* Special Schedules (Open/Close Semester / Trip) */}
                <div className="rounded-3xl border border-[#E5DDF2] bg-white p-5 space-y-3">
                  <h3 className="text-base font-bold text-[#4B3573]">
                    {lang === 'th'
                      ? 'กำหนดการพิเศษ (เปิดเทอม / ปิดเทอม / ทริป)'
                      : 'Special Schedules (Semester Open/Close / Trips)'}
                  </h3>
                  <form onSubmit={handleAddSpecialSchedule} className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="date"
                        value={specStart}
                        onChange={(e) => setSpecStart(e.target.value)}
                        className="rounded-xl border border-[#DFD3C8] px-2.5 py-2 text-xs"
                      />
                      <input
                        type="date"
                        value={specEnd}
                        onChange={(e) => setSpecEnd(e.target.value)}
                        className="rounded-xl border border-[#DFD3C8] px-2.5 py-2 text-xs"
                      />
                      <select
                        value={specCat}
                        onChange={(e) =>
                          setSpecCat(e.target.value as NannySpecialSchedule['category'])
                        }
                        className="rounded-xl border border-[#DFD3C8] bg-white px-2.5 py-2 text-xs font-semibold"
                      >
                        <option value="semester_open">{lang === 'th' ? 'เปิดเทอม' : 'Semester Open'}</option>
                        <option value="semester_close">{lang === 'th' ? 'ปิดเทอม' : 'Semester Break'}</option>
                        <option value="trip">{lang === 'th' ? 'ทริป/กิจกรรม' : 'Trip / Event'}</option>
                        <option value="other">{lang === 'th' ? 'อื่นๆ' : 'Other'}</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={specTitleTh}
                        onChange={(e) => setSpecTitleTh(e.target.value)}
                        placeholder={lang === 'th' ? 'ชื่อกำหนดการ (ไทย)' : 'Title (TH)'}
                        className="rounded-xl border border-[#DFD3C8] px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={specTitleEn}
                        onChange={(e) => setSpecTitleEn(e.target.value)}
                        placeholder={lang === 'th' ? 'ชื่อกำหนดการ (EN)' : 'Title (EN)'}
                        className="rounded-xl border border-[#DFD3C8] px-3 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full min-h-[40px] rounded-xl bg-[#4B3573] hover:bg-[#3A275C] text-white text-xs font-bold cursor-pointer"
                    >
                      {lang === 'th' ? '+ เพิ่มกำหนดการพิเศษ' : '+ Add Special Schedule'}
                    </button>
                  </form>

                  <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
                    {state.specialSchedules.map((sp) => (
                      <div
                        key={sp.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#EFE7DF] bg-[#FAF8FC] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-[#4B3573]">
                            {lang === 'th' ? sp.titleTh : sp.titleEn}
                          </span>
                          <span className="ml-2 font-mono text-[#6E5C52]">
                            ({sp.startDate} → {sp.endDate})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateState((prev) => ({
                              ...prev,
                              specialSchedules: prev.specialSchedules.filter((x) => x.id !== sp.id),
                            }))
                          }
                          className="text-xs font-bold text-[#8A2945] cursor-pointer shrink-0"
                        >
                          {lang === 'th' ? 'ลบ' : 'Delete'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Backdate Clock-In / Clock-Out Editor */}
              <div className="rounded-3xl border border-[#EFE7DF] bg-white p-5 space-y-4">
                <h3 className="text-base font-bold text-[#3D322C]">
                  {editingClockId
                    ? lang === 'th'
                      ? 'แก้ไขบันทึกเข้า–ออกงาน'
                      : 'Edit Clock Record'
                    : lang === 'th'
                    ? 'เพิ่ม / แก้ไขบันทึกเข้า–ออกงานย้อนหลัง'
                    : 'Add / Edit Backdated Clock-In / Out'}
                </h3>
                <form
                  onSubmit={handleSaveBackdateClock}
                  className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 items-end"
                >
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#5C4E46]">
                      {lang === 'th' ? 'วันที่' : 'Date'}
                    </label>
                    <input
                      type="date"
                      value={clockDateKey}
                      onChange={(e) => setClockDateKey(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD3C8] px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#5C4E46]">
                      {lang === 'th' ? 'พนักงาน' : 'Staff'}
                    </label>
                    <select
                      value={clockStaffId}
                      onChange={(e) => setClockStaffId(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD3C8] bg-white px-2.5 py-2 text-xs font-semibold"
                    >
                      {state.staff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {lang === 'th' ? s.nameTh : s.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#5C4E46]">
                      {lang === 'th' ? 'กะ' : 'Shift'}
                    </label>
                    <select
                      value={clockShift}
                      onChange={(e) => setClockShift(e.target.value as NannyShiftCode)}
                      className="w-full rounded-xl border border-[#DFD3C8] bg-white px-2.5 py-2 text-xs font-semibold"
                    >
                      {(['A', 'B', 'C', 'D'] as const).map((c) => (
                        <option key={c} value={c}>
                          {c} ({NANNY_SHIFT_DEFS[c].timeRange})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#5C4E46]">
                      {lang === 'th' ? 'เวลาเข้า' : 'In'}
                    </label>
                    <input
                      type="time"
                      value={clockInTime}
                      onChange={(e) => setClockInTime(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD3C8] px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-semibold text-[#5C4E46]">
                      {lang === 'th' ? 'เวลาออก' : 'Out'}
                    </label>
                    <input
                      type="time"
                      value={clockOutTime}
                      onChange={(e) => setClockOutTime(e.target.value)}
                      className="w-full rounded-xl border border-[#DFD3C8] px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="submit"
                      className="flex-1 min-h-[38px] rounded-xl bg-[#114A42] hover:bg-[#0C3832] text-white px-3 text-xs font-bold cursor-pointer"
                    >
                      {editingClockId
                        ? lang === 'th'
                          ? 'อัปเดต'
                          : 'Update'
                        : lang === 'th'
                        ? 'บันทึก'
                        : 'Add'}
                    </button>
                    {editingClockId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingClockId(null);
                          setClockNote('');
                        }}
                        className="min-h-[38px] rounded-xl border border-[#DFD3C8] px-2.5 text-xs font-semibold cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  <div className="sm:col-span-3 lg:col-span-6">
                    <input
                      type="text"
                      value={clockNote}
                      onChange={(e) => setClockNote(e.target.value)}
                      placeholder={lang === 'th' ? 'หมายเหตุเพิ่มเติม' : 'Optional note'}
                      className="w-full rounded-xl border border-[#DFD3C8] px-3 py-1.5 text-xs"
                    />
                  </div>
                </form>

                <div className="overflow-x-auto rounded-2xl border border-[#EFE7DF]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#FAF6F2] border-b border-[#EFE7DF] text-[#5C4E46]">
                        <th className="py-2 px-3 font-bold">{lang === 'th' ? 'วันที่' : 'Date'}</th>
                        <th className="py-2 px-3 font-bold">{lang === 'th' ? 'พนักงาน' : 'Staff'}</th>
                        <th className="py-2 px-3 font-bold">{lang === 'th' ? 'กะ' : 'Shift'}</th>
                        <th className="py-2 px-3 font-bold">{lang === 'th' ? 'เข้า' : 'In'}</th>
                        <th className="py-2 px-3 font-bold">{lang === 'th' ? 'ออก' : 'Out'}</th>
                        <th className="py-2 px-3 font-bold">{lang === 'th' ? 'หมายเหตุ' : 'Note'}</th>
                        <th className="py-2 px-3 font-bold text-right">{lang === 'th' ? 'จัดการ' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3ECE6] tabular-nums">
                      {sortedClockLogs.map((log) => {
                        const st = staffMap.get(log.staffId);
                        return (
                          <tr key={log.id}>
                            <td className="py-2 px-3 font-mono">{log.dateKey}</td>
                            <td className="py-2 px-3 font-semibold">
                              {st ? (lang === 'th' ? st.nameTh : st.nameEn) : log.staffId}
                            </td>
                            <td className="py-2 px-3 font-bold">{log.shift}</td>
                            <td className="py-2 px-3 font-mono text-emerald-700">{log.clockInTime}</td>
                            <td className="py-2 px-3 font-mono text-[#8A2945]">{log.clockOutTime || '—'}</td>
                            <td className="py-2 px-3 text-[#6E5C52]">{log.note || '—'}</td>
                            <td className="py-2 px-3 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingClockId(log.id);
                                  setClockDateKey(log.dateKey);
                                  setClockStaffId(log.staffId);
                                  setClockShift(log.shift);
                                  setClockInTime(log.clockInTime);
                                  setClockOutTime(log.clockOutTime || '');
                                  setClockNote(log.note || '');
                                }}
                                className="font-bold text-[#4B3573] cursor-pointer"
                              >
                                {lang === 'th' ? 'แก้ไข' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateState((prev) => ({
                                    ...prev,
                                    clockLogs: prev.clockLogs.filter((c) => c.id !== log.id),
                                  }))
                                }
                                className="font-bold text-[#8A2945] cursor-pointer"
                              >
                                {lang === 'th' ? 'ลบ' : 'Delete'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: UNIFIED ADMIN SETTINGS */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Cloud Sync & Change Admin PIN */}
          <div className="rounded-3xl border border-[#DCEEF8] bg-white p-5 space-y-4">
            <h3 className="text-base font-bold text-[#1D4D73]">
              {lang === 'th'
                ? '1. เชื่อมต่อ Supabase Realtime & รหัสแอดมิน'
                : '1. Supabase Realtime Sync & Admin PIN'}
            </h3>
            <div className="rounded-2xl border border-[#DCEEF8] bg-[#F5FAFF] p-3.5 text-xs space-y-2">
              <div className="font-bold text-[#1D4D73]">
                {cloudUser
                  ? `${lang === 'th' ? 'เชื่อมต่อบัญชี:' : 'Connected:'} ${cloudUser.email ?? cloudUser.uid}`
                  : isSupabaseConfigured()
                  ? lang === 'th'
                    ? 'Supabase พร้อมใช้งาน (ล็อกอิน Google เพื่อซิงค์ข้ามอุปกรณ์)'
                    : 'Supabase configured (sign in with Google to sync)'
                  : lang === 'th'
                  ? 'ยังไม่ได้กำหนดค่า Supabase ในระบบ'
                  : 'Supabase is not configured'}
              </div>
              <div className="flex flex-wrap gap-2">
                {!cloudUser && isSupabaseConfigured() && (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogleCloud()}
                    className="min-h-[36px] rounded-xl bg-[#1D4D73] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    {lang === 'th' ? 'เชื่อมต่อ Google / Supabase' : 'Sign In with Google'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void onPushCloud()}
                  className="min-h-[36px] rounded-xl bg-[#114A42] hover:bg-[#0C3832] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {lang === 'th' ? 'อัปโหลดขึ้น Supabase' : 'Push to Supabase'}
                </button>
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void onPullCloud()}
                  className="min-h-[36px] rounded-xl border border-[#1D4D73] bg-white hover:bg-[#ECF6FD] text-[#1D4D73] px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {lang === 'th' ? 'ดึงข้อมูลล่าสุดจากคลาวด์' : 'Pull from Cloud'}
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="block text-xs font-bold text-[#3D322C]">
                {lang === 'th' ? 'เปลี่ยนรหัสเข้าโหมดแอดมิน (4 หลัก)' : 'Change Admin PIN (4 Digits)'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={newAdminPin}
                  onChange={(e) => setNewAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="w-36 rounded-xl border border-[#DFD3C8] px-3 py-2 text-center font-mono font-bold text-base tracking-[0.25em]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!/^\d{4}$/.test(newAdminPin)) {
                      onShowAlert({
                        icon: '🔐',
                        title: lang === 'th' ? 'PIN ต้องมี 4 หลัก' : '4 Digits Required',
                        message: lang === 'th' ? 'กรุณาใส่เลข 4 หลักค่ะ' : 'Admin PIN must be 4 digits.',
                        tone: 'pink',
                      });
                      return;
                    }
                    onUpdateState((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, adminPin: newAdminPin },
                    }));
                    onShowAlert({
                      icon: '✅',
                      title: lang === 'th' ? 'เปลี่ยนรหัสแอดมินแล้ว' : 'Admin PIN Updated',
                      message:
                        lang === 'th'
                          ? `รหัสโหมดแอดมินใหม่คือ ${newAdminPin}`
                          : `New Admin PIN is ${newAdminPin}`,
                      tone: 'mint',
                    });
                  }}
                  className="min-h-[40px] rounded-xl bg-[#4B3573] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  {lang === 'th' ? 'บันทึกรหัสแอดมิน' : 'Save Admin PIN'}
                </button>
              </div>
            </div>
          </div>

          {/* Staff PIN Grid */}
          <div className="rounded-3xl border border-[#E5DDF2] bg-white p-5 space-y-3">
            <h3 className="text-base font-bold text-[#4B3573]">
              {lang === 'th'
                ? '2. จัดการรหัส PIN พนักงาน 4 หลัก'
                : '2. Staff 4-Digit PIN Management'}
            </h3>
            <p className="text-xs text-[#6E5C52]">
              {lang === 'th'
                ? 'แก้ไขรหัส PIN ของพนักงานทั้งหมดจากศูนย์กลางแอดมินที่นี่เท่านั้น'
                : 'Manage all staff 4-digit PINs exclusively from Admin Settings.'}
            </p>
            <div className="space-y-2">
              {state.staff.map((st) => {
                const draft = pinDrafts[st.id] ?? st.pin;
                return (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#EFE7DF] bg-[#FAF8FC] px-3.5 py-2"
                  >
                    <span className="text-sm font-bold text-[#3D322C]">
                      {lang === 'th' ? st.nameTh : st.nameEn}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={draft}
                        onChange={(e) =>
                          setPinDrafts((prev) => ({
                            ...prev,
                            [st.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                          }))
                        }
                        className="w-24 rounded-xl border border-[#DFD3C8] bg-white px-2.5 py-1.5 text-center font-mono text-sm font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!/^\d{4}$/.test(draft)) {
                            onShowAlert({
                              icon: '🔐',
                              title: lang === 'th' ? 'รหัสต้องเป็นเลข 4 หลัก' : '4 Digits Required',
                              message: lang === 'th' ? 'กรุณาใส่เลข 4 หลักค่ะ' : 'PIN must be 4 digits.',
                              tone: 'pink',
                            });
                            return;
                          }
                          const dup = state.staff.find((x) => x.id !== st.id && x.pin === draft);
                          if (dup || draft === state.settings.adminPin) {
                            onShowAlert({
                              icon: '⚠️',
                              title: lang === 'th' ? 'PIN ซ้ำ' : 'Duplicate PIN',
                              message: lang === 'th' ? 'รหัสซ้ำกับผู้อื่นในระบบค่ะ' : 'PIN already in use.',
                              tone: 'pink',
                            });
                            return;
                          }
                          onUpdateState((prev) => ({
                            ...prev,
                            staff: prev.staff.map((item) =>
                              item.id === st.id ? { ...item, pin: draft } : item
                            ),
                          }));
                          onShowAlert({
                            icon: '✅',
                            title: lang === 'th' ? 'บันทึกรหัสพนักงานแล้ว' : 'Staff PIN Saved',
                            message: `${lang === 'th' ? st.nameTh : st.nameEn}: PIN ${draft}`,
                            tone: 'mint',
                          });
                        }}
                        className="min-h-[34px] rounded-xl bg-[#4B3573] text-white px-3 text-xs font-bold cursor-pointer"
                      >
                        {lang === 'th' ? 'บันทึก' : 'Save'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Editable Leave Policy Banner */}
          <div className="lg:col-span-2 rounded-3xl border border-[#F2BAC7] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#8A2945]">
                {lang === 'th'
                  ? '3. แก้ไขข้อความนโยบายการลาหน้าหลัก (4 บรรทัด ไทย / อังกฤษ)'
                  : '3. Edit Home Leave Policy Banner (4 Lines TH / EN)'}
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPolicyThDraft([...DEFAULT_NANNY_POLICY.linesTh]);
                    setPolicyEnDraft([...DEFAULT_NANNY_POLICY.linesEn]);
                  }}
                  className="min-h-[36px] rounded-xl border border-[#DFD3C8] bg-white px-3 text-xs font-bold text-[#6E5C52] cursor-pointer"
                >
                  {lang === 'th' ? 'รีเซ็ตค่าเริ่มต้น' : 'Reset Default'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateState((prev) => ({
                      ...prev,
                      settings: {
                        ...prev.settings,
                        policy: {
                          linesTh: [...policyThDraft],
                          linesEn: [...policyEnDraft],
                        },
                      },
                    }));
                    onShowAlert({
                      icon: '📜',
                      title: lang === 'th' ? 'บันทึกข้อความนโยบายแล้ว' : 'Policy Updated',
                      message:
                        lang === 'th'
                          ? 'อัปเดตข้อความนโยบายหน้าปฏิทินเรียบร้อยแล้วค่ะ'
                          : 'Calendar policy banner has been updated.',
                      tone: 'mint',
                    });
                  }}
                  className="min-h-[36px] rounded-xl bg-[#8A2945] text-white px-4 text-xs font-bold cursor-pointer"
                >
                  {lang === 'th' ? 'บันทึกข้อความนโยบาย' : 'Save Policy'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#5C4E46]">ภาษาไทย (TH)</div>
                {[0, 1, 2, 3].map((idx) => (
                  <input
                    key={`th_${idx}`}
                    type="text"
                    value={policyThDraft[idx] ?? ''}
                    onChange={(e) =>
                      setPolicyThDraft((prev) => {
                        const next = [...prev];
                        next[idx] = e.target.value;
                        return next;
                      })
                    }
                    className="w-full rounded-xl border border-[#DFD3C8] px-3 py-2 text-xs"
                  />
                ))}
              </div>
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#5C4E46]">English (EN)</div>
                {[0, 1, 2, 3].map((idx) => (
                  <input
                    key={`en_${idx}`}
                    type="text"
                    value={policyEnDraft[idx] ?? ''}
                    onChange={(e) =>
                      setPolicyEnDraft((prev) => {
                        const next = [...prev];
                        next[idx] = e.target.value;
                        return next;
                      })
                    }
                    className="w-full rounded-xl border border-[#DFD3C8] px-3 py-2 text-xs"
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Backup / Restore / Safe Clear */}
          <div className="rounded-3xl border border-[#B9E2DA] bg-white p-5 space-y-3">
            <h3 className="text-base font-bold text-[#114A42]">
              {lang === 'th'
                ? '4. สำรองข้อมูล กู้คืน & ล้างประวัติอย่างปลอดภัย'
                : '4. Backup, Restore & Safe History Clear'}
            </h3>
            <p className="text-xs text-[#6E5C52]">
              {lang === 'th'
                ? 'ก่อนล้างประวัติการลงเวลาและวันลา ระบบจะดาวน์โหลดไฟล์สำรอง JSON อัตโนมัติทุกครั้งค่ะ'
                : 'Before clearing logs, the system automatically downloads a full JSON backup first.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadNanny2027JsonBackup(state)}
                className="min-h-[40px] rounded-xl bg-[#114A42] hover:bg-[#0C3832] text-white px-4 py-2 text-xs font-bold cursor-pointer"
              >
                {lang === 'th' ? 'ดาวน์โหลดไฟล์สำรอง (.json)' : 'Download Backup (.json)'}
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="min-h-[40px] rounded-xl border border-[#114A42] bg-white hover:bg-[#EBF9F3] text-[#114A42] px-4 py-2 text-xs font-bold cursor-pointer"
              >
                {lang === 'th' ? 'กู้คืนจากไฟล์ (.json)' : 'Restore from JSON'}
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleRestoreFile(e)}
                className="hidden"
              />
            </div>

            <div className="pt-2 border-t border-[#EFE7DF]">
              {!confirmClearStep ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearStep(true)}
                  className="min-h-[38px] rounded-xl border border-[#EE9CAF] bg-[#FFF0F4] hover:bg-[#FADADD] px-4 py-1.5 text-xs font-bold text-[#8A2945] cursor-pointer"
                >
                  {lang === 'th'
                    ? 'ล้างประวัติลงเวลา & วันลา (สำรองอัตโนมัติก่อนลบ)'
                    : 'Clear Logs & Leave History (Auto-Backup First)'}
                </button>
              ) : (
                <div className="rounded-2xl border border-[#EE9CAF] bg-[#FFF0F4] p-3 space-y-2">
                  <div className="text-xs font-bold text-[#8A2945]">
                    {lang === 'th'
                      ? 'ยืนยันล้างประวัติลงเวลา วันลา และกำหนดการพิเศษ? (ระบบจะดาวน์โหลดไฟล์สำรองให้ทันที)'
                      : 'Confirm clearing clock logs, leaves, and special schedules? (Auto-backup downloads first)'}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        downloadNanny2027JsonBackup(state, 'barnhem_nanny_auto_backup_before_clear');
                        onUpdateState((prev) => ({
                          ...prev,
                          clockLogs: [],
                          leaveEntries: [],
                          specialSchedules: [],
                        }));
                        setConfirmClearStep(false);
                        onShowAlert({
                          icon: '🧹',
                          title: lang === 'th' ? 'สำรองและล้างประวัติแล้ว' : 'Backed Up & Cleared',
                          message:
                            lang === 'th'
                              ? 'ดาวน์โหลดไฟล์สำรองและล้างประวัติเรียบร้อยแล้วค่ะ'
                              : 'Backup downloaded and history cleared.',
                          tone: 'mint',
                        });
                      }}
                      className="min-h-[36px] rounded-xl bg-[#8A2945] text-white px-4 text-xs font-bold cursor-pointer"
                    >
                      {lang === 'th' ? 'ยืนยันสำรอง & ล้างประวัติ' : 'Confirm Backup & Clear'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearStep(false)}
                      className="min-h-[36px] rounded-xl border border-[#DFD3C8] bg-white px-3 text-xs font-semibold cursor-pointer"
                    >
                      {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Test Mode */}
          <div className="rounded-3xl border border-[#DFD3F2] bg-[#FAF7FE] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#4B3573]">
                {lang === 'th'
                  ? '5. โหมดทดสอบวัน–เวลา (Test Mode)'
                  : '5. Date & Time Test Mode'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  onUpdateState((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      testModeEnabled: !prev.settings.testModeEnabled,
                    },
                  }))
                }
                className={`min-h-[36px] rounded-xl px-4 text-xs font-bold cursor-pointer ${
                  state.settings.testModeEnabled
                    ? 'bg-[#4B3573] text-white'
                    : 'border border-[#C9B7E6] bg-white text-[#4B3573]'
                }`}
              >
                {state.settings.testModeEnabled
                  ? lang === 'th'
                    ? 'เปิดทดสอบอยู่ (ON)'
                    : 'Test Mode ON'
                  : lang === 'th'
                  ? 'ปิดอยู่ (OFF)'
                  : 'Test Mode OFF'}
              </button>
            </div>
            <p className="text-xs text-[#6E5C52]">
              {lang === 'th'
                ? 'ใช้จำลองวันและเวลา เพื่อทดสอบการลงเวลาก่อนเข้ากะ 15 นาที เกณฑ์ 8 ชม. หรือการเลื่อนกะเช้าอัตโนมัติค่ะ'
                : 'Simulate any date and time to verify 15-min pre-shift windows, 8h clock-outs, and auto morning shift-up.'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#5C4E46]">
                  {lang === 'th' ? 'วันที่จำลอง' : 'Simulated Date'}
                </label>
                <input
                  type="date"
                  value={state.settings.testDateKey}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, testDateKey: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-[#DFD3F2] bg-white px-3 py-2 text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#5C4E46]">
                  {lang === 'th' ? 'เวลาจำลอง' : 'Simulated Time'}
                </label>
                <input
                  type="time"
                  value={state.settings.testTimeHHMM}
                  onChange={(e) =>
                    onUpdateState((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, testTimeHHMM: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl border border-[#DFD3F2] bg-white px-3 py-2 text-xs font-bold"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
