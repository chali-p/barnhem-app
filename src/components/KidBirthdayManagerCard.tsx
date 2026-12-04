import React, { useState } from 'react';
import { Language, Member, ModalAlertPayload } from '../types/barnhem';
import {
  formatKidBirthdayLabel,
  getMaxDaysInMonth,
  isKidBirthdayOnDate,
  THAI_MONTHS_SHORT,
  EN_MONTHS_SHORT,
} from '../utils/birthday';

interface KidBirthdayManagerCardProps {
  kids: Member[];
  now: Date;
  lang: Language;
  readOnly?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onUpdateKid: (kidId: string, updater: (prev: Member) => Member, eventLabel: string) => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
}

export const KidBirthdayManagerCard: React.FC<KidBirthdayManagerCardProps> = ({
  kids,
  now,
  lang,
  readOnly = false,
  isCollapsed = false,
  onToggleCollapse,
  onUpdateKid,
  onShowAlert,
}) => {
  const [groupFilter, setGroupFilter] = useState<0 | 1 | 2 | 3>(0);
  const [search, setSearch] = useState('');

  const configuredCount = kids.filter((k) => Boolean(k.birthMonth && k.birthDay)).length;
  const todayBirthdays = kids.filter((k) => isKidBirthdayOnDate(k, now));

  const filteredKids = kids.filter((k) => {
    if (groupFilter !== 0 && k.group !== groupFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      k.nickname.toLowerCase().includes(q) ||
      k.fullName.toLowerCase().includes(q) ||
      k.id.toLowerCase().includes(q)
    );
  });

  return (
    <section className="no-print rounded-[28px] border-2 border-[#F3B7C0] bg-[#FFFDF9] p-5 pastel-shadow space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h3 className="text-lg font-extrabold text-[#7B2E3B] flex flex-wrap items-center gap-2">
            <span>🎂</span>
            <span>
              {lang === 'th'
                ? 'ข้อมูลวันเกิดน้อง & เค้กวันเกิดหน้าแรก'
                : 'Kids’ Birthdays & Home Celebration Cake'}
            </span>
            <span className="rounded-xl border border-[#F3B7C0] bg-[#FFF0F4] px-2.5 py-0.5 text-xs font-extrabold text-[#7B2E3B] tabular-nums">
              {configuredCount}/{kids.length} {lang === 'th' ? 'คน' : 'set'}
            </span>
          </h3>
          <p className="text-xs text-[#6E5C52]">
            {lang === 'th'
              ? 'เมื่อตรงกับวันเกิดของน้อง ระบบจะแสดงเค้กวันเกิดในกรอบด้านขวาหน้าแรกทั้งวัน และเจ้าของวันเกิดกดที่เค้กใส่ PIN เพื่อตกแต่งเค้กของตัวเองได้ค่ะ'
              : 'On a kid’s birthday, the Home screen right box shows an interactive cake all day. The birthday owner can tap it with their PIN to decorate.'}
          </p>
          {todayBirthdays.length > 0 && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7C958] bg-[#FFF8D6] px-3 py-1 text-xs font-extrabold text-[#5A4614]">
              <span>🎉</span>
              <span>
                {lang === 'th'
                  ? `วันเกิดวันนี้: ${todayBirthdays.map((k) => `น้อง${k.nickname}`).join(', ')}`
                  : `Today's Birthday: ${todayBirthdays.map((k) => k.nickname).join(', ')}`}
              </span>
            </div>
          )}
        </div>

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap border ${
              isCollapsed
                ? 'bg-[#FFF0F4] hover:bg-[#FFE0EA] border-[#F3B7C0] text-[#7B2E3B]'
                : 'bg-[#F7F1EB] hover:bg-[#EDE2D7] border-[#E2D4C5] text-[#5C4B42]'
            }`}
          >
            {isCollapsed
              ? lang === 'th'
                ? '👁️ แสดง ▾'
                : '👁️ Show ▾'
              : lang === 'th'
              ? '🙈 ซ่อน ▴'
              : '🙈 Hide ▴'}
          </button>
        )}
      </div>

      {!isCollapsed && (
        <div className="space-y-3">
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {([0, 1, 2, 3] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupFilter(g)}
                  className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-bold cursor-pointer ${
                    groupFilter === g
                      ? 'border-[#3D322C] bg-[#3D322C] text-white'
                      : 'border-[#EBD8C3] bg-white text-[#5E4E45]'
                  }`}
                >
                  {g === 0
                    ? lang === 'th'
                      ? 'ทุกคน'
                      : 'All'
                    : lang === 'th'
                    ? `กลุ่ม ${g}`
                    : `Group ${g}`}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'th' ? '🔍 ค้นหาชื่อน้อง...' : '🔍 Search kid...'}
              className="w-full sm:w-56 min-h-[38px] rounded-xl border border-[#EBD8C3] bg-white px-3 py-1.5 text-xs text-[#3D322C] focus:outline-none focus:ring-2 focus:ring-[#F3B7C0]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
            {filteredKids.map((kid) => {
              const isToday = isKidBirthdayOnDate(kid, now);
              const maxDay = getMaxDaysInMonth(kid.birthMonth ?? 1, kid.birthYear);
              const beYearVal =
                kid.birthYear && Number.isFinite(kid.birthYear) ? String(kid.birthYear + 543) : '';
              return (
                <div
                  key={kid.id}
                  className={`rounded-2xl border p-3 space-y-2 ${
                    isToday
                      ? 'border-[#E7C958] bg-[#FFFBEB]'
                      : 'border-[#EAE0D8] bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xl shrink-0">{kid.emoji}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#3D322C] truncate">
                          {lang === 'th' ? `น้อง${kid.nickname}` : kid.nickname}{' '}
                          <span className="font-normal text-[#7B695F]">({kid.fullName})</span>
                        </div>
                        <div className="text-[11px] font-bold text-[#7B2E3B] tabular-nums">
                          {isToday ? '🎂 ' : '📅 '}
                          {formatKidBirthdayLabel(kid, lang)}
                        </div>
                      </div>
                    </div>

                    {!readOnly && (
                      <div className="flex items-center gap-1 shrink-0">
                        {kid.birthMonth && kid.birthDay && (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateKid(
                                kid.id,
                                (prev) => ({
                                  ...prev,
                                  birthDay: undefined,
                                  birthMonth: undefined,
                                  birthYear: undefined,
                                }),
                                `Clear Birthday (${kid.nickname})`
                              );
                            }}
                            className="rounded-lg border border-[#E5DAD0] bg-[#FAF6F1] hover:bg-[#EFE6DC] px-2 py-1 text-[11px] font-bold text-[#6E5C52] cursor-pointer"
                            title={lang === 'th' ? 'ล้างวันเกิด' : 'Clear birthday'}
                          >
                            {lang === 'th' ? 'ล้าง' : 'Clear'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-xs">
                    {/* Day */}
                    <select
                      disabled={readOnly}
                      value={kid.birthDay ?? ''}
                      aria-label={lang === 'th' ? `วันเกิด ${kid.nickname}` : `${kid.nickname} birth day`}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : undefined;
                        onUpdateKid(
                          kid.id,
                          (prev) => ({
                            ...prev,
                            birthDay: val,
                            birthMonth: val ? prev.birthMonth ?? now.getMonth() + 1 : prev.birthMonth,
                          }),
                          `Set Birth Day (${kid.nickname})`
                        );
                      }}
                      className="min-h-[38px] rounded-xl border border-[#E2D6C8] bg-white px-2 py-1 text-xs font-bold text-[#3D322C] disabled:opacity-60"
                    >
                      <option value="">{lang === 'th' ? 'วัน (1–31)' : 'Day'}</option>
                      {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {lang === 'th' ? `วันที่ ${d}` : d}
                        </option>
                      ))}
                    </select>

                    {/* Month */}
                    <select
                      disabled={readOnly}
                      value={kid.birthMonth ?? ''}
                      aria-label={lang === 'th' ? `เดือนเกิด ${kid.nickname}` : `${kid.nickname} birth month`}
                      onChange={(e) => {
                        const m = e.target.value ? Number(e.target.value) : undefined;
                        onUpdateKid(
                          kid.id,
                          (prev) => {
                            const maxD = m ? getMaxDaysInMonth(m, prev.birthYear) : 31;
                            return {
                              ...prev,
                              birthMonth: m,
                              birthDay:
                                prev.birthDay && prev.birthDay > maxD
                                  ? maxD
                                  : m
                                  ? prev.birthDay ?? 1
                                  : undefined,
                            };
                          },
                          `Set Birth Month (${kid.nickname})`
                        );
                      }}
                      className="min-h-[38px] rounded-xl border border-[#E2D6C8] bg-white px-2 py-1 text-xs font-bold text-[#3D322C] disabled:opacity-60"
                    >
                      <option value="">{lang === 'th' ? 'เดือน' : 'Month'}</option>
                      {(lang === 'th' ? THAI_MONTHS_SHORT : EN_MONTHS_SHORT).map((label, idx) => (
                        <option key={label} value={idx + 1}>
                          {label}
                        </option>
                      ))}
                    </select>

                    {/* Optional BE Year */}
                    <input
                      type="number"
                      disabled={readOnly}
                      min={2530}
                      max={2575}
                      value={beYearVal}
                      placeholder={lang === 'th' ? 'พ.ศ. (ถ้ามี)' : 'BE Year'}
                      aria-label={lang === 'th' ? `ปี พ.ศ. เกิด ${kid.nickname}` : `${kid.nickname} birth year`}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          onUpdateKid(
                            kid.id,
                            (prev) => ({ ...prev, birthYear: undefined }),
                            `Clear Birth Year (${kid.nickname})`
                          );
                          return;
                        }
                        const beNum = Number(raw);
                        if (Number.isFinite(beNum) && beNum >= 2530 && beNum <= 2575) {
                          onUpdateKid(
                            kid.id,
                            (prev) => ({ ...prev, birthYear: beNum - 543 }),
                            `Set Birth Year (${kid.nickname})`
                          );
                        }
                      }}
                      className="min-h-[38px] rounded-xl border border-[#E2D6C8] bg-white px-2 py-1 text-xs font-bold text-[#3D322C] tabular-nums disabled:opacity-60"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {!readOnly && todayBirthdays.length === 0 && (
            <div className="rounded-xl border border-dashed border-[#E7D4C0] bg-[#FAF6F0] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5C52]">
              <span>
                {lang === 'th'
                  ? '💡 เมื่อตั้งวันเกิดให้ตรงกับวันใด ระบบจะเปลี่ยนกรอบเวลาบนหน้าแรกเป็นเค้กวันเกิดตลอดทั้งวันนั้นอัตโนมัติค่ะ'
                  : '💡 Whenever a kid’s birthday matches today’s date, the Home screen right box turns into a birthday cake all day.'}
              </span>
              <button
                type="button"
                onClick={() =>
                  onShowAlert({
                    icon: '🎂',
                    title: lang === 'th' ? 'วิธีตั้งค่าและทดสอบวันเกิด' : 'How to Set & Test Birthdays',
                    message:
                      lang === 'th'
                        ? 'เลือกวันที่และเดือนเกิดของน้องแต่ละคนด้านบนได้เลยค่ะ (หากต้องการทดสอบดูเค้กวันเกิดทันที สามารถเลือกวัน/เดือนของวันนี้ให้ลองดูแล้วค่อยเปลี่ยนกลับได้ค่ะ)'
                        : 'Select each kid’s birth day and month above. To preview the cake immediately, pick today’s day and month.',
                    tone: 'pink',
                  })
                }
                className="rounded-lg border border-[#DFCFC0] bg-white px-2.5 py-1 font-bold text-[#5E4E45] cursor-pointer"
              >
                ℹ️ {lang === 'th' ? 'คำแนะนำ' : 'Tips'}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
