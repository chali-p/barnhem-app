import React, { useMemo, useState } from 'react';
import {
  Nanny2027State,
  NannyLeaveEntry,
  NannyLeaveType,
} from '../types/nanny2027';
import { Language, ModalAlertPayload } from '../types/barnhem';
import {
  countWorkingDaysExcludingOff,
  DAY_NAMES_SHORT_EN,
  DAY_NAMES_SHORT_TH,
  diffCalendarDays,
  expandDateRangeKeys,
  formatDateKeyLocal,
  formatMinutesToHHMM,
  getEarlyClockInOpenMins,
  getEffectiveDayScheduleForStaff,
  getLeaveTypeLabel,
  getMaxConsecutiveDaysInSameMonth,
  getStaffQuotaSummary,
  NANNY_SHIFT_DEFS,
  parseDateKeyToDate,
} from '../utils/nanny2027Logic';

interface Nanny2027AdvanceLeaveModalProps {
  open: boolean;
  state: Nanny2027State;
  effectiveDateKey: string;
  lang: Language;
  onSubmitRequest: (entry: NannyLeaveEntry) => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
  onClose: () => void;
}

export const Nanny2027AdvanceLeaveModal: React.FC<Nanny2027AdvanceLeaveModalProps> = ({
  open,
  state,
  effectiveDateKey,
  lang,
  onSubmitRequest,
  onShowAlert,
  onClose,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [verifiedStaffId, setVerifiedStaffId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState<'range' | 'multi'>('multi');
  const [rangeStart, setRangeStart] = useState<string>('');
  const [rangeEnd, setRangeEnd] = useState<string>('');
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [leaveType, setLeaveType] = useState<NannyLeaveType>('annual');
  const [reason, setReason] = useState('');

  const effDate = parseDateKeyToDate(effectiveDateKey);
  const [pickerYear, setPickerYear] = useState<number>(effDate.getFullYear());
  const [pickerMonthZero, setPickerMonthZero] = useState<number>(effDate.getMonth());

  const staffMember = verifiedStaffId
    ? state.staff.find((s) => s.id === verifiedStaffId) ?? null
    : null;

  const computedDates = useMemo(() => {
    const raw =
      selectMode === 'range' && rangeStart && rangeEnd
        ? expandDateRangeKeys(rangeStart, rangeEnd)
        : [...selectedDates].sort();
    if (!staffMember) return raw;
    return raw.filter(
      (dk) => parseDateKeyToDate(dk).getDay() !== staffMember.weeklyOffDay
    );
  }, [selectMode, rangeStart, rangeEnd, selectedDates, staffMember]);

  const workingDaysDeducted = staffMember
    ? countWorkingDaysExcludingOff(computedDates, staffMember.weeklyOffDay)
    : 0;

  const earliestDate = computedDates[0] ?? '';
  const advanceNoticeDays = earliestDate
    ? Math.max(0, diffCalendarDays(effectiveDateKey, earliestDate))
    : 0;

  const maxConsecutiveInMonth = getMaxConsecutiveDaysInSameMonth(computedDates);
  const quotaSummary = staffMember
    ? getStaffQuotaSummary(staffMember, state.leaveEntries, parseDateKeyToDate(effectiveDateKey).getFullYear())
    : null;

  if (!open) return null;

  const handleClose = () => {
    setPinInput('');
    setVerifiedStaffId(null);
    setSelectedDates([]);
    setRangeStart('');
    setRangeEnd('');
    setReason('');
    onClose();
  };

  const daysInPickerMonth = new Date(pickerYear, pickerMonthZero + 1, 0).getDate();
  const firstDow = new Date(pickerYear, pickerMonthZero, 1).getDay();
  const cells: Array<{ day: number | null; dateKey: string | null }> = [];
  for (let i = 0; i < firstDow; i += 1) cells.push({ day: null, dateKey: null });
  for (let d = 1; d <= daysInPickerMonth; d += 1) {
    const dk = `${pickerYear}-${String(pickerMonthZero + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ day: d, dateKey: dk });
  }

  const handleTapPickerDate = (dk: string) => {
    if (staffMember && parseDateKeyToDate(dk).getDay() === staffMember.weeklyOffDay) {
      return;
    }
    if (selectMode === 'multi') {
      setSelectedDates((prev) =>
        prev.includes(dk) ? prev.filter((x) => x !== dk) : [...prev, dk].sort()
      );
    } else {
      if (!rangeStart || (rangeStart && rangeEnd)) {
        setRangeStart(dk);
        setRangeEnd('');
      } else {
        setRangeEnd(dk);
      }
    }
  };

  const handleSubmit = () => {
    if (!staffMember) return;
    if (computedDates.length === 0) {
      onShowAlert({
        icon: '📅',
        title: lang === 'th' ? 'กรุณาเลือกวันที่ต้องการลา' : 'Select Leave Dates',
        message:
          lang === 'th'
            ? 'กรุณาแตะเลือกวันลาบนปฏิทินอย่างน้อย 1 วันค่ะ'
            : 'Please pick at least 1 date on the calendar.',
        tone: 'yellow',
      });
      return;
    }
    if (workingDaysDeducted === 0) {
      onShowAlert({
        icon: 'ℹ️',
        title: lang === 'th' ? 'ตรงกับวันหยุดประจำสัปดาห์ทั้งหมด' : 'Selected Dates Are Weekly Off Days',
        message:
          lang === 'th'
            ? 'วันที่เลือกเป็นวันหยุดประจำสัปดาห์ทั้งหมด จึงไม่มีวันทำงานให้แจ้งลาค่ะ'
            : 'All selected dates fall on your weekly day off.',
        tone: 'blue',
      });
      return;
    }
    if (maxConsecutiveInMonth > 14) {
      onShowAlert({
        icon: '⚠️',
        title:
          lang === 'th'
            ? 'เกินเงื่อนไขลาติดต่อกัน 14 วัน/เดือน'
            : 'Exceeds 14 Consecutive Days Rule',
        message:
          lang === 'th'
            ? 'ตามระเบียบ ใน 1 เดือน ไม่สามารถลางานยาวเกิน 14 วันติดต่อกันค่ะ กรุณาปรับช่วงวันลาใหม่'
            : 'Policy allows at most 14 consecutive leave days within a single month.',
        tone: 'pink',
      });
      return;
    }
    if (quotaSummary && workingDaysDeducted > quotaSummary.remaining) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'วันลาเกินโควตาคงเหลือ' : 'Insufficient Leave Quota',
        message:
          lang === 'th'
            ? `วันทำงานที่ขอลา (${workingDaysDeducted} วัน) มากกว่าโควตาคงเหลือ (${quotaSummary.remaining} วัน) ค่ะ`
            : `Requested working days (${workingDaysDeducted}) exceed your remaining quota (${quotaSummary.remaining}).`,
        tone: 'pink',
      });
      return;
    }

    const entry: NannyLeaveEntry = {
      id: `nleave_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      staffId: staffMember.id,
      leaveType,
      dates: computedDates,
      workingDaysDeducted,
      advanceNoticeDays,
      reason: reason.trim(),
      status: 'pending',
      source: 'advance_request',
      requestedAt: new Date().toISOString(),
    };

    onSubmitRequest(entry);
    onShowAlert({
      icon: '✅',
      title:
        lang === 'th'
          ? 'ส่งคำขอแจ้งลาล่วงหน้าเรียบร้อยแล้ว'
          : 'Advance Leave Request Submitted',
      message:
        lang === 'th'
          ? `ส่งคำขอของ ${staffMember.nameTh} (${workingDaysDeducted} วันทำงาน · แจ้งล่วงหน้า ${advanceNoticeDays} วัน) ให้แอดมินพิจารณาแล้วค่ะ`
          : `Submitted ${staffMember.nameEn}'s request (${workingDaysDeducted} workdays · ${advanceNoticeDays}d notice) for admin approval.`,
      tone: 'mint',
    });
    handleClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2E2522]/45 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'th' ? 'แจ้งลาล่วงหน้า' : 'Advance Leave Request'}
    >
      <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-3xl border border-[#E5DDF2] bg-[#FFFDF9] p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[#EFE7DF] pb-3">
          <div>
            <h3 className="text-lg font-bold text-[#4B3573]">
              {lang === 'th' ? 'แบบฟอร์มแจ้งลาล่วงหน้า' : 'Advance Leave Request'}
            </h3>
            <p className="text-xs text-[#6E5C52]">
              {lang === 'th'
                ? 'เลือกวันลาได้ทั้งแบบทีละวันหรือแบบช่วงวัน ระบบหักวันหยุดประจำสัปดาห์ออกให้อัตโนมัติค่ะ'
                : 'Select single days or a date range. Your weekly off day is automatically excluded.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[36px] min-w-[36px] rounded-xl border border-[#EBD8C3] bg-white hover:bg-[#FAF1E4] text-sm font-bold text-[#6E5C52] cursor-pointer"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {!staffMember ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const matched = state.staff.find(
                (s) => s.active !== false && s.pin === pinInput.trim()
              );
              if (!matched) {
                onShowAlert({
                  icon: '🔐',
                  title: lang === 'th' ? 'รหัส PIN ไม่ถูกต้อง' : 'Incorrect PIN',
                  message:
                    lang === 'th'
                      ? 'กรุณาใส่รหัส PIN 4 หลักของพนักงานให้ถูกต้องค่ะ'
                      : 'Please enter a valid 4-digit staff PIN.',
                  tone: 'pink',
                });
                return;
              }
              setVerifiedStaffId(matched.id);
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#3D322C]">
                {lang === 'th'
                  ? 'ใส่รหัส PIN 4 หลักของพนักงานเพื่อยื่นคำขอลา'
                  : 'Enter your 4-digit Staff PIN to request leave'}
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full rounded-2xl border border-[#DFD3F2] bg-white px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.45em] text-[#3D322C]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[42px] rounded-xl border border-[#DFD3C8] bg-white px-4 py-2 text-sm font-semibold text-[#6E5C52] cursor-pointer"
              >
                {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={pinInput.length !== 4}
                className="min-h-[42px] rounded-xl bg-[#4B3573] hover:bg-[#3A275C] text-white px-5 py-2 text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {lang === 'th' ? 'เข้าสู่แบบฟอร์มลา' : 'Continue'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5DDF2] bg-[#FAF7FE] px-4 py-2.5 text-xs">
              <div className="font-bold text-[#4B3573]">
                {lang === 'th' ? staffMember.nameTh : staffMember.nameEn} ·{' '}
                {lang === 'th'
                  ? `วันหยุดประจำ: ${DAY_NAMES_SHORT_TH[staffMember.weeklyOffDay]}`
                  : `Weekly Off: ${DAY_NAMES_SHORT_EN[staffMember.weeklyOffDay]}`}
              </div>
              <div className="font-bold tabular-nums text-[#114A42]">
                {lang === 'th'
                  ? `วันหยุดคงเหลือ ${quotaSummary?.remaining ?? 30} / ${staffMember.annualQuotaDays} วัน`
                  : `Remaining ${quotaSummary?.remaining ?? 30} / ${staffMember.annualQuotaDays} days`}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Mini Calendar Picker */}
              <div className="rounded-2xl border border-[#EFE7DF] bg-white p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl bg-[#F4EFEA] p-0.5 gap-0.5">
                    <button
                      type="button"
                      onClick={() => setSelectMode('multi')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        selectMode === 'multi' ? 'bg-white text-[#4B3573] shadow-2xs' : 'text-[#6E5C52]'
                      }`}
                    >
                      {lang === 'th' ? 'เลือกทีละวัน' : 'Pick Days'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectMode('range')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        selectMode === 'range' ? 'bg-white text-[#4B3573] shadow-2xs' : 'text-[#6E5C52]'
                      }`}
                    >
                      {lang === 'th' ? 'เลือกช่วงวัน' : 'Date Range'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (pickerMonthZero === 0) {
                          setPickerYear((y) => y - 1);
                          setPickerMonthZero(11);
                        } else {
                          setPickerMonthZero((m) => m - 1);
                        }
                      }}
                      className="h-7 w-7 rounded-lg border border-[#E6DCD2] bg-white hover:bg-[#FAF6F2] text-xs font-bold cursor-pointer"
                    >
                      ◀
                    </button>
                    <span className="text-xs font-bold text-[#3D322C] tabular-nums px-1">
                      {pickerYear}-{String(pickerMonthZero + 1).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (pickerMonthZero === 11) {
                          setPickerYear((y) => y + 1);
                          setPickerMonthZero(0);
                        } else {
                          setPickerMonthZero((m) => m + 1);
                        }
                      }}
                      className="h-7 w-7 rounded-lg border border-[#E6DCD2] bg-white hover:bg-[#FAF6F2] text-xs font-bold cursor-pointer"
                    >
                      ▶
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#7B695F]">
                  {(lang === 'th' ? DAY_NAMES_SHORT_TH : DAY_NAMES_SHORT_EN).map((lbl) => (
                    <div key={lbl}>{lbl}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {cells.map((c, idx) => {
                    if (!c.day || !c.dateKey) {
                      return <div key={`empty_${idx}`} className="h-8" />;
                    }
                    const isWeeklyOff =
                      parseDateKeyToDate(c.dateKey).getDay() === staffMember.weeklyOffDay;
                    const isSelected =
                      !isWeeklyOff &&
                      (selectMode === 'multi'
                        ? selectedDates.includes(c.dateKey)
                        : computedDates.includes(c.dateKey) || rangeStart === c.dateKey);
                    return (
                      <button
                        key={c.dateKey}
                        type="button"
                        disabled={isWeeklyOff}
                        aria-disabled={isWeeklyOff}
                        title={
                          isWeeklyOff
                            ? lang === 'th'
                              ? 'วันหยุดประจำสัปดาห์ (กดเลือกไม่ได้ และไม่นับรวมในโควตา 30 วัน)'
                              : 'Weekly Off Day (Not selectable / excluded from 30-day quota)'
                            : undefined
                        }
                        onClick={() => handleTapPickerDate(c.dateKey!)}
                        className={`h-8 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                          isWeeklyOff
                            ? 'bg-[#FAF3F5] text-[#C99BA6] line-through opacity-75 cursor-not-allowed'
                            : isSelected
                            ? 'bg-[#4B3573] text-white cursor-pointer'
                            : 'bg-[#FAF8F5] text-[#3D322C] hover:bg-[#EAE4F2] cursor-pointer'
                        }`}
                      >
                        {c.day}
                      </button>
                    );
                  })}
                </div>
                <div className="text-[11px] text-[#7B695F]">
                  {selectMode === 'range'
                    ? lang === 'th'
                      ? 'แตะวันแรก แล้วแตะวันสุดท้าย (วันหยุดปกติกดไม่ได้ และไม่นับรวมใน 30 วัน)'
                      : 'Tap start and end dates (Weekly Off days are locked & excluded).'
                    : lang === 'th'
                    ? 'แตะวันที่ต้องการลา (วันหยุดปกติกดไม่ได้ และไม่นับรวมใน 30 วัน)'
                    : 'Tap dates to toggle (Weekly Off days are locked & excluded).'}
                </div>
              </div>

              {/* Leave Details & Real-Time Rules Calculation */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#3D322C]">
                    {lang === 'th' ? 'ประเภทการลา' : 'Leave Type'}
                  </label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as NannyLeaveType)}
                    className="w-full min-h-[40px] rounded-xl border border-[#DFD3C8] bg-white px-3 py-2 text-xs font-semibold text-[#3D322C]"
                  >
                    <option value="annual">{getLeaveTypeLabel('annual', lang)}</option>
                    <option value="personal">{getLeaveTypeLabel('personal', lang)}</option>
                    <option value="sick_cert">{getLeaveTypeLabel('sick_cert', lang)}</option>
                    <option value="sick_nocert">{getLeaveTypeLabel('sick_nocert', lang)}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#3D322C]">
                    {lang === 'th' ? 'เหตุผล / หมายเหตุ' : 'Reason / Details'}
                  </label>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={
                      lang === 'th'
                        ? 'ระบุเหตุผลโดยย่อ (เช่น กลับบ้านต่างจังหวัด / นัดแพทย์)'
                        : 'Brief reason...'
                    }
                    className="w-full rounded-xl border border-[#DFD3C8] bg-white px-3 py-2 text-xs text-[#3D322C]"
                  />
                </div>

                <div className="rounded-2xl border border-[#DCEEF8] bg-[#F5FAFF] p-3 text-xs space-y-1 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#5E7487]">
                      {lang === 'th' ? 'วันที่เลือกทั้งหมด:' : 'Selected Days:'}
                    </span>
                    <span className="font-bold text-[#1D4D73]">{computedDates.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5E7487]">
                      {lang === 'th'
                        ? 'หักโควตาวันทำงานจริง (ไม่หัก Off):'
                        : 'Working Days Deducted:'}
                    </span>
                    <span className="font-bold text-[#114A42]">{workingDaysDeducted}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5E7487]">
                      {lang === 'th' ? 'ระยะเวลาแจ้งล่วงหน้า:' : 'Advance Notice:'}
                    </span>
                    <span className="font-bold text-[#4B3573]">
                      {earliestDate
                        ? lang === 'th'
                          ? `แจ้งล่วงหน้า ${advanceNoticeDays} วัน`
                          : `${advanceNoticeDays} day(s)`
                        : '—'}
                    </span>
                  </div>
                </div>

                {maxConsecutiveInMonth > 14 && (
                  <div className="rounded-xl border border-[#EE9CAF] bg-[#FFF0F3] px-3 py-2 text-xs font-bold text-[#8A2945]">
                    {lang === 'th'
                      ? `⚠️ เลือกลาติดต่อกัน ${maxConsecutiveInMonth} วันในเดือนเดียว (เกณฑ์สูงสุด 14 วันติดต่อกัน/เดือน)`
                      : `⚠️ ${maxConsecutiveInMonth} consecutive days in one month exceeds the 14-day limit.`}
                  </div>
                )}

                {computedDates.length >= 2 && advanceNoticeDays < 15 && (
                  <div className="rounded-xl border border-[#F3D19E] bg-[#FFF9EE] px-3 py-2 text-[11px] font-semibold text-[#92580A]">
                    {lang === 'th'
                      ? 'หมายเหตุ: การลาหยุดต่อเนื่องควรแจ้งล่วงหน้าอย่างน้อย 15 วัน (แอดมินจะพิจารณาตามสิทธิ์ลำดับก่อน-หลัง)'
                      : 'Note: Continuous leave normally requires 15+ days advance notice.'}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EFE7DF]">
              <button
                type="button"
                onClick={() => {
                  setVerifiedStaffId(null);
                  setPinInput('');
                }}
                className="min-h-[42px] rounded-xl border border-[#DFD3C8] bg-white px-4 py-2 text-xs font-semibold text-[#6E5C52] cursor-pointer"
              >
                ← {lang === 'th' ? 'เปลี่ยนพนักงาน' : 'Switch Staff'}
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                className="min-h-[44px] rounded-xl bg-[#4B3573] hover:bg-[#3A275C] text-white px-5 py-2 text-sm font-bold cursor-pointer"
              >
                {lang === 'th' ? 'ส่งคำขอแจ้งลาล่วงหน้า' : 'Submit Leave Request'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface Nanny2027WeeklyScheduleModalProps {
  open: boolean;
  state: Nanny2027State;
  anchorDateKey: string;
  lang: Language;
  onClose: () => void;
}

export const Nanny2027WeeklyScheduleModal: React.FC<Nanny2027WeeklyScheduleModalProps> = ({
  open,
  state,
  anchorDateKey,
  lang,
  onClose,
}) => {
  const [weekOffset, setWeekOffset] = useState(0);

  const weekDateKeys = useMemo(() => {
    const base = parseDateKeyToDate(anchorDateKey);
    const dow = base.getDay();
    // Monday-start week
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(base);
    monday.setDate(base.getDate() + diffToMon + weekOffset * 7);
    const list: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      list.push(formatDateKeyLocal(d));
    }
    return list;
  }, [anchorDateKey, weekOffset]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2E2522]/45 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'th' ? 'ตารางกะทำงาน & ไนท์วอชรายสัปดาห์' : 'Weekly Shifts & Night Watch'}
    >
      <div className="w-full max-w-5xl max-h-[90dvh] flex flex-col rounded-3xl border border-[#DFD3F2] bg-[#FFFDF9] shadow-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#EFE7DF] bg-[#F8F5FE]">
          <div>
            <h3 className="text-lg font-bold text-[#4B3573]">
              {lang === 'th'
                ? 'ตารางกะทำงาน & ไนท์วอชรายสัปดาห์'
                : 'Weekly Shift & Night Watch Schedule'}
            </h3>
            <p className="text-xs text-[#6E5C52]">
              {lang === 'th'
                ? 'ตารางกะหมุนเวียน (ไม่รวมขับรถ) · เข้างานปกติเปิดลงเวลาก่อน 15 นาทีทุกคน · วันปิดเทอม/หยุดเรียน กะ A (05:30) ปรับเป็น กะ B (07:00)'
                : 'Rotating shifts (excluding driving) · Regular clock-in opens 15 min early for everyone · School breaks move Shift A (05:30) to B (07:00).'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 1)}
              className="min-h-[36px] rounded-xl border border-[#DFD3F2] bg-white px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              ◀ {lang === 'th' ? 'สัปดาห์ก่อน' : 'Prev'}
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="min-h-[36px] rounded-xl border border-[#DFD3F2] bg-white px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              {lang === 'th' ? 'สัปดาห์นี้' : 'This Week'}
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              className="min-h-[36px] rounded-xl border border-[#DFD3F2] bg-white px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              {lang === 'th' ? 'ถัดไป' : 'Next'} ▶
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] rounded-xl border border-[#DFD3F2] bg-white text-sm font-bold text-[#4B3573] cursor-pointer"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap gap-3 text-xs text-[#5C4E46]">
            {(['A', 'B', 'C', 'D'] as const).map((code) => {
              const def = NANNY_SHIFT_DEFS[code];
              const earlyHHMM = formatMinutesToHHMM(getEarlyClockInOpenMins(code));
              return (
                <div
                  key={code}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-bold tabular-nums"
                  style={{ backgroundColor: def.badgeBg, color: def.badgeText }}
                >
                  <span>{lang === 'th' ? def.labelTh : def.labelEn}</span>
                  <span>·</span>
                  <span>{def.timeRange}</span>
                  <span className="opacity-80">
                    ({lang === 'th' ? `เปิด ${earlyHHMM}` : `Open ${earlyHHMM}`})
                  </span>
                </div>
              );
            })}
            <div className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-bold tabular-nums bg-[#F3EEFE] text-[#4B3573] border border-[#D8CDF6]">
              <span>🌙 {lang === 'th' ? 'ไนท์วอช' : 'Night Watch'}</span>
              <span>·</span>
              <span>01:00–03:00</span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#EFE7DF] bg-white">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#FAF6F2] border-b border-[#EFE7DF] text-[#5C4E46]">
                  <th className="py-3 px-3 font-bold whitespace-nowrap">
                    {lang === 'th' ? 'พนักงาน' : 'Staff'}
                  </th>
                  {weekDateKeys.map((dk) => {
                    const d = parseDateKeyToDate(dk);
                    const dow = d.getDay();
                    const isToday = dk === anchorDateKey;
                    return (
                      <th
                        key={dk}
                        className={`py-3 px-2.5 font-bold whitespace-nowrap text-center tabular-nums ${
                          isToday ? 'bg-[#FFF0F4] text-[#8A2945]' : ''
                        }`}
                      >
                        <div>
                          {lang === 'th' ? DAY_NAMES_SHORT_TH[dow] : DAY_NAMES_SHORT_EN[dow]} {dk.slice(5)}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECE6]">
                {state.staff
                  .filter((s) => s.active !== false)
                  .map((staff) => (
                    <tr key={staff.id}>
                      <td className="py-3 px-3 font-bold text-[#3D322C] whitespace-nowrap">
                        <div>{lang === 'th' ? staff.nameTh : staff.nameEn}</div>
                        <div className="text-[11px] font-normal text-[#7B695F]">
                          {lang === 'th'
                            ? `หยุด ${DAY_NAMES_SHORT_TH[staff.weeklyOffDay]} · 🌙 ${
                                staff.nightWatchDays.map((d) => DAY_NAMES_SHORT_TH[d]).join(', ') || '—'
                              }`
                            : `Off ${DAY_NAMES_SHORT_EN[staff.weeklyOffDay]} · 🌙 ${
                                staff.nightWatchDays.map((d) => DAY_NAMES_SHORT_EN[d]).join(', ') || '—'
                              }`}
                        </div>
                      </td>
                      {weekDateKeys.map((dk) => {
                        const dayRows = getEffectiveDayScheduleForStaff(state, dk);
                        const item = dayRows.find((r) => r.staff.id === staff.id);
                        if (!item) return <td key={dk} className="p-2 text-center">—</td>;

                        if (item.status === 'off') {
                          return (
                            <td key={dk} className="p-2 text-center align-top bg-[#FAF8F6]">
                              <div className="font-bold text-[#9B897E]">Off</div>
                              <div className="text-[10px] text-[#9B897E]">
                                {lang === 'th' ? 'วันหยุด' : 'Weekly Off'}
                              </div>
                            </td>
                          );
                        }

                        if (item.leaveEntry) {
                          const colorClass =
                            item.leaveEntry.status === 'admin_direct'
                              ? 'text-sky-700'
                              : item.leaveEntry.status === 'pending'
                              ? 'text-amber-600'
                              : 'text-emerald-700';
                          return (
                            <td key={dk} className="p-2 text-center align-top">
                              <div className={`font-bold ${colorClass}`}>
                                {lang === 'th' ? 'ลา' : 'Leave'}
                              </div>
                              <div className={`text-[10px] tabular-nums ${colorClass}`}>
                                {lang === 'th'
                                  ? `แจ้งล่วงหน้า ${item.leaveEntry.advanceNoticeDays} วัน`
                                  : `Notice ${item.leaveEntry.advanceNoticeDays}d`}
                              </div>
                            </td>
                          );
                        }

                        const def = NANNY_SHIFT_DEFS[item.effectiveShift];
                        return (
                          <td key={dk} className="p-2 text-center align-top">
                            <div
                              className="inline-block rounded-md px-2 py-0.5 font-bold tabular-nums"
                              style={{ backgroundColor: def.badgeBg, color: def.badgeText }}
                            >
                              {lang === 'th' ? `กะ ${item.effectiveShift}` : `Shift ${item.effectiveShift}`}
                            </div>
                            <div className="text-[10px] text-[#6E5C52] tabular-nums mt-0.5">
                              {def.timeRange}
                            </div>
                            {item.promotedToEarlyShift && (
                              <div className="text-[10px] font-bold text-[#8A2945] mt-0.5">
                                {lang === 'th' ? `${item.baseShift}→A เช้าอัตโนมัติ` : `${item.baseShift}→A Auto`}
                              </div>
                            )}
                            {item.isNightWatch && (
                              <div className="text-[10px] font-bold text-[#4B3573] mt-0.5 tabular-nums">
                                🌙 {lang === 'th' ? 'ไนท์วอช (01:00–03:00)' : 'Night Watch (01:00–03:00)'}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
