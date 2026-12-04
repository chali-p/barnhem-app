import React, { useEffect, useMemo, useState } from 'react';
import {
  Nanny2027State,
  NannyClockRecord,
  NannyShiftCode,
} from '../types/nanny2027';
import { Language } from '../types/barnhem';
import {
  exportClockLogsToXlsx,
  formatMinutesToHHMM,
  getActiveDailySecretCode,
  getEarlyClockInOpenMins,
  getEffectiveDayScheduleForStaff,
  NANNY_SHIFT_DEFS,
} from '../utils/nanny2027Logic';
import {
  getBangkokTimeParts,
  getVerifiedEpochNow,
  isWithinNightWatchWindow,
  syncVerifiedServerTime,
  VerifiedServerTimeSync,
} from '../utils/serverTime';
import { formatDigitalClock, formatReadableDate, getDateKey } from '../utils/timeRules';
import { ModalAlertPayload } from '../types/barnhem';
import { CameraLensIcon } from './TimestampCameraModal';

interface Nanny2027ClockInOutModalProps {
  open: boolean;
  state: Nanny2027State;
  effectiveDateKey: string;
  effectiveHHMM: string;
  effectiveMinutes: number;
  lang: Language;
  onClockIn: (payload: {
    staffId: string;
    shift: NannyShiftCode;
    note: string;
    usedEarlyInCode: boolean;
  }) => void;
  onClockOut: (payload: {
    logId: string;
    note: string;
    usedEarlyOutCode: boolean;
  }) => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
  onOpenTimestampCamera?: (staff: { id: string; nickname: string; emoji: string }) => void;
  onClose: () => void;
}

