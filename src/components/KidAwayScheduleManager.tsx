import React, { useMemo, useState } from 'react';
import {
  AppSettings,
  KidAwayScheduleRule,
  Language,
  Member,
  ModalAlertPayload,
} from '../types/barnhem';
import {
  formatAwayWeekdaysEn,
  formatAwayWeekdaysTh,
  getKidAwaySummary,
  WEEKDAY_NAMES_EN,
  WEEKDAY_NAMES_TH,
} from '../utils/piggyBank';
import { getDateKey } from '../utils/timeRules';

interface KidAwayScheduleManagerProps {
  kids: Member[];
  settings: AppSettings;
  now: Date;
  lang: Language;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onShowAlert?: (payload: ModalAlertPayload) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

const WEEKDAY_ITEMS = [
  { iso: 1, shortTh: 'จ', shortEn: 'Mon', fullTh: 'จันทร์', fullEn: 'Monday' },
  { iso: 2, shortTh: 'อ', shortEn: 'Tue', fullTh: 'อังคาร', fullEn: 'Tuesday' },
  { iso: 3, shortTh: 'พ', shortEn: 'Wed', fullTh: 'พุธ', fullEn: 'Wednesday' },
  { iso: 4, shortTh: 'พฤ', shortEn: 'Thu', fullTh: 'พฤหัส', fullEn: 'Thursday' },
  { iso: 5, shortTh: 'ศ', shortEn: 'Fri', fullTh: 'ศุกร์', fullEn: 'Friday' },
  { iso: 6, shortTh: 'ส', shortEn: 'Sat', fullTh: 'เสาร์', fullEn: 'Saturday' },
  { iso: 7, shortTh: 'อา', shortEn: 'Sun', fullTh: 'อาทิตย์', fullEn: 'Sunday' },
];

export const KidAwayScheduleManager: React.FC<KidAwayScheduleManagerProps> = ({
  kids,
  settings,
  now,
  lang,
  onUpdateSettings,
  onShowAlert,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | 'away_only' | '1' | '2' | '3'>('all');
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});

  const todayKey = getDateKey(now);
  const todayIso = now.getDay() === 0 ? 7 : now.getDay();
  const todayDayTh = WEEKDAY_NAMES_TH[todayIso] ?? '';
  const todayDayEn = WEEKDAY_NAMES_EN[todayIso] ?? '';

  const schedules = settings.kidAwaySchedules ?? {};

  const sortedKids = useMemo(
    () =>
      [...kids].sort((a, b) => {
        const gDiff = (a.group ?? 1) - (b.group ?? 1);
        if (gDiff !== 0) return gDiff;
        return a.nickname.localeCompare(b.nickname, 'th');
      }),
    [kids]
  );

  const kidsAwayToday = useMemo(
    () =>
      sortedKids
        .map((kid) => ({
          kid,
          summary: getKidAwaySummary(kid, todayKey, settings),
        }))
        .filter((x) => x.summary.isAway),
    [settings, sortedKids, todayKey]
  );

  const kidsWithAnySchedule = useMemo(
    () =>
      sortedKids.filter((kid) => {
        const s = getKidAwaySummary(kid, todayKey, settings);
        return s.recurringWeekdays.length > 0 || Boolean(s.untilDateKey);
      }),
    [settings, sortedKids, todayKey]
  );

