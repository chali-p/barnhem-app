import React, { useMemo, useState } from 'react';
import { SHORTCUT_ENTRIES, ShortcutTargetMode } from '../data/shortcutEntries';
import { Language } from '../types/barnhem';
import { formatDigitalClock } from '../utils/timeRules';

type GuideAudienceFilter = 'all' | 'kids' | 'guides_records';

interface ShortcutManualViewProps {
  orgName?: string;
  now: Date;
  lang: Language;
  enableSelfieCheckIn0008?: boolean;
  onNavigateMode: (targetMode: Exclude<ShortcutTargetMode, 'timestamp_camera'>) => void;
  onOpenTimestampCamera?: () => void;
  onBackHome: () => void;
}

export const ShortcutManualView: React.FC<ShortcutManualViewProps> = ({
  orgName = 'Barnhem Care & Kids',
  now,
  lang,
  enableSelfieCheckIn0008 = false,
  onNavigateMode,
  onOpenTimestampCamera,
  onBackHome,
}) => {
  const [filter, setFilter] = useState<GuideAudienceFilter>('all');
  const [search, setSearch] = useState('');

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SHORTCUT_ENTRIES.filter((entry) => {
      if (filter !== 'all' && entry.audience !== filter) return false;
      if (!q) return true;
      return (
        entry.pin.includes(q) ||
        entry.titleTh.toLowerCase().includes(q) ||
        entry.titleEn.toLowerCase().includes(q) ||
        entry.summaryTh.toLowerCase().includes(q) ||
        entry.summaryEn.toLowerCase().includes(q)
      );
    });
  }, [filter, search]);

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      {/* Compact Header Card */}
      <section className="rounded-2xl border-2 border-[#A7D3EC] bg-[#FFFDF9] p-3.5 sm:p-4 pastel-shadow space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
              <span className="rounded-lg border border-[#A7D3EC] bg-[#EDF6FF] px-2 py-0.5 text-[#1D4D73]">
                🔑 PIN 0000
              </span>
              <span className="rounded-lg border border-[#C9E7E0] bg-[#EEFBF8] px-2 py-0.5 text-[#114A42] tabular-nums">
                🕒 {formatDigitalClock(now)} {lang === 'th' ? 'น.' : ''}
              </span>
              <span className="text-[#7B695F] font-semibold truncate">{orgName}</span>
            </div>
            <h1 className="text-base sm:text-lg font-extrabold text-[#3D322C] mt-1">
              📖{' '}
              {lang === 'th'
                ? 'คู่มือรหัสลัด 0001–0009 (พิมพ์รหัสหน้าแรก หรือกดเปิดได้เลย)'
                : 'Shortcut PIN Directory 0001–0009'}
            </h1>
          </div>

          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[34px] rounded-xl border border-[#EBD8C3] bg-white hover:bg-[#FAF5EF] text-[#3D322C] px-3 py-1 text-xs font-extrabold cursor-pointer shrink-0"
          >
            ← {lang === 'th' ? 'กลับหน้าหลัก' : 'Back'}
          </button>
        </div>

        {/* Compact Filter + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#EFE6DC]">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all' as const, labelTh: 'ทั้งหมด', labelEn: 'All' },
              { id: 'kids' as const, labelTh: '🧒 น้อง & ส่วนรวม', labelEn: '🧒 Kids & Shared' },
              {
                id: 'guides_records' as const,
                labelTh: '📖 คู่มือ & ประวัติ',
                labelEn: '📖 Guides & Logs',
              },
            ].map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold cursor-pointer transition-colors ${
                    active
                      ? 'border-[#3D322C] bg-[#3D322C] text-white'
                      : 'border-[#E6DDD3] bg-[#FAF8F5] hover:bg-[#EFE9E1] text-[#5E4E45]'
                  }`}
                >
                  {lang === 'th' ? tab.labelTh : tab.labelEn}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'th' ? '🔍 ค้นหารหัส / หัวข้อ...' : '🔍 Search PIN...'}
            className="w-full sm:w-52 rounded-lg border border-[#DED4C8] bg-white px-2.5 py-1 text-xs font-semibold text-[#3D322C] placeholder:text-[#9B897E] focus:outline-none focus:ring-2 focus:ring-[#93C5FD]"
          />
        </div>
      </section>

      {/* Compact Long Horizontal Rows (0001 - 0009) */}
      <div className="space-y-1.5">
        {filteredEntries.map((item) => (
          <div
            key={item.pin}
            className={`rounded-xl border ${item.rowCls} px-3 py-2 flex items-center justify-between gap-2.5 shadow-2xs`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span
                className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold tabular-nums shrink-0 ${item.badgeCls}`}
              >
                {item.pin}
              </span>
              <span className="text-base shrink-0">{item.emoji}</span>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-extrabold text-[#3D322C] truncate">
                  {lang === 'th' ? item.titleTh : item.titleEn}
                </div>
                <div className="text-[11px] text-[#6E5C52] truncate">
                  {lang === 'th' ? item.summaryTh : item.summaryEn}
                </div>
              </div>
            </div>

            {item.targetMode ? (
              <button
                type="button"
                onClick={() => {
                  if (item.targetMode === 'timestamp_camera') {
                    onOpenTimestampCamera?.();
                    return;
                  }
                  onNavigateMode(item.targetMode!);
                }}
                className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-[11px] font-extrabold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  item.targetMode === 'timestamp_camera' && !enableSelfieCheckIn0008
                    ? 'bg-[#FFF0F3] border-[#F3B7C0] text-[#8B1D36] hover:bg-[#FFE4EA]'
                    : item.btnCls
                }`}
              >
                {item.targetMode === 'timestamp_camera' && !enableSelfieCheckIn0008
                  ? lang === 'th'
                    ? '🔒 รอผู้สร้างเปิด 0008'
                    : '🔒 Locked'
                  : lang === 'th'
                  ? 'เปิดดู →'
                  : 'Open →'}
              </button>
            ) : (
              <span className="min-h-[30px] inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 opacity-75 bg-[#F5F5F4] border-[#D6D3D1] text-[#78716C]">
                {lang === 'th' ? 'ว่างอยู่' : 'Empty'}
              </span>
            )}
          </div>
        ))}
      </div>

      {filteredEntries.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#DFD5CA] bg-white p-5 text-center text-xs font-bold text-[#7B695F]">
          {lang === 'th' ? 'ไม่พบหัวข้อที่ค้นหาค่ะ' : 'No matching shortcut PIN found.'}
        </div>
      )}
    </div>
  );
};