export const Nanny2027ClockInOutModal: React.FC<Nanny2027ClockInOutModalProps> = ({
  open,
  state,
  effectiveDateKey,
  effectiveHHMM,
  effectiveMinutes,
  lang,
  onClockIn,
  onClockOut,
  onShowAlert,
  onOpenTimestampCamera,
  onClose,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [verifiedStaffId, setVerifiedStaffId] = useState<string | null>(null);
  const [secretCodeInput, setSecretCodeInput] = useState('');
  const [noteInput, setNoteInput] = useState('');

  const todaySchedule = useMemo(
    () => getEffectiveDayScheduleForStaff(state, effectiveDateKey),
    [state, effectiveDateKey]
  );

  if (!open) return null;

  const verifiedEntry = verifiedStaffId
    ? todaySchedule.find((item) => item.staff.id === verifiedStaffId) ?? null
    : null;

  const existingLog = verifiedStaffId
    ? state.clockLogs.find(
        (l) => l.dateKey === effectiveDateKey && l.staffId === verifiedStaffId
      ) ?? null
    : null;

  const activeDailyCode = getActiveDailySecretCode(state.settings, effectiveDateKey);

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.trim();
    const matched = state.staff.find((s) => s.active !== false && s.pin === clean);
    if (!matched) {
      onShowAlert({
        icon: '🔐',
        title: lang === 'th' ? 'รหัส PIN ไม่ถูกต้อง' : 'Incorrect Staff PIN',
        message:
          lang === 'th'
            ? 'กรุณาใส่รหัส PIN 4 หลักของพนักงานให้ถูกต้องค่ะ'
            : 'Please enter a valid 4-digit staff PIN.',
        tone: 'pink',
      });
      return;
    }
    setVerifiedStaffId(matched.id);
    const existing = state.clockLogs.find(
      (l) => l.dateKey === effectiveDateKey && l.staffId === matched.id
    );
    setNoteInput(existing?.note ?? '');
    setSecretCodeInput('');
  };

  const resetAndClose = () => {
    setPinInput('');
    setVerifiedStaffId(null);
    setSecretCodeInput('');
    setNoteInput('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2E2522]/45 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'th' ? 'ลงเวลาเข้า-ออกงาน' : 'Staff Clock In / Out'}
    >
      <div className="w-full max-w-lg rounded-3xl border border-[#F0D9DF] bg-[#FFFDF9] p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[#F3E8E2] pb-3">
          <div>
            <h3 className="text-lg font-bold text-[#3D322C]">
              {lang === 'th'
                ? 'ลงเวลาเข้า–ออกงานวันนี้'
                : 'Today’s Staff Clock In / Out'}
            </h3>
            <p className="text-xs text-[#7B695F] tabular-nums mt-0.5">
              {effectiveDateKey} · {lang === 'th' ? 'เวลาปัจจุบัน' : 'Current Time'}:{' '}
              <span className="font-bold text-[#3D322C]">{effectiveHHMM}</span>
              {state.settings.testModeEnabled && (
                <span className="ml-2 font-semibold text-[#7C3AED]">
                  ({lang === 'th' ? 'โหมดทดสอบ' : 'Test Mode'})
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="min-h-[36px] min-w-[36px] rounded-xl border border-[#EBD8C3] bg-white hover:bg-[#FAF1E4] text-sm font-bold text-[#6E5C52] cursor-pointer"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {!verifiedEntry ? (
          <form onSubmit={handleVerifyPin} className="space-y-4">
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#3D322C]">
                {lang === 'th'
                  ? 'ใส่รหัส PIN ส่วนตัว 4 หลักของพนักงาน'
                  : 'Enter your 4-digit personal Staff PIN'}
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full rounded-2xl border border-[#E5D3C7] bg-white px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.45em] text-[#3D322C] focus:outline-none focus:ring-2 focus:ring-[#F3B7C0]"
              />
              <div className="rounded-2xl border border-[#C9E7DE] bg-[#F2FBF7] px-3.5 py-2.5 text-xs text-[#114A42] leading-relaxed tabular-nums">
                {lang === 'th'
                  ? '⏰ สำหรับคนที่เข้างานปกติ ระบบเปิดเวลาเข้างานล่วงหน้า 15 นาทีทุกคน (กะ A 05:15 · กะ B 06:45 · กะ C 08:45 · กะ D 14:45 น.)'
                  : '⏰ For regular shifts, clock-in opens 15 min early for everyone (Shift A 05:15 · B 06:45 · C 08:45 · D 14:45).'}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={resetAndClose}
                className="min-h-[42px] rounded-xl border border-[#E5D3C7] bg-white hover:bg-[#FAF1E4] px-4 py-2 text-sm font-semibold text-[#6E5C52] cursor-pointer"
              >
                {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={pinInput.length !== 4}
                className="min-h-[42px] rounded-xl bg-[#8A2945] hover:bg-[#701F37] text-white px-5 py-2 text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {lang === 'th' ? 'ยืนยัน PIN' : 'Verify PIN'}
              </button>
            </div>
          </form>
        ) : (
          (() => {
            const shiftDef = NANNY_SHIFT_DEFS[verifiedEntry.effectiveShift];
            const earliestInMins = getEarlyClockInOpenMins(verifiedEntry.effectiveShift);
            const earlyOpenHHMM = formatMinutesToHHMM(earliestInMins);
            const shiftStartHHMM = formatMinutesToHHMM(shiftDef.startMins);
            const isWithinNormalIn = effectiveMinutes >= earliestInMins;
            const elapsedWorkedMins = existingLog
              ? effectiveMinutes - existingLog.clockInMinutes
              : 0;
            const hasWorkedFull8Hours = elapsedWorkedMins >= 8 * 60;
            const isDayOffOrLeave = verifiedEntry.status !== 'working';

            return (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#E5EEF6] bg-[#F7FBFF] p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-base font-bold text-[#1D4D73]">
                      {lang === 'th' ? verifiedEntry.staff.nameTh : verifiedEntry.staff.nameEn}
                    </span>
                    <span
                      className="rounded-lg px-2.5 py-0.5 text-xs font-bold tabular-nums"
                      style={{
                        backgroundColor: shiftDef.badgeBg,
                        color: shiftDef.badgeText,
                      }}
                    >
                      {lang === 'th' ? shiftDef.labelTh : shiftDef.labelEn} · {shiftDef.timeRange}
                    </span>
                  </div>
                  {verifiedEntry.promotedToEarlyShift && (
                    <div className="text-xs font-semibold text-[#8A2945]">
                      {lang === 'th'
                        ? `↑ เลื่อนเข้ากะเช้า (กะ A: 05:30–13:30) อัตโนมัติแทนผู้ลา/วันหยุด`
                        : `↑ Auto-promoted to Early Shift A (05:30–13:30) to cover leave/off`}
                    </div>
                  )}
                  {isDayOffOrLeave && (
                    <div className="text-xs font-semibold text-amber-700">
                      {lang === 'th'
                        ? 'หมายเหตุ: วันนี้ตรงกับวันหยุดประจำสัปดาห์หรือวันลาของคุณ (ยังสามารถลงเวลาได้หากมาปฏิบัติงาน)'
                        : 'Note: Today is marked as your weekly off or leave day.'}
                    </div>
                  )}
                </div>

                {onOpenTimestampCamera && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenTimestampCamera({
                        id: verifiedEntry.staff.id,
                        nickname:
                          lang === 'th' ? verifiedEntry.staff.nameTh : verifiedEntry.staff.nameEn,
                        emoji: verifiedEntry.isNightWatch ? '🌙' : '👩‍🏫',
                      })
                    }
                    className="w-full rounded-2xl border-2 border-[#E6B3C2] bg-gradient-to-r from-[#FFF9FA] via-[#FFFDF9] to-[#F5EFFC] hover:from-[#FFF0F4] hover:to-[#EDE4FA] p-2.5 pr-3.5 flex items-center justify-between gap-3 cursor-pointer shadow-[0_3px_0_#E6B8C6] active:translate-y-[1px] active:shadow-none transition-all group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="relative w-11 h-11 rounded-full border-[3px] border-[#F2C7D4] bg-white p-0.5 shadow-sm flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <span className="w-full h-full rounded-full bg-gradient-to-br from-[#C03E62] to-[#8A2945] flex items-center justify-center text-white">
                          <CameraLensIcon className="w-5 h-5" />
                        </span>
                        <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#34D399] border-2 border-white" />
                      </span>
                      <div className="text-left min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold text-[#8A2945] truncate">
                          {lang === 'th'
                            ? 'เปิดกล้อง Time Stamp ถ่ายภาพ'
                            : 'Open Time Stamp Camera'}
                        </div>
                        <div className="text-[11px] font-semibold text-[#7B695F] truncate">
                          {lang === 'th'
                            ? 'ประดับกรอบ & ลายน้ำ Barnhem Nanny อัตโนมัติ'
                            : 'Auto Barnhem Nanny Frame & Watermark'}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-xl bg-[#8A2945] text-white px-3 py-1.5 text-[11px] font-extrabold shrink-0">
                      {lang === 'th' ? 'เปิดกล้อง' : 'Camera'}
                    </span>
                  </button>
                )}

                {!existingLog ? (
                  <div className="space-y-3">
                    {verifiedEntry.status === 'working' && isWithinNormalIn && (
                      <div className="rounded-2xl border border-[#BFE6D7] bg-[#F2FBF7] px-3.5 py-2.5 text-xs font-bold text-[#114A42] tabular-nums">
                        {lang === 'th'
                          ? `✓ เปิดเวลาเข้างานปกติแล้ว (เปิดก่อนเวลาเข้ากะ ${shiftStartHHMM} น. 15 นาที ตั้งแต่ ${earlyOpenHHMM} น.)`
                          : `✓ Regular clock-in open (opens 15 min before ${shiftStartHHMM} at ${earlyOpenHHMM}).`}
                      </div>
                    )}

                    {!isWithinNormalIn && (
                      <div className="rounded-2xl border border-[#F3C5A2] bg-[#FFF8F1] p-3.5 space-y-2">
                        <div className="text-xs font-bold text-[#9A4B16] tabular-nums">
                          {lang === 'th'
                            ? `ยังไม่ถึงเวลาเปิดลงเวลา (เข้างานปกติเปิดก่อนเข้ากะ 15 นาที เวลา ${earlyOpenHHMM} น.)`
                            : `Early clock-in for regular shifts opens 15 min before shift (${earlyOpenHHMM}).`}
                        </div>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={secretCodeInput}
                          onChange={(e) =>
                            setSecretCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder={
                            lang === 'th'
                              ? 'ใส่รหัสฉุกเฉินรายวัน 4 หลักจากแอดมิน (ถ้ามี)'
                              : 'Enter 4-digit daily admin code'
                          }
                          className="w-full rounded-xl border border-[#E7C2A3] bg-white px-3 py-2 text-sm font-mono font-bold text-[#3D322C]"
                        />
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#5C4E46]">
                        {lang === 'th' ? 'หมายเหตุ (ถ้ามี)' : 'Note (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder={
                          lang === 'th'
                            ? 'เช่น เข้าเวรเช้า, แทนกะ, หมายเหตุเพิ่มเติม'
                            : 'e.g., Covering morning shift'
                        }
                        className="w-full rounded-xl border border-[#E5D3C7] bg-white px-3 py-2 text-sm text-[#3D322C]"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setVerifiedStaffId(null);
                          setPinInput('');
                        }}
                        className="min-h-[42px] rounded-xl border border-[#E5D3C7] bg-white hover:bg-[#FAF1E4] px-3.5 py-2 text-xs font-semibold text-[#6E5C52] cursor-pointer"
                      >
                        ← {lang === 'th' ? 'เปลี่ยนผู้ใช้' : 'Switch Staff'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!isWithinNormalIn) {
                            if (!activeDailyCode || secretCodeInput.trim() !== activeDailyCode) {
                              onShowAlert({
                                icon: '⏰',
                                title:
                                  lang === 'th'
                                    ? 'ยังไม่ถึงเวลาเข้างาน'
                                    : 'Too Early to Clock In',
                                message:
                                  lang === 'th'
                                    ? 'กดเข้างานได้ก่อนเข้ากะ 15 นาที หรือกรอกรหัสฉุกเฉินรายวัน 4 หลักจากแอดมินให้ถูกต้องค่ะ'
                                    : 'Clock-in opens 15 min before shift, or requires today’s 4-digit admin code.',
                                tone: 'yellow',
                              });
                              return;
                            }
                          }
                          onClockIn({
                            staffId: verifiedEntry.staff.id,
                            shift: verifiedEntry.effectiveShift,
                            note: noteInput.trim(),
                            usedEarlyInCode: !isWithinNormalIn,
                          });
                          resetAndClose();
                        }}
                        className="min-h-[44px] rounded-xl bg-[#114A42] hover:bg-[#0C3832] text-white px-5 py-2 text-sm font-bold cursor-pointer"
                      >
                        {lang === 'th' ? `กดเข้างาน (${effectiveHHMM})` : `Clock In (${effectiveHHMM})`}
                      </button>
                    </div>
                  </div>
                ) : !existingLog.clockOutTime ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-[#BFE6D7] bg-[#F2FBF7] p-3.5 text-xs space-y-1">
                      <div className="font-bold text-[#114A42] tabular-nums">
                        {lang === 'th'
                          ? `เข้างานแล้ววันนี้เมื่อเวลา ${existingLog.clockInTime} น. (กะ ${existingLog.shift})`
                          : `Clocked in today at ${existingLog.clockInTime} (Shift ${existingLog.shift})`}
                      </div>
                      <div className="text-[#2E6257] tabular-nums">
                        {lang === 'th'
                          ? `ปฏิบัติงานมาแล้ว ${Math.max(0, Math.floor(elapsedWorkedMins / 60))} ชม. ${Math.max(
                              0,
                              elapsedWorkedMins % 60
                            )} นาที / เกณฑ์ 8 ชม.`
                          : `Worked ${Math.max(0, Math.floor(elapsedWorkedMins / 60))}h ${Math.max(
                              0,
                              elapsedWorkedMins % 60
                            )}m / 8h target`}
                      </div>
                    </div>

                    {!hasWorkedFull8Hours && (
                      <div className="rounded-2xl border border-[#F3C5A2] bg-[#FFF8F1] p-3.5 space-y-2">
                        <div className="text-xs font-bold text-[#9A4B16]">
                          {lang === 'th'
                            ? 'ยังไม่ครบ 8 ชั่วโมงเต็ม — หากต้องการออกก่อนเวลา กรุณาใส่รหัสรายวันจากแอดมินและระบุหมายเหตุ'
                            : 'Less than 8 hours worked — enter today’s admin code and a note for early clock-out.'}
                        </div>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={secretCodeInput}
                          onChange={(e) =>
                            setSecretCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder={
                            lang === 'th'
                              ? 'รหัสออกก่อนเวลารายวัน 4 หลักจากแอดมิน'
                              : '4-digit daily admin code'
                          }
                          className="w-full rounded-xl border border-[#E7C2A3] bg-white px-3 py-2 text-sm font-mono font-bold text-[#3D322C]"
                        />
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#5C4E46]">
                        {lang === 'th' ? 'หมายเหตุการออกงาน' : 'Clock-Out Note'}
                      </label>
                      <input
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder={
                          lang === 'th'
                            ? 'เช่น ส่งมอบเวรเรียบร้อย, ออกก่อนเวลาเนื่องจาก...'
                            : 'e.g., Shift handover completed'
                        }
                        className="w-full rounded-xl border border-[#E5D3C7] bg-white px-3 py-2 text-sm text-[#3D322C]"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setVerifiedStaffId(null);
                          setPinInput('');
                        }}
                        className="min-h-[42px] rounded-xl border border-[#E5D3C7] bg-white hover:bg-[#FAF1E4] px-3.5 py-2 text-xs font-semibold text-[#6E5C52] cursor-pointer"
                      >
                        ← {lang === 'th' ? 'เปลี่ยนผู้ใช้' : 'Switch Staff'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!hasWorkedFull8Hours) {
                            if (!activeDailyCode || secretCodeInput.trim() !== activeDailyCode) {
                              onShowAlert({
                                icon: '🔐',
                                title:
                                  lang === 'th'
                                    ? 'ยังไม่ครบ 8 ชั่วโมง'
                                    : 'Under 8 Working Hours',
                                message:
                                  lang === 'th'
                                    ? 'ต้องทำงานครบ 8 ชั่วโมง หรือใส่รหัสประจำวันจากแอดมินเพื่อออกก่อนเวลาค่ะ'
                                    : 'You must complete 8 hours or enter today’s admin daily code to clock out early.',
                                tone: 'yellow',
                              });
                              return;
                            }
                            if (!noteInput.trim()) {
                              onShowAlert({
                                icon: '📝',
                                title: lang === 'th' ? 'กรุณาระบุหมายเหตุ' : 'Note Required',
                                message:
                                  lang === 'th'
                                    ? 'กรุณาระบุหมายเหตุเหตุผลการออกก่อนเวลาด้วยค่ะ'
                                    : 'Please enter a note explaining early clock-out.',
                                tone: 'yellow',
                              });
                              return;
                            }
                          }
                          onClockOut({
                            logId: existingLog.id,
                            note: noteInput.trim(),
                            usedEarlyOutCode: !hasWorkedFull8Hours,
                          });
                          resetAndClose();
                        }}
                        className="min-h-[44px] rounded-xl bg-[#8A2945] hover:bg-[#701F37] text-white px-5 py-2 text-sm font-bold cursor-pointer"
                      >
                        {lang === 'th' ? `กดออกงาน (${effectiveHHMM})` : `Clock Out (${effectiveHHMM})`}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-[#DFD3F2] bg-[#F9F6FD] p-4 text-sm text-[#4B3573] space-y-1 tabular-nums">
                      <div className="font-bold">
                        {lang === 'th'
                          ? 'ลงเวลาเข้าและออกงานครบเรียบร้อยแล้ววันนี้'
                          : 'Completed Clock In & Clock Out for Today'}
                      </div>
                      <div className="text-xs">
                        {lang === 'th' ? 'เข้างาน:' : 'In:'} {existingLog.clockInTime} ·{' '}
                        {lang === 'th' ? 'ออกงาน:' : 'Out:'} {existingLog.clockOutTime}
                      </div>
                      {existingLog.note && (
                        <div className="text-xs text-[#6E5C52]">
                          {lang === 'th' ? 'หมายเหตุ:' : 'Note:'} {existingLog.note}
                        </div>
                      )}
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={resetAndClose}
                        className="min-h-[40px] rounded-xl bg-[#3D322C] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        {lang === 'th' ? 'ปิดหน้าต่าง' : 'Close'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
};

interface Nanny2027ClockHistoryModalProps {
  open: boolean;
  state: Nanny2027State;
  selectedMonthKey: string; // YYYY-MM
  lang: Language;
  onClose: () => void;
}

export const Nanny2027ClockHistoryModal: React.FC<Nanny2027ClockHistoryModalProps> = ({
  open,
  state,
  selectedMonthKey,
  lang,
  onClose,
}) => {
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [staffFilter, setStaffFilter] = useState<string>('all');

  const staffMap = useMemo(
    () => new Map(state.staff.map((s) => [s.id, s])),
    [state.staff]
  );

  const filteredLogs: NannyClockRecord[] = useMemo(() => {
    return state.clockLogs
      .filter((log) => {
        if (scope === 'month' && !log.dateKey.startsWith(selectedMonthKey)) return false;
        if (staffFilter !== 'all' && log.staffId !== staffFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
        return b.clockInTime.localeCompare(a.clockInTime);
      });
  }, [state.clockLogs, scope, selectedMonthKey, staffFilter]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2E2522]/45 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'th' ? 'ประวัติบันทึกเข้า-ออกงาน' : 'Clock In / Out History'}
    >
      <div className="w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-3xl border border-[#D8E7F3] bg-[#FFFDF9] shadow-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#EFE7DF] bg-[#F7FBFF]">
          <div>
            <h3 className="text-lg font-bold text-[#1D4D73]">
              {lang === 'th'
                ? 'บันทึกเข้า–ออกงานพนักงาน (ไม่รวมรายการลา)'
                : 'Staff Clock In / Out History (Attendance Only)'}
            </h3>
            <p className="text-xs text-[#5E7487] tabular-nums">
              {lang === 'th'
                ? `ทั้งหมด ${filteredLogs.length} รายการ`
                : `${filteredLogs.length} record(s)`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportClockLogsToXlsx(
                  filteredLogs,
                  state.staff,
                  lang,
                  scope === 'month' ? selectedMonthKey : 'all'
                )
              }
              className="min-h-[38px] rounded-xl bg-[#114A42] hover:bg-[#0C3832] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {lang === 'th' ? 'ส่งออก Excel (.xlsx)' : 'Export Excel (.xlsx)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] rounded-xl border border-[#DCE6EE] bg-white hover:bg-[#F3F8FC] text-sm font-bold text-[#4B6173] cursor-pointer"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#EFE7DF] bg-white">
          <div className="inline-flex rounded-xl bg-[#F4EFEA] p-1 gap-1">
            <button
              type="button"
              onClick={() => setScope('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                scope === 'month'
                  ? 'bg-white text-[#1D4D73] shadow-2xs'
                  : 'text-[#6E5C52] hover:text-[#3D322C]'
              }`}
            >
              {lang === 'th' ? `เดือน ${selectedMonthKey}` : `Month ${selectedMonthKey}`}
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                scope === 'all'
                  ? 'bg-white text-[#1D4D73] shadow-2xs'
                  : 'text-[#6E5C52] hover:text-[#3D322C]'
              }`}
            >
              {lang === 'th' ? 'ทั้งหมดทุกเดือน' : 'All Months'}
            </button>
          </div>

          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            aria-label={lang === 'th' ? 'กรองรายบุคคล' : 'Filter by staff'}
            className="min-h-[38px] rounded-xl border border-[#DFD3C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#3D322C]"
          >
            <option value="all">
              {lang === 'th' ? 'พนักงานทุกคน' : 'All Staff Members'}
            </option>
            {state.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'th' ? s.nameTh : s.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-auto p-4 sm:p-5">
          {filteredLogs.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#7B695F]">
              {lang === 'th'
                ? 'ยังไม่มีข้อมูลลงเวลาเข้า–ออกงานในช่วงที่เลือกค่ะ'
                : 'No clock-in / clock-out records in this range.'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#EFE7DF] bg-white">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-[#FAF6F2] border-b border-[#EFE7DF] text-[#5C4E46]">
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">
                      {lang === 'th' ? 'วันที่' : 'Date'}
                    </th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">
                      {lang === 'th' ? 'ชื่อพนักงาน' : 'Staff'}
                    </th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">
                      {lang === 'th' ? 'กะ' : 'Shift'}
                    </th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">
                      {lang === 'th' ? 'เวลาเข้างาน' : 'Clock In'}
                    </th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">
                      {lang === 'th' ? 'เวลาออกงาน' : 'Clock Out'}
                    </th>
                    <th className="py-2.5 px-3 font-bold">
                      {lang === 'th' ? 'หมายเหตุ' : 'Note'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECE6]">
                  {filteredLogs.map((log) => {
                    const st = staffMap.get(log.staffId);
                    const shiftDef = NANNY_SHIFT_DEFS[log.shift];
                    return (
                      <tr key={log.id} className="hover:bg-[#FFFDF9]">
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[#3D322C] whitespace-nowrap">
                          {log.dateKey}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#3D322C] whitespace-nowrap">
                          {st ? (lang === 'th' ? st.nameTh : st.nameEn) : log.staffId}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className="inline-block rounded-md px-2 py-0.5 text-xs font-bold tabular-nums"
                            style={{
                              backgroundColor: shiftDef.badgeBg,
                              color: shiftDef.badgeText,
                            }}
                          >
                            {log.shift} ({shiftDef.timeRange})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                          {log.clockInTime}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-[#8A2945] whitespace-nowrap">
                          {log.clockOutTime || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#6E5C52]">
                          {log.note || '—'}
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
    </div>
  );
};

interface Nanny2027NightWatchPinModalProps {
  open: boolean;
  state: Nanny2027State;
  testOverrideDate?: Date | null;
  lang: Language;
  onVerifiedOpenNightWatchCamera: (staff: {
    id: string;
    nickname: string;
    emoji: string;
  }) => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
  onClose: () => void;
}

export const Nanny2027NightWatchPinModal: React.FC<Nanny2027NightWatchPinModalProps> = ({
  open,
  state,
  testOverrideDate = null,
  lang,
  onVerifiedOpenNightWatchCamera,
  onShowAlert,
  onClose,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [overrideCodeInput, setOverrideCodeInput] = useState('');
  const [serverSync, setServerSync] = useState<VerifiedServerTimeSync | null>(null);
  const [syncingTime, setSyncingTime] = useState(false);
  const [perfTick, setPerfTick] = useState<number>(() =>
    typeof performance !== 'undefined' ? performance.now() : 0
  );

  useEffect(() => {
    if (!open) return;
    setPinInput('');
    setOverrideCodeInput('');
    setPerfTick(typeof performance !== 'undefined' ? performance.now() : 0);

    let cancelled = false;
    if (!testOverrideDate) {
      setSyncingTime(true);
      void syncVerifiedServerTime().then((res) => {
        if (!cancelled) {
          setServerSync(res);
          setSyncingTime(false);
          setPerfTick(typeof performance !== 'undefined' ? performance.now() : 0);
        }
      });
    }

    const timer = window.setInterval(() => {
      setPerfTick(typeof performance !== 'undefined' ? performance.now() : 0);
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, testOverrideDate]);

  const timeInfo = useMemo(() => {
    void perfTick;
    if (testOverrideDate) {
      return {
        dateKey: getDateKey(testOverrideDate),
        hhmmss: formatDigitalClock(testOverrideDate),
        readableDate: formatReadableDate(testOverrideDate, lang),
        minutesOfDay: testOverrideDate.getHours() * 60 + testOverrideDate.getMinutes(),
        verified: false,
      };
    }
    const parts = getBangkokTimeParts(getVerifiedEpochNow(serverSync), lang);
    return {
      dateKey: parts.dateKey,
      hhmmss: parts.hhmmss,
      readableDate: lang === 'th' ? parts.readableTh : parts.readableEn,
      minutesOfDay: parts.minutesOfDay,
      verified: Boolean(serverSync?.verified),
    };
  }, [perfTick, testOverrideDate, serverSync, lang]);

  const nightWatchAssignees = useMemo(() => {
    const todayRows = getEffectiveDayScheduleForStaff(state, timeInfo.dateKey).filter(
      (r) => r.isNightWatch
    );
    return todayRows.map((r) => (lang === 'th' ? r.staff.nameTh : r.staff.nameEn));
  }, [state, timeInfo.dateKey, lang]);

  if (!open) return null;

  const inNightWatchWindow = isWithinNightWatchWindow(timeInfo.minutesOfDay);
  const activeDailyCode = getActiveDailySecretCode(state.settings, timeInfo.dateKey);
  const cleanOverride = overrideCodeInput.trim();
  const hasAdminOverride =
    Boolean(cleanOverride) &&
    (cleanOverride === state.settings.adminPin ||
      (Boolean(activeDailyCode) && cleanOverride === activeDailyCode));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pinInput.trim();
    if (cleanPin.length !== 4) {
      onShowAlert({
        icon: '🔐',
        title: lang === 'th' ? 'กรุณาใส่รหัส PIN 4 หลัก' : 'Enter 4-Digit PIN',
        message:
          lang === 'th'
            ? 'กรุณากรอกรหัส PIN พนักงาน 4 ตัวให้ครบก่อนเข้ากล้องไนท์วอชค่ะ'
            : 'Please enter your full 4-digit staff PIN.',
        tone: 'yellow',
      });
      return;
    }

    const matched = state.staff.find((s) => s.active !== false && s.pin === cleanPin);
    if (!matched) {
      setPinInput('');
      onShowAlert({
        icon: '🔐',
        title: lang === 'th' ? 'รหัส PIN ไม่ถูกต้อง' : 'Incorrect PIN',
        message:
          lang === 'th'
            ? 'ไม่พบรหัส PIN พนักงาน 4 ตัวนี้ กรุณาตรวจสอบและลองใหม่อีกครั้งค่ะ'
            : 'Staff PIN not found. Please check and try again.',
        tone: 'pink',
      });
      return;
    }

    if (!inNightWatchWindow && !hasAdminOverride) {
      onShowAlert({
        icon: '⏰',
        title:
          lang === 'th'
            ? 'อยู่นอกช่วงเวลาไนท์วอช (01:00–03:00 น.)'
            : 'Outside Night Watch Hours (01:00–03:00)',
        message:
          lang === 'th'
            ? `ขณะนี้เวลาเซิร์ฟเวอร์จริงคือ ${timeInfo.hhmmss} น. (ไม่ยึดเวลามือถือ)\nระบบเปิดกล้องไนท์วอชในช่วง 01:00–03:00 น. (เข้างานช่วงไหนก็ได้)\nหากต้องการเปิดทดสอบหรือกรณีฉุกเฉิน กรุณากรอกรหัสแอดมินด้านล่างค่ะ`
            : `Verified server time is ${timeInfo.hhmmss}. Night Watch camera opens during 01:00–03:00. Enter Admin PIN below for emergency/testing access.`,
        tone: 'yellow',
      });
      return;
    }

    onVerifiedOpenNightWatchCamera({
      id: matched.id,
      nickname: lang === 'th' ? matched.nameTh : matched.nameEn,
      emoji: '🌙',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231B36]/55 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'th' ? 'เข้าสู่กล้องไนท์วอช' : 'Night Watch Camera PIN'}
    >
      <div className="w-full max-w-md rounded-3xl border-2 border-[#C7B8EE] bg-[#FFFDF9] p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-extrabold text-[#432B78] flex items-center gap-2">
              <span>🌙</span>
              <span>
                {lang === 'th' ? 'เข้าสู่กล้องไนท์วอช (Night Watch)' : 'Night Watch Check-In'}
              </span>
            </h3>
            <p className="text-xs font-semibold text-[#6B5A96] mt-0.5">
              {lang === 'th'
                ? 'ลงพิน 4 ตัว เพื่อเปิดกล้อง Time Stamp ลายน้ำทันที'
                : 'Enter 4-digit PIN to launch watermarked Time Stamp camera'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] rounded-full bg-[#F3EEFE] hover:bg-[#E7DDFC] text-[#432B78] font-bold cursor-pointer"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Verified Server Clock Box */}
        <div className="rounded-2xl border border-[#D8CDF6] bg-gradient-to-r from-[#F6F2FF] via-[#FAF8FF] to-[#FFF4FA] px-4 py-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#5D498F]">
            <span>
              🌐{' '}
              {testOverrideDate
                ? lang === 'th'
                  ? 'เวลาทดสอบแอดมิน'
                  : 'Admin Test Time'
                : syncingTime
                ? lang === 'th'
                  ? 'กำลังซิงค์เวลาเซิร์ฟเวอร์จริง...'
                  : 'Syncing server clock...'
                : timeInfo.verified
                ? lang === 'th'
                  ? 'เวลาเซิร์ฟเวอร์จริง (ไม่ยึดมือถือ)'
                  : 'Verified Server Time (Asia/Bangkok)'
                : lang === 'th'
                ? 'เวลาสากล Asia/Bangkok'
                : 'Asia/Bangkok Clock'}
            </span>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                inNightWatchWindow
                  ? 'bg-[#E5F7EE] text-[#114A42] border border-[#9CDAC0]'
                  : 'bg-[#FFF5DE] text-[#8F530A] border border-[#F2CF8A]'
              }`}
            >
              {inNightWatchWindow
                ? lang === 'th'
                  ? '✅ เปิดช่วง 01:00–03:00 น.'
                  : '✅ Window Open (01:00–03:00)'
                : lang === 'th'
                ? '⏳ นอกช่วง 01:00–03:00 น.'
                : '⏳ Outside 01:00–03:00'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-2xl font-extrabold tracking-wider text-[#432B78] tabular-nums">
              {timeInfo.hhmmss} <span className="text-sm font-bold">น.</span>
            </div>
            <div className="text-xs font-semibold text-[#6E5C52] text-right">
              {timeInfo.readableDate}
            </div>
          </div>
          <div className="text-[11px] text-[#5D498F] pt-1 border-t border-[#E6DDFB]">
            {lang === 'th'
              ? '⏰ ช่วงเวลาที่กำหนด: 01:00–03:00 น. (เข้างานช่วงไหนก็ได้ในเวลานี้)'
              : '⏰ Allowed window: 01:00–03:00 (check in anytime within window)'}
          </div>
          {nightWatchAssignees.length > 0 && (
            <div className="text-[11px] font-bold text-[#432B78]">
              🌙 {lang === 'th' ? 'เวรไนท์วอชวันนี้:' : 'Assigned Night Watch:'}{' '}
              {nightWatchAssignees.join(', ')}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-extrabold text-[#3D322C] mb-1.5">
              🔐 {lang === 'th' ? 'รหัส PIN พนักงาน 4 ตัว' : '4-Digit Staff PIN'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full min-h-[50px] rounded-2xl border-2 border-[#D8CDF6] bg-white px-4 text-center text-2xl tracking-[0.65em] font-extrabold text-[#432B78] focus:outline-none focus:ring-2 focus:ring-[#A892E3]"
            />
          </div>

          {!inNightWatchWindow && (
            <div className="rounded-2xl border border-[#F2CF8A] bg-[#FFFBEB] p-3 space-y-2">
              <div className="text-[11px] font-bold text-[#8F530A] leading-relaxed">
                {lang === 'th'
                  ? '⚠️ ขณะนี้ยังไม่อยู่ในช่วง 01:00–03:00 น. ตามเวลาเซิร์ฟเวอร์จริง หากต้องการเปิดกล้องนอกเวลา (กรณีฉุกเฉิน/ทดสอบ) กรุณากรอกรหัสแอดมินหรือรหัสลับประจำวันค่ะ'
                  : '⚠️ Server time is outside 01:00–03:00. Enter Admin PIN or Daily Secret Code for override access.'}
              </div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={overrideCodeInput}
                onChange={(e) => setOverrideCodeInput(e.target.value.trim())}
                placeholder={
                  lang === 'th'
                    ? 'รหัสแอดมิน / รหัสลับ (ถ้ามี)'
                    : 'Admin PIN / Daily Code (optional)'
                }
                className="w-full min-h-[40px] rounded-xl border border-[#E5C583] bg-white px-3 text-center text-sm font-bold text-[#78350F] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
              />
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-2xl border border-[#E5DAD0] bg-white hover:bg-[#FAF5EF] px-4 text-xs font-bold text-[#5C4E46] cursor-pointer"
            >
              {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[46px] rounded-2xl border-2 border-[#432B78] bg-gradient-to-r from-[#5B3E9E] to-[#432B78] hover:from-[#4E348A] hover:to-[#352162] text-white text-sm font-extrabold px-4 flex items-center justify-center gap-2 cursor-pointer shadow-[0_3px_0_#2B1A52] active:translate-y-[1px] active:shadow-none transition-all"
            >
              <CameraLensIcon className="w-4 h-4" />
              <span>
                {lang === 'th'
                  ? 'ยืนยัน PIN & เปิดกล้องไนท์วอช'
                  : 'Verify PIN & Open Night Watch Camera'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