  const filteredKids = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedKids.filter((kid) => {
      if (groupFilter === 'away_only') {
        const s = getKidAwaySummary(kid, todayKey, settings);
        if (!s.isAway && s.recurringWeekdays.length === 0 && !s.untilDateKey) {
          return false;
        }
      } else if (groupFilter !== 'all') {
        if (String(kid.group ?? 1) !== groupFilter) return false;
      }
      if (!q) return true;
      return (
        kid.nickname.toLowerCase().includes(q) ||
        kid.fullName.toLowerCase().includes(q) ||
        kid.id.toLowerCase().includes(q)
      );
    });
  }, [groupFilter, searchQuery, settings, sortedKids, todayKey]);

  const updateKidRule = (
    kid: Member,
    updater: (prev: KidAwayScheduleRule) => KidAwayScheduleRule
  ) => {
    const current: KidAwayScheduleRule = schedules[kid.id] ?? {
      weekdays: [],
      untilDateKey: null,
      reason: '',
    };
    const nextRuleRaw = updater({
      weekdays: Array.isArray(current.weekdays) ? [...current.weekdays] : [],
      untilDateKey: current.untilDateKey ?? null,
      reason: current.reason ?? '',
    });
    const cleanWeekdays = [...new Set(nextRuleRaw.weekdays)]
      .filter((d) => d >= 1 && d <= 7)
      .sort((a, b) => a - b);
    const cleanUntil =
      nextRuleRaw.untilDateKey && nextRuleRaw.untilDateKey.trim().length > 0
        ? nextRuleRaw.untilDateKey.trim().slice(0, 16)
        : null;
    const cleanReason = (nextRuleRaw.reason ?? '').trim().slice(0, 120);

    const nextSchedules: Record<string, KidAwayScheduleRule> = { ...schedules };
    if (cleanWeekdays.length === 0 && !cleanUntil && !cleanReason) {
      delete nextSchedules[kid.id];
    } else {
      nextSchedules[kid.id] = {
        weekdays: cleanWeekdays,
        ...(cleanUntil ? { untilDateKey: cleanUntil } : {}),
        ...(cleanReason ? { reason: cleanReason } : {}),
      };
    }
    onUpdateSettings({ kidAwaySchedules: nextSchedules });
  };

  const toggleWeekday = (kid: Member, isoDay: number) => {
    updateKidRule(kid, (prev) => {
      const exists = prev.weekdays.includes(isoDay);
      const nextDays = exists
        ? prev.weekdays.filter((d) => d !== isoDay)
        : [...prev.weekdays, isoDay];
      return {
        ...prev,
        weekdays: nextDays,
      };
    });
  };

  const clearKidSchedule = (kid: Member) => {
    const nextSchedules: Record<string, KidAwayScheduleRule> = { ...schedules };
    delete nextSchedules[kid.id];
    setReasonDrafts((prev) => {
      const copy = { ...prev };
      delete copy[kid.id];
      return copy;
    });
    onUpdateSettings({ kidAwaySchedules: nextSchedules });
    onShowAlert?.({
      icon: '🏠',
      title: lang === 'th' ? `ล้างตารางไม่อยู่ของน้อง${kid.nickname} แล้ว` : `Cleared ${kid.nickname}`,
      message:
        lang === 'th'
          ? `น้อง${kid.nickname} กลับมาอยู่ในสถานะอยู่มูลนิธิทุกวันตามปกติค่ะ`
          : `${kid.nickname} is now marked present every day.`,
      tone: 'mint',
    });
  };

  return (
    <section className="no-print rounded-[28px] border-2 border-[#C8B7EB] bg-gradient-to-br from-[#FBF8FF] to-[#FFFDF9] p-5 pastel-shadow space-y-4">
      {/* Header + Collapse Button */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-2xl">🏡</span>
            <h3 className="text-base sm:text-lg font-extrabold text-[#3E2B63]">
              {lang === 'th'
                ? 'ตั้งค่าวันเด็กไม่อยู่มูลนิธิ (ประจำสัปดาห์ / เฉพาะวัน)'
                : 'Kids Away From Foundation Schedule'}
            </h3>
            <span className="rounded-full bg-[#EFE8FC] border border-[#C8B7EB] px-2.5 py-0.5 text-xs font-extrabold text-[#4D307F]">
              {lang === 'th'
                ? `ตั้งตารางไว้ ${kidsWithAnySchedule.length} คน · วันนี้ไม่อยู่ ${kidsAwayToday.length} คน`
                : `${kidsWithAnySchedule.length} Scheduled · ${kidsAwayToday.length} Away Today`}
            </span>
          </div>
          <p className="text-xs text-[#5B4782]">
            {lang === 'th'
              ? 'เลือกวันที่น้องไม่อยู่มูลนิธิเป็นประจำ (เช่น กวางไม่อยู่ทุกวันอาทิตย์, เสือไม่อยู่ทุกวันเสาร์) หรือกำหนดวันลาถึงวันที่ ระบบจะงดหักค่าไปโรงเรียน 70฿ งดเตือนสาย และขึ้นป้าย 🏡 ไม่อยู่ ให้อัตโนมัติค่ะ'
              : 'Configure recurring weekly days or specific leave dates when kids are away from the foundation. Automatically skips daily deductions and late alerts.'}
          </p>
        </div>

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="min-h-[38px] rounded-xl border border-[#C8B7EB] bg-[#EFE8FC] hover:bg-[#E2D6FA] px-3.5 py-1.5 text-xs font-extrabold text-[#3E2B63] cursor-pointer shrink-0"
          >
            {isCollapsed
              ? lang === 'th'
                ? '👁️ กดแสดงตารางตั้งค่า'
                : '👁️ Show'
              : lang === 'th'
              ? '🙈 ซ่อนไว้ก่อน'
              : '🙈 Hide'}
          </button>
        )}
      </div>

      {/* Live Today Away Summary Strip (Always visible even when collapsed!) */}
      <div className="rounded-2xl border border-[#DFD2F6] bg-white px-4 py-3 space-y-2">
        <div className="text-xs font-extrabold text-[#3E2B63] flex flex-wrap items-center justify-between gap-2">
          <span>
            📅{' '}
            {lang === 'th'
              ? `สรุปน้องที่ไม่อยู่มูลนิธิวันนี้ (วัน${todayDayTh} ${todayKey}):`
              : `Kids Away Today (${todayDayEn} ${todayKey}):`}
          </span>
          <span className="text-[11px] font-bold text-[#6E5C52]">
            {lang === 'th'
              ? `ไม่อยู่วันนี้ ${kidsAwayToday.length}/${sortedKids.length} คน`
              : `${kidsAwayToday.length}/${sortedKids.length} away`}
          </span>
        </div>
        {kidsAwayToday.length === 0 ? (
          <div className="text-xs font-semibold text-[#1B5E52] bg-[#EDFBF7] border border-[#BCE3DA] rounded-xl px-3 py-2">
            🏠{' '}
            {lang === 'th'
              ? 'วันนี้น้องๆ อยู่มูลนิธิครบทุกคน (ไม่มีคนติดวันลา/วันหยุดประจำ)'
              : 'All kids are present at the foundation today.'}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {kidsAwayToday.map(({ kid, summary }) => (
              <span
                key={kid.id}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8B7EB] bg-[#F5EEFF] px-3 py-1 text-xs font-extrabold text-[#422873]"
              >
                <span>{kid.emoji}</span>
                <span>{kid.nickname}</span>
                <span className="text-[11px] font-bold text-[#6E4EA8]">
                  ({lang === 'th' ? summary.reasonTh : summary.reasonEn})
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {!isCollapsed && (
        <div className="space-y-3">
          {/* Filter + Search Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', th: `ทั้งหมด (${sortedKids.length})`, en: `All (${sortedKids.length})` },
                  {
                    id: 'away_only',
                    th: `มีตารางไม่อยู่ (${kidsWithAnySchedule.length})`,
                    en: `Scheduled (${kidsWithAnySchedule.length})`,
                  },
                  { id: '1', th: 'กลุ่ม 1', en: 'G1' },
                  { id: '2', th: 'กลุ่ม 2', en: 'G2' },
                  { id: '3', th: 'กลุ่ม 3', en: 'G3' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGroupFilter(tab.id)}
                  className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-extrabold cursor-pointer transition-colors ${
                    groupFilter === tab.id
                      ? 'border-[#6D47B5] bg-[#6D47B5] text-white'
                      : 'border-[#DFD2F6] bg-white hover:bg-[#F5EEFF] text-[#4D307F]'
                  }`}
                >
                  {lang === 'th' ? tab.th : tab.en}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'th' ? '🔍 ค้นหาชื่อน้อง เช่น กวาง, เสือ...' : '🔍 Search kid...'}
              className="w-full sm:w-56 rounded-xl border border-[#DFD2F6] bg-white px-3 py-1.5 text-xs font-semibold text-[#3D322C] focus:outline-none focus:ring-2 focus:ring-[#9E82D9]"
            />
          </div>

          {/* Per-Kid Away Schedule Rows */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {filteredKids.map((kid) => {
              const rule = schedules[kid.id];
              const selectedDays = Array.isArray(rule?.weekdays) ? rule.weekdays : [];
              const summary = getKidAwaySummary(kid, todayKey, settings);
              const reasonVal =
                reasonDrafts[kid.id] !== undefined ? reasonDrafts[kid.id] : rule?.reason ?? '';
              const untilVal = rule?.untilDateKey ?? '';
              const hasRule =
                selectedDays.length > 0 || Boolean(untilVal) || Boolean((rule?.reason ?? '').trim());

              return (
                <div
                  key={kid.id}
                  className={`rounded-2xl border-2 p-3.5 space-y-2.5 transition-colors ${
                    summary.isAway
                      ? 'border-[#9E82D9] bg-[#F6F0FF]'
                      : hasRule
                      ? 'border-[#DFD2F6] bg-white'
                      : 'border-[#EDE7E1] bg-white/90'
                  }`}
                >
                  {/* Kid Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-2xl leading-none">{kid.emoji}</span>
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-[#3D322C] truncate">
                          {kid.nickname}{' '}
                          <span className="text-[11px] font-bold text-[#7B695F]">
                            (กลุ่ม {kid.group ?? 1})
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-[#5B4782] truncate">
                          {selectedDays.length > 0
                            ? lang === 'th'
                              ? `ไม่อยู่ทุกวัน: ${formatAwayWeekdaysTh(selectedDays)}`
                              : `Away every: ${formatAwayWeekdaysEn(selectedDays)}`
                            : untilVal
                            ? lang === 'th'
                              ? `ลาถึงวันที่ ${untilVal}`
                              : `Away until ${untilVal}`
                            : lang === 'th'
                            ? 'อยู่มูลนิธิปกติทุกวัน'
                            : 'Present every day'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                          summary.isAway
                            ? 'bg-[#5B359E] text-white'
                            : 'bg-[#E8FAF6] text-[#114A42] border border-[#BCE3DA]'
                        }`}
                      >
                        {summary.isAway
                          ? lang === 'th'
                            ? '🏡 วันนี้ไม่อยู่'
                            : '🏡 Away Today'
                          : lang === 'th'
                          ? '🏠 วันนี้อยู่'
                          : '🏠 Present'}
                      </span>
                      {hasRule && (
                        <button
                          type="button"
                          onClick={() => clearKidSchedule(kid)}
                          className="rounded-lg border border-[#F3B7C0] bg-[#FFF5F7] hover:bg-[#FFE4EA] px-2 py-0.5 text-[11px] font-bold text-[#8B1D36] cursor-pointer"
                        >
                          {lang === 'th' ? 'ล้าง' : 'Clear'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 7 Recurring Weekday Buttons */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-[#5B4782]">
                      {lang === 'th'
                        ? '🗓️ กดเลือกวันที่น้อง "ไม่อยู่ประจำทุกสัปดาห์":'
                        : '🗓️ Recurring weekly away days:'}
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {WEEKDAY_ITEMS.map((wd) => {
                        const active = selectedDays.includes(wd.iso);
                        const isTodayBtn = wd.iso === todayIso;
                        return (
                          <button
                            key={wd.iso}
                            type="button"
                            onClick={() => toggleWeekday(kid, wd.iso)}
                            title={
                              lang === 'th'
                                ? `ไม่อยู่ทุกวัน${wd.fullTh}`
                                : `Away every ${wd.fullEn}`
                            }
                            className={`min-h-[34px] rounded-xl border text-xs font-extrabold cursor-pointer transition-all flex flex-col items-center justify-center ${
                              active
                                ? 'border-[#5B359E] bg-[#6D47B5] text-white shadow-2xs'
                                : isTodayBtn
                                ? 'border-[#9E82D9] bg-[#FBF8FF] hover:bg-[#EFE8FC] text-[#3E2B63]'
                                : 'border-[#E6DCD2] bg-[#FAF7F3] hover:bg-[#EFE8FC] text-[#5B4782]'
                            }`}
                          >
                            <span>{lang === 'th' ? wd.shortTh : wd.shortEn}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Reason Note + Optional Temporary End Date */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-0.5">
                    <div className="sm:col-span-7">
                      <input
                        type="text"
                        value={reasonVal}
                        onChange={(e) =>
                          setReasonDrafts((prev) => ({
                            ...prev,
                            [kid.id]: e.target.value,
                          }))
                        }
                        onBlur={() => {
                          if (reasonDrafts[kid.id] === undefined) return;
                          const trimmed = reasonDrafts[kid.id].trim();
                          if (trimmed !== (rule?.reason ?? '').trim()) {
                            updateKidRule(kid, (prev) => ({
                              ...prev,
                              reason: trimmed,
                            }));
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        placeholder={
                          lang === 'th'
                            ? 'หมายเหตุ เช่น กลับบ้าน / ฝึกงาน'
                            : 'Reason e.g. Home leave'
                        }
                        className="w-full rounded-xl border border-[#DFD2F6] bg-[#FCF9FF] px-2.5 py-1.5 text-xs font-semibold text-[#3D322C] focus:outline-none focus:ring-2 focus:ring-[#9E82D9]"
                      />
                    </div>
                    <div className="sm:col-span-5 flex items-center gap-1">
                      <input
                        type="date"
                        value={untilVal}
                        onChange={(e) =>
                          updateKidRule(kid, (prev) => ({
                            ...prev,
                            untilDateKey: e.target.value || null,
                          }))
                        }
                        title={
                          lang === 'th'
                            ? 'ลาพักเพิ่มเติมถึงวันที่ (ไม่บังคับ)'
                            : 'Temporary away until date (optional)'
                        }
                        className="w-full rounded-xl border border-[#DFD2F6] bg-[#FCF9FF] px-2 py-1.5 text-xs font-bold text-[#3E2B63]"
                      />
                      {untilVal && (
                        <button
                          type="button"
                          onClick={() =>
                            updateKidRule(kid, (prev) => ({
                              ...prev,
                              untilDateKey: null,
                            }))
                          }
                          title={lang === 'th' ? 'ลบวันสิ้นสุด' : 'Clear date'}
                          className="rounded-lg border border-[#E6DCD2] bg-white hover:bg-[#FFE4EA] px-2 py-1.5 text-[11px] font-bold text-[#8B1D36] cursor-pointer shrink-0"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
