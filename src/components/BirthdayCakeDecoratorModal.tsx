import React, { useState } from 'react';
import { BirthdayCakeConfig, Language, Member } from '../types/barnhem';
import {
  BIRTHDAY_BANNER_EMOJIS,
  BIRTHDAY_CAKE_CANDLE_STYLES,
  BIRTHDAY_CAKE_FLAVORS,
  BIRTHDAY_CAKE_FROSTINGS,
  BIRTHDAY_CAKE_PLATES,
  BIRTHDAY_CAKE_TOPPINGS,
  computeAgeOnDate,
  getEffectiveBirthdayCake,
} from '../utils/birthday';
import { getDateKey } from '../utils/timeRules';
import { BirthdayCakeSvg } from './BirthdayCakeSvg';

interface BirthdayCakeDecoratorModalProps {
  kid: Member;
  now: Date;
  lang: Language;
  onSaveCake: (kidId: string, cake: BirthdayCakeConfig) => void;
  onClose: () => void;
}

export const BirthdayCakeDecoratorModal: React.FC<BirthdayCakeDecoratorModalProps> = ({
  kid,
  now,
  lang,
  onSaveCake,
  onClose,
}) => {
  const [draft, setDraft] = useState<BirthdayCakeConfig>(() =>
    getEffectiveBirthdayCake(kid, now)
  );
  const ageToday = computeAgeOnDate(kid, now);

  const handleSave = () => {
    onSaveCake(kid.id, {
      ...draft,
      customMessage: draft.customMessage.trim() || `Happy Birthday น้อง${kid.nickname}`,
      updatedDateKey: getDateKey(now),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#3D322C]/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'th' ? 'ตกแต่งเค้กวันเกิด' : 'Decorate Birthday Cake'}
    >
      <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-[24px] sm:rounded-[32px] border-4 border-[#F3B7C0] bg-[#FFFDF9] p-4 sm:p-6 pastel-shadow space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F3E6DE]">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-extrabold text-[#7B2E3B] flex items-center gap-2 flex-wrap">
              <span>{draft.bannerEmoji}</span>
              <span>
                {lang === 'th'
                  ? `ตกแต่งเค้กวันเกิดของน้อง${kid.nickname}`
                  : `Decorate ${kid.nickname}'s Birthday Cake`}
              </span>
              {ageToday !== null && (
                <span className="rounded-xl bg-[#FFF5BA] border border-[#E7C958] px-2.5 py-0.5 text-xs font-extrabold text-[#5A4614] tabular-nums">
                  {lang === 'th' ? `ครบ ${ageToday} ปี!` : `Turning ${ageToday}!`}
                </span>
              )}
            </h3>
            <p className="text-xs text-[#6E5C52] mt-0.5">
              {lang === 'th'
                ? 'เลือกสีเนื้อเค้ก ครีม ท็อปปิ้ง เทียน และข้อความอวยพรของหนูได้เลยค่ะ'
                : 'Customize your cake flavor, frosting, toppings, candles, and birthday wish!'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-full bg-[#FADADD] hover:bg-[#F5C5CE] font-bold text-[#3D322C] cursor-pointer shrink-0"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Live Cake Preview Card */}
        <div className="rounded-[24px] border-2 border-[#F5D2DC] bg-gradient-to-br from-[#FFF6F8] via-[#FFFDF5] to-[#F3FCFA] p-4 flex flex-col items-center text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 border border-[#F0D9DF] px-3 py-1 text-xs font-extrabold text-[#7B2E3B]">
            <span>{draft.bannerEmoji}</span>
            <span>{draft.customMessage || `Happy Birthday น้อง${kid.nickname}`}</span>
          </div>

          <BirthdayCakeSvg cake={draft} sizeClass="w-48 h-40 sm:w-56 sm:h-44" />

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({ ...prev, candlesLit: !prev.candlesLit }))
              }
              className={`min-h-[42px] rounded-xl border-2 px-4 py-1.5 text-xs font-extrabold cursor-pointer transition-colors ${
                draft.candlesLit
                  ? 'border-[#F2B263] bg-[#FFF4DC] hover:bg-[#FFE8BC] text-[#7A4400]'
                  : 'border-[#9AD4CC] bg-[#E8FAF6] hover:bg-[#D2F4EE] text-[#114A42]'
              }`}
            >
              {draft.candlesLit
                ? lang === 'th'
                  ? '💨 เป่าเทียนอธิษฐาน!'
                  : '💨 Blow Out Candles!'
                : lang === 'th'
                ? '🔥 จุดเทียนใหม่อีกครั้ง'
                : '🔥 Relight Candles'}
            </button>
          </div>
        </div>

        {/* Customization Controls */}
        <div className="space-y-4">
          {/* 1. Flavor */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#5E4E45]">
              🍰 {lang === 'th' ? '1. เลือกรสชาติ / สีเนื้อเค้ก' : '1. Cake Flavor'}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {BIRTHDAY_CAKE_FLAVORS.map((flv) => {
                const active = draft.flavor === flv.id;
                return (
                  <button
                    key={flv.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, flavor: flv.id }))}
                    className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-left flex items-center gap-2 text-xs font-bold cursor-pointer transition-all ${
                      active
                        ? 'border-[#3D322C] bg-[#FFF5F7] text-[#3D322C] shadow-2xs'
                        : 'border-[#EAE0D8] bg-white hover:bg-[#FAF6F1] text-[#5E4E45]'
                    }`}
                  >
                    <span
                      className="h-5 w-5 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: flv.baseHex }}
                    />
                    <span className="truncate">
                      {flv.emoji} {lang === 'th' ? flv.labelTh : flv.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Frosting */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#5E4E45]">
              🧁 {lang === 'th' ? '2. เลือกสีครีมแต่งหน้าเค้ก' : '2. Frosting & Drip'}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {BIRTHDAY_CAKE_FROSTINGS.map((fr) => {
                const active = draft.frosting === fr.id;
                return (
                  <button
                    key={fr.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, frosting: fr.id }))}
                    className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-left flex items-center gap-2 text-xs font-bold cursor-pointer transition-all ${
                      active
                        ? 'border-[#3D322C] bg-[#F2FCF9] text-[#3D322C] shadow-2xs'
                        : 'border-[#EAE0D8] bg-white hover:bg-[#FAF6F1] text-[#5E4E45]'
                    }`}
                  >
                    <span
                      className="h-5 w-5 rounded-full border shrink-0"
                      style={{ backgroundColor: fr.icingHex, borderColor: fr.outlineHex }}
                    />
                    <span className="truncate">{lang === 'th' ? fr.labelTh : fr.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Toppings */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#5E4E45]">
              🍓 {lang === 'th' ? '3. เลือกท็อปปิ้งตกแต่ง' : '3. Cake Toppings'}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {BIRTHDAY_CAKE_TOPPINGS.map((top) => {
                const active = draft.topping === top.id;
                return (
                  <button
                    key={top.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, topping: top.id }))}
                    className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-left flex items-center gap-2 text-xs font-bold cursor-pointer transition-all ${
                      active
                        ? 'border-[#3D322C] bg-[#FFF8DC] text-[#3D322C] shadow-2xs'
                        : 'border-[#EAE0D8] bg-white hover:bg-[#FAF6F1] text-[#5E4E45]'
                    }`}
                  >
                    <span className="text-base shrink-0">{top.emoji}</span>
                    <span className="truncate">{lang === 'th' ? top.labelTh : top.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Candles & Plate */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[#EAE0D8] bg-white p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#5E4E45]">
                  🕯️ {lang === 'th' ? 'จำนวนเทียน (1–12)' : 'Candles (1–12)'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        candleCount: Math.max(1, prev.candleCount - 1),
                      }))
                    }
                    className="h-9 w-9 rounded-xl border border-[#DED2C4] bg-[#FAF6F1] hover:bg-[#EFE7DC] font-extrabold cursor-pointer"
                  >
                    −
                  </button>
                  <span className="w-8 text-center font-extrabold text-sm tabular-nums">
                    {draft.candleCount}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        candleCount: Math.min(12, prev.candleCount + 1),
                      }))
                    }
                    className="h-9 w-9 rounded-xl border border-[#DED2C4] bg-[#FAF6F1] hover:bg-[#EFE7DC] font-extrabold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BIRTHDAY_CAKE_CANDLE_STYLES.map((cs) => (
                  <button
                    key={cs.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, candleStyle: cs.id }))}
                    className={`min-h-[36px] rounded-xl border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      draft.candleStyle === cs.id
                        ? 'border-[#3D322C] bg-[#3D322C] text-white'
                        : 'border-[#E6DCD2] bg-[#FAF7F2] text-[#5E4E45]'
                    }`}
                  >
                    {cs.emoji} {lang === 'th' ? cs.labelTh : cs.labelEn}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#EAE0D8] bg-white p-3 space-y-2">
              <div className="text-xs font-extrabold text-[#5E4E45]">
                🍽️ {lang === 'th' ? 'จานรองเค้ก & สัญลักษณ์ป้าย' : 'Plate & Banner Icon'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BIRTHDAY_CAKE_PLATES.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, plateStyle: pl.id }))}
                    className={`min-h-[36px] rounded-xl border px-2.5 py-1 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                      draft.plateStyle === pl.id
                        ? 'border-[#3D322C] bg-[#FFF5BA] text-[#3D322C]'
                        : 'border-[#E6DCD2] bg-white text-[#5E4E45]'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border"
                      style={{ backgroundColor: pl.fillHex, borderColor: pl.rimHex }}
                    />
                    <span>{lang === 'th' ? pl.labelTh : pl.labelEn}</span>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {BIRTHDAY_BANNER_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, bannerEmoji: em }))}
                    className={`h-9 w-9 rounded-xl border text-base flex items-center justify-center cursor-pointer ${
                      draft.bannerEmoji === em
                        ? 'border-[#3D322C] bg-[#FFF0F4]'
                        : 'border-[#E6DCD2] bg-white hover:bg-[#FAF6F1]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5. Custom Message */}
          <div className="space-y-1.5">
            <label className="block text-xs font-extrabold text-[#5E4E45]">
              💌 {lang === 'th' ? 'ข้อความบนป้ายเค้กวันเกิด (สูงสุด 40 ตัวอักษร)' : 'Birthday Cake Message (max 40 chars)'}
            </label>
            <input
              type="text"
              maxLength={40}
              value={draft.customMessage}
              onChange={(e) => setDraft((prev) => ({ ...prev, customMessage: e.target.value }))}
              placeholder={`Happy Birthday น้อง${kid.nickname}`}
              className="w-full min-h-[44px] rounded-xl border-2 border-[#EBD8C3] bg-white px-3.5 py-2 text-sm font-bold text-[#3D322C] focus:outline-none focus:border-[#F29BB2]"
            />
          </div>
        </div>

        {/* Save / Cancel */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#F3E6DE]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[#DFD2C3] bg-white hover:bg-[#FAF6F1] px-4 py-2 text-xs sm:text-sm font-bold text-[#5E4E45] cursor-pointer"
          >
            {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[44px] rounded-xl border-2 border-[#EC9BAE] bg-[#FADADD] hover:bg-[#F5C5CE] px-5 py-2 text-xs sm:text-sm font-extrabold text-[#5B1D2C] cursor-pointer"
          >
            🎨 {lang === 'th' ? 'บันทึกการตกแต่งเค้กวันเกิด' : 'Save Birthday Cake'}
          </button>
        </div>
      </div>
    </div>
  );
};
