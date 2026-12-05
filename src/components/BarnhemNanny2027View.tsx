import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudUser, isSupabaseConfigured } from '../supabase';
import {
  loadNanny2027FromSupabase,
  saveNanny2027ToSupabase,
  subscribeNanny2027Realtime,
} from '../services/supabaseSync';
import { Language, ModalAlertPayload, ReturnHomePhoto } from '../types/barnhem';
import { Nanny2027State, NannyClockRecord, NannyLeaveEntry } from '../types/nanny2027';
import {
  DAY_NAMES_SHORT_EN,
  DAY_NAMES_SHORT_TH,
  exportMonthReportToXlsx,
  formatAttendanceDuration,
  formatMinutesToHHMM,
  getEarlyClockInOpenMins,
  getEffectiveDayScheduleForStaff,
  getEffectiveNannyDateTime,
  getLeaveTypeLabel,
  getSpecialSchedulesForDate,
  getStaffQuotaSummary,
  getTodayAttendanceSnapshot,
  NANNY_SHIFT_DEFS,
  parseDateKeyToDate,
} from '../utils/nanny2027Logic';
import {
  loadNanny2027State,
  normalizeNanny2027State,
  saveNanny2027StateLocal,
} from '../utils/nanny2027Storage';
import {
  formatPinAttemptsHint,
  formatPinLockoutMessage,
  usePinGuard,
} from '../utils/pinGuard';
import { getDateKey } from '../utils/timeRules';
import { PinPadModal } from './CenteredAlertModal';
import { Nanny2027AdminView } from './Nanny2027AdminView';
import {
  Nanny2027ClockInOutModal,
  Nanny2027NightWatchPinModal,
} from './Nanny2027ClockAndHistoryModals';
import {
  Nanny2027AdvanceLeaveModal,
  Nanny2027WeeklyScheduleModal,
} from './Nanny2027LeaveAndScheduleModals';
import {
  CameraLensIcon,
  StaffTimestampSubject,
  TimestampCameraModal,
} from './TimestampCameraModal';

interface BarnhemNanny2027ViewProps {
  lang: Language;
  now: Date;
  cloudUser: CloudUser | null;
  onToggleLang: () => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
  onBackHome: () => void;
  embedded?: boolean;
  allowDirectAdmin?: boolean;
  readOnly?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onOpenFullScreen?: () => void;
  openAdminSignal?: number;
  orgName?: string;
  returnHomePhotos?: ReturnHomePhoto[];
  returnHomeDriveUrl?: string;
  syncWebhookUrl?: string;
  onSaveReturnHomePhoto?: (photo: ReturnHomePhoto) => void;
  onDeleteReturnHomePhoto?: (photoId: string) => void;
}

