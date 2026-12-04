import React, { useEffect, useMemo, useState } from 'react';
import {
  CloudUser,
  getSupabaseConfigError,
  isSupabaseConfigured,
  signInWithGoogleCloud,
  signOutCloud,
  SUPABASE_URL,
} from '../supabase';
import {
  Announcement,
  AppSettings,
  AppState,
  DeedRedemption,
  FestivalId,
  Language,
  LostFoundItem,
  Member,
  ModalAlertPayload,
  OutingTrip,
  ReturnHomePhoto,
  SecretPoll,
  ShopCategory,
  ShopItem,
  SickReport,
  StaffLeaveRecord,
  WeeklyActivityLog,
} from '../types/barnhem';
import { FESTIVAL_CATALOG } from '../utils/festivalAndEvents';
import { getKidLoginPermission } from '../utils/expressKiosk';
import { getNanny2027OnDutyNow } from '../utils/nanny2027Logic';
import { loadNanny2027State, normalizeNanny2027State } from '../utils/nanny2027Storage';
import { ensureCurrentWeekAllowance, getKidEconomyConfig } from '../utils/piggyBank';
import {
  findPinConflict,
  formatPinAttemptsHint,
  formatPinLockoutMessage,
  generateNonConflicting4DigitCode,
  getActiveKidAwaySecretCode,
  usePinGuard,
} from '../utils/pinGuard';
import { getDateKey } from '../utils/timeRules';
import {
  copyTextToClipboard,
  downloadJsonBackup,
  GOOGLE_APPS_SCRIPT_TEMPLATE,
} from '../utils/syncStorage';
import { BarnhemNanny2027View } from './BarnhemNanny2027View';
import { CareCommunityPanel } from './CareCommunityPanel';
import { PinPadModal } from './CenteredAlertModal';
import { CloudSyncBanner } from './CloudSyncBanner';
import { HomeAnnouncementBox } from './HomeAnnouncementBox';
import { KidAwayScheduleManager } from './KidAwayScheduleManager';
import { KidBirthdayManagerCard } from './KidBirthdayManagerCard';
import { LoginCommandsSettingsCard } from './LoginCommandsSettingsCard';
import {
  isMasterAdminEmail,
  MASTER_ADMIN_EMAIL,
  subscribeNanny2027Realtime,
  testSupabaseConnection,
} from '../services/supabaseSync';
import { QrBarcodeSheet } from './QrBarcodeSheet';
import { TeamStarsManagerPanel } from './TeamStarsManagerPanel';
import { TimestampCameraModal } from './TimestampCameraModal';
import { WeeklyActivityLogPanel } from './WeeklyActivityLogPanel';

interface CreatorViewProps {
  state: AppState;
  cloudUser: CloudUser | null;
  cloudSyncing: boolean;
  cloudSyncError?: string | null;
  onForceSeedCloud: () => Promise<void>;
  onPullFromCloud?: () => Promise<void>;
  now: Date;
  lang: Language;
  unlocked: boolean;
  readOnly?: boolean;
  onUnlock: () => void;
  onUnlockReadOnly?: () => void;
  onLock: () => void;
  onUpdateMemberPin: (memberId: string, newPin: string) => void;
  onUpdateKid: (kidId: string, updater: (prev: Member) => Member, eventLabel: string) => void;
  onAddShopItem: (item: ShopItem) => void;
  onUpdateShopItemPrice: (itemId: string, priceStars: number) => void;
  onDeleteShopItem: (itemId: string) => void;
  onUpdateSettings: (partial: Partial<AppState['settings']>) => void;
  onManualSync: () => Promise<void>;
  onOpenExpressKiosk: () => void;
  onSwitchToStaffMode?: () => void;
  onAddAnnouncement: (ann: Announcement) => void;
  onUpdateAnnouncement: (annId: string, updates: Partial<Announcement>) => void;
  onTogglePinAnnouncement: (annId: string) => void;
  onDeleteAnnouncement: (annId: string) => void;
  onCreatePoll: (poll: SecretPoll) => void;
  onToggleClosePoll: (pollId: string) => void;
  onDeletePoll: (pollId: string) => void;
  onCreateTrip: (trip: OutingTrip) => void;
  onDeleteTrip: (tripId: string) => void;
  onReplyPrivateMessage: (msgId: string, replyText: string, staffName: string) => void;
  onMarkMessageRead: (msgId: string) => void;
  onAddLostFound: (item: LostFoundItem) => void;
  onResolveLostFound: (itemId: string) => void;
  onDeleteLostFound: (itemId: string) => void;
  onUpdateSupplyStatus: (reqId: string, status: 'approved' | 'delivered', staffName: string) => void;
  onAssignDeedRedemption: (deed: DeedRedemption) => void;
  onApproveDeedRedemption: (deedId: string) => void;
  onSubmitStaffLeave: (leave: StaffLeaveRecord) => void;
  onUpdateLeaveSubstitute: (leaveId: string, substituteName: string) => void;
  onAcknowledgeLeave: (leaveId: string, byName: string) => void;
  onCancelLeave: (leaveId: string) => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
  isExternalTenant?: boolean;
  orgName?: string;
  onResetAllKidsPenalties?: () => void;
  onResetAllKidsStarsToZero?: () => void;
  onAddWeeklyActivityLog?: (entry: WeeklyActivityLog) => void;
  onDeleteWeeklyActivityLog?: (logId: string) => void;
  onClearWeeklyActivityLogs?: () => void;
  onAddSickReport?: (report: SickReport) => void;
  onResolveSick?: (reportId: string) => void;
  onSaveReturnHomePhoto?: (photo: ReturnHomePhoto) => void;
  onDeleteReturnHomePhoto?: (photoId: string) => void;
  onApplyTeamStarsState?: (
    updater: (prevSettings: AppSettings, prevMembers: Member[]) => {
      settings: AppSettings;
      members: Member[];
    },
    eventLabel: string
  ) => void;
  onOpenMysteryBoard?: () => void;
  onOpenNanny2027?: () => void;
}

