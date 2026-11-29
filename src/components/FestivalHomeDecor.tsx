import React from 'react';
import { FestivalId, Language } from '../types/barnhem';
import { ActiveFestivalInfo, FESTIVAL_CATALOG } from '../utils/festivalAndEvents';
import { FestivalHomeTheme } from '../utils/festivalThemes';

interface FestivalMotifIllustrationProps {
  festivalId: FestivalId;
  className?: string;
}

export const FestivalMotifIllustration: React.FC<FestivalMotifIllustrationProps> = ({
  festivalId,
  className = 'w-14 h-14',
}) => {
  switch (festivalId) {
    case 'loy_krathong':
      return (
        <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
          <circle cx="52" cy="18" r="10" fill="#FDE68A" opacity="0.9" />
          <path d="M16 54 Q36 60 56 54" stroke="#93C5FD" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M14 45 C18 55 54 55 58 45 L51 39 H21 Z" fill="#6BA368" stroke="#365E34" strokeWidth="2" />
          <path d="M22 39 L28 29 L36 37 L44 29 L50 39 Z" fill="#F9A8D4" stroke="#9D174D" strokeWidth="1.6" />
          <rect x="34.5" y="21" width="3" height="12" rx="1.2" fill="#FEF08A" stroke="#B45309" strokeWidth="1.2" />
          <path d="M36 12 C38.8 16 39 19 36 21 C33 19 33.2 16 36 12 Z" fill="#FB923C" />
        </svg>
      );
    case 'christmas':
      return (
        <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
          <path d="M36 10 L52 30 H44 L56 46 H16 L28 30 H20 Z" fill="#3B875B" stroke="#1E4D3B" strokeWidth="2" strokeLinejoin="round" />
          <rect x="32" y="46" width="8" height="10" rx="1.5" fill="#8C5332" />
          <path d="M36 6 L38.5 11.5 L44 12 L39.8 15.6 L41 21 L36 18 L31 21 L32.2 15.6 L28 12 L33.5 11.5 Z" fill="#FDE047" stroke="#CA8A04" strokeWidth="1.2" />
          <circle cx="31" cy="27" r="2.6" fill="#F43F5E" />
          <circle cx="42" cy="37" r="2.6" fill="#FBBF24" />
          <circle cx="26" cy="40" r="2.6" fill="#93C5FD" />
          <circle cx="57" cy="18" r="2" fill="#BAE6FD" />
          <circle cx="15" cy="22" r="2" fill="#BAE6FD" />
        </svg>
      );
    case 'new_year':
      return (
        <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
          <circle cx="36" cy="28" r="4" fill="#FDE047" />
          <path d="M36 10 V19 M36 37 V46 M18 28 H27 M45 28 H54 M23 15 L29.5 21.5 M42.5 34.5 L49 41 M49 15 L42.5 21.5 M29.5 34.5 L23 41" stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="54" cy="15" r="2.8" fill="#60A5FA" />
          <circle cx="18" cy="16" r="2.5" fill="#F472B6" />
          <path d="M16 54 L26 42 L36 52 L46 42 L56 54" stroke="#6366F1" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'childrens_day':
      return (
        <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
          <rect x="34.5" y="34" width="3" height="26" rx="1.5" fill="#B45309" />
          <path d="M36 34 C24 34 20 22 30 16 Z" fill="#6EE7B7" stroke="#0F766E" strokeWidth="1.6" />
          <path d="M36 34 C36 22 48 18 54 28 Z" fill="#FDE047" stroke="#B45309" strokeWidth="1.6" />
          <path d="M36 34 C48 34 52 46 42 52 Z" fill="#FDA4AF" stroke="#BE123C" strokeWidth="1.6" />
          <path d="M36 34 C36 46 24 50 18 40 Z" fill="#93C5FD" stroke="#1D4ED8" strokeWidth="1.6" />
          <circle cx="36" cy="34" r="3.5" fill="#FFFFFF" stroke="#3D322C" strokeWidth="1.8" />
        </svg>
      );
    case 'chinese_new_year':
      return (
        <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
          <line x1="36" y1="8" x2="36" y2="16" stroke="#B45309" strokeWidth="2.4" />
          <rect x="27" y="15" width="18" height="5" rx="2" fill="#FBBF24" stroke="#92400E" strokeWidth="1.4" />
          <ellipse cx="36" cy="34" rx="16" ry="15" fill="#DC2626" stroke="#7F1D1D" strokeWidth="2" />
          <ellipse cx="36" cy="34" rx="7" ry="15" stroke="#FCA5A5" strokeWidth="1.3" opacity="0.8" />
          <rect x="27" y="48" width="18" height="5" rx="2" fill="#FBBF24" stroke="#92400E" strokeWidth="1.4" />
          <path d="M32 53 V62 M36 53 V64 M40 53 V62" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'valentine':
      return (
        <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
          <rect x="14" y="24" width="44" height="30" rx="6" fill="#FFFDF9" stroke="#BE185D" strokeWidth="2" />
          <path d="M15 26 L36 41 L57 26" stroke="#BE185D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M36 33 C33 27 25 27 25 33 C25 38 36 44 36 44 C36 44 47 38 47 33 C47 27 39 27 36 33 Z" fill="#F43F5E" />
          <circle cx="20" cy="16" r="3" fill="#F9A8D4" />
          <circle cx="53" cy="17" r="2.5" fill="#FDBA74" />
        </svg>
      );
    case 'songkran':
      return (
        <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
          <path d="M24 14 C27 19 29 22 24 25 C19 22 21 19 24 14 Z" fill="#60A5FA" />
          <path d="M47 12 C50 17 52 20 47 23 C42 20 44 17 47 12 Z" fill="#38BDF8" />
          <path d="M16 36 H56 C55 49 47 56 36 56 C25 56 17 49 16 36 Z" fill="#E2E8F0" stroke="#334155" strokeWidth="2" />
          <ellipse cx="36" cy="36" rx="20" ry="5" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.6" />
          <circle cx="32" cy="35" r="3.2" fill="#FFFFFF" />
          <circle cx="41" cy="35.5" r="2.8" fill="#FDE047" />
        </svg>
      );
    case 'mothers_day':
      return (
        <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
          <circle cx="36" cy="32" r="16" stroke="#38BDF8" strokeWidth="3.5" strokeDasharray="4 4" />
          <circle cx="36" cy="18" r="5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.6" />
          <circle cx="48" cy="28" r="5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.6" />
          <circle cx="24" cy="28" r="5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.6" />
          <circle cx="43" cy="43" r="5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.6" />
          <circle cx="29" cy="43" r="5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.6" />
          <path d="M36 47 L28 59 M36 47 L44 59" stroke="#60A5FA" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'halloween':
      return (
        <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
          <path d="M53 14 C48 16 46 21 49 25 C52 28 57 27 59 23 C54 24 51 19 53 14 Z" fill="#FDE68A" />
          <path d="M34 21 C34 16 37 14 39 16" stroke="#166534" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="36" cy="39" rx="19" ry="15" fill="#FB923C" stroke="#7C2D12" strokeWidth="2" />
          <ellipse cx="36" cy="39" rx="9" ry="15" stroke="#EA580C" strokeWidth="1.6" />
          <path d="M26 35 L29 32 L32 35 Z M40 35 L43 32 L46 35 Z" fill="#431407" />
          <path d="M27 44 Q36 49 45 44" stroke="#431407" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'fathers_day':
      return (
        <svg viewBox="0 0 72 72" fill="none" className={className} aria-hidden="true">
          <circle cx="36" cy="28" r="10" fill="#FACC15" stroke="#A16207" strokeWidth="2" />
          <path d="M36 10 V14 M36 42 V46 M18 28 H22 M50 28 H54 M23 15 L26 18 M46 38 L49 41 M49 15 L46 18 M26 38 L23 41" stroke="#EAB308" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M36 40 V58" stroke="#15803D" strokeWidth="3" strokeLinecap="round" />
          <path d="M36 52 C28 48 25 42 30 40 C34 39 36 46 36 52 Z" fill="#22C55E" />
          <path d="M36 52 C44 48 47 42 42 40 C38 39 36 46 36 52 Z" fill="#22C55E" />
        </svg>
      );
  }
};

interface TeddyFestivalAccessoryProps {
  festivalId: FestivalId;
}

export const TeddyFestivalAccessory: React.FC<TeddyFestivalAccessoryProps> = ({
  festivalId,
}) => {
  switch (festivalId) {
    case 'christmas':
      return (
        <g>
          <path d="M38 14 L55 -2 L72 14 Z" fill="#E11D48" stroke="#881337" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="35" y="12" width="40" height="6" rx="3" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.4" />
          <circle cx="55" cy="-3" r="4.5" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.4" />
        </g>
      );
    case 'halloween':
      return (
        <g>
          <path d="M40 14 L55 -3 L70 14 Z" fill="#4C1D95" stroke="#2E1065" strokeWidth="1.8" strokeLinejoin="round" />
          <ellipse cx="55" cy="14" rx="22" ry="3.8" fill="#5B21B6" stroke="#2E1065" strokeWidth="1.8" />
          <rect x="44" y="9" width="22" height="3.2" fill="#FB923C" />
        </g>
      );
    case 'new_year':
    case 'childrens_day':
      return (
        <g>
          <path d="M42 14 L55 -2 L68 14 Z" fill="#6366F1" stroke="#312E81" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="55" cy="-3" r="4" fill="#FDE047" stroke="#CA8A04" strokeWidth="1.4" />
          <circle cx="51" cy="8" r="2" fill="#FDE047" />
          <circle cx="59" cy="9" r="2" fill="#F472B6" />
        </g>
      );
    case 'loy_krathong':
      return (
        <g>
          <circle cx="77" cy="15" r="5" fill="#F9A8D4" stroke="#9D174D" strokeWidth="1.4" />
          <circle cx="77" cy="15" r="2" fill="#FDE047" />
        </g>
      );
    case 'chinese_new_year':
      return (
        <g>
          <rect x="44" y="6" width="22" height="9" rx="4" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.6" />
          <circle cx="55" cy="10.5" r="2.5" fill="#FDE047" />
        </g>
      );
    case 'valentine':
      return (
        <path
          d="M77 12 C75.2 9 71 9.5 71 12.8 C71 15.8 77 19 77 19 C77 19 83 15.8 83 12.8 C83 9.5 78.8 9 77 12 Z"
          fill="#F43F5E"
          stroke="#9F1239"
          strokeWidth="1.3"
        />
      );
    case 'songkran':
    case 'mothers_day':
      return (
        <g>
          <circle cx="77" cy="15" r="4.8" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.5" />
          <circle cx="77" cy="15" r="1.8" fill="#FACC15" />
        </g>
      );
    case 'fathers_day':
      return (
        <g>
          <circle cx="77" cy="15" r="4.8" fill="#FACC15" stroke="#A16207" strokeWidth="1.5" />
          <circle cx="77" cy="15" r="1.8" fill="#FFFBEB" />
        </g>
      );
  }
};

interface FestivalHomeBannerProps {
  festival: ActiveFestivalInfo | null;
  theme: FestivalHomeTheme | null;
  nextFestival: ActiveFestivalInfo;
  calendarFestival: ActiveFestivalInfo | null;
  currentChoice: FestivalId | 'auto' | 'none';
  lang: Language;
  isPreviewOnly: boolean;
  onQuickSelectFestival?: (choice: FestivalId | 'auto' | 'none') => void;
  onOpenSwitcher: () => void;
}

export const FestivalHomeBanner: React.FC<FestivalHomeBannerProps> = ({
  festival,
  theme,
  nextFestival,
  calendarFestival,
  currentChoice,
  lang,
  isPreviewOnly,
  onQuickSelectFestival,
  onOpenSwitcher,
}) => {
  if (festival && theme) {
    return (
      <div
        className="rounded-[20px] px-4 py-3 sm:px-5 sm:py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors"
        style={{
          backgroundColor: theme.bannerBg,
          color: theme.bannerText,
        }}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="h-11 w-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <FestivalMotifIllustration festivalId={festival.id} className="w-10 h-10" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium opacity-90">
              <span style={{ color: theme.bannerAccent }} className="font-bold">
                {festival.emoji} {lang === 'th' ? festival.nameTh : festival.nameEn}
              </span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'th' ? festival.dateWindowTh : festival.dateWindowEn}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isPreviewOnly
                  ? lang === 'th'
                    ? 'เลือกธีมไว้บนเครื่องนี้'
                    : 'Active on This Device'
                  : currentChoice === 'auto'
                  ? lang === 'th'
                    ? 'อัตโนมัติตามวันเทศกาล'
                    : 'Auto Calendar'
                  : lang === 'th'
                  ? 'ธีมหลักของบ้าน'
                  : 'House Theme'}
              </span>
            </div>
            <div className="text-sm sm:text-base font-extrabold leading-snug truncate">
              {lang === 'th' ? theme.greetingTh : theme.greetingEn}
            </div>
            <div className="text-[11px] sm:text-xs opacity-90 truncate">
              {lang === 'th' ? theme.sublineTh : theme.sublineEn}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSwitcher}
          className="min-h-[40px] rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 px-3.5 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          🎨 {lang === 'th' ? 'เปลี่ยนธีมเทศกาล' : 'Festival Themes'}
        </button>
      </div>
    );
  }

  const featuredFestival = calendarFestival ?? nextFestival;
  const quickTargetChoice: FestivalId | 'auto' =
    currentChoice === 'none' && calendarFestival ? 'auto' : featuredFestival.id;

  return (
    <div
      className="rounded-[20px] border px-4 py-3 sm:px-5 sm:py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors"
      style={{
        backgroundColor: 'var(--theme-soft-bg)',
        borderColor: 'var(--theme-border-alt)',
        color: '#3D322C',
      }}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div
          className="h-11 w-11 rounded-2xl bg-white border flex items-center justify-center shrink-0"
          style={{ borderColor: 'var(--theme-border-alt)' }}
        >
          <FestivalMotifIllustration festivalId={featuredFestival.id} className="w-10 h-10" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-[#6E5C52]">
            <span className="font-bold" style={{ color: 'var(--theme-accent-text)' }}>
              🎊 {lang === 'th' ? 'ธีมหน้าแรกตามเทศกาล' : 'Seasonal Festival Themes'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {currentChoice === 'none'
                ? lang === 'th'
                  ? 'กำลังใช้ธีมสีพาสเทลปกติ'
                  : 'Standard Pastel Active'
                : lang === 'th'
                ? 'อยู่นอกช่วงวันเทศกาล'
                : 'Between Festival Dates'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {calendarFestival
                ? lang === 'th'
                  ? `วันนี้: ${calendarFestival.emoji} ${calendarFestival.nameTh}`
                  : `Today: ${calendarFestival.emoji} ${calendarFestival.nameEn}`
                : lang === 'th'
                ? `ถัดไป: ${featuredFestival.emoji} ${featuredFestival.nameTh} (${featuredFestival.dateWindowTh})`
                : `Next: ${featuredFestival.emoji} ${featuredFestival.nameEn} (${featuredFestival.dateWindowEn})`}
            </span>
          </div>
          <div className="text-sm font-extrabold text-[#3D322C] leading-snug truncate">
            {calendarFestival
              ? lang === 'th'
                ? `กดเปิดธีม ${calendarFestival.emoji} ${calendarFestival.nameTh} หรือเลือกจาก 10 เทศกาลได้เลยค่ะ`
                : `Switch back to ${calendarFestival.emoji} ${calendarFestival.nameEn} or pick from 10 festivals`
              : lang === 'th'
              ? `ช่วงปกติแสดงสีพาสเทล · ลองเปิดธีม ${featuredFestival.emoji} ${featuredFestival.nameTh} ได้เลยค่ะ`
              : `Pastel mode active · Preview ${featuredFestival.emoji} ${featuredFestival.nameEn} anytime`}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {onQuickSelectFestival && (
          <button
            type="button"
            onClick={() => onQuickSelectFestival(quickTargetChoice)}
            className="min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap transition-all hover:brightness-[0.97]"
            style={{
              backgroundColor: 'var(--theme-btn-bg)',
              borderColor: 'var(--theme-btn-border)',
              color: 'var(--theme-accent-text)',
            }}
          >
            ✨{' '}
            {lang === 'th'
              ? `เปิดธีม ${featuredFestival.emoji} ${featuredFestival.nameTh}`
              : `Use ${featuredFestival.emoji} ${featuredFestival.nameEn}`}
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSwitcher}
          className="min-h-[40px] rounded-xl border bg-white hover:bg-[#FAF6F2] px-3.5 py-2 text-xs font-bold text-[#3D322C] cursor-pointer whitespace-nowrap transition-colors"
          style={{ borderColor: 'var(--theme-border-alt)' }}
        >
          🎨 {lang === 'th' ? 'เลือกทั้ง 10 เทศกาล' : 'All 10 Festivals'}
        </button>
      </div>
    </div>
  );
};

interface FestivalSwitcherModalProps {
  open: boolean;
  lang: Language;
  activeFestival: ActiveFestivalInfo | null;
  currentOverride: FestivalId | 'auto' | 'none';
  onClose: () => void;
  onSelectFestivalPreview: (choice: FestivalId | 'auto' | 'none') => void;
  onApplyHouseWide?: (choice: FestivalId | 'auto' | 'none') => void;
}

export const FestivalSwitcherModal: React.FC<FestivalSwitcherModalProps> = ({
  open,
  lang,
  activeFestival,
  currentOverride,
  onClose,
  onSelectFestivalPreview,
  onApplyHouseWide,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'th' ? 'เลือกธีมเทศกาลหน้าแรก' : 'Choose Home Festival Theme'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-[28px] border-2 border-[#EBD8C3] bg-[#FFFDF9] p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#3D322C]">
              🎊 {lang === 'th' ? 'ธีมหน้าแรกตามเทศกาล' : 'Seasonal Festival Home Themes'}
            </h2>
            <p className="text-xs text-[#6E5C52] mt-0.5">
              {lang === 'th'
                ? 'ระบบจะเปลี่ยนสีธีม ป้ายต้อนรับ และสัญลักษณ์ตามปฏิทินเทศกาลให้อัตโนมัติ หรือกดเลือกดูตัวอย่างแต่ละเทศกาลได้ทันทีค่ะ'
                : 'Automatically switches colors, greetings & motifs by festival date — or tap any festival below to preview.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'th' ? 'ปิด' : 'Close'}
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[#EBD8C3] bg-white hover:bg-[#FAF1E6] text-sm font-bold text-[#3D322C] cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Mode Quick Actions: Auto vs Standard Pastel */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              onSelectFestivalPreview('auto');
              onClose();
            }}
            className={`min-h-[46px] rounded-2xl border-2 px-4 py-2.5 text-left transition-colors cursor-pointer ${
              currentOverride === 'auto'
                ? 'border-[#114A42] bg-[#E8FAF6] text-[#114A42]'
                : 'border-[#EBD8C3] bg-white hover:bg-[#FAF6F0] text-[#3D322C]'
            }`}
          >
            <div className="text-xs sm:text-sm font-extrabold">
              🤖 {lang === 'th' ? 'อัตโนมัติตามวันเทศกาลจริง (แนะนำ)' : 'Auto by Calendar (Recommended)'}
            </div>
            <div className="text-[11px] opacity-80">
              {lang === 'th'
                ? 'เปลี่ยนธีมหน้าแรกอัตโนมัติเมื่อเข้าช่วงเทศกาล'
                : 'Automatically applies festival theme on matching dates'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectFestivalPreview('none');
              onClose();
            }}
            className={`min-h-[46px] rounded-2xl border-2 px-4 py-2.5 text-left transition-colors cursor-pointer ${
              currentOverride === 'none'
                ? 'border-[#3D322C] bg-[#F5ECE2] text-[#3D322C]'
                : 'border-[#EBD8C3] bg-white hover:bg-[#FAF6F0] text-[#3D322C]'
            }`}
          >
            <div className="text-xs sm:text-sm font-extrabold">
              🎨 {lang === 'th' ? 'ใช้ธีมพาสเทลปกติ' : 'Standard Pastel Theme'}
            </div>
            <div className="text-[11px] opacity-80">
              {lang === 'th'
                ? 'ใช้สีพาสเทลที่เลือกจากแถบจุดสีด้านขวา'
                : 'Use your selected pastel color swatch'}
            </div>
          </button>
        </div>

        {/* All 10 Festival Theme Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {FESTIVAL_CATALOG.map((f) => {
            const isSelected =
              currentOverride === f.id ||
              (currentOverride === 'auto' && activeFestival?.id === f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  onSelectFestivalPreview(f.id);
                  onClose();
                }}
                className={`rounded-2xl border-2 p-3 text-left flex items-center gap-3 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#3D322C] shadow-sm scale-[1.01]'
                    : 'border-[#EAE0D5] hover:border-[#CBB8A6]'
                }`}
                style={{ background: f.bannerGradient }}
              >
                <div className="h-12 w-12 rounded-2xl bg-white/85 border border-white flex items-center justify-center shrink-0">
                  <FestivalMotifIllustration festivalId={f.id} className="w-10 h-10" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold text-[#2B221E] truncate">
                    {f.emoji} {lang === 'th' ? f.nameTh : f.nameEn}
                  </div>
                  <div className="text-[11px] font-semibold text-[#5B4B42] truncate">
                    {lang === 'th' ? f.dateWindowTh : f.dateWindowEn}
                  </div>
                  <div className="text-[11px] text-[#6B584E] truncate mt-0.5">
                    {lang === 'th' ? f.outfitNameTh : f.outfitNameEn}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {onApplyHouseWide && (
          <div className="pt-2 border-t border-[#EFE5D9] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#7B695F]">
              {lang === 'th'
                ? 'ต้องการบันทึกธีมที่เลือกนี้ไว้สำหรับทุกเครื่องของบ้านใช่ไหมคะ?'
                : 'Want to save this selection across all house devices?'}
            </span>
            <button
              type="button"
              onClick={() => {
                onApplyHouseWide(currentOverride);
                onClose();
              }}
              className="min-h-[38px] rounded-xl bg-[#3D322C] hover:bg-[#2A221E] text-white px-4 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              💾 {lang === 'th' ? 'บันทึกเป็นธีมหลักของบ้าน' : 'Save House-Wide'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