const MONTH_NAMES_TH = [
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

const MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const BarnhemNanny2027View: React.FC<BarnhemNanny2027ViewProps> = ({
  lang,
  now,
  cloudUser,
  onToggleLang,
  onShowAlert,
  onBackHome,
  embedded = false,
  allowDirectAdmin = false,
  readOnly = false,
  collapsed = false,
  onToggleCollapse,
  onOpenFullScreen,
  openAdminSignal = 0,
  orgName = 'Barnhem Care & Kids',
  returnHomePhotos = [],
  returnHomeDriveUrl = '',
  syncWebhookUrl,
  onSaveReturnHomePhoto,
  onDeleteReturnHomePhoto,
}) => {
  const [state, setState] = useState<Nanny2027State>(() => loadNanny2027State());
  const [cloudSyncing, setCloudSyncing] = useState(false);

  const effectiveDT = useMemo(() => getEffectiveNannyDateTime(state, now), [state, now]);
  const effectiveYear = effectiveDT.effectiveDateObj.getFullYear();

  const [calYear, setCalYear] = useState<number>(() => effectiveDT.effectiveDateObj.getFullYear());
  const [calMonthZero, setCalMonthZero] = useState<number>(() =>
    effectiveDT.effectiveDateObj.getMonth()
  );
  const [showSidebar, setShowSidebar] = useState<boolean>(true);
  const [sidebarMode, setSidebarMode] = useState<'today' | 'roster'>('today');
  const [clockModalOpen, setClockModalOpen] = useState<boolean>(false);
  const [nightWatchPinOpen, setNightWatchPinOpen] = useState<boolean>(false);
  const [nannyCameraStaff, setNannyCameraStaff] = useState<StaffTimestampSubject | null>(null);
  const [nannyCameraNightWatch, setNannyCameraNightWatch] = useState<boolean>(false);
  const [localNannyPhotos, setLocalNannyPhotos] = useState<ReturnHomePhoto[]>([]);
  const [advanceLeaveOpen, setAdvanceLeaveOpen] = useState<boolean>(false);
  const [weeklyScheduleOpen, setWeeklyScheduleOpen] = useState<boolean>(false);

  const [adminModeOpen, setAdminModeOpen] = useState<boolean>(false);
  const [adminPinModalOpen, setAdminPinModalOpen] = useState<boolean>(false);
  const adminPinGuard = usePinGuard('nanny2027_admin');

  useEffect(() => {
    if (openAdminSignal > 0 && allowDirectAdmin && !readOnly) {
      setAdminModeOpen(true);
    }
  }, [openAdminSignal, allowDirectAdmin, readOnly]);

  const cloudUserRef = useRef<CloudUser | null>(cloudUser);
  cloudUserRef.current = cloudUser;
  const lastRemoteUpdatedRef = useRef<string>('');

  // Realtime subscription to Supabase nanny_2027__main
  useEffect(() => {
    const unsub = subscribeNanny2027Realtime(
      (payload) => {
        const normalized = normalizeNanny2027State(payload);
        if (normalized.lastUpdatedAt === lastRemoteUpdatedRef.current) return;
        lastRemoteUpdatedRef.current = normalized.lastUpdatedAt;
        setState((prev) => {
          if (prev.lastUpdatedAt >= normalized.lastUpdatedAt) return prev;
          saveNanny2027StateLocal(normalized);
          return normalized;
        });
      },
      (err) => {
        console.warn('Nanny 2027 realtime warning:', err);
      }
    );
    return unsub;
  }, []);

  // Same-tab synchronization listener
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<Nanny2027State>).detail;
      if (!detail || typeof detail !== 'object') return;
      const normalized = normalizeNanny2027State(detail);
      setState((prev) => {
        if (prev.lastUpdatedAt === normalized.lastUpdatedAt) return prev;
        lastRemoteUpdatedRef.current = normalized.lastUpdatedAt;
        return normalized;
      });
    };
    window.addEventListener('barnhem-nanny2027-updated', handler);
    return () => window.removeEventListener('barnhem-nanny2027-updated', handler);
  }, []);

  const commitNannyState = useCallback(
    (updater: (prev: Nanny2027State) => Nanny2027State) => {
      if (readOnly) {
        onShowAlert({
          icon: '🔒',
          title: lang === 'th' ? 'โหมดดูได้อย่างเดียว' : 'Read-Only Mode',
          message:
            lang === 'th'
              ? 'บัญชีนี้สามารถดูข้อมูลได้อย่างเดียว ไม่สามารถแก้ไขหรือบันทึกข้อมูลได้ค่ะ'
              : 'This account is read-only and cannot modify data.',
          tone: 'yellow',
        });
        return;
      }
      setState((prev) => {
        const updated = updater(prev);
        const withTs: Nanny2027State = {
          ...updated,
          lastUpdatedAt: new Date().toISOString(),
        };
        saveNanny2027StateLocal(withTs);
        lastRemoteUpdatedRef.current = withTs.lastUpdatedAt;
        if (isSupabaseConfigured()) {
          void saveNanny2027ToSupabase(withTs, cloudUserRef.current).catch((err) => {
            console.warn('Nanny 2027 cloud save warning:', err);
          });
        }
        return withTs;
      });
    },
    [lang, onShowAlert, readOnly]
  );

  const handlePushCloud = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      onShowAlert({
        icon: '🔐',
        title: lang === 'th' ? 'ยังไม่ได้ตั้งค่า Supabase' : 'Supabase Not Configured',
        message:
          lang === 'th'
            ? 'กรุณาตรวจสอบการตั้งค่าคีย์ Supabase ก่อนอัปโหลดค่ะ'
            : 'Please configure Supabase environment keys before pushing.',
        tone: 'yellow',
      });
      return;
    }
    setCloudSyncing(true);
    try {
      await saveNanny2027ToSupabase(state, cloudUserRef.current);
      onShowAlert({
        icon: '☁️',
        title: lang === 'th' ? 'อัปโหลดขึ้น Supabase สำเร็จ' : 'Synced to Supabase',
        message:
          lang === 'th'
            ? `ข้อมูล Barnhem Nanny ${effectiveYear} ถูกบันทึกขึ้นคลาวด์แล้วค่ะ`
            : `Barnhem Nanny ${effectiveYear} state saved to Supabase.`,
        tone: 'mint',
      });
    } catch (err) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'อัปโหลดไม่สำเร็จ' : 'Upload Failed',
        message: err instanceof Error ? err.message : String(err),
        tone: 'pink',
      });
    } finally {
      setCloudSyncing(false);
    }
  }, [effectiveYear, lang, onShowAlert, state]);

  const handlePullCloud = useCallback(async () => {
    setCloudSyncing(true);
    try {
      const payload = await loadNanny2027FromSupabase();
      if (!payload) {
        onShowAlert({
          icon: 'ℹ️',
          title: lang === 'th' ? 'ยังไม่มีข้อมูลบนคลาวด์' : 'No Cloud Data Yet',
          message:
            lang === 'th'
              ? `ยังไม่มีข้อมูล Barnhem Nanny ${effectiveYear} บน Supabase สามารถกดอัปโหลดจากเครื่องนี้ได้ค่ะ`
              : 'No saved data found on Supabase yet.',
          tone: 'blue',
        });
        return;
      }
      const normalized = normalizeNanny2027State(payload);
      saveNanny2027StateLocal(normalized);
      lastRemoteUpdatedRef.current = normalized.lastUpdatedAt;
      setState(normalized);
      onShowAlert({
        icon: '☁️',
        title: lang === 'th' ? 'ดึงข้อมูลล่าสุดแล้ว' : 'Pulled Latest Cloud Data',
        message:
          lang === 'th'
            ? `ซิงค์ข้อมูล Barnhem Nanny ${effectiveYear} จาก Supabase เรียบร้อยแล้วค่ะ`
            : `Synced Barnhem Nanny ${effectiveYear} data from Supabase.`,
        tone: 'mint',
      });
    } catch (err) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'ดึงข้อมูลไม่สำเร็จ' : 'Pull Failed',
        message: err instanceof Error ? err.message : String(err),
        tone: 'pink',
      });
    } finally {
      setCloudSyncing(false);
    }
  }, [effectiveYear, lang, onShowAlert]);

  const monthKey = `${calYear}-${String(calMonthZero + 1).padStart(2, '0')}`;
  const pendingCount = useMemo(
    () => state.leaveEntries.filter((l) => l.status === 'pending').length,
    [state.leaveEntries]
  );

  // Build 7-column calendar cells
  const calendarCells = useMemo(() => {
    const daysInMonth = new Date(calYear, calMonthZero + 1, 0).getDate();
    const firstDow = new Date(calYear, calMonthZero, 1).getDay();
    const cells: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < firstDow; i += 1) cells.push({ day: null, dateKey: null });
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dk = `${calYear}-${String(calMonthZero + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateKey: dk });
    }
    while (cells.length % 7 !== 0) cells.push({ day: null, dateKey: null });
    return cells;
  }, [calYear, calMonthZero]);

  const activeStaffList = useMemo(
    () => state.staff.filter((s) => s.active !== false),
    [state.staff]
  );

  const todaySnapshot = useMemo(
    () =>
      getTodayAttendanceSnapshot(
        state,
        effectiveDT.effectiveDateKey,
        effectiveDT.effectiveMinutes
      ),
    [state, effectiveDT.effectiveDateKey, effectiveDT.effectiveMinutes]
  );

  const policyLines = lang === 'th' ? state.settings.policy.linesTh : state.settings.policy.linesEn;

  const monthLabel =
    lang === 'th'
      ? `${MONTH_NAMES_TH[calMonthZero]} ${calYear + 543} (${calYear})`
      : `${MONTH_NAMES_EN[calMonthZero]} ${calYear}`;

  const handleOpenAdmin = () => {
    if (readOnly) {
      onShowAlert({
        icon: '🔒',
        title: lang === 'th' ? 'โหมดดูได้อย่างเดียว' : 'Read-Only Mode',
        message:
          lang === 'th'
            ? 'บัญชีนี้ไม่สามารถเข้าแก้ไขข้อมูลในโหมดแอดมินได้ค่ะ'
            : 'Read-only accounts cannot access Admin editing mode.',
        tone: 'yellow',
      });
      return;
    }
    if (allowDirectAdmin) {
      setAdminModeOpen(true);
      return;
    }
    setAdminPinModalOpen(true);
  };

  return (
    <div
      id={embedded ? 'barnhem-nanny-2027-section' : undefined}
      className={
        embedded
          ? 'rounded-[28px] border-2 border-[#F0D9DF] bg-[#FFFDF9] p-4 sm:p-5 pastel-shadow text-[#3D322C] space-y-4'
          : 'min-h-screen bg-[#FFFDF9] text-[#3D322C]'
      }
    >
      {/* Screen Top Bar (Hidden on Print) */}
      <header
        className={
          embedded
            ? 'no-print border-b border-[#F2E4EA] pb-3 flex flex-wrap items-center justify-between gap-2.5'
            : 'no-print sticky top-0 z-30 border-b border-[#F2E4EA] bg-[#FFFDF9]/92 backdrop-blur-md'
        }
      >
        <div
          className={
            embedded
              ? 'w-full flex flex-wrap items-center justify-between gap-2.5'
              : 'max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5'
          }
        >
          <div className="flex items-center gap-2 min-w-0">
            {!embedded && (
              <button
                type="button"
                onClick={onBackHome}
                className="min-h-[38px] rounded-xl border border-[#EBD8C3] bg-white hover:bg-[#FFF0F4] px-3 py-1.5 text-xs sm:text-sm font-bold text-[#3D322C] cursor-pointer whitespace-nowrap"
              >
                ← {lang === 'th' ? 'กลับหน้าแรก' : 'Home'}
              </button>
            )}
            <div className="min-w-0">
              <h1
                className={`${
                  embedded ? 'text-base sm:text-lg' : 'text-sm sm:text-lg'
                } font-extrabold tracking-tight text-[#8A2945] truncate`}
              >
                {embedded
                  ? lang === 'th'
                    ? `🗓️ Barnhem Nanny ${effectiveYear} · ตารางงานใหม่ ลงเวลา & จัดการวันลาพี่เลี้ยง`
                    : `🗓️ Barnhem Nanny ${effectiveYear} · New Staff Shifts, Clock & Leave`
                  : `Barnhem Nanny ${effectiveYear}`}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setWeeklyScheduleOpen(true)}
              className="min-h-[38px] rounded-xl border border-[#C9E3F8] bg-[#F4FAFF] hover:bg-[#E4F2FC] px-3 py-1.5 text-xs font-bold text-[#1D4D73] cursor-pointer whitespace-nowrap"
            >
              {lang === 'th' ? 'ตารางกะ & ไนท์วอช' : 'Shifts & Night Watch'}
            </button>
            <button
              type="button"
              onClick={() => setAdvanceLeaveOpen(true)}
              className="min-h-[38px] rounded-xl border border-[#DFD3F2] bg-[#FAF7FE] hover:bg-[#EFE9FA] px-3 py-1.5 text-xs font-bold text-[#4B3573] cursor-pointer whitespace-nowrap"
            >
              {lang === 'th' ? 'แจ้งลาล่วงหน้า' : 'Request Leave'}
            </button>

            {adminModeOpen ? (
              <button
                type="button"
                onClick={() => setAdminModeOpen(false)}
                className="min-h-[38px] rounded-xl bg-[#4B3573] text-white px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {lang === 'th' ? '🔒 ปิดโหมดแอดมิน' : '🔒 Exit Admin'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenAdmin}
                className="min-h-[38px] rounded-xl border border-[#F2BAC7] bg-[#FFF0F4] hover:bg-[#FADADD] px-3 py-1.5 text-xs font-bold text-[#8A2945] cursor-pointer whitespace-nowrap"
              >
                {lang === 'th' ? 'โหมดแอดมิน' : 'Admin Mode'}
                {pendingCount > 0 && (
                  <span className="ml-1.5 font-extrabold text-amber-600 tabular-nums">
                    ({pendingCount})
                  </span>
                )}
              </button>
            )}

            {onOpenFullScreen && embedded && (
              <button
                type="button"
                onClick={onOpenFullScreen}
                className="min-h-[38px] rounded-xl border border-[#B9E2DA] bg-[#EBF9F3] hover:bg-[#D7F3E7] px-3 py-1.5 text-xs font-bold text-[#114A42] cursor-pointer whitespace-nowrap"
              >
                {lang === 'th' ? 'เปิดเต็มหน้าจอ ↗' : 'Full View ↗'}
              </button>
            )}

            {onToggleCollapse && embedded && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="min-h-[38px] rounded-xl border border-[#EBD8C3] bg-white hover:bg-[#FAF1E4] px-3 py-1.5 text-xs font-bold text-[#6E5C52] cursor-pointer whitespace-nowrap"
              >
                {collapsed
                  ? lang === 'th'
                    ? 'แสดง ▾'
                    : 'Show ▾'
                  : lang === 'th'
                  ? 'ซ่อน ▴'
                  : 'Hide ▴'}
              </button>
            )}

            {!embedded && (
              <button
                type="button"
                onClick={onToggleLang}
                className="min-h-[38px] rounded-xl border border-[#EBD8C3] bg-white hover:bg-[#FFF5BA] px-3 py-1.5 text-xs font-bold text-[#3D322C] cursor-pointer whitespace-nowrap"
              >
                {lang === 'th' ? '🇬🇧 EN' : '🇹🇭 TH'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container (Hidden during Landscape Print to render dedicated print sheet) */}
      {(!embedded || !collapsed) && (
      <main
        className={
          embedded
            ? 'no-print space-y-4'
            : 'no-print max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4'
        }
      >
        {/* Test Mode Active Notice */}
        {state.settings.testModeEnabled && (
          <div className="rounded-2xl border border-[#C9B7E6] bg-[#F5EFFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B3573]">
            <div className="font-bold tabular-nums">
              {lang === 'th'
                ? `โหมดทดสอบวัน–เวลาเปิดใช้งานอยู่: ${effectiveDT.effectiveDateKey} เวลา ${effectiveDT.effectiveHHMM} น.`
                : `Test Mode Active: ${effectiveDT.effectiveDateKey} at ${effectiveDT.effectiveHHMM}`}
            </div>
            <button
              type="button"
              onClick={() =>
                commitNannyState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, testModeEnabled: false },
                }))
              }
              className="rounded-lg border border-[#C9B7E6] bg-white px-2.5 py-1 font-bold cursor-pointer"
            >
              {lang === 'th' ? 'กลับสู่เวลาจริง' : 'Return to Real Time'}
            </button>
          </div>
        )}

        {adminModeOpen ? (
          <Nanny2027AdminView
            state={state}
            effectiveDateKey={effectiveDT.effectiveDateKey}
            effectiveYear={effectiveYear}
            lang={lang}
            cloudUser={cloudUser}
            cloudSyncing={cloudSyncing}
            onUpdateState={commitNannyState}
            onPushCloud={handlePushCloud}
            onPullCloud={handlePullCloud}
            onShowAlert={onShowAlert}
            onExitAdmin={() => setAdminModeOpen(false)}
          />
        ) : (
          <>
            {/* Compact 4-line Leave Policy & Quota Banner */}
            <section
              aria-label={lang === 'th' ? 'ระเบียบการลาและโควต้าวันหยุด' : 'Leave Policy & Quota'}
              className="rounded-3xl border border-[#F3D5DE] bg-gradient-to-r from-[#FFF7FA] via-[#FFFDF9] to-[#F4FAFF] px-4 sm:px-5 py-3.5 shadow-2xs"
            >
              <div className="space-y-1 text-xs leading-relaxed">
                {policyLines.map((line, i) => (
                  <p
                    key={i}
                    className={
                      i === 0
                        ? 'font-bold text-[#3D322C]'
                        : line.includes('🔴') || i === 3
                        ? 'font-bold text-[#B91C1C]'
                        : 'text-[#5C4E46]'
                    }
                  >
                    {line}
                  </p>
                ))}
              </div>
            </section>

            {/* Calendar Toolbar */}
            <section className="rounded-3xl border border-[#EFE7DF] bg-white px-3.5 sm:px-4 py-3 shadow-2xs flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (calMonthZero === 0) {
                      setCalYear((y) => y - 1);
                      setCalMonthZero(11);
                    } else {
                      setCalMonthZero((m) => m - 1);
                    }
                  }}
                  aria-label={lang === 'th' ? 'เดือนก่อนหน้า' : 'Previous month'}
                  className="min-h-[38px] min-w-[36px] rounded-xl border border-[#E6DCD2] bg-white hover:bg-[#FAF6F2] font-bold cursor-pointer"
                >
                  ◀
                </button>
                <h2 className="min-w-[148px] text-center text-sm sm:text-base font-extrabold text-[#3D322C] tabular-nums whitespace-nowrap">
                  {monthLabel}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    if (calMonthZero === 11) {
                      setCalYear((y) => y + 1);
                      setCalMonthZero(0);
                    } else {
                      setCalMonthZero((m) => m + 1);
                    }
                  }}
                  aria-label={lang === 'th' ? 'เดือนถัดไป' : 'Next month'}
                  className="min-h-[38px] min-w-[36px] rounded-xl border border-[#E6DCD2] bg-white hover:bg-[#FAF6F2] font-bold cursor-pointer"
                >
                  ▶
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCalYear(effectiveDT.effectiveDateObj.getFullYear());
                    setCalMonthZero(effectiveDT.effectiveDateObj.getMonth());
                  }}
                  className="min-h-[38px] rounded-xl border border-[#F2BAC7] bg-[#FFF0F4] hover:bg-[#FADADD] px-2.5 py-1.5 text-xs font-bold text-[#8A2945] cursor-pointer whitespace-nowrap"
                >
                  {lang === 'th' ? 'วันนี้' : 'Today'}
                </button>
                <div
                  aria-label={lang === 'th' ? 'นาฬิกาเรียลไทม์' : 'Live Clock'}
                  className="min-h-[38px] min-w-[88px] inline-flex items-center justify-center rounded-xl border border-[#E6DCD2] bg-[#FAF6F2] px-3 py-1.5 text-sm font-extrabold tracking-wider text-[#3D322C] tabular-nums whitespace-nowrap select-none"
                >
                  {`${effectiveDT.effectiveHHMM}:${String(
                    effectiveDT.effectiveDateObj.getSeconds()
                  ).padStart(2, '0')}`}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[38px] rounded-xl border border-[#E6DCD2] bg-white hover:bg-[#FAF6F2] px-3 py-1.5 text-xs font-bold text-[#3D322C] cursor-pointer whitespace-nowrap"
                >
                  {lang === 'th' ? 'ส่งออก PDF แนวนอน' : 'Export Landscape PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => exportMonthReportToXlsx(state, calYear, calMonthZero, lang)}
                  className="min-h-[38px] rounded-xl border border-[#B9E2DA] bg-[#EBF9F3] hover:bg-[#D7F3E7] px-3 py-1.5 text-xs font-bold text-[#114A42] cursor-pointer whitespace-nowrap"
                >
                  {lang === 'th' ? 'ส่งออก Excel (.xlsx)' : 'Export Excel (.xlsx)'}
                </button>
                <button
                  type="button"
                  onClick={() => setNightWatchPinOpen(true)}
                  className="min-h-[38px] rounded-2xl border-2 border-[#C7B8EE] bg-gradient-to-r from-[#F3EEFE] via-[#EEF2FF] to-[#FFF0F6] hover:from-[#EAE0FD] hover:to-[#FFE4EF] px-3 py-1.5 text-xs sm:text-sm font-extrabold text-[#432B78] inline-flex items-center gap-2 cursor-pointer shadow-[0_2px_0_#D8CDF6] active:translate-y-[1px] active:shadow-none transition-all whitespace-nowrap"
                >
                  <span className="w-6 h-6 rounded-full bg-[#432B78] text-white inline-flex items-center justify-center shrink-0">
                    <CameraLensIcon className="w-3.5 h-3.5" />
                  </span>
                  <span>
                    🌙 {lang === 'th' ? 'ไนท์วอช (01:00–03:00)' : 'Night Watch (01:00–03:00)'}
                  </span>
                </button>
              </div>
            </section>

            {/* Calendar Legend (Pure text color guide) */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-bold text-emerald-700">
                  ● {lang === 'th' ? 'สีเขียว = แจ้งลาล่วงหน้าและอนุมัติแล้ว' : 'Green = Approved Advance Leave'}
                </span>
                <span className="font-bold text-amber-600">
                  ● {lang === 'th' ? 'สีส้ม = รออนุมัติ' : 'Orange = Pending Approval'}
                </span>
                <span className="font-bold text-sky-700">
                  ● {lang === 'th' ? 'สีน้ำเงิน = แอดมินบันทึกวันลาโดยตรง' : 'Blue = Admin Direct Leave'}
                </span>
              </div>
              <div className="text-[#7B695F] text-[11px]">
                {lang === 'th'
                  ? 'แตะที่ช่องวันที่ปัจจุบันเพื่อลงเวลาเข้า–ออกงาน (PIN 4 หลัก · เข้างานปกติเปิดลงเวลาก่อน 15 นาทีทุกคน)'
                  : 'Tap today’s cell to Clock In / Out (4-digit PIN · Regular shifts open 15 min early for everyone)'}
              </div>
            </div>

            {/* Calendar + Collapsible Right Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Main 7-Column Calendar Grid */}
              <div
                className={`${
                  showSidebar ? 'lg:col-span-9' : 'lg:col-span-12'
                } rounded-3xl border border-[#EFE7DF] bg-white overflow-hidden shadow-xs`}
              >
                <div className="overflow-x-auto">
                  <div className="min-w-[720px]">
                    {/* Weekday Header */}
                    <div className="grid grid-cols-7 border-b border-[#EFE7DF] bg-[#FAF6F2] text-center text-xs font-bold text-[#5C4E46]">
                      {[0, 1, 2, 3, 4, 5, 6].map((dow) => (
                        <div key={dow} className="py-2.5 px-2">
                          {lang === 'th' ? DAY_NAMES_SHORT_TH[dow] : DAY_NAMES_SHORT_EN[dow]}
                        </div>
                      ))}
                    </div>

                    {/* Day Cells */}
                    <div className="grid grid-cols-7 divide-x divide-y divide-[#F2EAE2]">
                      {calendarCells.map((cell, idx) => {
                        if (!cell.day || !cell.dateKey) {
                          return (
                            <div
                              key={`empty_${idx}`}
                              className="min-h-[124px] bg-[#FCFBF9]"
                            />
                          );
                        }

                        const dk = cell.dateKey;
                        const isToday = dk === effectiveDT.effectiveDateKey;
                        const daySchedule = getEffectiveDayScheduleForStaff(state, dk);
                        const offStaff = daySchedule.filter((x) => x.status === 'off');
                        const leaveItems = daySchedule.filter((x) => x.leaveEntry !== null);
                        const specialItems = getSpecialSchedulesForDate(
                          state.specialSchedules,
                          dk
                        );
                        const dayClocksCount = state.clockLogs.filter(
                          (c) => c.dateKey === dk
                        ).length;

                        return (
                          <div
                            key={dk}
                            onClick={() => {
                              if (isToday) setClockModalOpen(true);
                            }}
                            role={isToday ? 'button' : undefined}
                            tabIndex={isToday ? 0 : undefined}
                            onKeyDown={(e) => {
                              if (isToday && (e.key === 'Enter' || e.key === ' ')) {
                                e.preventDefault();
                                setClockModalOpen(true);
                              }
                            }}
                            className={`min-h-[124px] p-2 flex flex-col gap-1 transition-colors ${
                              isToday
                                ? 'bg-[#FFF5F8] ring-2 ring-inset ring-[#F2BAC7] cursor-pointer hover:bg-[#FFEDF3]'
                                : 'bg-white'
                            }`}
                          >
                            {/* Day number + Today / Clock Count */}
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`text-sm font-extrabold tabular-nums ${
                                  isToday ? 'text-[#8A2945]' : 'text-[#3D322C]'
                                }`}
                              >
                                {cell.day}
                              </span>
                              {dayClocksCount > 0 && (
                                <span className="text-[10px] font-bold tabular-nums text-[#114A42]">
                                  {lang === 'th'
                                    ? `ลงเวลา ${dayClocksCount}`
                                    : `Clock ${dayClocksCount}`}
                                </span>
                              )}
                            </div>

                            {/* Special Schedules (Open/Close Semester/Trips) */}
                            {specialItems.map((sp) => (
                              <div
                                key={sp.id}
                                className="text-[11px] font-bold text-[#4B3573] leading-tight truncate"
                                title={lang === 'th' ? sp.titleTh : sp.titleEn}
                              >
                                ★ {lang === 'th' ? sp.titleTh : sp.titleEn}
                              </div>
                            ))}

                            {/* Weekly Off Staff */}
                            {offStaff.length > 0 && (
                              <div className="text-[11px] text-[#8E7D73] leading-tight">
                                Off:{' '}
                                <span className="font-semibold">
                                  {offStaff
                                    .map((x) => (lang === 'th' ? x.staff.nameTh : x.staff.nameEn))
                                    .join(', ')}
                                </span>
                              </div>
                            )}

                            {/* Pure-Text Colored Leaves (NO background boxes or borders) */}
                            {leaveItems.map((item) => {
                              const lv = item.leaveEntry!;
                              const colorClass =
                                lv.status === 'admin_direct'
                                  ? 'text-sky-700'
                                  : lv.status === 'pending'
                                  ? 'text-amber-600'
                                  : 'text-emerald-700';
                              return (
                                <div key={lv.id} className="leading-tight pt-0.5">
                                  <div className={`text-[11px] font-bold ${colorClass}`}>
                                    {lang === 'th' ? item.staff.nameTh : item.staff.nameEn}
                                  </div>
                                  <div className={`text-[10px] tabular-nums ${colorClass}`}>
                                    {lang === 'th'
                                      ? `แจ้งล่วงหน้า ${lv.advanceNoticeDays} วัน`
                                      : `${lv.advanceNoticeDays}d notice`}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Collapsible Right Sidebar: Today's Attendance Status (Default) OR Staff Roster & Remaining Quota */}
              {showSidebar && (
                <aside className="lg:col-span-3 rounded-3xl border border-[#EFE7DF] bg-white p-4 space-y-3 shadow-xs">
                  {/* Mode Switcher + Hide */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex rounded-xl bg-[#F4EFEA] p-0.5 gap-0.5 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => setSidebarMode('today')}
                        className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer truncate ${
                          sidebarMode === 'today'
                            ? 'bg-white text-[#8A2945] shadow-2xs'
                            : 'text-[#6E5C52] hover:text-[#3D322C]'
                        }`}
                      >
                        {lang === 'th' ? 'สถานะวันนี้' : "Today's Status"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSidebarMode('roster')}
                        className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer truncate ${
                          sidebarMode === 'roster'
                            ? 'bg-white text-[#4B3573] shadow-2xs'
                            : 'text-[#6E5C52] hover:text-[#3D322C]'
                        }`}
                      >
                        {lang === 'th' ? 'รายชื่อ & วันหยุด' : 'Staff & Quota'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowSidebar(false)}
                      title={lang === 'th' ? 'ซ่อนแถบด้านข้าง' : 'Hide sidebar'}
                      className="rounded-lg border border-[#EFE7DF] bg-[#FAF6F2] hover:bg-[#F2EAE2] px-2 py-1 text-[10px] font-bold text-[#6E5C52] cursor-pointer shrink-0"
                    >
                      {lang === 'th' ? 'ซ่อน' : 'Hide'}
                    </button>
                  </div>

                  {sidebarMode === 'today' ? (
                    <div className="space-y-2">
                      {todaySnapshot.items.map((item) => {
                        const def = NANNY_SHIFT_DEFS[item.effectiveShift];
                        const statusBadge = (() => {
                          switch (item.statusCode) {
                            case 'clocked_on_time':
                              return {
                                text:
                                  item.earlyMinutes > 0
                                    ? lang === 'th'
                                      ? `มาก่อนเวลา ${formatAttendanceDuration(
                                          item.earlyMinutes,
                                          lang
                                        )}`
                                      : `Early ${formatAttendanceDuration(
                                          item.earlyMinutes,
                                          lang
                                        )}`
                                    : lang === 'th'
                                    ? 'เข้าตรงเวลา'
                                    : 'On Time',
                                cls: 'bg-[#16A34A] text-white border-[#15803D]',
                              };
                            case 'clocked_late':
                              return {
                                text:
                                  lang === 'th'
                                    ? `สาย ${formatAttendanceDuration(item.lateMinutes, lang)}`
                                    : `Late ${formatAttendanceDuration(item.lateMinutes, lang)}`,
                                cls: 'bg-[#DC2626] text-white border-[#B91C1C]',
                              };
                            case 'clocked_out':
                              return {
                                text: lang === 'th' ? 'ออกงานแล้ว' : 'Clocked Out',
                                cls: 'bg-[#ECF6FD] text-[#1D4D73] border-[#C9E3F8]',
                              };
                            case 'pending_open':
                              return {
                                text: lang === 'th' ? 'เปิดลงเวลาแล้ว' : 'Open Now',
                                cls: 'bg-[#F5EFFC] text-[#4B3573] border-[#DFD3F2]',
                              };
                            case 'not_open_yet':
                              return {
                                text:
                                  lang === 'th'
                                    ? `เปิด ${item.earlyOpenHHMM}`
                                    : `Opens ${item.earlyOpenHHMM}`,
                                cls: 'bg-[#FAF6F2] text-[#6E5C52] border-[#E6DCD2]',
                              };
                            case 'not_clocked_late':
                              return {
                                text:
                                  lang === 'th'
                                    ? `สาย ${formatAttendanceDuration(item.lateMinutes, lang)}`
                                    : `Late ${formatAttendanceDuration(item.lateMinutes, lang)}`,
                                cls: 'bg-[#DC2626] text-white border-[#B91C1C]',
                              };
                            case 'absent':
                              return {
                                text: lang === 'th' ? 'ขาดงาน' : 'Absent',
                                cls: 'bg-[#FEE2E2] text-[#B91C1C] border-[#F87171]',
                              };
                            case 'leave_approved':
                              return {
                                text: lang === 'th' ? 'ลา (อนุมัติ)' : 'Leave (Approved)',
                                cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                              };
                            case 'leave_pending':
                              return {
                                text: lang === 'th' ? 'ลา (รออนุมัติ)' : 'Leave (Pending)',
                                cls: 'bg-amber-50 text-amber-700 border-amber-200',
                              };
                            case 'leave_admin':
                              return {
                                text: lang === 'th' ? 'แอดมินบันทึก' : 'Admin Leave',
                                cls: 'bg-sky-50 text-sky-700 border-sky-200',
                              };
                            case 'off':
                            default:
                              return {
                                text: lang === 'th' ? 'วันหยุด (Off)' : 'Weekly Off',
                                cls: 'bg-[#FAF3F5] text-[#8A2945] border-[#F2BAC7]',
                              };
                          }
                        })();

                        return (
                          <div
                            key={item.staff.id}
                            className="rounded-2xl border border-[#EFE7DF] bg-[#FFFDFB] p-2.5 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-bold text-xs sm:text-sm text-[#3D322C] truncate">
                                {lang === 'th' ? item.staff.nameTh : item.staff.nameEn}
                                {item.isNightWatch ? ' 🌙' : ''}
                              </span>
                              <span
                                className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold tabular-nums whitespace-nowrap ${statusBadge.cls}`}
                              >
                                {statusBadge.text}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E5C52] tabular-nums">
                              <span>
                                {item.scheduleStatus === 'working'
                                  ? lang === 'th'
                                    ? `กะ ${item.effectiveShift} (${item.shiftTimeRange})`
                                    : `Shift ${item.effectiveShift} (${item.shiftTimeRange})`
                                  : item.leaveEntry
                                  ? getLeaveTypeLabel(item.leaveEntry.leaveType, lang)
                                  : lang === 'th'
                                  ? 'หยุดประจำสัปดาห์'
                                  : 'Weekly Off'}
                              </span>
                              {item.clockLog && (
                                <span
                                  className={`font-bold ${
                                    item.lateMinutes > 0
                                      ? 'text-[#DC2626]'
                                      : 'text-[#15803D]'
                                  }`}
                                >
                                  {item.clockLog.clockInTime}
                                  {item.clockLog.clockOutTime
                                    ? `–${item.clockLog.clockOutTime}`
                                    : ''}
                                </span>
                              )}
                            </div>

                            {item.statusCode === 'clocked_out' && item.lateMinutes > 0 && (
                              <div className="text-[11px] font-bold text-[#DC2626] tabular-nums">
                                {lang === 'th'
                                  ? `เข้างานสาย ${formatAttendanceDuration(
                                      item.lateMinutes,
                                      lang
                                    )}`
                                  : `Arrived Late ${formatAttendanceDuration(
                                      item.lateMinutes,
                                      lang
                                    )}`}
                              </div>
                            )}

                            {item.statusCode === 'clocked_out' &&
                              item.lateMinutes === 0 &&
                              item.earlyMinutes > 0 && (
                                <div className="text-[11px] font-bold text-[#15803D] tabular-nums">
                                  {lang === 'th'
                                    ? `มาก่อนเวลา ${formatAttendanceDuration(
                                        item.earlyMinutes,
                                        lang
                                      )}`
                                    : `Arrived Early ${formatAttendanceDuration(
                                        item.earlyMinutes,
                                        lang
                                      )}`}
                                </div>
                              )}

                            {item.promotedToEarlyShift && (
                              <div className="text-[10px] font-semibold text-[#8A2945]">
                                {lang === 'th'
                                  ? '↑ เลื่อนเข้ากะเช้าอัตโนมัติ'
                                  : '↑ Auto Shift A'}
                              </div>
                            )}

                            {item.leaveEntry?.reason && (
                              <div className="text-[10px] text-[#7B695F] truncate">
                                {item.leaveEntry.reason}
                              </div>
                            )}
                            {item.clockLog?.note && (
                              <div className="text-[10px] text-[#7B695F] truncate">
                                {item.clockLog.note}
                              </div>
                            )}
                            {def &&
                              item.scheduleStatus === 'working' &&
                              !item.clockLog &&
                              item.statusCode === 'not_open_yet' && (
                                <div className="text-[10px] text-[#7B695F] tabular-nums">
                                  {lang === 'th'
                                    ? `เปิดลงเวลาก่อนเข้ากะ 15 นาที (${item.earlyOpenHHMM} น.)`
                                    : `Clock-in opens 15m early (${item.earlyOpenHHMM})`}
                                </div>
                              )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <>
                      <div>
                        <h3 className="text-sm font-bold text-[#3D322C]">
                          {lang === 'th'
                            ? `พนักงาน & วันหยุดคงเหลือ (${effectiveYear})`
                            : `Staff & Quota (${effectiveYear})`}
                        </h3>
                        <p className="text-[11px] text-[#7B695F]">
                          {lang === 'th'
                            ? 'วันหยุดประจำสัปดาห์ · ไนท์วอช · คงเหลือ/30 วัน'
                            : 'Weekly Off · Night Watch · Remaining / 30d'}
                        </p>
                      </div>

                      <div className="space-y-2.5">
                        {(() => {
                          const todaySchedule = getEffectiveDayScheduleForStaff(
                            state,
                            effectiveDT.effectiveDateKey
                          );
                          const todayMap = new Map(todaySchedule.map((r) => [r.staff.id, r]));
                          return activeStaffList.map((st) => {
                            const q = getStaffQuotaSummary(st, state.leaveEntries, effectiveYear);
                            const todayItem = todayMap.get(st.id);
                            const todayShiftCode = todayItem?.effectiveShift ?? st.defaultShift;
                            const def = NANNY_SHIFT_DEFS[todayShiftCode];
                            const earlyOpenHHMM = formatMinutesToHHMM(
                              getEarlyClockInOpenMins(todayShiftCode)
                            );
                            return (
                              <div
                                key={st.id}
                                className="rounded-2xl border border-[#EFE7DF] bg-[#FFFDFB] p-3 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-sm text-[#3D322C]">
                                    {lang === 'th' ? st.nameTh : st.nameEn}
                                  </span>
                                  {todayItem?.status === 'off' ? (
                                    <span className="rounded-md bg-[#FAF3F5] px-2 py-0.5 text-[11px] font-bold text-[#8A2945]">
                                      {lang === 'th' ? 'วันนี้: Off' : 'Today: Off'}
                                    </span>
                                  ) : todayItem?.leaveEntry ? (
                                    <span className="rounded-md bg-[#FFF8EB] px-2 py-0.5 text-[11px] font-bold text-amber-700">
                                      {lang === 'th' ? 'วันนี้: ลา' : 'Today: Leave'}
                                    </span>
                                  ) : (
                                    <span
                                      className="rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums"
                                      style={{ backgroundColor: def.badgeBg, color: def.badgeText }}
                                    >
                                      {lang === 'th'
                                        ? `วันนี้: กะ ${todayShiftCode}`
                                        : `Today: ${todayShiftCode}`}
                                      {todayItem?.isNightWatch ? ' 🌙' : ''}
                                    </span>
                                  )}
                                </div>
                                {todayItem?.status === 'working' && (
                                  <div className="text-[11px] text-[#114A42] font-semibold tabular-nums">
                                    {lang === 'th'
                                      ? `เข้ากะ ${def.timeRange} · เปิดลงเวลา ${earlyOpenHHMM} น.`
                                      : `Shift ${def.timeRange} · Clock-in opens ${earlyOpenHHMM}`}
                                  </div>
                                )}
                                <div className="flex items-center justify-between text-xs tabular-nums">
                                  <span className="text-[#6E5C52]">
                                    {lang === 'th' ? 'วันหยุดคงเหลือ:' : 'Remaining:'}
                                  </span>
                                  <span className="font-extrabold text-[#114A42]">
                                    {q.remaining} / {q.quota} {lang === 'th' ? 'วัน' : 'd'}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[#7B695F] flex flex-wrap justify-between gap-1">
                                  <span>
                                    Off:{' '}
                                    {lang === 'th'
                                      ? DAY_NAMES_SHORT_TH[st.weeklyOffDay]
                                      : DAY_NAMES_SHORT_EN[st.weeklyOffDay]}
                                  </span>
                                  <span>
                                    🌙{' '}
                                    {st.nightWatchDays.length > 0
                                      ? st.nightWatchDays
                                          .map((d) =>
                                            lang === 'th'
                                              ? DAY_NAMES_SHORT_TH[d]
                                              : DAY_NAMES_SHORT_EN[d]
                                          )
                                          .join(', ')
                                      : '—'}
                                  </span>
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </>
                  )}
                </aside>
              )}
            </div>
          </>
        )}
      </main>
      )}

      {/* Dedicated Landscape A4 Print Sheet (Only visible when window.print() is triggered) */}
      <section className="nanny2027-print-only nanny2027-print-landscape p-2 text-[#2E2522]">
        <div className="flex items-center justify-between border-b border-[#D8C7B8] pb-1.5 mb-2">
          <div>
            <h1 className="text-base font-extrabold">
              Barnhem Nanny {effectiveYear} — {monthLabel}
            </h1>
            <div className="text-[10px] text-[#5C4E46]">
              {lang === 'th'
                ? 'สีเขียว: อนุมัติแล้ว · สีส้ม: รออนุมัติ · สีน้ำเงิน: แอดมินบันทึกโดยตรง'
                : 'Green: Approved · Orange: Pending · Blue: Admin Direct'}
            </div>
          </div>
          <div className="text-[10px] font-bold tabular-nums">
            {activeStaffList
              .map((st) => {
                const q = getStaffQuotaSummary(st, state.leaveEntries, effectiveYear);
                return `${lang === 'th' ? st.nameTh : st.nameEn}: ${q.remaining}/${q.quota}d`;
              })
              .join('  |  ')}
          </div>
        </div>

        <div className="grid grid-cols-7 border-t border-l border-[#C9B8AA] text-[10px]">
          {[0, 1, 2, 3, 4, 5, 6].map((dow) => (
            <div
              key={`p_hdr_${dow}`}
              className="border-r border-b border-[#C9B8AA] bg-[#FAF6F2] py-1 text-center font-bold"
            >
              {lang === 'th' ? DAY_NAMES_SHORT_TH[dow] : DAY_NAMES_SHORT_EN[dow]}
            </div>
          ))}
          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.dateKey) {
              return (
                <div
                  key={`p_empty_${idx}`}
                  className="min-h-[68px] border-r border-b border-[#C9B8AA] bg-[#FCFBF9]"
                />
              );
            }
            const dk = cell.dateKey;
            const daySchedule = getEffectiveDayScheduleForStaff(state, dk);
            const offStaff = daySchedule.filter((x) => x.status === 'off');
            const leaveItems = daySchedule.filter((x) => x.leaveEntry !== null);
            const specialItems = getSpecialSchedulesForDate(state.specialSchedules, dk);
            return (
              <div
                key={`p_${dk}`}
                className="min-h-[68px] border-r border-b border-[#C9B8AA] p-1 space-y-0.5"
              >
                <div className="font-bold tabular-nums">{cell.day}</div>
                {specialItems.map((sp) => (
                  <div key={sp.id} className="text-[9px] font-bold text-[#4B3573] truncate">
                    ★ {lang === 'th' ? sp.titleTh : sp.titleEn}
                  </div>
                ))}
                {offStaff.length > 0 && (
                  <div className="text-[9px] text-[#6E5C52]">
                    Off:{' '}
                    {offStaff
                      .map((x) => (lang === 'th' ? x.staff.nameTh : x.staff.nameEn))
                      .join(', ')}
                  </div>
                )}
                {leaveItems.map((item) => {
                  const lv = item.leaveEntry!;
                  const colorClass =
                    lv.status === 'admin_direct'
                      ? 'text-sky-700'
                      : lv.status === 'pending'
                      ? 'text-amber-600'
                      : 'text-emerald-700';
                  return (
                    <div key={lv.id} className={`text-[9px] leading-tight ${colorClass}`}>
                      <span className="font-bold">
                        {lang === 'th' ? item.staff.nameTh : item.staff.nameEn}
                      </span>{' '}
                      ({lang === 'th' ? `ล่วงหน้า ${lv.advanceNoticeDays}ว.` : `${lv.advanceNoticeDays}d`})
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>

      {/* Modals */}
      <Nanny2027ClockInOutModal
        open={clockModalOpen}
        state={state}
        effectiveDateKey={effectiveDT.effectiveDateKey}
        effectiveHHMM={effectiveDT.effectiveHHMM}
        effectiveMinutes={effectiveDT.effectiveMinutes}
        lang={lang}
        onClockIn={({ staffId, shift, note, usedEarlyInCode }) => {
          const rec: NannyClockRecord = {
            id: `nclock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            dateKey: effectiveDT.effectiveDateKey,
            staffId,
            shift,
            clockInTime: effectiveDT.effectiveHHMM,
            clockInMinutes: effectiveDT.effectiveMinutes,
            note,
            usedEarlyInCode,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          commitNannyState((prev) => ({
            ...prev,
            clockLogs: [rec, ...prev.clockLogs],
          }));
          const st = state.staff.find((s) => s.id === staffId);
          onShowAlert({
            icon: '🕒',
            title: lang === 'th' ? 'ลงเวลาเข้างานเรียบร้อย' : 'Clocked In Successfully',
            message:
              lang === 'th'
                ? `${st?.nameTh ?? ''} เข้างานกะ ${shift} เวลา ${effectiveDT.effectiveHHMM} น.`
                : `${st?.nameEn ?? ''} clocked in for Shift ${shift} at ${effectiveDT.effectiveHHMM}.`,
            tone: 'mint',
          });
        }}
        onClockOut={({ logId, note, usedEarlyOutCode }) => {
          commitNannyState((prev) => ({
            ...prev,
            clockLogs: prev.clockLogs.map((c) =>
              c.id === logId
                ? {
                    ...c,
                    clockOutTime: effectiveDT.effectiveHHMM,
                    clockOutMinutes: effectiveDT.effectiveMinutes,
                    note: note || c.note,
                    usedEarlyOutCode,
                    updatedAt: new Date().toISOString(),
                  }
                : c
            ),
          }));
          onShowAlert({
            icon: '✅',
            title: lang === 'th' ? 'ลงเวลาออกงานเรียบร้อย' : 'Clocked Out Successfully',
            message:
              lang === 'th'
                ? `บันทึกเวลาออกงาน ${effectiveDT.effectiveHHMM} น. เรียบร้อยแล้วค่ะ`
                : `Clock-out recorded at ${effectiveDT.effectiveHHMM}.`,
            tone: 'mint',
          });
        }}
        onShowAlert={onShowAlert}
        onOpenTimestampCamera={(staff) => {
          setClockModalOpen(false);
          setNannyCameraNightWatch(false);
          setNannyCameraStaff(staff);
        }}
        onClose={() => setClockModalOpen(false)}
      />

      <Nanny2027NightWatchPinModal
        open={nightWatchPinOpen}
        state={state}
        testOverrideDate={state.settings.testModeEnabled ? effectiveDT.effectiveDateObj : null}
        lang={lang}
        onVerifiedOpenNightWatchCamera={(staff) => {
          setNightWatchPinOpen(false);
          setNannyCameraNightWatch(true);
          setNannyCameraStaff(staff);
        }}
        onShowAlert={onShowAlert}
        onClose={() => setNightWatchPinOpen(false)}
      />

      <TimestampCameraModal
        open={Boolean(nannyCameraStaff)}
        kids={[]}
        staffPins={[state.settings.adminPin, ...state.staff.map((s) => s.pin)]}
        now={now}
        lang={lang}
        orgName={orgName}
        todayPhotos={(onSaveReturnHomePhoto ? returnHomePhotos : localNannyPhotos).filter(
          (p) => p.dateKey === getDateKey(now)
        )}
        allPhotos={onSaveReturnHomePhoto ? returnHomePhotos : localNannyPhotos}
        returnHomeDriveUrl={returnHomeDriveUrl}
        syncWebhookUrl={syncWebhookUrl}
        staffCreatorUnlocked={true}
        initialTab="camera"
        staffSubject={nannyCameraStaff}
        staffOnlyMode={true}
        nightWatchMode={nannyCameraNightWatch}
        useVerifiedServerTime={true}
        testOverrideDate={state.settings.testModeEnabled ? effectiveDT.effectiveDateObj : null}
        onSavePhoto={(photo) => {
          if (onSaveReturnHomePhoto) {
            onSaveReturnHomePhoto(photo);
          } else {
            setLocalNannyPhotos((prev) => [photo, ...prev]);
          }
        }}
        onDeletePhoto={onDeleteReturnHomePhoto}
        onClose={() => {
          setNannyCameraStaff(null);
          setNannyCameraNightWatch(false);
        }}
        onShowAlert={onShowAlert}
      />

      <Nanny2027AdvanceLeaveModal
        open={advanceLeaveOpen}
        state={state}
        effectiveDateKey={effectiveDT.effectiveDateKey}
        lang={lang}
        onSubmitRequest={(entry: NannyLeaveEntry) => {
          commitNannyState((prev) => ({
            ...prev,
            leaveEntries: [entry, ...prev.leaveEntries],
          }));
        }}
        onShowAlert={onShowAlert}
        onClose={() => setAdvanceLeaveOpen(false)}
      />

      <Nanny2027WeeklyScheduleModal
        open={weeklyScheduleOpen}
        state={state}
        anchorDateKey={effectiveDT.effectiveDateKey}
        lang={lang}
        onClose={() => setWeeklyScheduleOpen(false)}
      />

      {/* Admin PIN Gate (Default 1234) */}
      <PinPadModal
        open={adminPinModalOpen}
        lang={lang}
        lockedRemainingSec={adminPinGuard.remainingSec}
        title={
          lang === 'th'
            ? `🛡️ เข้าสู่โหมดแอดมิน Nanny ${effectiveYear}`
            : `🛡️ Enter Nanny ${effectiveYear} Admin PIN`
        }
        subtitle={
          lang === 'th'
            ? 'กรุณาใส่รหัส PIN แอดมิน 4 หลัก เพื่อจัดการพนักงาน อนุมัติวันลา และตั้งค่าระบบค่ะ'
            : 'Enter your 4-digit Admin PIN to manage staff, approvals, and settings.'
        }
        onCancel={() => setAdminPinModalOpen(false)}
        onSubmitPin={(pin) => {
          if (adminPinGuard.isLocked) {
            onShowAlert({
              icon: '🔒',
              title: lang === 'th' ? 'ระบบล็อกชั่วคราว' : 'Temporarily Locked',
              message: formatPinLockoutMessage(adminPinGuard.remainingSec, lang),
              tone: 'pink',
            });
            return;
          }
          if (pin === state.settings.adminPin) {
            adminPinGuard.recordSuccess();
            setAdminPinModalOpen(false);
            setAdminModeOpen(true);
            return;
          }
          const res = adminPinGuard.recordFailure();
          onShowAlert({
            icon: res.lockedNow ? '🔒' : '🔐',
            title: res.lockedNow
              ? lang === 'th'
                ? 'ล็อกชั่วคราว 30 วินาที'
                : 'Locked for 30s'
              : lang === 'th'
              ? 'รหัสแอดมินไม่ถูกต้อง'
              : 'Incorrect Admin PIN',
            message: res.lockedNow
              ? formatPinLockoutMessage(res.lockSec, lang)
              : `${
                  lang === 'th'
                    ? 'กรุณาตรวจสอบรหัส PIN แอดมิน 4 หลักอีกครั้งค่ะ'
                    : 'Please check your 4-digit Admin PIN.'
                }\n${formatPinAttemptsHint(res.attemptsRemaining, lang)}`,
            tone: 'pink',
          });
        }}
      />
    </div>
  );
};