export const CreatorView: React.FC<CreatorViewProps> = ({
  state,
  cloudUser,
  cloudSyncing,
  cloudSyncError = null,
  onForceSeedCloud,
  onPullFromCloud,
  now,
  lang,
  unlocked,
  readOnly = false,
  onUnlock,
  onUnlockReadOnly,
  onLock,
  onUpdateMemberPin,
  onUpdateKid,
  onAddShopItem,
  onUpdateShopItemPrice,
  onDeleteShopItem,
  onUpdateSettings,
  onManualSync,
  onOpenExpressKiosk,
  onSwitchToStaffMode,
  onAddAnnouncement,
  onUpdateAnnouncement,
  onTogglePinAnnouncement,
  onDeleteAnnouncement,
  onCreatePoll,
  onToggleClosePoll,
  onDeletePoll,
  onCreateTrip,
  onDeleteTrip,
  onReplyPrivateMessage,
  onMarkMessageRead,
  onAddLostFound,
  onResolveLostFound,
  onDeleteLostFound,
  onUpdateSupplyStatus,
  onAssignDeedRedemption,
  onApproveDeedRedemption,
  onSubmitStaffLeave,
  onUpdateLeaveSubstitute,
  onAcknowledgeLeave,
  onCancelLeave,
  onShowAlert,
  isExternalTenant = false,
  orgName = 'Barnhem Care & Kids',
  onResetAllKidsPenalties,
  onResetAllKidsStarsToZero,
  onAddWeeklyActivityLog,
  onDeleteWeeklyActivityLog,
  onClearWeeklyActivityLogs,
  onAddSickReport,
  onResolveSick,
  onSaveReturnHomePhoto,
  onDeleteReturnHomePhoto,
  onApplyTeamStarsState,
  onOpenMysteryBoard,
  onOpenNanny2027,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [timestampGalleryOpen, setTimestampGalleryOpen] = useState(false);
  const [showSelfiePhoneRoster, setShowSelfiePhoneRoster] = useState(false);
  const [kidLoginGroupFilter, setKidLoginGroupFilter] = useState<0 | 1 | 2 | 3>(0);
  const [kidLoginSearch, setKidLoginSearch] = useState('');

  // Shop Item Creation State
  const [itemNameTh, setItemNameTh] = useState('');
  const [itemNameEn, setItemNameEn] = useState('');
  const [itemPrice, setItemPrice] = useState(30);
  const [itemCategory, setItemCategory] = useState<ShopCategory>('snack');
  const [itemEmoji, setItemEmoji] = useState('🧁');
  const [itemImageBase64, setItemImageBase64] = useState<string | undefined>(undefined);

  // Settings State
  const [webhookInput, setWebhookInput] = useState(state.settings.syncWebhookUrl);
  const [returnDriveInput, setReturnDriveInput] = useState(state.settings.returnHomeDriveUrl);
  const [showAppsScriptHelper, setShowAppsScriptHelper] = useState(false);
  const [supabaseConnectBusy, setSupabaseConnectBusy] = useState(false);
  const [supabaseTesting, setSupabaseTesting] = useState(false);
  const [supabaseTestResult, setSupabaseTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [newSupabaseEmail, setNewSupabaseEmail] = useState('');
  const [showSupabaseAllowlist, setShowSupabaseAllowlist] = useState(false);

  useEffect(() => {
    setWebhookInput(state.settings.syncWebhookUrl);
  }, [state.settings.syncWebhookUrl]);

  useEffect(() => {
    setReturnDriveInput(state.settings.returnHomeDriveUrl);
  }, [state.settings.returnHomeDriveUrl]);
  const [piggyCoinsDrafts, setPiggyCoinsDrafts] = useState<Record<string, string>>({});
  const [piggyDailyDrafts, setPiggyDailyDrafts] = useState<Record<string, string>>({});
  const [piggyKidSearch, setPiggyKidSearch] = useState('');
  const [piggyGroupFilter, setPiggyGroupFilter] = useState<0 | 1 | 2 | 3>(0);
  const [creatorPin1, setCreatorPin1] = useState(state.settings.creatorPins[0] ?? '9292');
  const [creatorPin2, setCreatorPin2] = useState(state.settings.creatorPins[1] ?? '1629');
  const [awaySecretDraftCode, setAwaySecretDraftCode] = useState(state.settings.kidAwaySecretCode ?? '');
  const [awaySecretDraftDate, setAwaySecretDraftDate] = useState(
    state.settings.kidAwaySecretDateKey ?? getDateKey(now)
  );
  const [nanny2027State, setNanny2027State] = useState(() => loadNanny2027State());
  const [penaltyFilter, setPenaltyFilter] = useState<'all' | 'with_penalty'>('all');
  const [penaltySearch, setPenaltySearch] = useState('');
  const [communityTabRequest, setCommunityTabRequest] = useState<{
    tab: 'polls' | 'trips' | 'inbox' | 'lost_found' | 'supplies' | 'deeds' | 'sick';
    seq: number;
  } | null>(null);
  const pinGuard = usePinGuard('creator');

  const todayDateStr = getDateKey(now);
  useEffect(() => {
    setAwaySecretDraftCode(state.settings.kidAwaySecretCode ?? '');
    setAwaySecretDraftDate(state.settings.kidAwaySecretDateKey ?? todayDateStr);
  }, [state.settings.kidAwaySecretCode, state.settings.kidAwaySecretDateKey, todayDateStr]);

  type CreatorSectionKey =
    | 'teamStars'
    | 'kidAwaySchedule'
    | 'kidBirthdays'
    | 'kidLoginAccess'
    | 'awaySecret'
    | 'piggyRates'
    | 'piggyKids'
    | 'kidPenalties'
    | 'community'
    | 'weeklyLogs'
    | 'staffLeave'
    | 'registrations'
    | 'pins'
    | 'shopAdd'
    | 'shopList'
    | 'qr'
    | 'settings'
    | 'cloud';

  const CREATOR_SECTION_KEYS: CreatorSectionKey[] = [
    'teamStars',
    'kidAwaySchedule',
    'kidBirthdays',
    'kidLoginAccess',
    'awaySecret',
    'piggyRates',
    'piggyKids',
    'kidPenalties',
    'community',
    'weeklyLogs',
    'staffLeave',
    'registrations',
    'pins',
    'shopAdd',
    'shopList',
    'qr',
    'settings',
    'cloud',
  ];

  const [hiddenSections, setHiddenSections] = useState<Partial<Record<CreatorSectionKey, boolean>>>(() => {
    try {
      const raw = window.localStorage.getItem('barnhem_creator_hidden_sections_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });

  const persistHiddenSections = (next: Partial<Record<CreatorSectionKey, boolean>>) => {
    try {
      window.localStorage.setItem('barnhem_creator_hidden_sections_v1', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const toggleSection = (key: CreatorSectionKey) => {
    setHiddenSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      persistHiddenSections(next);
      return next;
    });
  };

  const setAllSectionsHidden = (hideAll: boolean) => {
    const next: Partial<Record<CreatorSectionKey, boolean>> = {};
    if (hideAll) {
      CREATOR_SECTION_KEYS.forEach((k) => {
        next[k] = true;
      });
    }
    persistHiddenSections(next);
    setHiddenSections(next);
  };

  const tryUnlock = (pin: string) => {
    if (pinGuard.isLocked) {
      onShowAlert({
        icon: '🔒',
        title: lang === 'th' ? 'ระบบล็อกชั่วคราว' : 'Temporarily Locked',
        message: formatPinLockoutMessage(pinGuard.remainingSec, lang),
        tone: 'pink',
      });
      return;
    }
    if (state.settings.creatorPins.includes(pin.trim())) {
      pinGuard.recordSuccess();
      setPinInput('');
      setPinModalOpen(false);
      onUnlock();
      return;
    }
    const viewerMatch = state.members.find(
      (m) => m.role === 'creator_viewer' && m.pin.trim() === pin.trim()
    );
    if (viewerMatch || (pin.trim() === '4512' && !state.members.some((m) => m.role === 'creator_viewer'))) {
      pinGuard.recordSuccess();
      setPinInput('');
      setPinModalOpen(false);
      if (onUnlockReadOnly) {
        onUnlockReadOnly();
      } else {
        onUnlock();
      }
      return;
    }
    const res = pinGuard.recordFailure();
    setPinInput('');
    onShowAlert({
      icon: res.lockedNow ? '🔒' : '👑',
      title: res.lockedNow
        ? lang === 'th'
          ? 'ล็อกชั่วคราว 30 วินาที'
          : 'Locked for 30 Seconds'
        : lang === 'th'
        ? 'รหัสลับผู้สร้างไม่ถูกต้อง'
        : 'Invalid Creator Secret Code',
      message: res.lockedNow
        ? formatPinLockoutMessage(res.lockSec, lang)
        : `${lang === 'th' ? 'กรุณาใส่รหัสลับ 4 หลักของผู้สร้างให้ถูกต้องค่ะ' : 'Please enter a valid 4-digit Creator Secret PIN.'}\n${formatPinAttemptsHint(res.attemptsRemaining, lang)}`,
      tone: 'pink',
    });
  };

  if (!unlocked) {
    return (
      <div className="max-w-md mx-auto rounded-[36px] border-2 border-[#EAE4F2] bg-[#FFFDF9] p-7 text-center pastel-shadow">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-[#EAE4F2] text-3xl">
          👑
        </div>
        <h2 className="text-2xl font-bold text-[#3D322C]">
          {lang === 'th' ? 'โหมดผู้สร้างสูงสุด (Creator Master Admin)' : 'Creator Master Admin'}
        </h2>
        <p className="text-sm text-[#6E5C52] mt-1 mb-5">
          {lang === 'th'
            ? 'สำหรับพี่กิ๊ก / Chali — กรุณาใส่รหัสลับ 4 หลักส่วนตัวเพื่อเข้าถึงระบบผู้สร้าง'
            : 'For P\'Kik / Chali — Enter your private 4-digit Creator Secret PIN.'}
        </p>

        {pinGuard.isLocked && (
          <div className="mb-3 rounded-2xl border border-[#EE9CAF] bg-[#FFE8ED] px-3 py-2 text-xs font-bold text-[#8B1D36] tabular-nums">
            🔒 {formatPinLockoutMessage(pinGuard.remainingSec, lang)}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            tryUnlock(pinInput);
          }}
          className="space-y-3"
        >
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            disabled={pinGuard.isLocked}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder={
              pinGuard.isLocked
                ? lang === 'th'
                  ? `รอ ${pinGuard.remainingSec} วินาที...`
                  : `Wait ${pinGuard.remainingSec}s...`
                : lang === 'th'
                ? 'รหัสลับ 4 หลัก'
                : '4-digit Secret PIN'
            }
            className="w-full rounded-2xl border-2 border-[#EBD8C3] bg-white px-4 py-3 text-center text-xl tracking-widest disabled:bg-[#F5ECE2]"
          />
          <button
            type="submit"
            disabled={pinGuard.isLocked}
            className="w-full min-h-[48px] rounded-2xl bg-[#3D322C] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {lang === 'th' ? 'ปลดล็อกโหมดผู้สร้างสูงสุด' : 'Unlock Creator Mode'}
          </button>
          <button
            type="button"
            onClick={() => setPinModalOpen(true)}
            className="w-full min-h-[44px] rounded-2xl bg-[#EAE4F2] text-[#3D322C] font-bold text-sm cursor-pointer"
          >
            🔢 {lang === 'th' ? 'เปิดแป้นพิมพ์ PIN' : 'Open PIN Keypad'}
          </button>
        </form>

        <PinPadModal
          open={pinModalOpen}
          lang={lang}
          lockedRemainingSec={pinGuard.remainingSec}
          title={lang === 'th' ? 'รหัสลับโหมดผู้สร้างสูงสุด' : 'Creator Secret PIN'}
          onCancel={() => setPinModalOpen(false)}
          onSubmitPin={tryUnlock}
        />
      </div>
    );
  }

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setItemImageBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemNameTh.trim() || itemPrice <= 0) {
      onShowAlert({
        icon: '🏪',
        title: lang === 'th' ? 'กรุณากรอกข้อมูลสินค้าให้ครบ' : 'Incomplete Shop Item',
        message: lang === 'th' ? 'ใส่ชื่อสินค้าและราคาดาวมากกว่า 0 นะ' : 'Please provide item name and star price > 0.',
        tone: 'yellow',
      });
      return;
    }

    const newItem: ShopItem = {
      id: `custom_${Date.now()}`,
      nameTh: itemNameTh.trim(),
      nameEn: itemNameEn.trim() || itemNameTh.trim(),
      priceStars: Number(itemPrice),
      category: itemCategory,
      subType: itemCategory === 'cover_item' ? 'casual_outfit' : undefined,
      emoji: itemEmoji || '🎁',
      imageBase64: itemImageBase64,
      colorHex: '#FADADD',
      outfitVariant: 'hoodie',
      descriptionTh:
        itemCategory === 'snack'
          ? 'มินิมาร์ทมูลนิธิ · แลกด้วยดาว (ไม่ใช้เงิน)'
          : 'ไอเทมแต่งปก (เพิ่มโดยผู้สร้าง)',
      descriptionEn:
        itemCategory === 'snack' ? 'Foundation Minimart · Star Exchange' : 'Cover Item',
    };

    onAddShopItem(newItem);
    setItemNameTh('');
    setItemNameEn('');
    setItemImageBase64(undefined);
    onShowAlert({
      icon: '🛍️',
      title: lang === 'th' ? 'เพิ่มสินค้าเข้าร้านเรียบร้อย!' : 'Item Added to Shop!',
      message: `${newItem.emoji} ${newItem.nameTh} (${newItem.priceStars} ⭐)`,
      tone: 'mint',
    });
  };

  const kids = state.members.filter((m) => m.role === 'kid');
  const hiddenCount = CREATOR_SECTION_KEYS.filter((k) => Boolean(hiddenSections[k])).length;
  const allHidden = hiddenCount === CREATOR_SECTION_KEYS.length;
  const anyHidden = hiddenCount > 0;

  const renderSectionToggleButton = (key: CreatorSectionKey, accentClass = 'bg-[#FFF5BA] hover:bg-[#FCEB8E] border-[#F4DB73] text-[#3D322C]') => {
    const isHidden = Boolean(hiddenSections[key]);
    return (
      <button
        type="button"
        onClick={() => toggleSection(key)}
        className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap border ${
          isHidden
            ? accentClass
            : 'bg-[#F7F1EB] hover:bg-[#EDE2D7] border-[#E2D4C5] text-[#5C4B42]'
        }`}
      >
        {isHidden
          ? lang === 'th'
            ? '👁️ แสดง ▾'
            : '👁️ Show ▾'
          : lang === 'th'
          ? '🙈 ซ่อน ▴'
          : '🙈 Hide ▴'}
      </button>
    );
  };

  const allKids = kids;
  const filteredPiggyKids = allKids.filter((k) => {
    if (piggyGroupFilter !== 0 && k.group !== piggyGroupFilter) return false;
    const q = piggyKidSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      k.nickname.toLowerCase().includes(q) ||
      k.fullName.toLowerCase().includes(q) ||
      k.id.toLowerCase().includes(q)
    );
  });
  const globalDaily = Math.min(500, Math.max(10, Math.round(Number(state.settings.dailyAllowanceThb ?? 70))));
  const todayKey = getDateKey(now);
  useEffect(() => {
    const syncLocal = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail && typeof detail === 'object') {
        setNanny2027State(normalizeNanny2027State(detail));
      } else {
        setNanny2027State(loadNanny2027State());
      }
    };
    window.addEventListener('barnhem-nanny2027-updated', syncLocal);
    const unsub = subscribeNanny2027Realtime(
      (payload) => setNanny2027State(normalizeNanny2027State(payload)),
      () => {}
    );
    return () => {
      window.removeEventListener('barnhem-nanny2027-updated', syncLocal);
      unsub();
    };
  }, []);
  const nannyLiveSummary = useMemo(
    () => getNanny2027OnDutyNow(nanny2027State, now),
    [nanny2027State, now]
  );
  const staffPins = Array.from(
    new Set([
      ...state.members.filter((m) => m.role === 'staff' || m.role === 'manager').map((m) => m.pin),
      ...state.settings.creatorPins,
    ])
  );
  const todayTimestampPhotos = (state.returnHomePhotos ?? []).filter((p) => p.dateKey === todayKey);

  return (
    <div className="space-y-6">
      {/* Creator Top Header + Hide All / Show All */}
      <div className="no-print rounded-[28px] border-2 border-[#EAE4F2] bg-[#FFFDF9] p-5 flex flex-wrap items-center justify-between gap-4 pastel-shadow">
        <div className="flex items-center gap-3">
          <span className="text-3xl">{readOnly ? '📱' : '👑'}</span>
          <div>
            <h2 className="text-xl font-bold text-[#3D322C]">
              {readOnly
                ? lang === 'th'
                  ? 'โหมดรองจากผู้สร้าง — barnhem (ดูได้อย่างเดียว · ไม่ระบุเพศ)'
                  : 'Creator View-Only Mode — barnhem (Tablet)'
                : lang === 'th'
                ? 'โหมดผู้สร้างสูงสุด (Creator Master Admin — พี่กิ๊ก / Chali)'
                : "Creator Master Admin — P'Kik / Chali"}
            </h2>
            <p className="text-xs text-[#6E5C52]">
              {lang === 'th'
                ? `สมาชิกในระบบทั้งหมด ${state.members.length} คน · สินค้าในร้าน ${state.shopItems.length} รายการ`
                : `${state.members.length} Members · ${state.shopItems.length} Shop Items`}
              {anyHidden && (
                <span className="ml-2 font-bold text-[#6E2638]">
                  · {lang === 'th' ? `ซ่อนอยู่ ${hiddenCount}/${CREATOR_SECTION_KEYS.length} ส่วน` : `${hiddenCount}/${CREATOR_SECTION_KEYS.length} hidden`}
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!allHidden && (
            <button
              type="button"
              onClick={() => setAllSectionsHidden(true)}
              className="min-h-[42px] rounded-2xl bg-[#F4ECE4] hover:bg-[#E7D8C8] border border-[#DECBB7] px-3.5 py-2 text-xs sm:text-sm font-bold text-[#3D322C] cursor-pointer"
            >
              🙈 {lang === 'th' ? 'ซ่อนทุกส่วน' : 'Hide All'}
            </button>
          )}
          {anyHidden && (
            <button
              type="button"
              onClick={() => setAllSectionsHidden(false)}
              className="min-h-[42px] rounded-2xl bg-[#FFF5BA] hover:bg-[#FCEB8E] border border-[#F4DB73] px-3.5 py-2 text-xs sm:text-sm font-bold text-[#3D322C] cursor-pointer"
            >
              👁️ {lang === 'th' ? 'แสดงทั้งหมด' : 'Show All'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setTimestampGalleryOpen(true)}
            className="min-h-[42px] rounded-2xl border border-[#8FD4C6] bg-[#E8FAF6] hover:bg-[#D5F4EC] px-3.5 py-2 text-xs sm:text-sm font-extrabold text-[#114A42] cursor-pointer flex items-center gap-1.5"
          >
            <span>📸</span>
            <span>
              {lang === 'th'
                ? `คลังภาพเช็คอิน (${todayTimestampPhotos.length})`
                : `Check-In Photos (${todayTimestampPhotos.length})`}
            </span>
            <span
              className={`rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${
                state.settings.enableSelfieCheckIn0008
                  ? 'bg-[#114A42] text-white'
                  : 'bg-[#FFF0F3] text-[#8B1D36] border border-[#F3B7C0]'
              }`}
            >
              {state.settings.enableSelfieCheckIn0008 ? '🟢 0008 เปิด' : '🔒 0008 ปิด'}
            </span>
          </button>
          {onSwitchToStaffMode && (
            <button
              type="button"
              onClick={onSwitchToStaffMode}
              className="min-h-[42px] rounded-2xl bg-[#D4F0F0] hover:bg-[#B8E5E1] px-4 py-2 text-sm font-bold text-[#214F4B] cursor-pointer"
            >
              👩‍🏫 {lang === 'th' ? 'สลับไปโหมดพี่เลี้ยง' : 'Switch to Staff Mode'}
            </button>
          )}
          {onOpenMysteryBoard && (
            <button
              type="button"
              onClick={onOpenMysteryBoard}
              className="min-h-[42px] rounded-2xl border border-[#DFC7F2] bg-[#F7EFFF] hover:bg-[#EDE0FC] px-3.5 py-2 text-xs sm:text-sm font-extrabold text-[#552C6D] cursor-pointer flex items-center gap-1.5"
            >
              <span>🎁</span>
              <span>{lang === 'th' ? 'เกมเปิดแผ่นป้าย' : 'Mystery Board'}</span>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${
                  state.settings.showMysteryBoard
                    ? 'bg-[#114A42] text-white'
                    : 'bg-[#F3E8FF] text-[#6B21A8] border border-[#DFC7F2]'
                }`}
              >
                {state.settings.showMysteryBoard
                  ? lang === 'th'
                    ? '👁️ โชว์อยู่'
                    : '👁️ Shown'
                  : lang === 'th'
                  ? '🙈 ซ่อนอยู่'
                  : '🙈 Hidden'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onLock}
            className="min-h-[42px] rounded-2xl bg-[#FADADD] hover:bg-[#F3B7C0] px-4 py-2 text-sm font-bold text-[#3D322C] cursor-pointer"
          >
            {readOnly
              ? lang === 'th'
                ? '🚪 ออกจากโหมดดูข้อมูล'
                : '🚪 Exit View-Only'
              : lang === 'th'
              ? '🔒 ล็อกโหมดผู้สร้าง'
              : '🔒 Lock Creator Mode'}
          </button>
        </div>
      </div>

      {readOnly && (
        <div className="no-print rounded-2xl border-2 border-[#C8B7EB] bg-gradient-to-r from-[#F6F0FF] via-[#FFF9EE] to-[#EDF8FF] px-4 py-3 text-xs sm:text-sm font-bold text-[#3E2B63] flex flex-wrap items-center justify-between gap-2 pastel-shadow">
          <span>
            🔒{' '}
            {lang === 'th'
              ? 'บัญชีแท็บเล็ตตัวกลาง: barnhem (รหัส 4512 · ไม่ระบุเพศ) — สามารถดูข้อมูลทั้งหมดของผู้สร้างได้ครบทุกส่วน แต่ไม่สามารถแก้ไข เพิ่ม ลบ หรือบันทึกข้อมูลได้ค่ะ'
              : 'Shared Tablet Account: barnhem (PIN 4512 · Unspecified) — View-Only access to all Creator sections. Editing is disabled.'}
          </span>
          <span className="rounded-xl bg-[#4D307F] text-white px-2.5 py-1 text-[11px] font-extrabold shrink-0">
            👁️ {lang === 'th' ? 'ดูได้อย่างเดียว (Read-Only)' : 'Read-Only'}
          </span>
        </div>
      )}

      {/* Live Barnhem Nanny 2027 Duty & Pending Leave Alert Strip for Creator */}
      {(nannyLiveSummary.pendingLeaveCount > 0 || nannyLiveSummary.todayLeaveCount > 0) && (
        <section className="no-print rounded-[24px] border-2 border-[#EE9CAF] bg-gradient-to-r from-[#FFF1F4] to-[#FFF9EE] p-4 pastel-shadow">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs sm:text-sm font-extrabold text-[#8B1D36]">
              🗓️{' '}
              {lang === 'th'
                ? `Barnhem Nanny ${nannyLiveSummary.effectiveDateKey.slice(0, 4)} · รออนุมัติลา ${nannyLiveSummary.pendingLeaveCount} รายการ · ลาวันนี้ ${nannyLiveSummary.todayLeaveCount} คน`
                : `Barnhem Nanny ${nannyLiveSummary.effectiveDateKey.slice(0, 4)} · ${nannyLiveSummary.pendingLeaveCount} pending · ${nannyLiveSummary.todayLeaveCount} on leave today`}
              <span className="ml-2 font-bold text-[#1B544A]">
                · 🕒 {nannyLiveSummary.effectiveHHMM} น.:{' '}
                {nannyLiveSummary.onDutyNamesTh.length > 0
                  ? nannyLiveSummary.onDutyNamesTh.join(', ')
                  : lang === 'th'
                  ? 'ไม่มีผู้เข้าเวร'
                  : 'None'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (hiddenSections.staffLeave) {
                  setHiddenSections((prev) => {
                    const next = { ...prev, staffLeave: false };
                    persistHiddenSections(next);
                    return next;
                  });
                }
                window.setTimeout(() => {
                  document
                    .getElementById('barnhem-nanny-2027-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 40);
              }}
              className="rounded-xl bg-[#9E1C36] hover:bg-[#7D1429] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              🗓️{' '}
              {lang === 'th'
                ? `เปิดตารางงานใหม่ Nanny ${nannyLiveSummary.effectiveDateKey.slice(0, 4)} ↓`
                : `Open Barnhem Nanny ${nannyLiveSummary.effectiveDateKey.slice(0, 4)} ↓`}
            </button>
          </div>
        </section>
      )}

      {/* 0A. Unified Login Command Buttons Settings (Moved to Top for Creator) */}
      <div id="creator-login-commands" className="no-print">
        <LoginCommandsSettingsCard
          members={state.members}
          settings={state.settings}
          lang={lang}
          onUpdateSettings={onUpdateSettings}
          onShowAlert={onShowAlert}
          canImport={true}
          canDelete={true}
        />
      </div>

      {/* 0B. Auto-Weighted Team Stars & Manual Mentor Bonus System */}
      {onApplyTeamStarsState && (
        <div id="creator-team-stars" className="no-print">
          <TeamStarsManagerPanel
            members={state.members}
            settings={state.settings}
            now={now}
            lang={lang}
            actorName="พี่กิ๊ก (Creator)"
            onApplyTeamStarsState={onApplyTeamStarsState}
            onShowAlert={onShowAlert}
            collapsed={Boolean(hiddenSections.teamStars)}
            onToggleCollapse={() => toggleSection('teamStars')}
          />
        </div>
      )}

      {/* 0A. RECURRING WEEKLY / DATE KIDS AWAY FROM FOUNDATION SCHEDULE */}
      <KidAwayScheduleManager
        kids={allKids}
        settings={state.settings}
        now={now}
        lang={lang}
        onUpdateSettings={onUpdateSettings}
        onShowAlert={onShowAlert}
        isCollapsed={Boolean(hiddenSections.kidAwaySchedule)}
        onToggleCollapse={() => toggleSection('kidAwaySchedule')}
      />

      {/* 0B. KIDS' BIRTHDAYS & HOME CELEBRATION CAKE */}
      <KidBirthdayManagerCard
        kids={allKids}
        now={now}
        lang={lang}
        readOnly={readOnly}
        isCollapsed={Boolean(hiddenSections.kidBirthdays)}
        onToggleCollapse={() => toggleSection('kidBirthdays')}
        onUpdateKid={onUpdateKid}
        onShowAlert={onShowAlert}
      />

      {/* 0C. KID LOGIN PERMISSIONS (PHONE OWNERS & MENTOR-SELECTED KIDS) */}
      {(() => {
        const allowPhoneKidsLogin = state.settings.allowPhoneKidsLogin !== false;
        const withoutPhoneSet = new Set(state.settings.kidsWithoutPhoneIds ?? []);
        const manualAllowedIds = state.settings.allowedKidLoginIds ?? [];
        const manualAllowedSet = new Set(manualAllowedIds);

        const permittedKidsCount = allKids.filter(
          (k) => getKidLoginPermission(k.id, state.settings).allowed
        ).length;
        const phoneKidsCount = allKids.filter((k) => !withoutPhoneSet.has(k.id)).length;
        const manualCount = allKids.filter((k) => manualAllowedSet.has(k.id)).length;

        const filteredLoginKids = allKids.filter((k) => {
          if (kidLoginGroupFilter !== 0 && k.group !== kidLoginGroupFilter) return false;
          const q = kidLoginSearch.trim().toLowerCase();
          if (!q) return true;
          return (
            k.nickname.toLowerCase().includes(q) ||
            k.fullName.toLowerCase().includes(q) ||
            k.id.toLowerCase().includes(q)
          );
        });

        const toggleKidPhoneStatus = (kidId: string) => {
          const current = state.settings.kidsWithoutPhoneIds ?? [];
          const next = current.includes(kidId)
            ? current.filter((id) => id !== kidId)
            : [...current, kidId];
          onUpdateSettings({ kidsWithoutPhoneIds: next.slice(0, 100) });
        };

        const toggleKidManualLogin = (kidId: string) => {
          const current = state.settings.allowedKidLoginIds ?? [];
          const next = current.includes(kidId)
            ? current.filter((id) => id !== kidId)
            : [...current, kidId];
          onUpdateSettings({ allowedKidLoginIds: next.slice(0, 100) });
        };

        return (
          <section
            id="creator-kid-login-access"
            className="no-print rounded-[28px] border-2 border-[#A7D8CE] bg-gradient-to-br from-[#F1FCF9] via-[#FFFDF9] to-[#F3FAFF] p-4 sm:p-5 pastel-shadow space-y-3.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xl">🔐</span>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#114A42]">
                    {lang === 'th'
                      ? 'สิทธิ์การล็อกอินเข้าโปรไฟล์เด็ก (มีมือถือ / พี่เลี้ยงเลือกอนุญาต)'
                      : 'Kid Profile Login Permissions (Phone Owners / Mentor Selected)'}
                  </h3>
                  <span className="rounded-xl border border-[#8FD4C6] bg-[#E8FAF6] px-2.5 py-0.5 text-xs font-extrabold text-[#114A42] tabular-nums">
                    🔓 {lang === 'th' ? `ล็อกอินได้ ${permittedKidsCount}/${allKids.length} คน` : `${permittedKidsCount}/${allKids.length} Allowed`}
                  </span>
                </div>
                <p className="text-xs text-[#2B5B53]">
                  {lang === 'th'
                    ? 'กำหนดให้น้องสามารถใช้รหัส PIN 4 หลัก หรือสแกน QR หน้าแรกเพื่อเข้าโปรไฟล์ตัวเองได้ หากเปิดสิทธิ์ "เด็กที่มีมือถือ" หรือพี่เลี้ยง/ผู้สร้างเลือกอนุญาตชื่อไว้ด้านล่างค่ะ'
                    : 'Allow kids to sign into their profile via 4-digit PIN or QR scan when they own a mobile phone or are explicitly permitted below.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const next = !allowPhoneKidsLogin;
                    onUpdateSettings({ allowPhoneKidsLogin: next });
                  }}
                  className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-extrabold cursor-pointer transition-colors ${
                    allowPhoneKidsLogin
                      ? 'border-[#114A42] bg-[#114A42] text-white'
                      : 'border-[#F3B7C0] bg-[#FFF0F3] text-[#8B1D36]'
                  }`}
                >
                  {allowPhoneKidsLogin
                    ? lang === 'th'
                      ? `📱 อนุญาตคนมีมือถืออัตโนมัติ: เปิด (${phoneKidsCount} คน)`
                      : `📱 Auto-Allow Phone Kids: ON (${phoneKidsCount})`
                    : lang === 'th'
                    ? '📵 อนุญาตคนมีมือถืออัตโนมัติ: ปิดอยู่'
                    : '📵 Auto-Allow Phone Kids: OFF'}
                </button>
                {renderSectionToggleButton(
                  'kidLoginAccess',
                  'bg-[#E8FAF6] hover:bg-[#D5F4EE] border-[#8FD4C6] text-[#114A42]'
                )}
              </div>
            </div>

            {!hiddenSections.kidLoginAccess && (
              <div className="rounded-2xl border border-[#CBECE5] bg-white p-3.5 sm:p-4 space-y-3">
                {/* Summary & Quick Presets */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EFE6DC]">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <span className="rounded-lg border border-[#BEE8DF] bg-[#ECFDF9] px-2.5 py-1 text-[#114A42] tabular-nums">
                      📱 มีมือถือ {phoneKidsCount} คน
                    </span>
                    <span className="rounded-lg border border-[#C7D9F6] bg-[#EFF5FF] px-2.5 py-1 text-[#1D4D73] tabular-nums">
                      ✅ พี่เลี้ยงเลือกอนุญาต {manualCount} คน
                    </span>
                    <span className="rounded-lg border border-[#E5DAD0] bg-[#FAF6F2] px-2.5 py-1 text-[#6E5C52] tabular-nums">
                      🔒 ปิดล็อกอิน {allKids.length - permittedKidsCount} คน
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const group1Ids = allKids.filter((k) => k.group === 1).map((k) => k.id);
                        onUpdateSettings({ kidsWithoutPhoneIds: group1Ids });
                      }}
                      className="rounded-xl border border-[#F3D9B1] bg-[#FFF8EB] hover:bg-[#FDECC8] px-2.5 py-1.5 text-[11px] font-bold text-[#7C4A03] cursor-pointer"
                    >
                      📵 {lang === 'th' ? 'ตั้งน้องเล็ก (กลุ่ม 1) ไม่มีมือถือ' : 'Group 1 No Phone'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ allowedKidLoginIds: allKids.map((k) => k.id) })
                      }
                      className="rounded-xl border border-[#BEDBF0] bg-[#EDF6FF] hover:bg-[#DCEEFF] px-2.5 py-1.5 text-[11px] font-bold text-[#1D4D73] cursor-pointer"
                    >
                      ✅ {lang === 'th' ? 'พี่เลี้ยงเลือกทุกคน' : 'Allow All Manually'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ allowedKidLoginIds: [] })}
                      className="rounded-xl border border-[#EBD8C3] bg-white hover:bg-[#F9F4EE] px-2.5 py-1.5 text-[11px] font-bold text-[#6E5C52] cursor-pointer"
                    >
                      🧹 {lang === 'th' ? 'ล้างชื่อที่พี่เลี้ยงเลือก' : 'Clear Manual List'}
                    </button>
                  </div>
                </div>

                {/* Group Filter & Search */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {([0, 1, 2, 3] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setKidLoginGroupFilter(g)}
                        className={`rounded-xl border px-3 py-1 text-xs font-bold cursor-pointer ${
                          kidLoginGroupFilter === g
                            ? 'border-[#114A42] bg-[#114A42] text-white'
                            : 'border-[#DCE8E4] bg-[#F8FCFB] text-[#4E5E5B]'
                        }`}
                      >
                        {g === 0
                          ? lang === 'th'
                            ? `ทั้งหมด (${allKids.length})`
                            : `All (${allKids.length})`
                          : lang === 'th'
                          ? `กลุ่ม ${g}`
                          : `Group ${g}`}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={kidLoginSearch}
                    onChange={(e) => setKidLoginSearch(e.target.value)}
                    placeholder={lang === 'th' ? '🔍 ค้นหาชื่อน้อง...' : '🔍 Search kid...'}
                    className="rounded-xl border border-[#DCE8E4] bg-[#FBFDFC] px-3 py-1.5 text-xs text-[#3D322C] w-full sm:w-52 focus:outline-none focus:ring-2 focus:ring-[#8FD4C6]"
                  />
                </div>

                {/* Kid Permission Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {filteredLoginKids.map((kid) => {
                    const perm = getKidLoginPermission(kid.id, state.settings);
                    return (
                      <div
                        key={kid.id}
                        className={`rounded-2xl border p-3 space-y-2 transition-colors ${
                          perm.allowed
                            ? 'border-[#9ADCCF] bg-[#F3FCF9]'
                            : 'border-[#E6DDD4] bg-[#FAF8F5]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xl shrink-0">{kid.emoji}</span>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-extrabold text-[#3D322C] truncate">
                                น้อง{kid.nickname}
                              </div>
                              <div className="text-[10px] font-semibold text-[#7B695F] tabular-nums">
                                กลุ่ม {kid.group ?? '-'} · PIN {kid.pin}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[10px] font-extrabold shrink-0 ${
                              perm.reason === 'manual_allow'
                                ? 'bg-[#1D4D73] text-white'
                                : perm.reason === 'has_phone'
                                ? 'bg-[#114A42] text-white'
                                : 'bg-[#ECE4DC] text-[#6E5C52]'
                            }`}
                          >
                            {perm.reason === 'manual_allow'
                              ? lang === 'th'
                                ? '🔓 พี่เลี้ยงอนุญาต'
                                : '🔓 Mentor Allowed'
                              : perm.reason === 'has_phone'
                              ? lang === 'th'
                                ? '🔓 มีมือถือ'
                                : '🔓 Phone Owner'
                              : lang === 'th'
                              ? '🔒 ปิดล็อกอิน'
                              : '🔒 Blocked'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleKidPhoneStatus(kid.id)}
                            className={`rounded-xl border px-2 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                              perm.hasPhone
                                ? 'border-[#8AD9CA] bg-white text-[#114A42] hover:bg-[#E8FAF6]'
                                : 'border-[#E2D6CA] bg-[#F4EFE9] text-[#7B695F] hover:bg-[#EAE1D8]'
                            }`}
                          >
                            {perm.hasPhone
                              ? lang === 'th'
                                ? '📱 มีมือถือ'
                                : '📱 Has Phone'
                              : lang === 'th'
                              ? '📵 ไม่มีมือถือ'
                              : '📵 No Phone'}
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleKidManualLogin(kid.id)}
                            className={`rounded-xl border px-2 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                              perm.manuallyAllowed
                                ? 'border-[#649ED2] bg-[#1D4D73] text-white hover:bg-[#163D5C]'
                                : 'border-[#D5E4F2] bg-white text-[#1D4D73] hover:bg-[#EDF6FF]'
                            }`}
                          >
                            {perm.manuallyAllowed
                              ? lang === 'th'
                                ? '✅ อนุญาตแล้ว'
                                : '✅ Allowed'
                              : lang === 'th'
                              ? '+ พี่เลี้ยงอนุญาต'
                              : '+ Allow Name'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* 0. CREATOR DAILY SECRET CODE FOR KIDS WHEN STAFF ARE AWAY */}
      {(() => {
        const activeTodayAwayCode = getActiveKidAwaySecretCode(state.settings, todayKey);
        const savedCode = (state.settings.kidAwaySecretCode ?? '').trim();
        const savedDate = state.settings.kidAwaySecretDateKey ?? null;
        const isScheduledOtherDay = Boolean(/^\d{4}$/.test(savedCode) && savedDate && savedDate !== todayKey);

        return (
          <section className="no-print rounded-[28px] border-2 border-[#C8B7EB] bg-gradient-to-br from-[#F9F5FF] to-[#FFFDF9] p-5 pastel-shadow space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#3E2B63] flex flex-wrap items-center gap-2">
                  <span>🔑</span>
                  <span>
                    {lang === 'th'
                      ? 'รหัสลับให้เด็กวันที่พี่เลี้ยงไม่อยู่ (ผู้สร้างเปลี่ยนเลขรายวัน)'
                      : 'Creator Daily Kid Secret Code (When Staff Are Away)'}
                  </span>
                  {activeTodayAwayCode ? (
                    <span className="rounded-full bg-[#D6F5EE] border border-[#7CC6B8] px-2.5 py-0.5 text-xs font-extrabold text-[#114A42] tabular-nums">
                      🟢 {lang === 'th' ? `เปิดใช้วันนี้: ${activeTodayAwayCode}` : `Active Today: ${activeTodayAwayCode}`}
                    </span>
                  ) : isScheduledOtherDay ? (
                    <span className="rounded-full bg-[#FFF5BA] border border-[#E8C84A] px-2.5 py-0.5 text-xs font-extrabold text-[#5A4208] tabular-nums">
                      📅 {lang === 'th' ? `ตั้งไว้ ${savedDate}: ${savedCode}` : `Scheduled ${savedDate}: ${savedCode}`}
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#F3EFEA] border border-[#DED4C8] px-2.5 py-0.5 text-xs font-bold text-[#6E5C52]">
                      ⚪ {lang === 'th' ? 'ยังไม่เปิดใช้วันนี้' : 'Not Active Today'}
                    </span>
                  )}
                </h3>
                <p className="text-xs text-[#5B4782] mt-0.5">
                  {lang === 'th'
                    ? 'ใช้ในวันที่พี่เลี้ยงไม่อยู่: เด็กๆ สามารถนำเลข 4 หลักนี้ไปเปิดได้เฉพาะ "ช่องคำสั่ง" เพื่อเช็คชื่อเท่านั้น (ไม่สามารถนำไปกรอกช่องเลข 4 หลักด้านบนเพื่อเข้าสู่ระบบได้ และหมดอายุอัตโนมัติหลังพ้นวันที่เลือกค่ะ)'
                    : 'Allows kids to open command slots only when caregivers are away (blocked from the top 4-digit login box, auto-expires after the selected date).'}
                </p>
              </div>
              {renderSectionToggleButton('awaySecret', 'bg-[#EFE8FC] hover:bg-[#E2D6FA] border-[#C8B7EB] text-[#3E2B63]')}
            </div>

            {!hiddenSections.awaySecret && (
              <div className="rounded-2xl border border-[#DFD2F6] bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[#5B4782] mb-1">
                      🔢 {lang === 'th' ? 'เลขรหัสลับ 4 หลักสำหรับเด็ก' : '4-Digit Secret Code'}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={awaySecretDraftCode}
                      onChange={(e) => setAwaySecretDraftCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="เช่น 4829"
                      className="w-32 rounded-xl border-2 border-[#C8B7EB] bg-[#FBF8FF] px-3 py-2 text-center font-mono text-lg font-extrabold tracking-widest text-[#3E2B63] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#9E82D9]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#5B4782] mb-1">
                      📅 {lang === 'th' ? 'วันที่ใช้งานได้ (หมดอายุอัตโนมัติวันถัดไป)' : 'Valid Date (Auto-expires next day)'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={awaySecretDraftDate}
                        onChange={(e) => setAwaySecretDraftDate(e.target.value)}
                        className="rounded-xl border-2 border-[#C8B7EB] bg-[#FBF8FF] px-3 py-2 text-xs font-bold text-[#3D322C] tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setAwaySecretDraftDate(todayKey)}
                        className="rounded-xl border border-[#C8B7EB] bg-[#F5F0FF] hover:bg-[#EAE1FA] px-2.5 py-2 text-xs font-bold text-[#3E2B63] cursor-pointer whitespace-nowrap"
                      >
                        {lang === 'th' ? 'วันนี้' : 'Today'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const randomCode = generateNonConflicting4DigitCode(
                          state.members,
                          state.settings.creatorPins
                        );
                        setAwaySecretDraftCode(randomCode);
                        if (!awaySecretDraftDate) setAwaySecretDraftDate(todayKey);
                      }}
                      className="min-h-[40px] rounded-xl border border-[#8FD4C6] bg-[#E8FAF6] hover:bg-[#D5F4EE] px-3.5 py-2 text-xs font-extrabold text-[#114A42] cursor-pointer"
                    >
                      🎲 {lang === 'th' ? 'สุ่มเลข 4 หลักใหม่' : 'Randomize 4 Digits'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const cleanCode = awaySecretDraftCode.trim();
                        const targetDate = awaySecretDraftDate || todayKey;
                        if (!/^\d{4}$/.test(cleanCode)) {
                          onShowAlert({
                            icon: '⚠️',
                            title: lang === 'th' ? 'กรุณาใส่เลข 4 หลัก' : '4-Digit Code Required',
                            message:
                              lang === 'th'
                                ? 'รหัสลับสำหรับเด็กต้องเป็นตัวเลข 4 หลัก หรือกดปุ่ม "สุ่มเลข 4 หลักใหม่" ได้เลยค่ะ'
                                : 'Please enter 4 digits or click Randomize.',
                            tone: 'yellow',
                          });
                          return;
                        }
                        const conflict = findPinConflict(
                          cleanCode,
                          state.members,
                          state.settings.creatorPins
                        );
                        if (conflict.conflict) {
                          onShowAlert({
                            icon: '⚠️',
                            title: lang === 'th' ? 'เลขนี้ชนกับ PIN สมาชิก!' : 'Code Conflicts with Existing PIN!',
                            message:
                              lang === 'th'
                                ? `เลข "${cleanCode}" ซ้ำกับ ${conflict.conflictOwnerLabel} กรุณาเปลี่ยนเลขอื่นหรือกดสุ่มใหม่ค่ะ`
                                : `Code "${cleanCode}" conflicts with ${conflict.conflictOwnerLabel}.`,
                            tone: 'pink',
                          });
                          return;
                        }
                        onUpdateSettings({
                          kidAwaySecretCode: cleanCode,
                          kidAwaySecretDateKey: targetDate,
                        });
                        onShowAlert({
                          icon: '🔑✨',
                          title:
                            lang === 'th'
                              ? `ตั้งรหัสลับวันที่ ${targetDate} แล้ว!`
                              : `Secret Code Set for ${targetDate}!`,
                          message:
                            lang === 'th'
                              ? `รหัสลับวันนี้คือ "${cleanCode}" — เด็กๆ สามารถใช้กรอกเข้าเช็คชื่อในวันที่พี่เลี้ยงไม่อยู่ได้ทันทีค่ะ`
                              : `Kids can now use "${cleanCode}" on ${targetDate} when staff are away.`,
                          tone: 'mint',
                        });
                      }}
                      className="min-h-[40px] rounded-xl bg-[#3E2B63] hover:bg-[#2F1F4E] text-white px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer"
                    >
                      💾 {lang === 'th' ? 'บันทึกรหัสวันนี้' : 'Save Daily Code'}
                    </button>

                    {(activeTodayAwayCode || isScheduledOtherDay) && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const codeToCopy = activeTodayAwayCode ?? savedCode;
                            const dateToCopy = activeTodayAwayCode ? todayKey : savedDate;
                            const msg = `🔑 รหัสลับเข้าเช็คชื่อวันที่พี่เลี้ยงไม่อยู่ (${dateToCopy}): ${codeToCopy}`;
                            await copyTextToClipboard(msg);
                            onShowAlert({
                              icon: '📋',
                              title: lang === 'th' ? 'คัดลอกข้อความแจ้งเด็กแล้ว!' : 'Copied for Kids!',
                              message: msg,
                              tone: 'mint',
                            });
                          }}
                          className="min-h-[40px] rounded-xl border border-[#A7D3EC] bg-[#EEF7FC] hover:bg-[#DCEEF8] px-3 py-2 text-xs font-bold text-[#1E445C] cursor-pointer"
                        >
                          📋 {lang === 'th' ? 'คัดลอกแจ้งเด็ก' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAwaySecretDraftCode('');
                            onUpdateSettings({
                              kidAwaySecretCode: '',
                              kidAwaySecretDateKey: null,
                            });
                            onShowAlert({
                              icon: '🔒',
                              title: lang === 'th' ? 'ปิดใช้งานรหัสลับแล้ว' : 'Daily Secret Code Cleared',
                              message:
                                lang === 'th'
                                  ? 'ยกเลิกรหัสลับสำหรับเด็กเรียบร้อย ระบบกลับไปใช้ PIN พี่เลี้ยงตามปกติค่ะ'
                                  : 'Cleared secret code; normal staff PIN verification resumed.',
                              tone: 'blue',
                            });
                          }}
                          className="min-h-[40px] rounded-xl border border-[#F3B7C0] bg-[#FFF0F3] hover:bg-[#FADADD] px-3 py-2 text-xs font-bold text-[#8B1D36] cursor-pointer"
                        >
                          🗑️ {lang === 'th' ? 'ปิดใช้งาน' : 'Disable'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* 1A. MOVED TO TOP: Piggy Bank & Star Economy Rates */}
      <section className="no-print rounded-[28px] border-2 border-[#F4DB73] bg-[#FFFBEB] p-5 pastel-shadow space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#5A4208]">
              🪙🐷 {lang === 'th' ? 'ตั้งค่ากระปุกหมู อัตราแลกดาวเป็นเหรียญ & เบี้ยขยัน' : 'Piggy Bank & Star Economy Settings'}
            </h3>
            <p className="text-xs text-[#7A5B14]">
              {lang === 'th'
                ? `ปรับแก้จำนวนดาวแลกเหรียญ ค่าไปโรงเรียนรายวัน (${globalDaily} ฿) และโบนัสมาก่อน 15 นาที (ค่าเริ่มต้น: 30 ⭐ = 5 ฿)`
                : `Customize Star-to-Coin exchange ratio, daily allowance (${globalDaily} THB), and 15-min early bonus.`}
            </p>
          </div>
          {renderSectionToggleButton('piggyRates', 'bg-[#FFF3B0] hover:bg-[#FDE68A] border-[#E8C84A] text-[#5A4208]')}
        </div>

        {/* Kid-facing Coins & Piggy Bank Master Switch (preserves all settings & balances) */}
        <div
          className={`rounded-2xl border-2 px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            state.settings.enableCoinsAndPiggyBank
              ? 'border-[#8AD1BA] bg-[#E8FAF3]'
              : 'border-[#F4C46A] bg-[#FFF5D6]'
          }`}
        >
          <div className="space-y-0.5 text-xs">
            <div className="font-extrabold text-[#3D322C] flex flex-wrap items-center gap-2">
              <span>
                {state.settings.enableCoinsAndPiggyBank
                  ? lang === 'th'
                    ? '🟢 สถานะฝั่งน้อง: เปิดใช้ระบบเหรียญ & กระปุกหมูอยู่'
                    : '🟢 Kid Screen Status: Coins & Piggy Bank ON'
                  : lang === 'th'
                  ? '⏸️ สถานะฝั่งน้อง: ปิดเรื่องเหรียญชั่วคราว (เปิดใช้เฉพาะ ⭐ ดาว)'
                  : '⏸️ Kid Screen Status: Coins & Piggy Bank OFF (Stars ⭐ Only)'}
              </span>
            </div>
            <p className="text-[11px] text-[#6B5749]">
              {lang === 'th'
                ? state.settings.enableCoinsAndPiggyBank
                  ? 'น้องๆ จะเห็นกระปุกหมูสีชมพู/สีทอง และปุ่มแลกดาวเป็นเหรียญในหน้าร้านค้าตามปกติ'
                  : 'ซ่อนกระปุกหมูและการแลก/หักเหรียญฝั่งน้องชั่วคราว โดยยังเก็บยอดเงิน อัตราแลกดาว และประวัติทั้งหมดไว้ในหน้าผู้สร้างสูงสุดครบถ้วน พร้อมเปิดใช้เมื่อต้องการค่ะ'
                : state.settings.enableCoinsAndPiggyBank
                ? 'Kids can see Pink/Golden Piggy Banks and Star-to-Coin conversion.'
                : 'Piggy banks and coin exchanges are hidden on kid screens while all rates and balances stay safely preserved here until you turn them ON.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                enableCoinsAndPiggyBank: !Boolean(state.settings.enableCoinsAndPiggyBank),
              })
            }
            className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors cursor-pointer shrink-0 ${
              state.settings.enableCoinsAndPiggyBank
                ? 'bg-[#3D322C] hover:bg-[#2A221D] text-white'
                : 'bg-[#1F6F58] hover:bg-[#175745] text-white'
            }`}
          >
            {state.settings.enableCoinsAndPiggyBank
              ? lang === 'th'
                ? '⏸️ ปิดระบบเหรียญฝั่งน้องชั่วคราว'
                : '⏸️ Turn OFF Coins for Kids'
              : lang === 'th'
              ? '🟢 เปิดระบบเหรียญให้น้องใช้งาน'
              : '🟢 Turn ON Coins for Kids'}
          </button>
        </div>

        {!hiddenSections.piggyRates && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs pt-1">
            <label className="rounded-xl border border-[#F0D568] bg-white p-2.5 space-y-1">
              <span className="font-bold text-[#3D322C] block">
                ⭐ {lang === 'th' ? 'จำนวนดาวที่ใช้แลกเหรียญ' : 'Stars per Trade'}
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={state.settings.starToCoinStars ?? 30}
                  onChange={(e) =>
                    onUpdateSettings({
                      starToCoinStars: Math.max(1, Math.min(500, parseInt(e.target.value, 10) || 30)),
                    })
                  }
                  className="w-full rounded-lg border border-[#EBD8C3] px-2 py-1 font-extrabold tabular-nums text-center"
                />
                <span>⭐</span>
              </div>
            </label>

            <label className="rounded-xl border border-[#F0D568] bg-white p-2.5 space-y-1">
              <span className="font-bold text-[#3D322C] block">
                🪙 {lang === 'th' ? 'เหรียญที่ได้รับต่อครั้ง' : 'Coins Received (THB)'}
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={state.settings.starToCoinThb ?? 5}
                  onChange={(e) =>
                    onUpdateSettings({
                      starToCoinThb: Math.max(1, Math.min(200, parseInt(e.target.value, 10) || 5)),
                    })
                  }
                  className="w-full rounded-lg border border-[#EBD8C3] px-2 py-1 font-extrabold tabular-nums text-center"
                />
                <span>฿</span>
              </div>
            </label>

            <label className="rounded-xl border border-[#F3B7C0] bg-white p-2.5 space-y-1">
              <span className="font-bold text-[#3D322C] block">
                🚌 {lang === 'th' ? 'ค่าไปโรงเรียนต่อวัน' : 'Daily Allowance'}
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={state.settings.dailyAllowanceThb ?? 70}
                  onChange={(e) =>
                    onUpdateSettings({
                      dailyAllowanceThb: Math.max(10, Math.min(500, parseInt(e.target.value, 10) || 70)),
                    })
                  }
                  className="w-full rounded-lg border border-[#EBD8C3] px-2 py-1 font-extrabold tabular-nums text-center"
                />
                <span>฿/วัน</span>
              </div>
            </label>

            <label className="rounded-xl border border-[#F3B7C0] bg-white p-2.5 space-y-1">
              <span className="font-bold text-[#3D322C] block">
                📅 {lang === 'th' ? 'จำนวนวันเรียน/สัปดาห์' : 'School Days / Week'}
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={state.settings.schoolDaysPerWeek ?? 5}
                  onChange={(e) =>
                    onUpdateSettings({
                      schoolDaysPerWeek: Math.max(1, Math.min(7, parseInt(e.target.value, 10) || 5)),
                    })
                  }
                  className="w-full rounded-lg border border-[#EBD8C3] px-2 py-1 font-extrabold tabular-nums text-center"
                />
                <span>
                  ={' '}
                  {((state.settings.dailyAllowanceThb ?? 70) * (state.settings.schoolDaysPerWeek ?? 5)).toLocaleString()}{' '}
                  ฿
                </span>
              </div>
            </label>

            <label className="rounded-xl border border-[#8DD6C7] bg-white p-2.5 space-y-1">
              <span className="font-bold text-[#3D322C] block">
                ⏰ {lang === 'th' ? 'เบี้ยขยันมาก่อน 15 นาที' : '15-Min Early Bonus'}
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={state.settings.early15MinBonusStars ?? 1}
                  onChange={(e) =>
                    onUpdateSettings({
                      early15MinBonusStars: Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0)),
                    })
                  }
                  className="w-full rounded-lg border border-[#EBD8C3] px-2 py-1 font-extrabold tabular-nums text-center"
                />
                <span>⭐</span>
              </div>
            </label>
          </div>
        )}
      </section>

      {/* 1B. MOVED TO TOP: Per-Kid Piggy Bank Balance & Custom Daily School Allowance Editor */}
      <section className="no-print rounded-[28px] border-2 border-[#F3B7C0] bg-[#FFF6F8] p-5 pastel-shadow space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#6E2638]">
              🐷 {lang === 'th' ? `แก้ไขยอดเงินในออมสิน & ค่าไปโรงเรียนรายคน (${allKids.length} คน)` : `Edit Individual Piggy Balance & Daily Allowance (${allKids.length})`}
            </h3>
            <p className="text-xs text-[#7D4B58]">
              {lang === 'th'
                ? `ปรับยอดเหรียญในกระปุกหมูสีชมพูของน้องแต่ละคน หรือกำหนดค่าไปโรงเรียนรายวันเฉพาะคนได้ (ค่ากลางตอนนี้ ${globalDaily} ฿/วัน)`
                : `Adjust each kid's pink piggy bank balance or set custom daily school allowance (global default: ${globalDaily} THB/day).`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!hiddenSections.piggyKids && (
              <>
                <input
                  type="text"
                  value={piggyKidSearch}
                  onChange={(e) => setPiggyKidSearch(e.target.value)}
                  placeholder={lang === 'th' ? '🔍 ค้นหาน้อง...' : '🔍 Search kid...'}
                  className="rounded-xl border border-[#F3B7C0] bg-white px-2.5 py-1 text-xs w-36"
                />
                {[
                  { g: 0 as const, label: lang === 'th' ? 'ทั้งหมด' : 'All' },
                  { g: 1 as const, label: 'ก.1' },
                  { g: 2 as const, label: 'ก.2' },
                  { g: 3 as const, label: 'ก.3' },
                ].map((tab) => (
                  <button
                    key={tab.g}
                    type="button"
                    onClick={() => setPiggyGroupFilter(tab.g)}
                    className={`rounded-xl px-2.5 py-1 text-xs font-bold cursor-pointer ${
                      piggyGroupFilter === tab.g
                        ? 'bg-[#FADADD] border border-[#E6889F] text-[#5B1D2C]'
                        : 'bg-white border border-[#F0D5DC] text-[#6E5C52]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </>
            )}
            {renderSectionToggleButton('piggyKids', 'bg-[#FADADD] hover:bg-[#F5C2C8] border-[#E6889F] text-[#6E2638]')}
          </div>
        </div>

        {!hiddenSections.piggyKids && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1 pt-1">
            {filteredPiggyKids.map((kid) => {
              const { allowance } = ensureCurrentWeekAllowance(kid, now, state.settings);
              const kidEco = getKidEconomyConfig(kid, state.settings);
              const hasCustomDaily = typeof kid.allowance?.customDailyAllowanceThb === 'number';
              const coinDraft = piggyCoinsDrafts[kid.id] ?? String(allowance.coins);
              const dailyDraft =
                piggyDailyDrafts[kid.id] ??
                (hasCustomDaily ? String(kid.allowance?.customDailyAllowanceThb) : String(kidEco.dailyAllowanceThb));

              return (
                <div
                  key={kid.id}
                  className="rounded-2xl border border-[#F0D5DC] bg-white p-3 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-extrabold text-[#3D322C] truncate">
                      {kid.emoji} {kid.nickname} ({kid.id}) · ก.{kid.group}
                    </div>
                    <span className="text-[11px] font-bold text-[#7A3548] tabular-nums shrink-0">
                      {lang === 'th'
                        ? `ออมสิน ${allowance.coins.toLocaleString()} ฿ · ${kidEco.dailyAllowanceThb} ฿/วัน`
                        : `${allowance.coins} THB · ${kidEco.dailyAllowanceThb}/day`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {/* Edit Current Piggy Balance */}
                    <div className="rounded-xl border border-[#F5E1E6] bg-[#FFF9FA] p-2 space-y-1">
                      <span className="text-[11px] font-bold text-[#6E2638] block">
                        🪙 {lang === 'th' ? 'ยอดในออมสินตอนนี้ (฿)' : 'Current Piggy (THB)'}
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={-5000}
                          max={100000}
                          value={coinDraft}
                          onChange={(e) =>
                            setPiggyCoinsDrafts((prev) => ({ ...prev, [kid.id]: e.target.value }))
                          }
                          className="w-full rounded-lg border border-[#EBD8C3] bg-white px-2 py-1 font-extrabold tabular-nums text-center"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const parsed = Math.round(Number(coinDraft));
                            if (!Number.isFinite(parsed)) return;
                            const clamped = Math.max(-5000, Math.min(100000, parsed));
                            onUpdateKid(
                              kid.id,
                              (prev) => {
                                const { allowance: cur } = ensureCurrentWeekAllowance(
                                  prev,
                                  now,
                                  state.settings
                                );
                                const diff = clamped - cur.coins;
                                return {
                                  ...prev,
                                  allowance: {
                                    ...cur,
                                    coins: clamped,
                                    coinHistory: [
                                      {
                                        id: `coin_adj_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                                        timestamp: now.toISOString(),
                                        reason: `👑 ผู้สร้างปรับยอดออมสิน (${cur.coins} → ${clamped} ฿)`,
                                        amount: diff,
                                        kind: 'admin_adjust' as const,
                                      },
                                      ...cur.coinHistory,
                                    ].slice(0, 40),
                                  },
                                };
                              },
                              `Creator Adjust Piggy (${kid.nickname} -> ${clamped})`
                            );
                            setPiggyCoinsDrafts((prev) => {
                              const next = { ...prev };
                              delete next[kid.id];
                              return next;
                            });
                            onShowAlert({
                              icon: '🐷✅',
                              title: lang === 'th' ? 'อัปเดตยอดเงินออมสินแล้ว' : 'Piggy Balance Updated',
                              message:
                                lang === 'th'
                                  ? `ตั้งค่ายอดเงินในออมสินของน้อง${kid.nickname} เป็น ${clamped.toLocaleString()} ฿ เรียบร้อยค่ะ`
                                  : `${kid.nickname}'s piggy balance set to ${clamped.toLocaleString()} THB.`,
                              tone: 'mint',
                            });
                          }}
                          className="rounded-lg bg-[#3D322C] hover:bg-[#2B221D] text-white px-2.5 py-1 font-bold cursor-pointer whitespace-nowrap"
                        >
                          {lang === 'th' ? 'บันทึก' : 'Save'}
                        </button>
                      </div>
                    </div>

                    {/* Edit Per-Kid Daily School Allowance */}
                    <div className="rounded-xl border border-[#E8DFF6] bg-[#FAF8FF] p-2 space-y-1">
                      <span className="text-[11px] font-bold text-[#452F73] block">
                        🚌 {lang === 'th' ? 'ค่าไปโรงเรียน/วัน (฿)' : 'Daily School Rate (THB)'}
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={10}
                          max={500}
                          value={dailyDraft}
                          onChange={(e) =>
                            setPiggyDailyDrafts((prev) => ({ ...prev, [kid.id]: e.target.value }))
                          }
                          className="w-full rounded-lg border border-[#D8CDF2] bg-white px-2 py-1 font-extrabold tabular-nums text-center"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const parsed = Math.round(Number(dailyDraft));
                            if (!Number.isFinite(parsed)) return;
                            const clamped = Math.max(10, Math.min(500, parsed));
                            onUpdateKid(
                              kid.id,
                              (prev) => {
                                const { allowance: cur } = ensureCurrentWeekAllowance(
                                  prev,
                                  now,
                                  state.settings
                                );
                                return {
                                  ...prev,
                                  allowance: {
                                    ...cur,
                                    customDailyAllowanceThb: clamped,
                                  },
                                };
                              },
                              `Set Custom Daily Allowance (${kid.nickname} = ${clamped})`
                            );
                            setPiggyDailyDrafts((prev) => {
                              const next = { ...prev };
                              delete next[kid.id];
                              return next;
                            });
                            onShowAlert({
                              icon: '🚌✅',
                              title: lang === 'th' ? 'บันทึกค่าไปโรงเรียนรายคนแล้ว' : 'Custom Daily Rate Saved',
                              message:
                                lang === 'th'
                                  ? `ตั้งค่าไปโรงเรียนของน้อง${kid.nickname} เป็นวันละ ${clamped} ฿ เรียบร้อยค่ะ`
                                  : `${kid.nickname}'s daily school rate set to ${clamped} THB/day.`,
                              tone: 'mint',
                            });
                          }}
                          className="rounded-lg bg-[#5A3E8C] hover:bg-[#472F72] text-white px-2 py-1 font-bold cursor-pointer whitespace-nowrap"
                        >
                          {lang === 'th' ? 'ตั้งค่า' : 'Set'}
                        </button>
                        {hasCustomDaily && (
                          <button
                            type="button"
                            title={lang === 'th' ? 'กลับไปใช้ค่ามาตรฐานกลาง' : 'Reset to global default'}
                            onClick={() => {
                              onUpdateKid(
                                kid.id,
                                (prev) => {
                                  const { allowance: cur } = ensureCurrentWeekAllowance(
                                    prev,
                                    now,
                                    state.settings
                                  );
                                  const nextAllowance = { ...cur };
                                  delete nextAllowance.customDailyAllowanceThb;
                                  return {
                                    ...prev,
                                    allowance: nextAllowance,
                                  };
                                },
                                `Reset Daily Allowance (${kid.nickname})`
                              );
                              setPiggyDailyDrafts((prev) => {
                                const next = { ...prev };
                                delete next[kid.id];
                                return next;
                              });
                            }}
                            className="rounded-lg bg-[#EEE7FA] hover:bg-[#E1D4F5] text-[#452F73] px-1.5 py-1 font-bold cursor-pointer"
                          >
                            ↺
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 1C. Kid Offense, Penalty & Fine Reset Center (Creator Mode) */}
      {(() => {
        const hasAnyPenalty = (kid: Member) =>
          kid.penalty.lateFineThb > 0 ||
          Boolean(kid.penalty.phoneConfiscatedUntil1830Date) ||
          Boolean(kid.penalty.noEveningPhoneTomorrowDate) ||
          Boolean(kid.penalty.noEveningPhone1830To2245Date) ||
          Boolean(kid.penalty.noSevenElevenDate) ||
          kid.penalty.fridayFreeDayDeductedCount > 0 ||
          !kid.penalty.cartoonPrivilegeActive ||
          !kid.penalty.phonePrivilegeActive;

        const kidsWithPenalty = allKids.filter(hasAnyPenalty);
        const totalLateFinesThb = allKids.reduce((sum, k) => sum + k.penalty.lateFineThb, 0);
        const qPenalty = penaltySearch.trim().toLowerCase();
        const filteredPenaltyKids = allKids.filter((k) => {
          if (penaltyFilter === 'with_penalty' && !hasAnyPenalty(k)) return false;
          if (!qPenalty) return true;
          return (
            k.nickname.toLowerCase().includes(qPenalty) ||
            k.fullName.toLowerCase().includes(qPenalty) ||
            k.id.toLowerCase().includes(qPenalty)
          );
        });

        const describePenalties = (kid: Member): string[] => {
          const items: string[] = [];
          if (kid.penalty.phoneConfiscatedUntil1830Date) {
            items.push(
              kid.penalty.phoneConfiscatedUntil1830Date === todayKey
                ? lang === 'th'
                  ? 'ยึดมือถือถึง 18:30 น. วันนี้'
                  : 'Phone held until 18:30 today'
                : lang === 'th'
                ? `ยึดมือถือ (${kid.penalty.phoneConfiscatedUntil1830Date})`
                : `Phone held (${kid.penalty.phoneConfiscatedUntil1830Date})`
            );
          }
          if (kid.penalty.noEveningPhone1830To2245Date) {
            items.push(
              lang === 'th'
                ? `งดมือถือ 18:30–22:45 (${kid.penalty.noEveningPhone1830To2245Date})`
                : `No phone 18:30–22:45 (${kid.penalty.noEveningPhone1830To2245Date})`
            );
          }
          if (kid.penalty.noSevenElevenDate) {
            items.push(
              lang === 'th'
                ? `งดสั่งเซเว่น (${kid.penalty.noSevenElevenDate})`
                : `No 7-Eleven (${kid.penalty.noSevenElevenDate})`
            );
          }
          if (kid.penalty.noEveningPhoneTomorrowDate) {
            items.push(
              lang === 'th'
                ? `งดมือถือรอบเย็น (${kid.penalty.noEveningPhoneTomorrowDate})`
                : `No evening phone (${kid.penalty.noEveningPhoneTomorrowDate})`
            );
          }
          if (kid.penalty.fridayFreeDayDeductedCount > 0) {
            items.push(
              lang === 'th'
                ? `หักสิทธิ์ Free Day ${kid.penalty.fridayFreeDayDeductedCount} วัน`
                : `Free Day -${kid.penalty.fridayFreeDayDeductedCount}`
            );
          }
          if (!kid.penalty.cartoonPrivilegeActive) {
            items.push(lang === 'th' ? 'งดสิทธิ์การ์ตูน' : 'Cartoon paused');
          }
          if (!kid.penalty.phonePrivilegeActive) {
            items.push(lang === 'th' ? 'งดสิทธิ์มือถือ' : 'Phone paused');
          }
          return items;
        };

        const handleClearSingleKidPenalty = (kid: Member) => {
          onUpdateKid(
            kid.id,
            (prev) => ({
              ...prev,
              penalty: {
                lateFineThb: 0,
                phoneConfiscatedUntil1830Date: null,
                fridayFreeDayDeductedCount: 0,
                noEveningPhoneTomorrowDate: null,
                noEveningPhone1830To2245Date: null,
                noSevenElevenDate: null,
                cartoonPrivilegeActive: true,
                phonePrivilegeActive: true,
              },
            }),
            'Creator Reset Kid Penalties'
          );
          onShowAlert({
            icon: '🧹',
            title: lang === 'th' ? 'ล้างความผิด & เคลียร์ค่าปรับแล้ว!' : 'Kid Penalties Cleared!',
            message:
              lang === 'th'
                ? `น้อง${kid.nickname}: รีเซตค่าปรับเป็น 0 บาท และคืนสิทธิ์การ์ตูน/มือถือเป็นปกติเรียบร้อยค่ะ`
                : `${kid.nickname}: Fine reset to 0 THB and all privileges restored.`,
            tone: 'mint',
          });
        };

        const handleConfirmResetAllPenalties = () => {
          onShowAlert({
            icon: '🧹',
            title:
              lang === 'th'
                ? `ยืนยันล้างโทษ & ค่าปรับให้น้องทุกคน (${kidsWithPenalty.length} คน)?`
                : `Clear penalties for all kids (${kidsWithPenalty.length})?`,
            message:
              lang === 'th'
                ? `ระบบจะรีเซตค่าปรับสายรวม ${totalLateFinesThb.toLocaleString()} บาท เป็น 0 บาท และคืนสิทธิ์การ์ตูน/มือถือให้น้องทุกคนเป็นปกติทันทีค่ะ`
                : `This will reset ${totalLateFinesThb.toLocaleString()} THB in fines to 0 and restore all device/cartoon privileges.`,
            tone: 'yellow',
            confirmLabel: lang === 'th' ? 'ยืนยันเคลียร์โทษทุกคน' : 'Confirm Clear All',
            onConfirm: () => {
              if (onResetAllKidsPenalties) {
                onResetAllKidsPenalties();
              } else {
                kidsWithPenalty.forEach((k) => {
                  onUpdateKid(
                    k.id,
                    (prev) => ({
                      ...prev,
                      penalty: {
                        lateFineThb: 0,
                        phoneConfiscatedUntil1830Date: null,
                        fridayFreeDayDeductedCount: 0,
                        noEveningPhoneTomorrowDate: null,
                        noEveningPhone1830To2245Date: null,
                        noSevenElevenDate: null,
                        cartoonPrivilegeActive: true,
                        phonePrivilegeActive: true,
                      },
                    }),
                    'Creator Reset Kid Penalties'
                  );
                });
              }
            },
          });
        };

        const handleJumpToDeeds = () => {
          if (hiddenSections.community) {
            setHiddenSections((prev) => {
              const next = { ...prev, community: false };
              persistHiddenSections(next);
              return next;
            });
          }
          setCommunityTabRequest({ tab: 'deeds', seq: Date.now() });
          window.setTimeout(() => {
            document
              .getElementById('creator-care-community')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 50);
        };

        const totalStarsAllKids = allKids.reduce((sum, k) => sum + (k.stars ?? 0), 0);

        const handleConfirmResetAllStars = () => {
          onShowAlert({
            icon: '⭐',
            title:
              lang === 'th'
                ? 'ยืนยันเคลียร์ดาวน้องทุกคนเป็น 0 ⭐?'
                : 'Clear All Kids Stars to 0 ⭐?',
            message:
              lang === 'th'
                ? `ระบบจะรีเซ็ตดาวสะสมรวม ${totalStarsAllKids.toLocaleString()} ⭐ ของน้องทั้ง ${allKids.length} คน ให้เป็น 0 ⭐ ทันทีค่ะ`
                : `This will reset ${totalStarsAllKids.toLocaleString()} total ⭐ across ${allKids.length} kids to 0 ⭐.`,
            tone: 'yellow',
            confirmLabel: lang === 'th' ? 'ยืนยันเคลียร์ดาวเป็น 0' : 'Confirm Clear Stars',
            onConfirm: () => {
              if (onResetAllKidsStarsToZero) {
                onResetAllKidsStarsToZero();
              } else {
                allKids.forEach((k) => {
                  onUpdateKid(
                    k.id,
                    (prev) => ({
                      ...prev,
                      stars: 0,
                      starHistory: [],
                    }),
                    'Creator Clear All Kids Stars to 0'
                  );
                });
              }
            },
          });
        };

        return (
          <section className="no-print rounded-[28px] border-2 border-[#BCE5DC] bg-[#FFFDF9] p-5 pastel-shadow space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#114A42]">
                  🧹 {lang === 'th' ? 'จัดการความผิด · เคลียร์โทษ & ค่าปรับน้องรายคน' : 'Kid Offense & Penalty Reset Center'}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E5C52] mt-0.5 tabular-nums">
                  <span>
                    {lang === 'th'
                      ? `มีโทษ/ค่าปรับค้าง ${kidsWithPenalty.length} จาก ${allKids.length} คน`
                      : `${kidsWithPenalty.length} of ${allKids.length} kids have active penalties`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={totalLateFinesThb > 0 ? 'font-bold text-[#B84A39]' : 'font-semibold text-[#114A42]'}>
                    {lang === 'th'
                      ? `ค่าปรับสายรวม ฿${totalLateFinesThb.toLocaleString()}`
                      : `Total Fines: ฿${totalLateFinesThb.toLocaleString()}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#6B4800]">
                    {lang === 'th'
                      ? `ดาวสะสมรวม ${totalStarsAllKids.toLocaleString()} ⭐`
                      : `Total Stars: ${totalStarsAllKids.toLocaleString()} ⭐`}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!hiddenSections.kidPenalties && (
                  <>
                    <button
                      type="button"
                      onClick={handleJumpToDeeds}
                      className="min-h-[38px] rounded-xl border border-[#DFD2C3] bg-[#FAF6F0] hover:bg-[#F0E6DA] px-3 py-1.5 text-xs font-bold text-[#3D322C] cursor-pointer whitespace-nowrap"
                    >
                      ⚖️ {lang === 'th' ? 'ไถ่ค่าปรับด้วยความดี ↓' : 'Good-Deed Redemption ↓'}
                    </button>
                    <button
                      type="button"
                      disabled={totalStarsAllKids === 0}
                      onClick={handleConfirmResetAllStars}
                      className="min-h-[38px] rounded-xl border border-[#F2DA84] bg-[#FFF7D6] hover:bg-[#FCEFA8] disabled:opacity-45 disabled:cursor-not-allowed px-3.5 py-1.5 text-xs font-extrabold text-[#6B4800] cursor-pointer whitespace-nowrap"
                    >
                      ⭐ {lang === 'th' ? 'เคลียร์ดาวเป็น 0' : 'Clear Stars to 0'}
                    </button>
                    <button
                      type="button"
                      disabled={kidsWithPenalty.length === 0}
                      onClick={handleConfirmResetAllPenalties}
                      className="min-h-[38px] rounded-xl border border-[#F3B7C0] bg-[#FFE8ED] hover:bg-[#FADADD] disabled:opacity-45 disabled:cursor-not-allowed px-3.5 py-1.5 text-xs font-extrabold text-[#8B1D36] cursor-pointer whitespace-nowrap"
                    >
                      🧹 {lang === 'th' ? `เคลียร์โทษทุกคน (${kidsWithPenalty.length})` : `Clear All (${kidsWithPenalty.length})`}
                    </button>
                  </>
                )}
                {renderSectionToggleButton('kidPenalties', 'bg-[#E8FAF6] hover:bg-[#D5F4EE] border-[#8FD4C6] text-[#114A42]')}
              </div>
            </div>

            {!hiddenSections.kidPenalties && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1 rounded-xl bg-[#F4ECE4] p-1">
                    <button
                      type="button"
                      onClick={() => setPenaltyFilter('all')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                        penaltyFilter === 'all'
                          ? 'bg-white text-[#3D322C] shadow-2xs'
                          : 'text-[#6E5C52] hover:text-[#3D322C]'
                      }`}
                    >
                      {lang === 'th' ? `ทั้งหมด (${allKids.length})` : `All (${allKids.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPenaltyFilter('with_penalty')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                        penaltyFilter === 'with_penalty'
                          ? 'bg-white text-[#8B1D36] shadow-2xs'
                          : 'text-[#6E5C52] hover:text-[#3D322C]'
                      }`}
                    >
                      {lang === 'th' ? `เฉพาะที่มีโทษ (${kidsWithPenalty.length})` : `With Penalty (${kidsWithPenalty.length})`}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={penaltySearch}
                    onChange={(e) => setPenaltySearch(e.target.value)}
                    placeholder={lang === 'th' ? '🔍 ค้นหาชื่อเล่น / รหัสน้อง...' : '🔍 Search kid...'}
                    className="rounded-xl border border-[#DFD2C3] bg-white px-3 py-1.5 text-xs text-[#3D322C] w-full sm:w-56"
                  />
                </div>

                {filteredPenaltyKids.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#DFD2C3] bg-white p-6 text-center text-xs text-[#7B695F]">
                    {penaltyFilter === 'with_penalty'
                      ? lang === 'th'
                        ? '🎉 ตอนนี้น้องๆ ทุกคนไม่มีโทษหรือค่าปรับค้างอยู่ค่ะ'
                        : '🎉 No kids currently have active penalties or fines.'
                      : lang === 'th'
                      ? 'ไม่พบรายชื่อน้องที่ค้นหาค่ะ'
                      : 'No matching kids found.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-96 overflow-y-auto border border-[#EAE0D5] rounded-2xl bg-white">
                    <table className="w-full text-sm text-left border-collapse">
                      <thead className="sticky top-0 bg-[#FAF6F0] z-10">
                        <tr className="border-b border-[#EBD8C3] text-xs text-[#6E5C52]">
                          <th className="py-2.5 px-3">{lang === 'th' ? 'น้อง / กลุ่ม' : 'Kid / Group'}</th>
                          <th className="py-2.5 px-3 text-right">{lang === 'th' ? 'ค่าปรับ (฿)' : 'Fine (THB)'}</th>
                          <th className="py-2.5 px-3">{lang === 'th' ? 'สถานะโทษ & สิทธิ์' : 'Status & Privileges'}</th>
                          <th className="py-2.5 px-3 text-right">{lang === 'th' ? 'จัดการ' : 'Action'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPenaltyKids.map((kid) => {
                          const active = hasAnyPenalty(kid);
                          const details = describePenalties(kid);
                          return (
                            <tr
                              key={kid.id}
                              className="border-b last:border-b-0 border-[#F5ECE2] hover:bg-[#FAF6F0]/70"
                            >
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div className="font-bold text-[#3D322C]">
                                  {kid.emoji} {kid.nickname}
                                </div>
                                <div className="text-[11px] text-[#7B695F]">
                                  กลุ่ม {kid.group} · {kid.fullName}
                                </div>
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-extrabold tabular-nums whitespace-nowrap ${
                                  kid.penalty.lateFineThb > 0 ? 'text-[#B84A39]' : 'text-[#7B695F]'
                                }`}
                              >
                                ฿{kid.penalty.lateFineThb.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3 text-xs">
                                {details.length === 0 && kid.penalty.lateFineThb === 0 ? (
                                  <span className="font-semibold text-[#1E6B5C]">
                                    ✓ {lang === 'th' ? 'ปกติ ไม่มีประวัติโทษ' : 'Clean'}
                                  </span>
                                ) : details.length === 0 ? (
                                  <span className="font-semibold text-[#9A4B00]">
                                    {lang === 'th' ? 'มีค่าปรับสายค้างชำระ' : 'Outstanding late fine'}
                                  </span>
                                ) : (
                                  <span className="font-semibold text-[#8B1D36]">
                                    {details.join(' · ')}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={!active}
                                  onClick={() => handleClearSingleKidPenalty(kid)}
                                  className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                                    active
                                      ? 'bg-[#D4F0F0] hover:bg-[#B8E5E1] text-[#114A42] cursor-pointer'
                                      : 'bg-[#F5F1EB] text-[#9B8D84] cursor-default'
                                  }`}
                                >
                                  {active
                                    ? lang === 'th'
                                      ? '🧹 เคลียร์โทษ'
                                      : '🧹 Clear'
                                    : lang === 'th'
                                    ? '✓ ปกติ'
                                    : '✓ Clean'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>
        );
      })()}

      {/* 1C. Home Announcement Box Control (Creator Allow Show / Stop Showing + Photo & Text Editor) */}
      <div className="no-print">
        <HomeAnnouncementBox
          announcements={state.announcements}
          showOnHome={state.settings.showHomeAnnouncementBox !== false}
          lang={lang}
          now={now}
          variant="creator"
          defaultAuthorName="พี่กิ๊ก (Creator)"
          defaultAuthorRole="Creator"
          onAddAnnouncement={onAddAnnouncement}
          onUpdateAnnouncement={onUpdateAnnouncement}
          onTogglePinAnnouncement={onTogglePinAnnouncement}
          onDeleteAnnouncement={onDeleteAnnouncement}
          onToggleShowOnHome={(nextShow) =>
            onUpdateSettings({ showHomeAnnouncementBox: nextShow })
          }
          onShowAlert={onShowAlert}
        />
      </div>

      {/* 1D. Selfie Check-In (PIN 0008) Creator Master Switch & Phone-Owning Kids Roster */}
      {(() => {
        const selfieEnabled = Boolean(state.settings.enableSelfieCheckIn0008);
        const withoutPhoneSet = new Set(state.settings.kidsWithoutPhoneIds ?? []);
        const phoneKidsCount = allKids.filter((k) => !withoutPhoneSet.has(k.id)).length;
        const noPhoneKidsCount = allKids.length - phoneKidsCount;

        const toggleKidPhoneOwnership = (kidId: string) => {
          const current = state.settings.kidsWithoutPhoneIds ?? [];
          const next = current.includes(kidId)
            ? current.filter((id) => id !== kidId)
            : [...current, kidId];
          onUpdateSettings({ kidsWithoutPhoneIds: next.slice(0, 100) });
        };

        return (
          <section
            className={`no-print rounded-[28px] border-2 p-4 sm:p-5 pastel-shadow space-y-3 ${
              selfieEnabled
                ? 'border-[#8AD9CA] bg-gradient-to-r from-[#ECFDF8] to-[#F7FCFF]'
                : 'border-[#F3B7C0] bg-gradient-to-r from-[#FFF5F7] to-[#FFFDF9]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xl">🤳</span>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#3D322C]">
                    {lang === 'th'
                      ? 'ระบบเซลฟี่เช็คอิน (รหัส 0008)'
                      : 'Selfie Check-In System (PIN 0008)'}
                  </h3>
                  <span
                    className={`rounded-xl px-2.5 py-0.5 text-xs font-extrabold ${
                      selfieEnabled
                        ? 'bg-[#114A42] text-white'
                        : 'bg-[#8B1D36] text-white'
                    }`}
                  >
                    {selfieEnabled
                      ? lang === 'th'
                        ? '🟢 เปิดอนุญาตใช้งานอยู่'
                        : '🟢 UNLOCKED'
                      : lang === 'th'
                      ? '🔒 ปิดอยู่ (รอผู้สร้างเปิด 0008)'
                      : '🔒 LOCKED UNTIL CREATOR ENABLES'}
                  </span>
                </div>
                <p className="text-xs text-[#6E5C52]">
                  {selfieEnabled
                    ? lang === 'th'
                      ? `อนุญาตให้กรอกรหัส 0008 เปิดกล้องเซลฟี่เช็คอินได้แล้ว · จำกัดเฉพาะน้องที่มีมือถือ (${phoneKidsCount}/${allKids.length} คน) และส่งภาพไฟล์บีบอัดอัตโนมัติ`
                      : `PIN 0008 is active for phone-owning kids (${phoneKidsCount}/${allKids.length}) with automatic image compression.`
                    : lang === 'th'
                    ? `ขณะนี้ล็อกรหัส 0008 ไว้ — ไม่มีใครเปิดกล้องเซลฟี่เช็คอินได้จนกว่าผู้สร้างจะกดปุ่มเปิดอนุญาต · สงวนสิทธิ์เฉพาะคนมีมือถือ (${phoneKidsCount}/${allKids.length} คน)`
                    : `PIN 0008 is currently locked. Nobody can open Selfie Check-In until you press Allow Open.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSelfiePhoneRoster((v) => !v)}
                  className="min-h-[40px] rounded-xl border border-[#BEDBF0] bg-white hover:bg-[#EDF6FF] px-3 py-1.5 text-xs font-extrabold text-[#163B59] cursor-pointer"
                >
                  📱{' '}
                  {lang === 'th'
                    ? `รายชื่อคนมีมือถือ (${phoneKidsCount}/${allKids.length})`
                    : `Phone Owners (${phoneKidsCount}/${allKids.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setTimestampGalleryOpen(true)}
                  className="min-h-[40px] rounded-xl border border-[#8AD9CA] bg-white hover:bg-[#E8FAF6] px-3 py-1.5 text-xs font-extrabold text-[#114A42] cursor-pointer"
                >
                  🖼️ {lang === 'th' ? `คลังภาพ (${todayTimestampPhotos.length})` : `Gallery (${todayTimestampPhotos.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !selfieEnabled;
                    onUpdateSettings({ enableSelfieCheckIn0008: next });
                    onShowAlert({
                      icon: next ? '🤳🟢' : '🔒',
                      title: next
                        ? lang === 'th'
                          ? 'เปิดระบบเซลฟี่เช็คอิน (0008) แล้ว!'
                          : 'Selfie Check-In (0008) Enabled!'
                        : lang === 'th'
                        ? 'ปิดล็อกระบบเซลฟี่เช็คอิน (0008) แล้ว'
                        : 'Selfie Check-In (0008) Locked',
                      message: next
                        ? lang === 'th'
                          ? `สามารถกรอกรหัส 0008 เพื่อถ่ายเซลฟี่เช็คอินไฟล์บีบอัดได้ทันที (เฉพาะน้องที่มีมือถือ ${phoneKidsCount} คนค่ะ)`
                          : `PIN 0008 is now unlocked for ${phoneKidsCount} phone-owning members.`
                        : lang === 'th'
                        ? 'รหัส 0008 ถูกล็อกเรียบร้อยแล้ว จะไม่สามารถเปิดใช้งานได้จนกว่าคุณจะกดสั่งเปิดอีกครั้งค่ะ'
                        : 'PIN 0008 is now locked again.',
                      tone: next ? 'mint' : 'pink',
                    });
                  }}
                  className={`min-h-[42px] rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer transition-colors shadow-2xs ${
                    selfieEnabled
                      ? 'bg-[#8B1D36] hover:bg-[#6E1428] text-white'
                      : 'bg-[#114A42] hover:bg-[#0B3630] text-white'
                  }`}
                >
                  {selfieEnabled
                    ? lang === 'th'
                      ? '🔒 กดสั่งปิดระบบ 0008'
                      : '🔒 Lock PIN 0008'
                    : lang === 'th'
                    ? '🟢 กดสั่งเปิดระบบ 0008'
                    : '🟢 Allow Open PIN 0008'}
                </button>
              </div>
            </div>

            {showSelfiePhoneRoster && (
              <div className="rounded-2xl border border-[#DCE8F2] bg-white p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-[#163B59]">
                    📱 {lang === 'th' ? 'แตะชื่อน้องเพื่อกำหนดสถานะมือถือ (คนมีมือถือจะแสดงในกล้อง 0008):' : 'Tap a member to toggle mobile phone status for 0008:'}
                    <span className="ml-2 text-[#6E5C52] font-bold">
                      (📱 {phoneKidsCount} · 📵 {noPhoneKidsCount})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const group1Ids = allKids.filter((k) => k.group === 1).map((k) => k.id);
                        onUpdateSettings({ kidsWithoutPhoneIds: group1Ids });
                      }}
                      className="rounded-lg border border-[#F3D9B1] bg-[#FFF8EB] hover:bg-[#FDECC8] px-2.5 py-1 text-[11px] font-bold text-[#7C4A03] cursor-pointer"
                    >
                      📵 {lang === 'th' ? 'ตั้งน้องเล็ก (กลุ่ม 1) ไม่มีมือถือ' : 'Mark Younger Group No Phone'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ kidsWithoutPhoneIds: [] })}
                      className="rounded-lg border border-[#BCE3DA] bg-[#EDFBF7] hover:bg-[#D5F4EC] px-2.5 py-1 text-[11px] font-bold text-[#114A42] cursor-pointer"
                    >
                      📱 {lang === 'th' ? 'ตั้งทุกคนมีมือถือ' : 'Mark All Have Phone'}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {allKids.map((kid) => {
                    const hasPhone = !withoutPhoneSet.has(kid.id);
                    return (
                      <button
                        key={kid.id}
                        type="button"
                        onClick={() => toggleKidPhoneOwnership(kid.id)}
                        className={`min-h-[34px] rounded-xl border px-3 py-1 text-xs font-bold cursor-pointer transition-colors ${
                          hasPhone
                            ? 'border-[#8AD9CA] bg-[#E8FAF6] text-[#114A42]'
                            : 'border-[#E5DAD0] bg-[#F7F3EE] text-[#8A796E] line-through'
                        }`}
                      >
                        {hasPhone ? '📱' : '📵'} {kid.emoji} {kid.nickname}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* 1E. Multi-Mode Mystery Board Creator Visibility Switch */}
      {(() => {
        const boardShown = Boolean(state.settings.showMysteryBoard);
        const boardCount = (state.mysteryBoards ?? []).length;
        return (
          <section
            className={`no-print rounded-[28px] border-2 p-4 sm:p-5 pastel-shadow ${
              boardShown
                ? 'border-[#C7B3F2] bg-gradient-to-r from-[#FAF4FF] to-[#FFF6FA]'
                : 'border-[#E6D6F5] bg-gradient-to-r from-[#FDFBFF] to-[#FFFDF9]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xl">🎁</span>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#3D322C]">
                    {lang === 'th'
                      ? 'เกมเปิดแผ่นป้าย (Multi-Mode Mystery Board)'
                      : 'Multi-Mode Mystery Board'}
                  </h3>
                  <span
                    className={`rounded-xl px-2.5 py-0.5 text-xs font-extrabold ${
                      boardShown
                        ? 'bg-[#114A42] text-white'
                        : 'bg-[#6B21A8] text-white'
                    }`}
                  >
                    {boardShown
                      ? lang === 'th'
                        ? '👁️ กำลังโชว์ที่หน้าแรก & หน้าพี่เลี้ยง'
                        : '👁️ SHOWN ON HOME & STAFF'
                      : lang === 'th'
                      ? '🙈 ซ่อนไว้เฉพาะหน้าผู้สร้าง'
                      : '🙈 HIDDEN IN CREATOR MODE'}
                  </span>
                </div>
                <p className="text-xs text-[#6E5C52]">
                  {boardShown
                    ? lang === 'th'
                      ? `ปุ่มเข้าเล่นเกมเปิดแผ่นป้ายกำลังแสดงให้ทุกคนกดเข้าเล่นได้ที่หน้าแรกและหน้าพี่เลี้ยง (มีกระดานกิจกรรมที่บันทึกไว้ ${boardCount} รายการ)`
                      : `Mystery Board launcher is visible on the Home & Staff screens (${boardCount} saved events).`
                    : lang === 'th'
                    ? `ขณะนี้เกมเปิดแผ่นป้ายถูกซ่อนไว้เฉพาะในหน้าผู้สร้างเท่านั้น (หน้าแรกและหน้าพี่เลี้ยงจะมองไม่เห็นจนกว่าผู้สร้างจะกดโชว์ · มี ${boardCount} กิจกรรม)`
                    : `Mystery Board is hidden from Home & Staff screens. Only you can open it here until you turn visibility ON (${boardCount} saved events).`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onOpenMysteryBoard && (
                  <button
                    type="button"
                    onClick={onOpenMysteryBoard}
                    className="min-h-[42px] rounded-xl border border-[#D3B6F2] bg-white hover:bg-[#F6EDFF] px-4 py-2 text-xs sm:text-sm font-extrabold text-[#552C6D] cursor-pointer transition-colors"
                  >
                    🎮 {lang === 'th' ? 'เข้าเล่น / จัดการเกมเปิดแผ่นป้าย' : 'Open Mystery Board'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const next = !boardShown;
                    onUpdateSettings({ showMysteryBoard: next });
                    onShowAlert({
                      icon: next ? '👁️🎁' : '🙈🎁',
                      title: next
                        ? lang === 'th'
                          ? 'โชว์เกมเปิดแผ่นป้ายบนหน้าแรกแล้ว!'
                          : 'Mystery Board Shown!'
                        : lang === 'th'
                        ? 'ซ่อนเกมเปิดแผ่นป้ายไว้ที่หน้าผู้สร้างแล้ว'
                        : 'Mystery Board Hidden in Creator Mode',
                      message: next
                        ? lang === 'th'
                          ? 'ตอนนี้ปุ่ม "🎁 เกมเปิดแผ่นป้าย" แสดงที่หน้าแรกและหน้าพี่เลี้ยงเรียบร้อยแล้วค่ะ'
                          : 'The Mystery Board button is now visible on Home and Staff screens.'
                        : lang === 'th'
                        ? 'ซ่อนปุ่มออกจากหน้าแรกและหน้าพี่เลี้ยงแล้ว โดยผู้สร้างยังเข้าใช้งานได้จากหน้าผู้สร้างตลอดเวลาค่ะ'
                        : 'Hidden from Home and Staff screens. You can still open or show it anytime from Creator Mode.',
                      tone: next ? 'mint' : 'lavender',
                    });
                  }}
                  className={`min-h-[42px] rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer transition-colors shadow-2xs ${
                    boardShown
                      ? 'bg-[#6B21A8] hover:bg-[#581C87] text-white'
                      : 'bg-[#114A42] hover:bg-[#0B3630] text-white'
                  }`}
                >
                  {boardShown
                    ? lang === 'th'
                      ? '🙈 กดไม่โชว์ (ซ่อนไว้หน้าผู้สร้าง)'
                      : '🙈 Hide from Home & Staff'
                    : lang === 'th'
                    ? '👁️ กดโชว์ที่หน้าแรก & พี่เลี้ยง'
                    : '👁️ Show on Home & Staff'}
                </button>
              </div>
            </div>
          </section>
        );
      })()}

      {/* 2. MOVED TO TOP: Announcements, Secret Polls, Outing Trips & Confidential Backchannel Inbox */}
      <div id="creator-care-community" className="no-print">
        <CareCommunityPanel
          authorName="พี่กิ๊ก (Creator)"
          authorRole="Creator"
          members={state.members}
          announcements={state.announcements}
          polls={state.polls}
          trips={state.trips}
          privateMessages={state.privateMessages}
          lostFoundItems={state.lostFoundItems}
          supplyRequests={state.supplyRequests}
          kindnessCards={state.kindnessCards}
          deedRedemptions={state.deedRedemptions}
          sickReports={state.sickReports}
          lang={lang}
          onAddAnnouncement={onAddAnnouncement}
          onTogglePinAnnouncement={onTogglePinAnnouncement}
          onDeleteAnnouncement={onDeleteAnnouncement}
          onCreatePoll={onCreatePoll}
          onToggleClosePoll={onToggleClosePoll}
          onDeletePoll={onDeletePoll}
          onCreateTrip={onCreateTrip}
          onDeleteTrip={onDeleteTrip}
          onReplyPrivateMessage={onReplyPrivateMessage}
          onMarkMessageRead={onMarkMessageRead}
          onAddLostFound={onAddLostFound}
          onResolveLostFound={onResolveLostFound}
          onDeleteLostFound={onDeleteLostFound}
          onUpdateSupplyStatus={onUpdateSupplyStatus}
          onAssignDeedRedemption={onAssignDeedRedemption}
          onApproveDeedRedemption={onApproveDeedRedemption}
          onAddSickReport={onAddSickReport}
          onResolveSick={onResolveSick}
          onShowAlert={onShowAlert}
          collapsed={Boolean(hiddenSections.community)}
          onToggleCollapse={() => toggleSection('community')}
          requestedTab={communityTabRequest}
        />
      </div>

      {/* 2A. Weekly Attendance, Late/Absent/Leave Log + Individual Delete & Weekly Reset */}
      {onAddWeeklyActivityLog && onDeleteWeeklyActivityLog && onClearWeeklyActivityLogs && (
        <div className="no-print">
          <WeeklyActivityLogPanel
            orgName={orgName}
            kids={allKids}
            logs={state.weeklyActivityLogs ?? []}
            lastWeeklyClearedAt={state.settings.lastWeeklyClearedAt}
            now={now}
            lang={lang}
            staffName="พี่กิ๊ก (Creator)"
            onAddLog={onAddWeeklyActivityLog}
            onDeleteLog={onDeleteWeeklyActivityLog}
            onClearWeeklyLogs={onClearWeeklyActivityLogs}
            onShowAlert={onShowAlert}
            collapsed={Boolean(hiddenSections.weeklyLogs)}
            onToggleCollapse={() => toggleSection('weeklyLogs')}
          />
        </div>
      )}

      {/* 2B. New Staff Schedule, Clock In/Out, Night Watch & Leave System (Barnhem Nanny) */}
      <div className="no-print">
        <BarnhemNanny2027View
          embedded
          allowDirectAdmin={!readOnly}
          readOnly={readOnly}
          lang={lang}
          now={now}
          cloudUser={cloudUser}
          onToggleLang={() => {}}
          onShowAlert={onShowAlert}
          onBackHome={() => {}}
          collapsed={Boolean(hiddenSections.staffLeave)}
          onToggleCollapse={() => toggleSection('staffLeave')}
          onOpenFullScreen={onOpenNanny2027}
          orgName={orgName}
          returnHomePhotos={state.returnHomePhotos ?? []}
          returnHomeDriveUrl={state.settings.returnHomeDriveUrl}
          syncWebhookUrl={state.settings.syncWebhookUrl}
          onSaveReturnHomePhoto={onSaveReturnHomePhoto}
          onDeleteReturnHomePhoto={onDeleteReturnHomePhoto}
        />
      </div>

      {/* 2C. Platform Sign-Up & Organization Approval Console (Temporarily Disabled) */}
      {!isExternalTenant && cloudUser?.email === MASTER_ADMIN_EMAIL && (
        <section className="no-print rounded-[28px] border border-[#E5DAD0] bg-[#FAF6F1] p-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#5E4E45]">
                🔒 {lang === 'th' ? 'ปิดการใช้งาน "เปิดสิทธิ์มูลนิธิอื่น" ชั่วคราว' : 'External Organization Approvals Disabled'}
              </h3>
              <p className="text-xs text-[#7B695F] mt-0.5">
                {lang === 'th'
                  ? 'ระบบเปิดรับและอนุมัติสิทธิ์มูลนิธิ/องค์กรอื่นถูกปิดการใช้งานชั่วคราวตามการตั้งค่าปัจจุบันค่ะ'
                  : 'External foundation onboarding & approvals are currently disabled.'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 3. Master Members & PIN Table */}
      <section className="no-print rounded-[28px] border-2 border-[#DCEEF8] bg-[#FFFDF9] p-5 pastel-shadow">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-[#3D322C]">
            🔑 {lang === 'th' ? `ตารางรวมรหัส PIN 4 หลัก (ทั้งหมด ${state.members.length} คน)` : `Master 4-Digit PIN Directory (${state.members.length} Members)`}
          </h3>
          {renderSectionToggleButton('pins', 'bg-[#DCEEF8] hover:bg-[#C6E2F3] border-[#A7D3EC] text-[#1E445C]')}
        </div>
        {!hiddenSections.pins && (
          <div className="overflow-x-auto max-h-96 overflow-y-auto mt-3">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="sticky top-0 bg-[#FFFDF9]">
                <tr className="border-b-2 border-[#EBD8C3] text-xs text-[#6E5C52]">
                  <th className="py-2 pr-3">{lang === 'th' ? 'ตำแหน่ง / กลุ่ม' : 'Role / Group'}</th>
                  <th className="py-2 px-2">{lang === 'th' ? 'ชื่อเล่น' : 'Nickname'}</th>
                  <th className="py-2 px-2">{lang === 'th' ? 'ชื่อเต็ม' : 'Full Name'}</th>
                  <th className="py-2 px-2">{lang === 'th' ? 'เพศ' : 'Gender'}</th>
                  <th className="py-2 pl-2 text-right">PIN 4 หลัก</th>
                </tr>
              </thead>
              <tbody>
                {state.members.map((m) => (
                  <tr key={m.id} className="border-b border-[#F5ECE2] hover:bg-[#FFF5BA]/20">
                    <td className="py-2 pr-3 text-xs">
                      {m.role === 'manager'
                        ? 'ผู้จัดการ'
                        : m.role === 'staff'
                        ? 'พี่เลี้ยง'
                        : m.role === 'chef'
                        ? 'แม่ครัว'
                        : m.role === 'tutor'
                        ? 'ครูสอนพิเศษ'
                        : m.role === 'creator_viewer'
                        ? '📱 รองผู้สร้าง (ดูอย่างเดียว)'
                        : `เด็ก กลุ่ม ${m.group}`}
                    </td>
                    <td className="py-2 px-2 font-bold">
                      {m.emoji} {m.nickname}
                    </td>
                    <td className="py-2 px-2 text-xs text-[#6E5C52]">{m.fullName}</td>
                    <td className="py-2 px-2 text-xs">
                      {m.gender === 'U' ? (lang === 'th' ? 'ไม่ระบุเพศ' : 'Unspecified') : m.gender}
                    </td>
                    <td className="py-2 pl-2 text-right">
                      <input
                        type="text"
                        maxLength={4}
                        disabled={readOnly}
                        value={m.pin}
                        onChange={(e) => {
                          if (readOnly) return;
                          const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                          if (val.length === 4) {
                            const conflict = findPinConflict(
                              val,
                              state.members,
                              state.settings.creatorPins,
                              m.id
                            );
                            if (conflict.conflict) {
                              onShowAlert({
                                icon: '⚠️',
                                title: lang === 'th' ? 'รหัส PIN ซ้ำกับผู้ใช้อื่น!' : 'Duplicate PIN!',
                                message:
                                  lang === 'th'
                                    ? `รหัส "${val}" ถูกใช้งานโดย ${conflict.conflictOwnerLabel} อยู่แล้ว กรุณาใช้รหัสอื่นเพื่อไม่ให้สับสนเวลาล็อกอิน`
                                    : `PIN "${val}" is already used by ${conflict.conflictOwnerLabel}.`,
                                tone: 'pink',
                              });
                              return;
                            }
                          }
                          if (val.length <= 4) onUpdateMemberPin(m.id, val);
                        }}
                        className="w-20 rounded-xl border border-[#EBD8C3] bg-white px-2 py-1 text-center font-mono font-bold tabular-nums disabled:opacity-60 disabled:bg-[#F5F1EC]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 4. Barnhem Care & Kids Shop Manager */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-5 self-start rounded-[28px] border-2 border-[#FFF5BA] bg-[#FFFDF9] p-5 pastel-shadow">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-[#3D322C]">
              🏪 {lang === 'th' ? 'เพิ่มสินค้าเข้าร้าน Barnhem Shop' : 'Add Product to Barnhem Shop'}
            </h3>
            {renderSectionToggleButton('shopAdd', 'bg-[#FFF5BA] hover:bg-[#FCEB8E] border-[#F4DB73] text-[#5A4208]')}
          </div>
          {!hiddenSections.shopAdd && (
            <form onSubmit={handleCreateItem} className="space-y-3 text-sm mt-3">
              <input
                type="text"
                value={itemNameTh}
                onChange={(e) => setItemNameTh(e.target.value)}
                placeholder={lang === 'th' ? 'ชื่อสินค้า (ภาษาไทย)' : 'Product Name (TH)'}
                className="w-full rounded-xl border border-[#EBD8C3] bg-white px-3.5 py-2.5"
              />
              <input
                type="text"
                value={itemNameEn}
                onChange={(e) => setItemNameEn(e.target.value)}
                placeholder={lang === 'th' ? 'ชื่อสินค้า (English - ถ้ามี)' : 'Product Name (EN)'}
                className="w-full rounded-xl border border-[#EBD8C3] bg-white px-3.5 py-2.5"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={1}
                  value={itemPrice}
                  onChange={(e) => setItemPrice(Number(e.target.value))}
                  placeholder="ราคาดาว"
                  className="rounded-xl border border-[#EBD8C3] bg-white px-3 py-2"
                />
                <select
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value as ShopCategory)}
                  className="rounded-xl border border-[#EBD8C3] bg-white px-2 py-2"
                >
                  <option value="snack">มินิมาร์ท / ขนม</option>
                  <option value="cover_item">ไอเทมแต่งปก</option>
                </select>
                <input
                  type="text"
                  value={itemEmoji}
                  onChange={(e) => setItemEmoji(e.target.value)}
                  placeholder="อิโมจิ"
                  className="rounded-xl border border-[#EBD8C3] bg-white px-3 py-2 text-center"
                />
              </div>

              <div className="rounded-2xl border border-dashed border-[#D6BFA8] bg-[#FFFDF9] p-3">
                <label className="block text-xs font-bold text-[#6E5C52] mb-1.5">
                  📷 {lang === 'th' ? 'อัปโหลดรูปภาพสินค้าจากเครื่อง (แปลงเป็น Base64)' : 'Upload Product Image (Saved as Base64)'}
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="text-xs w-full"
                />
                {itemImageBase64 && (
                  <img
                    src={itemImageBase64}
                    alt="Preview"
                    referrerPolicy="no-referrer"
                    className="mt-2 h-16 w-16 rounded-xl object-cover border border-[#EBD8C3]"
                  />
                )}
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-2xl bg-[#3D322C] text-white font-bold cursor-pointer"
              >
                ➕ {lang === 'th' ? 'เพิ่มรายการสินค้า' : 'Add Shop Item'}
              </button>
            </form>
          )}
        </section>

        <section className="lg:col-span-7 self-start rounded-[28px] border-2 border-[#FADADD] bg-[#FFFDF9] p-5 pastel-shadow">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold text-[#3D322C]">
                🛍️ {lang === 'th' ? `รายการสินค้ามินิมาร์ท & ร้านค้า (${state.shopItems.length})` : `All Minimart & Shop Products (${state.shopItems.length})`}
              </h3>
              {!hiddenSections.shopList && (
                <span className="text-[11px] font-semibold text-[#7B695F]">
                  {lang === 'th' ? '✏️ แก้ไขยอดดาวได้ทันทีในช่อง ⭐' : '✏️ Edit star prices inline'}
                </span>
              )}
            </div>
            {renderSectionToggleButton('shopList', 'bg-[#FADADD] hover:bg-[#F5C2C8] border-[#E6889F] text-[#6E2638]')}
          </div>
          {!hiddenSections.shopList && (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1 mt-3">
              {state.shopItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#EBD8C3] bg-white px-3.5 py-2 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-11 w-11 shrink-0 rounded-xl bg-[#FFF5BA]/70 flex items-center justify-center text-xl overflow-hidden">
                      {item.imageBase64 ? (
                        <img
                          src={item.imageBase64}
                          alt={item.nameTh}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        item.emoji
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[#3D322C] truncate">{item.nameTh}</div>
                      <div className="text-xs text-[#7B695F] tabular-nums">
                        {item.category === 'snack' ? '🏪 มินิมาร์ท & ขนม (ใช้ดาว)' : '🎨 ไอเทมแต่งปก'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="flex items-center gap-1 rounded-xl border border-[#F4DB73] bg-[#FFF5BA]/60 px-2 py-1 text-xs font-bold text-[#3D322C]">
                      <span>⭐</span>
                      <input
                        type="number"
                        min={1}
                        max={99999}
                        value={item.priceStars}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          if (!Number.isNaN(val) && val >= 1) {
                            onUpdateShopItemPrice(item.id, val);
                          }
                        }}
                        aria-label={`แก้ไขจำนวนดาวสำหรับ ${item.nameTh}`}
                        className="w-14 bg-white rounded-lg border border-[#EBD8C3] px-1.5 py-0.5 text-center font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FADADD]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => onDeleteShopItem(item.id)}
                      className="rounded-xl bg-[#FADADD] hover:bg-[#F3B7C0] px-3 py-1.5 text-xs font-bold text-[#7B2E3B] cursor-pointer"
                    >
                      {lang === 'th' ? 'ลบ' : 'Delete'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 5. MOVED DOWN: QR Code & A4 Barcode Print Studio + Express Kiosk Launcher */}
      <QrBarcodeSheet
        kids={kids}
        lang={lang}
        onOpenExpressKiosk={onOpenExpressKiosk}
        collapsed={Boolean(hiddenSections.qr)}
        onToggleCollapse={() => toggleSection('qr')}
      />

      {/* 6. Settings, Passwords, Backup & Supabase / Google Drive / Sheets Sync */}
      <section className="no-print rounded-[28px] border-2 border-[#D4F0F0] bg-[#FFFDF9] p-5 pastel-shadow space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold text-[#3D322C]">
            ⚙️ {lang === 'th' ? 'ตั้งค่า & เชื่อมต่อฐานข้อมูล Supabase / Google Drive / Sheets' : 'Settings, Supabase & Backup Sync'}
          </h3>
          {renderSectionToggleButton('settings', 'bg-[#D4F0F0] hover:bg-[#B8E5E1] border-[#8AD9CA] text-[#114A42]')}
        </div>

        {!hiddenSections.settings && (
          <>
            {/* Dedicated Supabase Real-Time Database Connection Card inside Creator Settings */}
            {(() => {
              const supabaseReady = isSupabaseConfigured();
              const configErr = getSupabaseConfigError(lang);
              const useOwnStorage = Boolean(state.settings.useOwnStorageOnly);
              const allowedSupabaseEmails = Array.from(
                new Set([
                  MASTER_ADMIN_EMAIL.toLowerCase(),
                  ...(state.settings.allowedEmails ?? [])
                    .map((e) => e.trim().toLowerCase())
                    .filter(Boolean),
                ])
              );
              const isEmailAuthorized = Boolean(
                cloudUser &&
                  (isMasterAdminEmail(cloudUser.email) ||
                    allowedSupabaseEmails.includes((cloudUser.email ?? '').trim().toLowerCase()))
              );
              const lastSyncTimeLabel = state.lastSyncedAt
                ? new Date(state.lastSyncedAt).toLocaleTimeString(
                    lang === 'th' ? 'th-TH' : 'en-US',
                    { hour: '2-digit', minute: '2-digit', second: '2-digit' }
                  )
                : null;

              return (
                <div className="rounded-2xl border-2 border-[#A7D3EC] bg-[#F3FAFE] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[#1E445C]">
                          🗄️ {lang === 'th' ? 'เชื่อมต่อฐานข้อมูล Supabase (Real-time Cloud)' : 'Supabase Real-Time Database Connection'}
                        </span>
                        <span
                          className={`rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${
                            !supabaseReady
                              ? 'border-[#EE9CAF] bg-[#FFE8ED] text-[#8B1D36]'
                              : useOwnStorage
                              ? 'border-[#E7CD66] bg-[#FFF8D6] text-[#6E5108]'
                              : cloudUser && isEmailAuthorized
                              ? 'border-[#8FD4C6] bg-[#E8FAF6] text-[#114A42]'
                              : cloudUser && !isEmailAuthorized
                              ? 'border-[#EE9CAF] bg-[#FFE8ED] text-[#8B1D36]'
                              : 'border-[#E7CD66] bg-[#FFF8D6] text-[#6E5108]'
                          }`}
                        >
                          {!supabaseReady
                            ? lang === 'th'
                              ? '⚠️ รอตั้งค่า Secret'
                              : 'Secret Missing'
                            : useOwnStorage
                            ? lang === 'th'
                              ? '💾 ปิดซิงค์คลาวด์ชั่วคราว'
                              : 'Local Mode'
                            : cloudUser && isEmailAuthorized
                            ? lang === 'th'
                              ? '🟢 เชื่อมต่อ Supabase แล้ว'
                              : 'Connected'
                            : cloudUser && !isEmailAuthorized
                            ? lang === 'th'
                              ? '🔒 อีเมลยังไม่มีสิทธิ์'
                              : 'Email Not Allowed'
                            : lang === 'th'
                            ? '🟡 ยังไม่ได้เชื่อมต่อ'
                            : 'Not Connected'}
                        </span>
                      </div>

                      <div className="text-xs text-[#345972] space-y-0.5">
                        <div className="break-all">
                          <span className="font-bold">Project URL:</span> {SUPABASE_URL}
                        </div>
                        {cloudUser ? (
                          <div>
                            <span className="font-bold">
                              {lang === 'th' ? 'บัญชีที่เชื่อมต่อ:' : 'Connected Account:'}
                            </span>{' '}
                            {cloudUser.email || cloudUser.id}
                            {lastSyncTimeLabel && (
                              <span className="ml-2 text-[#4E748D] tabular-nums">
                                · {lang === 'th' ? `ซิงค์ล่าสุด ${lastSyncTimeLabel}` : `Synced ${lastSyncTimeLabel}`}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div>
                            {lang === 'th'
                              ? `กดปุ่ม "เชื่อมต่อ Google (Supabase)" เพื่อซิงค์ข้อมูลโปรไฟล์น้อง ดาว และวันเกิดแบบเรียลไทม์ (แนะนำบัญชี ${MASTER_ADMIN_EMAIL})`
                              : `Click "Connect Google (Supabase)" to enable real-time sync (recommended: ${MASTER_ADMIN_EMAIL}).`}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!cloudUser ? (
                        <button
                          type="button"
                          disabled={supabaseConnectBusy || !supabaseReady}
                          onClick={async () => {
                            setSupabaseConnectBusy(true);
                            try {
                              await signInWithGoogleCloud();
                            } catch (err) {
                              onShowAlert({
                                icon: '⚠️',
                                title:
                                  lang === 'th'
                                    ? 'เชื่อมต่อ Supabase ไม่สำเร็จ'
                                    : 'Supabase Sign-In Failed',
                                message: err instanceof Error ? err.message : String(err),
                                tone: 'pink',
                              });
                            } finally {
                              setSupabaseConnectBusy(false);
                            }
                          }}
                          className="min-h-[42px] rounded-xl bg-[#1E445C] hover:bg-[#153346] text-white px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          {supabaseConnectBusy
                            ? lang === 'th'
                              ? 'กำลังเชื่อมต่อ...'
                              : 'Connecting...'
                            : lang === 'th'
                            ? '☁️ เชื่อมต่อ Google (Supabase)'
                            : '☁️ Connect Google (Supabase)'}
                        </button>
                      ) : (
                        <>
                          {!useOwnStorage && isEmailAuthorized && onPullFromCloud && (
                            <button
                              type="button"
                              disabled={cloudSyncing}
                              onClick={() => void onPullFromCloud()}
                              className="min-h-[40px] rounded-xl bg-white hover:bg-[#E6F4FC] border border-[#96CBE9] px-3 py-1.5 text-xs font-extrabold text-[#1E445C] cursor-pointer disabled:opacity-60"
                            >
                              ⬇️ {lang === 'th' ? 'ดึงข้อมูลจาก Supabase' : 'Pull from Supabase'}
                            </button>
                          )}
                          {!useOwnStorage && isEmailAuthorized && !readOnly && (
                            <button
                              type="button"
                              disabled={cloudSyncing}
                              onClick={() => void onForceSeedCloud()}
                              className="min-h-[40px] rounded-xl bg-[#114A42] hover:bg-[#0D3A34] text-white px-3 py-1.5 text-xs font-extrabold cursor-pointer disabled:opacity-60"
                            >
                              ⬆️ {lang === 'th' ? 'บันทึกข้อมูลขึ้น Supabase' : 'Push to Supabase'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={supabaseTesting}
                            onClick={async () => {
                              setSupabaseTesting(true);
                              try {
                                const res = await testSupabaseConnection();
                                setSupabaseTestResult({
                                  ok: res.ok,
                                  message: lang === 'th' ? res.detailTh : res.detailEn,
                                });
                              } finally {
                                setSupabaseTesting(false);
                              }
                            }}
                            className="min-h-[40px] rounded-xl bg-[#FFF5BA] hover:bg-[#FCEB8E] border border-[#E7CD66] px-3 py-1.5 text-xs font-extrabold text-[#3D322C] cursor-pointer disabled:opacity-60"
                          >
                            {supabaseTesting
                              ? lang === 'th'
                                ? 'กำลังทดสอบ...'
                                : 'Testing...'
                              : lang === 'th'
                              ? '🧪 ทดสอบการเชื่อมต่อ'
                              : '🧪 Test Connection'}
                          </button>
                          {!readOnly && isEmailAuthorized && (
                            <button
                              type="button"
                              onClick={() => setShowSupabaseAllowlist((v) => !v)}
                              className="min-h-[40px] rounded-xl bg-[#EAE4F2] hover:bg-[#DCD2EB] border border-[#CDBEE5] px-3 py-1.5 text-xs font-extrabold text-[#4B3573] cursor-pointer"
                            >
                              📧 {lang === 'th' ? `สิทธิ์อีเมล (${allowedSupabaseEmails.length})` : `Emails (${allowedSupabaseEmails.length})`}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void signOutCloud()}
                            className="min-h-[40px] rounded-xl bg-[#FADADD] hover:bg-[#F3B7C0] px-3 py-1.5 text-xs font-extrabold text-[#7B2E3B] cursor-pointer"
                          >
                            {lang === 'th' ? 'ออกจากระบบ Supabase' : 'Disconnect'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {useOwnStorage && !readOnly && (
                    <div className="rounded-xl border border-[#E7CD66] bg-[#FFFDF0] px-3 py-2 text-xs text-[#6E5108] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        💾{' '}
                        {lang === 'th'
                          ? 'ตอนนี้ตั้งเป็นโหมดเก็บข้อมูลเฉพาะในเครื่อง (ปิดการซิงค์ Supabase ชั่วคราว)'
                          : 'Currently set to Local Storage Only mode (Supabase sync paused).'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateSettings({ useOwnStorageOnly: false })}
                        className="rounded-lg bg-[#1E445C] hover:bg-[#153346] text-white px-3 py-1 text-xs font-extrabold cursor-pointer"
                      >
                        🔄 {lang === 'th' ? 'เปิดใช้งานซิงค์ Supabase' : 'Enable Supabase Sync'}
                      </button>
                    </div>
                  )}

                  {showSupabaseAllowlist && isEmailAuthorized && !readOnly && (
                    <div className="rounded-xl border border-[#DFD3F2] bg-white p-3 space-y-2">
                      <div className="text-xs font-bold text-[#4B3573]">
                        📧{' '}
                        {lang === 'th'
                          ? 'รายชื่ออีเมล Google ที่อนุญาตให้เข้าถึงฐานข้อมูล Supabase (allowed_emails)'
                          : 'Allowed Google Emails for Supabase (allowed_emails)'}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const clean = newSupabaseEmail.trim().toLowerCase();
                          if (!clean || !clean.includes('@')) {
                            onShowAlert({
                              icon: '⚠️',
                              title: lang === 'th' ? 'รูปแบบอีเมลไม่ถูกต้อง' : 'Invalid Email',
                              message:
                                lang === 'th'
                                  ? 'กรุณากรอกอีเมล Google ให้ถูกต้อง เช่น staff@gmail.com ค่ะ'
                                  : 'Please enter a valid Google email.',
                              tone: 'pink',
                            });
                            return;
                          }
                          if (!allowedSupabaseEmails.includes(clean)) {
                            onUpdateSettings({
                              allowedEmails: [...allowedSupabaseEmails, clean],
                            });
                          }
                          setNewSupabaseEmail('');
                        }}
                        className="flex flex-wrap gap-2"
                      >
                        <input
                          type="email"
                          value={newSupabaseEmail}
                          onChange={(e) => setNewSupabaseEmail(e.target.value)}
                          placeholder={
                            lang === 'th'
                              ? 'เพิ่มอีเมล Google เช่น staff@gmail.com'
                              : 'Add Google email...'
                          }
                          className="flex-1 min-w-[200px] rounded-xl border border-[#D4C5EA] bg-white px-3 py-1.5 text-xs text-[#3D322C]"
                        />
                        <button
                          type="submit"
                          className="min-h-[36px] rounded-xl bg-[#4B3573] hover:bg-[#3A285B] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          ➕ {lang === 'th' ? 'เพิ่มสิทธิ์อีเมล' : 'Add Email'}
                        </button>
                      </form>
                      <div className="flex flex-wrap gap-1.5">
                        {allowedSupabaseEmails.map((email) => {
                          const isOwner = email === MASTER_ADMIN_EMAIL.toLowerCase();
                          return (
                            <div
                              key={email}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD3F2] bg-[#FAF7FE] px-2.5 py-1 text-[11px] font-semibold text-[#3D322C]"
                            >
                              <span>{email}</span>
                              {isOwner ? (
                                <span className="text-[10px] text-[#6E5C52]">
                                  ({lang === 'th' ? 'บัญชีหลัก' : 'Owner'})
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateSettings({
                                      allowedEmails: allowedSupabaseEmails.filter(
                                        (item) => item !== email
                                      ),
                                    })
                                  }
                                  aria-label={`Remove ${email}`}
                                  className="text-[#B91C1C] hover:text-[#7F1D1D] font-bold cursor-pointer px-1"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {supabaseTestResult && (
                    <div
                      className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                        supabaseTestResult.ok
                          ? 'border-[#8FD4C6] bg-[#E8FAF6] text-[#114A42]'
                          : 'border-[#EE9CAF] bg-[#FFE8ED] text-[#8B1D36]'
                      }`}
                    >
                      {supabaseTestResult.ok ? '✅ ' : '⚠️ '}
                      {supabaseTestResult.message}
                    </div>
                  )}

                  {(cloudSyncError || configErr) && (
                    <div className="rounded-xl border border-[#EE9CAF] bg-[#FFE8ED] px-3 py-2 text-xs text-[#8B1D36] space-y-1">
                      <div className="font-bold">⚠️ {cloudSyncError || configErr}</div>
                      {!supabaseReady && (
                        <div className="text-[11px] text-[#7B2E3B]">
                          {lang === 'th'
                            ? 'วิธีตั้งค่า: เปิดเมนู Secrets (🔑) ของระบบแล้วเพิ่มชื่อ Secret ว่า EXTERNAL_SUPABASE_ANON_KEY พร้อมใส่ค่า anon/publishable key ของโปรเจกต์ Supabase ค่ะ'
                            : 'Add EXTERNAL_SUPABASE_ANON_KEY in AI Studio Secrets panel to activate live Supabase sync.'}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Per-Org Storage Mode & Free Space Optimization Banner */}
            <div className="rounded-2xl border-2 border-[#B9E8DF] bg-[#F2FCF9] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <div className="text-sm font-extrabold text-[#114A42]">
                    💾 {lang === 'th' ? 'โหมดจัดเก็บข้อมูลขององค์กร (ประหยัดพื้นที่ฟรี)' : 'Organization Storage Mode (Space Saver)'}
                  </div>
                  <p className="text-xs text-[#2E5D55] leading-relaxed">
                    {isExternalTenant
                      ? lang === 'th'
                        ? 'เลือกเก็บข้อมูลไว้บนเครื่อง + Google Sheet/Drive ขององค์กรคุณเอง (0 KB บนระบบกลาง) หรือใช้คลาวด์ระบบกลางแบบตัดประวัติอัตโนมัติเหลือ 7-14 วันล่าสุด'
                        : 'Store locally + your own Google Sheet/Drive (0 KB central cloud), or use central sync (auto-trimmed to recent 7-14 days).'
                      : lang === 'th'
                      ? 'ระบบคลาวด์กลางจะตัดประวัติรายวัน/รายสัปดาห์ที่เก่ากว่า 7-14 วันอัตโนมัติเพื่อให้องค์กรใช้งานได้ฟรี และแต่ละองค์กรยังสามารถเชื่อมต่อ Google Sheet / Drive ของตัวเองได้ด้วยค่ะ'
                      : 'Central cloud sync automatically trims daily/weekly logs older than 7-14 days to preserve free tier quota.'}
                  </p>
                </div>

                {isExternalTenant && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ useOwnStorageOnly: false })}
                      className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer border transition-colors ${
                        !state.settings.useOwnStorageOnly
                          ? 'bg-[#114A42] text-white border-[#114A42]'
                          : 'bg-white text-[#3D322C] border-[#B9E8DF] hover:bg-[#E8FAF6]'
                      }`}
                    >
                      ☁️ {lang === 'th' ? 'ซิงก์หลายเครื่อง (เก็บประวัติ 7 วัน)' : 'Cloud Sync (7-Day History)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ useOwnStorageOnly: true });
                        onShowAlert({
                          icon: '💾',
                          title: lang === 'th' ? 'เปิดโหมดประหยัดพื้นที่องค์กรแล้ว (0%)' : 'Own Storage Mode Enabled',
                          message:
                            lang === 'th'
                              ? 'ข้อมูลขององค์กรคุณจะเก็บในเครื่องนี้และส่งเข้า Google Sheet ขององค์กรคุณเองเท่านั้น โดยไม่ใช้พื้นที่คลาวด์กลางค่ะ'
                              : 'Data will stay local and sync only to your organization Google Sheet.',
                          tone: 'mint',
                        });
                      }}
                      className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer border transition-colors ${
                        state.settings.useOwnStorageOnly
                          ? 'bg-[#114A42] text-white border-[#114A42]'
                          : 'bg-white text-[#3D322C] border-[#B9E8DF] hover:bg-[#E8FAF6]'
                      }`}
                    >
                      🏠 {lang === 'th' ? 'เก็บเอง + Google Sheet (ไม่ใช้พื้นที่กลาง 0%)' : 'Local + Own Google Sheet (0% Cloud)'}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAppsScriptHelper((v) => !v)}
                  className="min-h-[36px] rounded-xl border border-[#8FD4C6] bg-white hover:bg-[#E8FAF6] px-3 py-1.5 text-xs font-bold text-[#114A42] cursor-pointer"
                >
                  📄 {showAppsScriptHelper
                    ? lang === 'th'
                      ? 'ซ่อนคู่มือต่อ Google Sheet ของตัวเอง'
                      : 'Hide Google Sheet Guide'
                    : lang === 'th'
                    ? 'ดูวิธีผูก Google Sheet ขององค์กรเอง (ฟรี 100%)'
                    : 'How to Connect Your Own Google Sheet (Free)'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(GOOGLE_APPS_SCRIPT_TEMPLATE);
                    onShowAlert({
                      icon: '📋',
                      title: ok
                        ? lang === 'th'
                          ? 'คัดลอกโค้ด Google Apps Script แล้ว!'
                          : 'Apps Script Code Copied!'
                        : lang === 'th'
                        ? 'คัดลอกโค้ดสำหรับ Google Sheet'
                        : 'Apps Script Code',
                      message:
                        lang === 'th'
                          ? 'นำไปวางใน Google Sheet ขององค์กร > ส่วนขยาย (Extensions) > Apps Script แล้วกด Deploy เป็น Web App (Anyone) จากนั้นนำ URL มาวางในช่องลิงก์ซิงค์ด้านล่างค่ะ'
                          : 'Paste into Google Sheets > Extensions > Apps Script, deploy as Web App (Anyone), and paste the URL below.',
                      tone: 'mint',
                    });
                  }}
                  className="min-h-[36px] rounded-xl bg-[#114A42] hover:bg-[#0D3A34] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  📋 {lang === 'th' ? 'คัดลอกโค้ด Apps Script สำเร็จรูป' : 'Copy Apps Script Template'}
                </button>
              </div>

              {showAppsScriptHelper && (
                <div className="rounded-xl border border-[#B9E8DF] bg-white p-3 space-y-2 text-xs text-[#3D322C]">
                  <div className="font-bold text-[#114A42]">
                    {lang === 'th'
                      ? 'ขั้นตอนเชื่อมต่อ Google Sheet ของมูลนิธิคุณเอง (ทำครั้งเดียว 2 นาที):'
                      : '3-Step Own Google Sheet Setup:'}
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-[#4F433C]">
                    <li>
                      {lang === 'th'
                        ? 'สร้าง Google Sheet ใหม่ในบัญชี Google ขององค์กรคุณ (เช่น อีเมลขององค์กร)'
                        : 'Create a new Google Sheet inside your organization Google account.'}
                    </li>
                    <li>
                      {lang === 'th'
                        ? 'กดเมนู ส่วนขยาย (Extensions) → Apps Script แล้ววางโค้ดที่คัดลอกจากปุ่มด้านบน'
                        : 'Open Extensions → Apps Script and paste the copied script.'}
                    </li>
                    <li>
                      {lang === 'th'
                        ? 'กด ทำให้ใช้งานได้ (Deploy) → รายการใหม่ → Web app (ผู้มีสิทธิ์เข้าถึง: ทุกคน / Anyone) แล้วนำลิงก์ Web app URL มาวางช่องด้านล่าง'
                        : 'Deploy → New deployment → Web app (Who has access: Anyone), then paste the Web app URL below.'}
                    </li>
                  </ol>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="space-y-2">
                <label className="font-bold text-[#3D322C] block">
                  🔗 {lang === 'th' ? 'ลิงก์ซิงค์ฐานข้อมูล / Google Sheet ขององค์กร (POST JSON)' : 'Organization Google Sheet Webhook URL (POST JSON)'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={webhookInput}
                    onChange={(e) => setWebhookInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 rounded-xl border border-[#EBD8C3] bg-white px-3 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ syncWebhookUrl: webhookInput.trim() });
                      onShowAlert({
                        icon: '🔗',
                        title: lang === 'th' ? 'บันทึกลิงก์เชื่อมต่อ Google Sheet แล้ว' : 'Sync URL Saved',
                        message: webhookInput.trim() || (lang === 'th' ? 'ล้างลิงก์เรียบร้อยแล้ว' : 'Cleared.'),
                        tone: 'mint',
                      });
                    }}
                    className="rounded-xl bg-[#3D322C] text-white px-4 py-2 font-bold cursor-pointer"
                  >
                    {lang === 'th' ? 'บันทึก' : 'Save'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="font-bold text-[#3D322C] block">
                  📸 {lang === 'th' ? 'โฟลเดอร์ Google Drive ขององค์กร (เก็บรูป/เอกสาร)' : 'Organization Google Drive Folder URL'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={returnDriveInput}
                    onChange={(e) => setReturnDriveInput(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="flex-1 rounded-xl border border-[#EBD8C3] bg-white px-3 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ returnHomeDriveUrl: returnDriveInput.trim() });
                      onShowAlert({
                        icon: '📸',
                        title: lang === 'th' ? 'บันทึกลิงก์โฟลเดอร์ Google Drive แล้ว' : 'Drive URL Saved',
                        message: returnDriveInput.trim() || (lang === 'th' ? 'ล้างลิงก์เรียบร้อยแล้ว' : 'Cleared.'),
                        tone: 'mint',
                      });
                    }}
                    className="rounded-xl bg-[#3D322C] text-white px-4 py-2 font-bold cursor-pointer"
                  >
                    {lang === 'th' ? 'บันทึก' : 'Save'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="font-bold text-[#3D322C] block">
                  🔐 {lang === 'th' ? 'ตั้งค่ารหัสผ่านโหมดผู้สร้าง (2 รหัส)' : 'Creator Access PINs (2 Codes)'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={4}
                    value={creatorPin1}
                    onChange={(e) => setCreatorPin1(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-24 rounded-xl border border-[#EBD8C3] bg-white px-3 py-2 text-center font-mono font-bold"
                  />
                  <input
                    type="text"
                    maxLength={4}
                    value={creatorPin2}
                    onChange={(e) => setCreatorPin2(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-24 rounded-xl border border-[#EBD8C3] bg-white px-3 py-2 text-center font-mono font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!/^\d{4}$/.test(creatorPin1) || !/^\d{4}$/.test(creatorPin2)) {
                        onShowAlert({
                          icon: '⚠️',
                          title: 'PIN ต้องเป็นตัวเลข 4 หลัก',
                          message: 'กรุณาใส่รหัสตัวเลข 4 หลักทั้ง 2 ช่อง',
                          tone: 'yellow',
                        });
                        return;
                      }
                      if (creatorPin1 === creatorPin2) {
                        onShowAlert({
                          icon: '⚠️',
                          title: lang === 'th' ? 'รหัส 2 ช่องห้ามซ้ำกัน' : 'PINs Must Differ',
                          message: lang === 'th' ? 'กรุณาตั้งรหัสลับทั้ง 2 รหัสให้แตกต่างกัน' : 'Please use two different 4-digit PINs.',
                          tone: 'yellow',
                        });
                        return;
                      }
                      const c1 = findPinConflict(creatorPin1, state.members, []);
                      const c2 = findPinConflict(creatorPin2, state.members, []);
                      if (c1.conflict || c2.conflict) {
                        const who = c1.conflict ? c1.conflictOwnerLabel : c2.conflictOwnerLabel;
                        onShowAlert({
                          icon: '⚠️',
                          title: lang === 'th' ? 'รหัสชนกับสมาชิกในบ้าน!' : 'PIN Collides with Member!',
                          message:
                            lang === 'th'
                              ? `รหัสนี้ถูกใช้งานโดย ${who} อยู่แล้ว กรุณาใช้รหัสอื่น`
                              : `PIN collides with ${who}.`,
                          tone: 'pink',
                        });
                        return;
                      }
                      onUpdateSettings({ creatorPins: [creatorPin1, creatorPin2] });
                      onShowAlert({
                        icon: '🔐',
                        title: lang === 'th' ? 'อัปเดตรหัสผ่านแล้ว' : 'Creator PINs Updated',
                        message: lang === 'th' ? 'บันทึกรหัสผ่านโหมดผู้สร้างเรียบร้อยแล้ว' : 'Creator PINs updated successfully.',
                        tone: 'mint',
                      });
                    }}
                    className="rounded-xl bg-[#3D322C] text-white px-4 py-2 font-bold cursor-pointer"
                  >
                    {lang === 'th' ? 'อัปเดต PIN' : 'Update'}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => downloadJsonBackup(state)}
                className="min-h-[44px] rounded-2xl bg-[#FFF5BA] hover:bg-[#FCEB8E] border border-[#F4DB73] px-5 py-2 text-sm font-bold text-[#3D322C] cursor-pointer"
              >
                💾 {lang === 'th' ? 'ดาวน์โหลดไฟล์สำรองข้อมูล (.json)' : 'Download Backup (.json)'}
              </button>

              <button
                type="button"
                onClick={async () => {
                  if (!state.settings.syncWebhookUrl?.trim()) {
                    onShowAlert({
                      icon: '⚠️',
                      title: lang === 'th' ? 'ยังไม่ได้ใส่ลิงก์ Google Sheet' : 'No Sync URL Configured',
                      message:
                        lang === 'th'
                          ? 'กรุณานำลิงก์ Web App URL จาก Google Sheet ขององค์กรมาวางในช่องด้านบนและกด "บันทึก" ก่อนค่ะ'
                          : 'Please save your organization Google Sheet Web App URL above first.',
                      tone: 'yellow',
                    });
                    return;
                  }
                  await onManualSync();
                  onShowAlert({
                    icon: '📤',
                    title: lang === 'th' ? 'ทดสอบส่งเข้า Google Sheet แล้ว!' : 'Sync Dispatched!',
                    message:
                      lang === 'th'
                        ? 'ส่งข้อมูลแบบ POST (JSON) ไปยัง Google Sheet ที่ตั้งค่าไว้เรียบร้อยแล้ว กรุณาตรวจเช็กแท็บ Logs ในชีตของคุณค่ะ'
                        : 'POST (JSON) sync request dispatched to configured Google Sheet URL.',
                    tone: 'blue',
                  });
                }}
                className="min-h-[44px] rounded-2xl bg-[#DCEEF8] hover:bg-[#C6E2F3] border border-[#BEDBF0] px-5 py-2 text-sm font-bold text-[#28445A] cursor-pointer"
              >
                📤 {lang === 'th' ? 'ทดสอบส่งเข้า Google Sheet ทันที (POST JSON)' : 'Test Sync to Google Sheet (POST JSON)'}
              </button>

              <label className="inline-flex items-center gap-2 rounded-2xl bg-[#FADADD]/60 px-4 py-2.5 text-sm font-bold text-[#3D322C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.settings.isPublicHolidayToday}
                  onChange={(e) => onUpdateSettings({ isPublicHolidayToday: e.target.checked })}
                  className="h-4 w-4 accent-[#3D322C]"
                />
                <span>🏖️ {lang === 'th' ? 'กำหนดให้วันนี้เป็นวันหยุดนักขัตฤกษ์ (ปลดล็อกชุดใส่เที่ยว)' : 'Mark Today as Public Holiday'}</span>
              </label>

              <div className="inline-flex items-center gap-2 rounded-2xl bg-[#EFE8FC]/80 border border-[#C8B7EB] px-4 py-2 text-sm font-bold text-[#3E2B63]">
                <span>🎊 {lang === 'th' ? 'โหมดเทศกาล:' : 'Festival Mode:'}</span>
                <select
                  value={state.settings.activeFestivalOverride ?? 'auto'}
                  onChange={(e) =>
                    onUpdateSettings({
                      activeFestivalOverride: e.target.value as FestivalId | 'auto' | 'none',
                    })
                  }
                  className="rounded-xl border border-[#C8B7EB] bg-white px-2.5 py-1 text-xs font-bold text-[#3D322C]"
                >
                  <option value="auto">
                    🤖 {lang === 'th' ? 'อัตโนมัติตามวันเทศกาลจริง (แนะนำ)' : 'Auto by Calendar (Recommended)'}
                  </option>
                  {FESTIVAL_CATALOG.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.emoji} {lang === 'th' ? `${f.nameTh} (${f.dateWindowTh})` : `${f.nameEn} (${f.dateWindowEn})`}
                    </option>
                  ))}
                  <option value="none">
                    ⛔ {lang === 'th' ? 'ปิดโหมดเทศกาลชั่วคราว' : 'Disable Festival Mode'}
                  </option>
                </select>
              </div>
            </div>
          </>
        )}
      </section>

      {/* 7. Real-time Cloud Sync & 1-Click LINE Executive Digest */}
      <CloudSyncBanner
        cloudUser={cloudUser}
        cloudSyncing={cloudSyncing}
        cloudSyncError={cloudSyncError}
        state={state}
        now={now}
        lang={lang}
        onForceSeedCloud={onForceSeedCloud}
        onPullFromCloud={onPullFromCloud}
        onUpdateAllowedEmails={(nextEmails) => onUpdateSettings({ allowedEmails: nextEmails })}
        onShowAlert={onShowAlert}
        collapsed={Boolean(hiddenSections.cloud)}
        onToggleCollapse={() => toggleSection('cloud')}
      />

      <TimestampCameraModal
        open={timestampGalleryOpen}
        kids={state.members.filter((m) => m.role === 'kid')}
        kidsWithoutPhoneIds={state.settings.kidsWithoutPhoneIds ?? []}
        staffPins={staffPins}
        now={now}
        lang={lang}
        orgName={orgName}
        todayPhotos={todayTimestampPhotos}
        allPhotos={state.returnHomePhotos ?? []}
        returnHomeDriveUrl={state.settings.returnHomeDriveUrl}
        syncWebhookUrl={state.settings.syncWebhookUrl}
        staffCreatorUnlocked={!readOnly}
        initialTab="gallery"
        onSavePhoto={(photo) => {
          if (!readOnly) onSaveReturnHomePhoto?.(photo);
        }}
        onDeletePhoto={readOnly ? undefined : onDeleteReturnHomePhoto}
        onClose={() => setTimestampGalleryOpen(false)}
        onShowAlert={onShowAlert}
      />
    </div>
  );
};
