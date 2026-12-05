import { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { INITIAL_APP_STATE, LEGACY_KID_PIN_MIGRATIONS } from '../data/initialData';
import { CloudUser, getSupabaseConfigError, supabase } from '../supabase';
import {
  Announcement,
  AppSettings,
  AppState,
  CustomQuickCommand,
  DeedRedemption,
  FriendVisitRequest,
  GoldenPoolLog,
  KindnessCard,
  KitchenVerificationLog,
  LinkedKidSession,
  LostFoundItem,
  Member,
  MysteryBoardEvent,
  OutingTrip,
  PrivateCareMessage,
  ReturnHomePhoto,
  SecretPoll,
  ShopItem,
  SickReport,
  SnackBill,
  StaffLeaveRecord,
  SupplyRequest,
  WeeklyActivityLog,
} from '../types/barnhem';
import { pruneWeeklyActivityLogs } from '../utils/activityLogRetention';
import { sanitizeSaturdayLatePenaltyPoll } from '../utils/expressKiosk';
import {
  migrateFreeDayFridayToSaturday,
  migrateHolidayAfternoonPhoneCommand,
  migrateYoungerSchoolWatMueangMaiCommand,
} from '../utils/loginCommandsPreset';

export const MASTER_ADMIN_EMAIL = 'barnhem.tscf@gmail.com';
export const DEFAULT_ORG_ID = 'barnhem_main';

export const TABLE_BARNHEM_MEMBERS = 'barnhem_members';
export const TABLE_BARNHEM_REWARDS = 'barnhem_rewards';
export const TABLE_BARNHEM_SICK_REPORTS = 'barnhem_sick_reports';
export const TABLE_BARNHEM_SNACK_BILLS = 'barnhem_snack_bills';
export const TABLE_BARNHEM_SUPPLY_REQUESTS = 'barnhem_supply_requests';
export const TABLE_BARNHEM_SETTINGS = 'barnhem_settings';
export const TABLE_BARNHEM_AUDIT_LOGS = 'barnhem_audit_logs';

export const MAIN_SETTINGS_ROW_ID = 'main';

// Exact SQL column names (letter-for-letter)
export interface BarnhemMemberRow {
  id: string;
  data: Record<string, unknown>;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BarnhemRewardRow {
  id: string;
  data: Record<string, unknown>;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BarnhemSickReportRow {
  id: string;
  data: Record<string, unknown>;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BarnhemSnackBillRow {
  id: string;
  data: Record<string, unknown>;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BarnhemSupplyRequestRow {
  id: string;
  data: Record<string, unknown>;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BarnhemSettingsRow {
  id: string;
  data: Record<string, unknown>;
  allowed_emails: string[];
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

type JsonRowTable =
  | typeof TABLE_BARNHEM_MEMBERS
  | typeof TABLE_BARNHEM_REWARDS
  | typeof TABLE_BARNHEM_SICK_REPORTS
  | typeof TABLE_BARNHEM_SNACK_BILLS
  | typeof TABLE_BARNHEM_SUPPLY_REQUESTS;

type RewardRecordType = 'shop_item' | 'deed_redemption' | 'golden_pool_log' | 'kindness_card';

type SettingsRecordType =
  | 'announcement'
  | 'poll'
  | 'trip'
  | 'private_message'
  | 'kitchen_log'
  | 'lost_found'
  | 'friend_visit'
  | 'staff_leave'
  | 'weekly_activity_log'
  | 'return_home_photo'
  | 'mystery_board';

const BASE_ROW_COLUMNS = 'id, data, created_by, updated_by, created_at, updated_at';
const SETTINGS_ROW_COLUMNS =
  'id, data, allowed_emails, created_by, updated_by, created_at, updated_at';

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export function normalizeEmail(email: string | undefined | null): string {
  return (email ?? '').trim().toLowerCase();
}

export function isMasterAdminEmail(email: string | undefined | null): boolean {
  return normalizeEmail(email) === MASTER_ADMIN_EMAIL.toLowerCase();
}

function collectMemberLinkedEmails(members: Member[]): string[] {
  const set = new Set<string>();
  for (const m of members) {
    const clean = normalizeEmail(m.linkedEmail);
    if (clean && clean.includes('@')) {
      set.add(clean);
    }
  }
  return Array.from(set).sort();
}

export function buildMergedAllowedEmails(
  settings: AppSettings,
  members: Member[],
  currentUserEmail?: string | null
): string[] {
  const set = new Set<string>([MASTER_ADMIN_EMAIL.toLowerCase()]);
  for (const raw of settings.allowedEmails ?? []) {
    const clean = normalizeEmail(raw);
    if (clean && clean.includes('@')) set.add(clean);
  }
  for (const linked of collectMemberLinkedEmails(members)) {
    set.add(linked);
  }
  const actor = normalizeEmail(currentUserEmail);
  if (actor && actor.includes('@') && set.has(actor)) {
    set.add(actor);
  }
  return Array.from(set);
}

function requireSupabaseClient() {
  if (!supabase) {
    throw new Error(
      getSupabaseConfigError('th') ||
        'ยังไม่ได้ตั้งค่าคีย์เชื่อมต่อ Supabase (EXTERNAL_SUPABASE_ANON_KEY) ค่ะ'
    );
  }
  return supabase;
}

function formatSupabaseError(
  table: string,
  operation: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE' | 'RPC',
  err: { message: string; code?: string; details?: string; hint?: string }
): Error {
  const codePart = err.code ? ` [${err.code}]` : '';
  const detailPart = err.details ? ` (${err.details})` : '';
  return new Error(`Supabase ${operation} ${table}${codePart}: ${err.message}${detailPart}`);
}

function serializeMemberData(member: Member): Record<string, unknown> {
  const cleanEmail = normalizeEmail(member.linkedEmail).slice(0, 200);
  const safePersonalDrive =
    typeof member.personalDriveUrl === 'string'
      ? member.personalDriveUrl.slice(0, 500)
      : undefined;
  const safeRestrictedDocs =
    typeof member.restrictedDocsUrl === 'string'
      ? member.restrictedDocsUrl.slice(0, 500)
      : undefined;
  const safeStage =
    typeof member.activeCoverStage === 'number'
      ? Math.min(7, Math.max(1, Math.round(member.activeCoverStage)))
      : 1;
  const safeGroup =
    member.group === 1 || member.group === 2 || member.group === 3 ? member.group : null;

  return stripUndefined({
    id: member.id,
    role: member.role,
    group: safeGroup,
    nickname: (member.nickname || member.id).slice(0, 64),
    fullName: (member.fullName || member.nickname || member.id).slice(0, 140),
    gender: member.gender === 'F' ? 'F' : member.gender === 'U' ? 'U' : 'M',
    pin: String(member.pin || '0000').slice(0, 8),
    emoji: (member.emoji || '🌟').slice(0, 16),
    stars: Math.round(Math.max(0, Number(member.stars) || 0) * 100) / 100,
    personalDriveUrl: safePersonalDrive,
    restrictedDocsUrl: safeRestrictedDocs,
    activeCoverStage: safeStage,
    unlockedCoverStages: Array.isArray(member.unlockedCoverStages)
      ? member.unlockedCoverStages.slice(0, 7)
      : [1],
    collectedSceneItems: Array.isArray(member.collectedSceneItems)
      ? member.collectedSceneItems.slice(0, 100)
      : [],
    ownedShopItemIds: Array.isArray(member.ownedShopItemIds)
      ? member.ownedShopItemIds.slice(0, 200)
      : [],
    avatar: member.avatar,
    pet: member.pet ?? null,
    mySpace: member.mySpace,
    healthProfile: member.healthProfile,
    streak: member.streak,
    customHouseChore:
      typeof member.customHouseChore === 'string'
        ? member.customHouseChore.slice(0, 160)
        : null,
    allowance: member.allowance ?? null,
    penalty: member.penalty,
    kitchenDuty: member.kitchenDuty,
    daily: member.daily,
    starHistory: (member.starHistory ?? []).slice(0, 25),
    teamStarLedger: member.teamStarLedger ? stripUndefined(member.teamStarLedger) : null,
    linkedEmail: cleanEmail,
    emailLoginBonusClaimed: Boolean(member.emailLoginBonusClaimed),
    birthMonth:
      typeof member.birthMonth === 'number' && Number.isFinite(member.birthMonth)
        ? Math.min(12, Math.max(1, Math.round(member.birthMonth)))
        : null,
    birthDay:
      typeof member.birthDay === 'number' && Number.isFinite(member.birthDay)
        ? Math.min(31, Math.max(1, Math.round(member.birthDay)))
        : null,
    birthYear:
      typeof member.birthYear === 'number' && Number.isFinite(member.birthYear)
        ? Math.round(member.birthYear)
        : null,
    birthdayCake: member.birthdayCake ? stripUndefined(member.birthdayCake) : null,
  });
}

function deserializeMemberRow(row: BarnhemMemberRow): Member {
  const d = (row.data ?? {}) as Record<string, unknown>;
  const localId = typeof d.id === 'string' && d.id ? d.id : row.id;
  const rawNickname = typeof d.nickname === 'string' ? d.nickname : '';
  const rawPin = typeof d.pin === 'string' ? d.pin : '';
  const pinMig = LEGACY_KID_PIN_MIGRATIONS[localId];
  const migratedPin = pinMig && rawPin === pinMig.oldPin ? pinMig.newPin : rawPin;
  const migratedNickname =
    localId === 's7' && (rawPin === '2965' || migratedPin === '2279') && rawNickname === 'ฟา'
      ? 'ฟ้า'
      : rawNickname;

  return {
    ...(d as unknown as Member),
    id: localId,
    nickname: migratedNickname,
    pin: migratedPin,
    group: d.group === null ? undefined : (d.group as Member['group']),
    pet: d.pet === null ? undefined : (d.pet as Member['pet']),
    allowance: d.allowance === null ? undefined : (d.allowance as Member['allowance']),
    customHouseChore:
      typeof d.customHouseChore === 'string' ? d.customHouseChore : undefined,
    teamStarLedger:
      d.teamStarLedger && typeof d.teamStarLedger === 'object' && !Array.isArray(d.teamStarLedger)
        ? (d.teamStarLedger as Member['teamStarLedger'])
        : undefined,
    linkedEmail:
      typeof d.linkedEmail === 'string' && d.linkedEmail.trim()
        ? d.linkedEmail.trim().toLowerCase()
        : undefined,
    emailLoginBonusClaimed: Boolean(d.emailLoginBonusClaimed),
    birthMonth:
      typeof d.birthMonth === 'number' && Number.isFinite(d.birthMonth) ? d.birthMonth : undefined,
    birthDay:
      typeof d.birthDay === 'number' && Number.isFinite(d.birthDay) ? d.birthDay : undefined,
    birthYear:
      typeof d.birthYear === 'number' && Number.isFinite(d.birthYear) ? d.birthYear : undefined,
    birthdayCake:
      d.birthdayCake && typeof d.birthdayCake === 'object' && !Array.isArray(d.birthdayCake)
        ? (d.birthdayCake as Member['birthdayCake'])
        : undefined,
  };
}

function serializeSettingsData(settings: AppSettings): Record<string, unknown> {
  return stripUndefined({
    syncWebhookUrl: settings.syncWebhookUrl || '',
    returnHomeDriveUrl: settings.returnHomeDriveUrl || '',
    creatorPins: settings.creatorPins,
    isPublicHolidayToday: Boolean(settings.isPublicHolidayToday),
    simulatedTimeIso: settings.simulatedTimeIso ?? null,
    tutorMaxStarsPerKidPerDay: Math.min(
      10,
      Math.max(0, Number(settings.tutorMaxStarsPerKidPerDay ?? 10))
    ),
    activeFestivalOverride: settings.activeFestivalOverride ?? 'auto',
    dailyAllowanceThb: Math.min(500, Math.max(10, Math.round(Number(settings.dailyAllowanceThb ?? 70)))),
    schoolDaysPerWeek: Math.min(7, Math.max(1, Math.round(Number(settings.schoolDaysPerWeek ?? 5)))),
    early15MinBonusStars: Math.min(
      20,
      Math.max(0, Math.round(Number(settings.early15MinBonusStars ?? 1)))
    ),
    starToCoinStars: Math.min(500, Math.max(1, Math.round(Number(settings.starToCoinStars ?? 30)))),
    starToCoinThb: Math.min(200, Math.max(1, Math.round(Number(settings.starToCoinThb ?? 5)))),
    lastWeeklyClearedAt: settings.lastWeeklyClearedAt ?? null,
    useOwnStorageOnly: Boolean(settings.useOwnStorageOnly),
    enableCoinsAndPiggyBank: Boolean(settings.enableCoinsAndPiggyBank),
    showHomeAnnouncementBox: settings.showHomeAnnouncementBox !== false,
    enableSelfieCheckIn0008: Boolean(settings.enableSelfieCheckIn0008),
    showMysteryBoard: Boolean(settings.showMysteryBoard),
    ...(settings.organizationPreset ? { organizationPreset: settings.organizationPreset } : {}),
    ...(Array.isArray(settings.automationAddons)
      ? { automationAddons: settings.automationAddons.slice(0, 10) }
      : {}),
    ...(Array.isArray(settings.customQuickCommands)
      ? { customQuickCommands: stripUndefined(settings.customQuickCommands.slice(0, 20)) }
      : {}),
    ...(settings.timedCommandSchedule && typeof settings.timedCommandSchedule === 'object'
      ? { timedCommandSchedule: stripUndefined(settings.timedCommandSchedule) }
      : {}),
    ...(typeof settings.homeworkCurfewMins === 'number'
      ? {
          homeworkCurfewMins: Math.min(
            1439,
            Math.max(0, Math.round(settings.homeworkCurfewMins))
          ),
        }
      : {}),
    ...(Array.isArray(settings.kidsWithoutPhoneIds)
      ? {
          kidsWithoutPhoneIds: settings.kidsWithoutPhoneIds
            .filter((x): x is string => typeof x === 'string')
            .slice(0, 100),
        }
      : {}),
    allowPhoneKidsLogin: settings.allowPhoneKidsLogin !== false,
    ...(Array.isArray(settings.allowedKidLoginIds)
      ? {
          allowedKidLoginIds: settings.allowedKidLoginIds
            .filter((x): x is string => typeof x === 'string')
            .slice(0, 100),
        }
      : {}),
    ...(settings.commandPermissions && typeof settings.commandPermissions === 'object'
      ? { commandPermissions: stripUndefined(settings.commandPermissions) }
      : {}),
    ...(Array.isArray(settings.customPenaltyPresets)
      ? {
          customPenaltyPresets: settings.customPenaltyPresets
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((x) => x.trim().slice(0, 120))
            .slice(0, 30),
        }
      : {}),
    ...(typeof settings.kidAwaySecretCode === 'string'
      ? { kidAwaySecretCode: settings.kidAwaySecretCode.trim().slice(0, 8) }
      : {}),
    ...(settings.kidAwaySecretDateKey !== undefined
      ? {
          kidAwaySecretDateKey: settings.kidAwaySecretDateKey
            ? String(settings.kidAwaySecretDateKey).slice(0, 16)
            : null,
        }
      : {}),
    ...(settings.kidAwaySchedules && typeof settings.kidAwaySchedules === 'object'
      ? { kidAwaySchedules: stripUndefined(settings.kidAwaySchedules) }
      : {}),
    ...(settings.weekendLatePenaltyPreset
      ? { weekendLatePenaltyPreset: settings.weekendLatePenaltyPreset }
      : {}),
    ...(settings.youngerSchoolWatMueangMaiMigrated
      ? { youngerSchoolWatMueangMaiMigrated: true }
      : {}),
    ...(settings.teamStarConfig && typeof settings.teamStarConfig === 'object'
      ? { teamStarConfig: stripUndefined(settings.teamStarConfig) }
      : {}),
  });
}

function deserializeSettingsRow(row: BarnhemSettingsRow): AppSettings {
  const raw = (row.data ?? {}) as Record<string, unknown>;
  const d =
    raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings)
      ? (raw.settings as Record<string, unknown>)
      : raw;

  const allowedEmails = Array.isArray(row.allowed_emails)
    ? Array.from(
        new Set([
          MASTER_ADMIN_EMAIL.toLowerCase(),
          ...row.allowed_emails
            .filter((x): x is string => typeof x === 'string')
            .map((x) => normalizeEmail(x))
            .filter((x) => x.includes('@')),
        ])
      )
    : [MASTER_ADMIN_EMAIL.toLowerCase()];

  const rawSettings: AppSettings = {
    syncWebhookUrl:
      typeof d.syncWebhookUrl === 'string'
        ? d.syncWebhookUrl
        : INITIAL_APP_STATE.settings.syncWebhookUrl,
    returnHomeDriveUrl:
      typeof d.returnHomeDriveUrl === 'string'
        ? d.returnHomeDriveUrl
        : INITIAL_APP_STATE.settings.returnHomeDriveUrl,
    creatorPins: Array.isArray(d.creatorPins)
      ? (d.creatorPins as string[])
      : INITIAL_APP_STATE.settings.creatorPins,
    allowedEmails,
    isPublicHolidayToday: Boolean(d.isPublicHolidayToday),
    simulatedTimeIso: typeof d.simulatedTimeIso === 'string' ? d.simulatedTimeIso : null,
    tutorMaxStarsPerKidPerDay:
      typeof d.tutorMaxStarsPerKidPerDay === 'number'
        ? Math.min(10, Math.max(0, d.tutorMaxStarsPerKidPerDay))
        : 10,
    activeFestivalOverride:
      typeof d.activeFestivalOverride === 'string'
        ? (d.activeFestivalOverride as AppSettings['activeFestivalOverride'])
        : 'auto',
    dailyAllowanceThb: typeof d.dailyAllowanceThb === 'number' ? d.dailyAllowanceThb : 70,
    schoolDaysPerWeek: typeof d.schoolDaysPerWeek === 'number' ? d.schoolDaysPerWeek : 5,
    early15MinBonusStars:
      typeof d.early15MinBonusStars === 'number' ? d.early15MinBonusStars : 1,
    starToCoinStars: typeof d.starToCoinStars === 'number' ? d.starToCoinStars : 30,
    starToCoinThb: typeof d.starToCoinThb === 'number' ? d.starToCoinThb : 5,
    lastWeeklyClearedAt:
      typeof d.lastWeeklyClearedAt === 'string' ? d.lastWeeklyClearedAt : null,
    useOwnStorageOnly: Boolean(d.useOwnStorageOnly),
    enableCoinsAndPiggyBank: Boolean(d.enableCoinsAndPiggyBank),
    showHomeAnnouncementBox:
      d.showHomeAnnouncementBox === undefined ? true : Boolean(d.showHomeAnnouncementBox),
    enableSelfieCheckIn0008: Boolean(d.enableSelfieCheckIn0008),
    showMysteryBoard: Boolean(d.showMysteryBoard),
    organizationPreset:
      typeof d.organizationPreset === 'string'
        ? (d.organizationPreset as AppSettings['organizationPreset'])
        : undefined,
    automationAddons: Array.isArray(d.automationAddons)
      ? (d.automationAddons.filter(
          (x): x is NonNullable<AppSettings['automationAddons']>[number] => typeof x === 'string'
        ) as AppSettings['automationAddons'])
      : undefined,
    customQuickCommands: Array.isArray(d.customQuickCommands)
      ? (d.customQuickCommands.slice(0, 20) as CustomQuickCommand[])
      : undefined,
    timedCommandSchedule:
      d.timedCommandSchedule &&
      typeof d.timedCommandSchedule === 'object' &&
      !Array.isArray(d.timedCommandSchedule)
        ? (d.timedCommandSchedule as AppSettings['timedCommandSchedule'])
        : undefined,
    homeworkCurfewMins:
      typeof d.homeworkCurfewMins === 'number'
        ? Math.min(1439, Math.max(0, Math.round(d.homeworkCurfewMins)))
        : undefined,
    kidsWithoutPhoneIds: Array.isArray(d.kidsWithoutPhoneIds)
      ? d.kidsWithoutPhoneIds.filter((x): x is string => typeof x === 'string').slice(0, 100)
      : undefined,
    allowPhoneKidsLogin:
      d.allowPhoneKidsLogin === undefined ? true : Boolean(d.allowPhoneKidsLogin),
    allowedKidLoginIds: Array.isArray(d.allowedKidLoginIds)
      ? d.allowedKidLoginIds.filter((x): x is string => typeof x === 'string').slice(0, 100)
      : undefined,
    commandPermissions:
      d.commandPermissions &&
      typeof d.commandPermissions === 'object' &&
      !Array.isArray(d.commandPermissions)
        ? (d.commandPermissions as AppSettings['commandPermissions'])
        : undefined,
    customPenaltyPresets: Array.isArray(d.customPenaltyPresets)
      ? d.customPenaltyPresets.filter((x): x is string => typeof x === 'string').slice(0, 30)
      : undefined,
    weekendLatePenaltyPreset:
      d.weekendLatePenaltyPreset === 'weekend_late_no_freeday_no_711'
        ? 'weekend_late_no_freeday_no_711'
        : d.weekendLatePenaltyPreset === 'weekend_late_no_phone_no_711'
        ? 'weekend_late_no_phone_no_711'
        : undefined,
    kidAwaySecretCode:
      typeof d.kidAwaySecretCode === 'string' ? d.kidAwaySecretCode.slice(0, 8) : undefined,
    kidAwaySecretDateKey:
      typeof d.kidAwaySecretDateKey === 'string'
        ? d.kidAwaySecretDateKey.slice(0, 16)
        : null,
    kidAwaySchedules:
      d.kidAwaySchedules &&
      typeof d.kidAwaySchedules === 'object' &&
      !Array.isArray(d.kidAwaySchedules)
        ? (d.kidAwaySchedules as AppSettings['kidAwaySchedules'])
        : undefined,
    youngerSchoolWatMueangMaiMigrated: Boolean(d.youngerSchoolWatMueangMaiMigrated),
    teamStarConfig:
      d.teamStarConfig && typeof d.teamStarConfig === 'object' && !Array.isArray(d.teamStarConfig)
        ? (d.teamStarConfig as AppSettings['teamStarConfig'])
        : undefined,
  };

  const { settings: storePhoneMigrated } = migrateHolidayAfternoonPhoneCommand(
    rawSettings,
    INITIAL_APP_STATE.members
  );
  const { settings: freeDayMigrated } = migrateFreeDayFridayToSaturday(storePhoneMigrated);
  const { settings: finalSettings } = migrateYoungerSchoolWatMueangMaiCommand(
    freeDayMigrated,
    INITIAL_APP_STATE.members
  );
  return finalSettings;
}

function isWithinRecentDays(isoOrDateKey: string | undefined, maxDays = 8): boolean {
  if (!isoOrDateKey) return true;
  const parsed = Date.parse(
    isoOrDateKey.length === 10 ? `${isoOrDateKey}T00:00:00Z` : isoOrDateKey
  );
  if (Number.isNaN(parsed)) return true;
  const cutoffMs = Date.now() - maxDays * 24 * 60 * 60 * 1000;
  return parsed >= cutoffMs;
}

function buildRewardsRowsMap(state: AppState): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  const put = <T extends { id: string }>(recordType: RewardRecordType, list: T[]) => {
    for (const item of list) {
      map.set(`${recordType}__${item.id}`, {
        recordType,
        payload: stripUndefined(item as unknown as Record<string, unknown>),
      });
    }
  };
  put('shop_item', state.shopItems ?? []);
  put(
    'deed_redemption',
    (state.deedRedemptions ?? []).filter(
      (d) => d.status !== 'approved' || isWithinRecentDays(d.createdAt, 14)
    )
  );
  put(
    'golden_pool_log',
    (state.goldenPoolLogs ?? []).filter((g) => isWithinRecentDays(g.createdAt, 14))
  );
  put(
    'kindness_card',
    (state.kindnessCards ?? []).filter((c) => isWithinRecentDays(c.createdAt, 14))
  );
  return map;
}

function buildSickReportsRowsMap(state: AppState): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  for (const r of state.sickReports ?? []) {
    if (!r.resolved || isWithinRecentDays(r.reportedAt, 8)) {
      map.set(r.id, stripUndefined(r as unknown as Record<string, unknown>));
    }
  }
  return map;
}

function buildSnackBillsRowsMap(state: AppState): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  for (const b of state.snackBills ?? []) {
    if (isWithinRecentDays(b.createdAt, 8)) {
      map.set(b.id, stripUndefined(b as unknown as Record<string, unknown>));
    }
  }
  return map;
}

function buildSupplyRequestsRowsMap(state: AppState): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  for (const s of state.supplyRequests ?? []) {
    const keep =
      s.entryType === 'receipt'
        ? isWithinRecentDays(s.createdAt, 60)
        : s.status !== 'delivered' || isWithinRecentDays(s.createdAt, 14);
    if (keep) {
      map.set(s.id, stripUndefined(s as unknown as Record<string, unknown>));
    }
  }
  return map;
}

function buildSettingsRecordsMap(state: AppState): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  const put = <T extends { id: string }>(recordType: SettingsRecordType, list: T[] | undefined) => {
    for (const item of list ?? []) {
      map.set(`${recordType}__${item.id}`, {
        recordType,
        payload: stripUndefined(item as unknown as Record<string, unknown>),
      });
    }
  };
  put('announcement', state.announcements);
  put('poll', state.polls);
  put('trip', state.trips);
  put(
    'private_message',
    (state.privateMessages ?? []).filter((m) => isWithinRecentDays(m.createdAt, 14))
  );
  put(
    'kitchen_log',
    (state.kitchenLogs ?? []).filter((k) => isWithinRecentDays(k.verifiedAt, 8))
  );
  put(
    'lost_found',
    (state.lostFoundItems ?? []).filter(
      (i) => i.status !== 'claimed' || isWithinRecentDays(i.createdAt, 14)
    )
  );
  put(
    'friend_visit',
    (state.friendVisits ?? []).filter((f) => isWithinRecentDays(f.createdAt, 8))
  );
  put(
    'staff_leave',
    (state.staffLeaves ?? []).filter((l) => isWithinRecentDays(l.dateKey, 14))
  );
  put(
    'weekly_activity_log',
    (state.weeklyActivityLogs ?? []).filter((w) => isWithinRecentDays(w.createdAt, 7))
  );
  put(
    'return_home_photo',
    (state.returnHomePhotos ?? [])
      .filter((p) => isWithinRecentDays(p.capturedAt, 3))
      .slice(0, 30)
  );
  put('mystery_board', (state.mysteryBoards ?? []).slice(0, 80));
  return map;
}

function parseMembersRows(rows: BarnhemMemberRow[]): Member[] {
  const list = rows.map(deserializeMemberRow);
  const initialOrder = new Map(INITIAL_APP_STATE.members.map((m, idx) => [m.id, idx]));
  list.sort((a, b) => (initialOrder.get(a.id) ?? 999) - (initialOrder.get(b.id) ?? 999));
  return list;
}

function parseRewardsRows(rows: BarnhemRewardRow[]): Partial<AppState> {
  const shopItems: ShopItem[] = [];
  const deedRedemptions: DeedRedemption[] = [];
  const goldenPoolLogs: GoldenPoolLog[] = [];
  const kindnessCards: KindnessCard[] = [];

  for (const row of rows) {
    const raw = (row.data ?? {}) as Record<string, unknown>;
    const recordType = typeof raw.recordType === 'string' ? raw.recordType : '';
    const payload =
      raw.payload && typeof raw.payload === 'object'
        ? (raw.payload as Record<string, unknown>)
        : raw;

    if (recordType === 'shop_item' || row.id.startsWith('shop_item__')) {
      shopItems.push(payload as unknown as ShopItem);
    } else if (recordType === 'deed_redemption' || row.id.startsWith('deed_redemption__')) {
      deedRedemptions.push(payload as unknown as DeedRedemption);
    } else if (recordType === 'golden_pool_log' || row.id.startsWith('golden_pool_log__')) {
      goldenPoolLogs.push(payload as unknown as GoldenPoolLog);
    } else if (recordType === 'kindness_card' || row.id.startsWith('kindness_card__')) {
      const card = payload as unknown as KindnessCard;
      if (card?.id !== 'kind_welcome_1') kindnessCards.push(card);
    }
  }

  const byNewest = (a: { createdAt?: string }, b: { createdAt?: string }) =>
    (b.createdAt || '').localeCompare(a.createdAt || '');
  deedRedemptions.sort(byNewest);
  goldenPoolLogs.sort(byNewest);
  kindnessCards.sort(byNewest);

  const shopOrder = new Map(INITIAL_APP_STATE.shopItems.map((item, idx) => [item.id, idx]));
  const hasAnyMinimart = shopItems.some((item) => item.id?.startsWith('minimart_'));
  const effectiveShopItems = hasAnyMinimart
    ? shopItems
    : [
        ...INITIAL_APP_STATE.shopItems.filter((item) => item.id.startsWith('minimart_')),
        ...shopItems,
      ];
  effectiveShopItems.sort((a, b) => (shopOrder.get(a.id) ?? -1) - (shopOrder.get(b.id) ?? -1));

  return {
    deedRedemptions,
    goldenPoolLogs,
    kindnessCards,
    ...(effectiveShopItems.length > 0 ? { shopItems: effectiveShopItems } : {}),
  };
}

function parseSickReportRows(rows: BarnhemSickReportRow[]): SickReport[] {
  return rows
    .map((r) => (r.data ?? {}) as unknown as SickReport)
    .sort((a, b) => (b.reportedAt || '').localeCompare(a.reportedAt || ''));
}

function parseSnackBillRows(rows: BarnhemSnackBillRow[]): SnackBill[] {
  return rows
    .map((r) => (r.data ?? {}) as unknown as SnackBill)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

function parseSupplyRequestRows(rows: BarnhemSupplyRequestRow[]): SupplyRequest[] {
  return rows
    .map((r) => (r.data ?? {}) as unknown as SupplyRequest)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function upsertSupplyRequestToSupabase(
  req: SupplyRequest,
  userId?: string | null
): Promise<void> {
  const client = requireSupabaseClient();
  const payload = stripUndefined(req as unknown as Record<string, unknown>);
  const rowPayload: {
    id: string;
    data: Record<string, unknown>;
    created_by?: string;
    updated_by?: string;
  } = {
    id: req.id,
    data: payload,
    ...(userId ? { created_by: userId, updated_by: userId } : {}),
  };

  const { error: insertErr } = await client
    .from(TABLE_BARNHEM_SUPPLY_REQUESTS)
    .insert(rowPayload);

  if (!insertErr) return;

  if (insertErr.code === '23505') {
    const updatePayload: { data: Record<string, unknown>; updated_by?: string } = {
      data: payload,
      ...(userId ? { updated_by: userId } : {}),
    };
    const { error: updateErr } = await client
      .from(TABLE_BARNHEM_SUPPLY_REQUESTS)
      .update(updatePayload)
      .eq('id', req.id);
    if (updateErr) {
      throw formatSupabaseError(TABLE_BARNHEM_SUPPLY_REQUESTS, 'UPDATE', updateErr);
    }
    return;
  }

  throw formatSupabaseError(TABLE_BARNHEM_SUPPLY_REQUESTS, 'INSERT', insertErr);
}

export async function pullSupplyRequestsFromSupabase(): Promise<SupplyRequest[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from(TABLE_BARNHEM_SUPPLY_REQUESTS)
    .select(BASE_ROW_COLUMNS);
  if (error) {
    throw formatSupabaseError(TABLE_BARNHEM_SUPPLY_REQUESTS, 'SELECT', error);
  }
  return parseSupplyRequestRows((data ?? []) as BarnhemSupplyRequestRow[]);
}

export function subscribePublicSupplyRequests(
  onUpdate: (items: SupplyRequest[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  let cancelled = false;
  const rowsMap = new Map<string, BarnhemSupplyRequestRow>();

  const emit = () => {
    onUpdate(parseSupplyRequestRows(Array.from(rowsMap.values())));
  };

  const load = async () => {
    try {
      const { data, error } = await client
        .from(TABLE_BARNHEM_SUPPLY_REQUESTS)
        .select(BASE_ROW_COLUMNS);
      if (cancelled) return;
      if (error) {
        onError?.(formatSupabaseError(TABLE_BARNHEM_SUPPLY_REQUESTS, 'SELECT', error));
        return;
      }
      rowsMap.clear();
      for (const row of (data ?? []) as BarnhemSupplyRequestRow[]) {
        rowsMap.set(row.id, row);
      }
      emit();
    } catch (err) {
      if (!cancelled) onError?.(err);
    }
  };

  void load();

  const channel = client
    .channel(`barnhem_supply_requests_public_${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_SUPPLY_REQUESTS },
      (payload) => {
        if (cancelled) return;
        if (payload.eventType === 'DELETE') {
          const oldId = (payload.old as Partial<BarnhemSupplyRequestRow>)?.id;
          if (oldId) rowsMap.delete(oldId);
        } else {
          const row = payload.new as BarnhemSupplyRequestRow;
          if (row?.id) rowsMap.set(row.id, row);
        }
        emit();
      }
    )
    .subscribe();

  return () => {
    cancelled = true;
    void client.removeChannel(channel);
  };
}

function parseSettingsRecordRows(rows: BarnhemSettingsRow[]): Partial<AppState> {
  const announcements: Announcement[] = [];
  const polls: SecretPoll[] = [];
  const trips: OutingTrip[] = [];
  const privateMessages: PrivateCareMessage[] = [];
  const kitchenLogs: KitchenVerificationLog[] = [];
  const lostFoundItems: LostFoundItem[] = [];
  const friendVisits: FriendVisitRequest[] = [];
  const staffLeaves: StaffLeaveRecord[] = [];
  const weeklyActivityLogs: WeeklyActivityLog[] = [];
  const returnHomePhotos: ReturnHomePhoto[] = [];
  const mysteryBoards: MysteryBoardEvent[] = [];

  for (const row of rows) {
    if (row.id === MAIN_SETTINGS_ROW_ID) continue;
    const raw = (row.data ?? {}) as Record<string, unknown>;
    const recordType = typeof raw.recordType === 'string' ? raw.recordType : '';
    const payload =
      raw.payload && typeof raw.payload === 'object'
        ? (raw.payload as Record<string, unknown>)
        : raw;

    switch (recordType) {
      case 'announcement': {
        const ann = payload as unknown as Announcement;
        if (ann?.id !== 'ann_welcome' && !ann?.id?.startsWith('ann_welcome_')) {
          announcements.push(ann);
        }
        break;
      }
      case 'poll': {
        const rawPoll = payload as unknown as SecretPoll;
        if (rawPoll?.id !== 'poll_weekend_activity') {
          polls.push(sanitizeSaturdayLatePenaltyPoll(rawPoll).poll);
        }
        break;
      }
      case 'trip': {
        const trip = payload as unknown as OutingTrip;
        if (trip?.id !== 'trip_weekend_park') trips.push(trip);
        break;
      }
      case 'private_message':
        privateMessages.push(payload as unknown as PrivateCareMessage);
        break;
      case 'kitchen_log':
        kitchenLogs.push(payload as unknown as KitchenVerificationLog);
        break;
      case 'lost_found': {
        const lf = payload as unknown as LostFoundItem;
        if (lf?.id !== 'lf_bottle_demo') lostFoundItems.push(lf);
        break;
      }
      case 'friend_visit':
        friendVisits.push(payload as unknown as FriendVisitRequest);
        break;
      case 'staff_leave':
        staffLeaves.push(payload as unknown as StaffLeaveRecord);
        break;
      case 'weekly_activity_log':
        weeklyActivityLogs.push(payload as unknown as WeeklyActivityLog);
        break;
      case 'return_home_photo':
        returnHomePhotos.push(payload as unknown as ReturnHomePhoto);
        break;
      case 'mystery_board':
        mysteryBoards.push(payload as unknown as MysteryBoardEvent);
        break;
    }
  }

  const byNewest = (a: { createdAt?: string }, b: { createdAt?: string }) =>
    (b.createdAt || '').localeCompare(a.createdAt || '');
  announcements.sort(byNewest);
  polls.sort(byNewest);
  trips.sort(byNewest);
  privateMessages.sort(byNewest);
  lostFoundItems.sort(byNewest);
  friendVisits.sort(byNewest);
  staffLeaves.sort(byNewest);
  weeklyActivityLogs.sort(byNewest);
  mysteryBoards.sort((a, b) => {
    const dateCmp = (b.eventDateKey || '').localeCompare(a.eventDateKey || '');
    return dateCmp !== 0 ? dateCmp : byNewest(a, b);
  });
  kitchenLogs.sort((a, b) => (b.verifiedAt || '').localeCompare(a.verifiedAt || ''));
  returnHomePhotos.sort((a, b) => (b.capturedAt || '').localeCompare(a.capturedAt || ''));

  return {
    announcements,
    polls,
    trips,
    privateMessages,
    kitchenLogs,
    lostFoundItems,
    friendVisits,
    staffLeaves,
    weeklyActivityLogs: pruneWeeklyActivityLogs(weeklyActivityLogs, new Date()),
    returnHomePhotos,
    mysteryBoards,
  };
}

// Track known row IDs that actually exist in Supabase so diffing executes genuine INSERT vs UPDATE vs DELETE
async function syncJsonTableDiff(
  table: JsonRowTable,
  prevMap: Map<string, Record<string, unknown>>,
  nextMap: Map<string, Record<string, unknown>>,
  userId: string
): Promise<void> {
  const client = requireSupabaseClient();
  const toInsert: Array<{
    id: string;
    data: Record<string, unknown>;
    created_by: string;
    updated_by: string;
  }> = [];
  const toUpdate: Array<{ id: string; data: Record<string, unknown> }> = [];
  const toDeleteIds: string[] = [];

  for (const [id, nextData] of nextMap.entries()) {
    const prevData = prevMap.get(id);
    if (!prevData) {
      toInsert.push({
        id,
        data: nextData,
        created_by: userId,
        updated_by: userId,
      });
    } else if (JSON.stringify(prevData) !== JSON.stringify(nextData)) {
      toUpdate.push({ id, data: nextData });
    }
  }

  for (const prevId of prevMap.keys()) {
    if (!nextMap.has(prevId)) {
      toDeleteIds.push(prevId);
    }
  }

  if (toInsert.length > 0) {
    const CHUNK = 100;
    for (let i = 0; i < toInsert.length; i += CHUNK) {
      const chunk = toInsert.slice(i, i + CHUNK);
      const { error } = await client.from(table).insert(chunk);
      if (error) {
        if (error.code === '23505') {
          // Concurrent insert from another device — update those rows cleanly
          for (const item of chunk) {
            const { error: updErr } = await client
              .from(table)
              .update({ data: item.data, updated_by: userId })
              .eq('id', item.id);
            if (updErr) throw formatSupabaseError(table, 'UPDATE', updErr);
          }
        } else {
          throw formatSupabaseError(table, 'INSERT', error);
        }
      }
    }
  }

  for (const item of toUpdate) {
    const { data: updatedRows, error } = await client
      .from(table)
      .update({ data: item.data, updated_by: userId })
      .eq('id', item.id)
      .select('id');
    if (error) throw formatSupabaseError(table, 'UPDATE', error);
    if (!updatedRows || updatedRows.length === 0) {
      const { error: insErr } = await client.from(table).insert({
        id: item.id,
        data: item.data,
        created_by: userId,
        updated_by: userId,
      });
      if (insErr) throw formatSupabaseError(table, 'INSERT', insErr);
    }
  }

  if (toDeleteIds.length > 0) {
    const CHUNK = 100;
    for (let i = 0; i < toDeleteIds.length; i += CHUNK) {
      const chunk = toDeleteIds.slice(i, i + CHUNK);
      const { error } = await client.from(table).delete().in('id', chunk);
      if (error) throw formatSupabaseError(table, 'DELETE', error);
    }
  }
}

async function syncSettingsTableDiff(
  prevState: AppState,
  nextState: AppState,
  user: CloudUser
): Promise<void> {
  const client = requireSupabaseClient();
  const prevRecs = buildSettingsRecordsMap(prevState);
  const nextRecs = buildSettingsRecordsMap(nextState);

  const toInsert: Array<{
    id: string;
    data: Record<string, unknown>;
    created_by: string;
    updated_by: string;
  }> = [];
  const toUpdate: Array<{ id: string; data: Record<string, unknown> }> = [];
  const toDeleteIds: string[] = [];

  for (const [id, nextData] of nextRecs.entries()) {
    const prevData = prevRecs.get(id);
    if (!prevData) {
      toInsert.push({
        id,
        data: nextData,
        created_by: user.id,
        updated_by: user.id,
      });
    } else if (JSON.stringify(prevData) !== JSON.stringify(nextData)) {
      toUpdate.push({ id, data: nextData });
    }
  }

  for (const prevId of prevRecs.keys()) {
    if (!nextRecs.has(prevId)) {
      toDeleteIds.push(prevId);
    }
  }

  if (toInsert.length > 0) {
    const CHUNK = 100;
    for (let i = 0; i < toInsert.length; i += CHUNK) {
      const chunk = toInsert.slice(i, i + CHUNK);
      const { error } = await client.from(TABLE_BARNHEM_SETTINGS).insert(chunk);
      if (error) {
        if (error.code === '23505') {
          for (const item of chunk) {
            const { error: updErr } = await client
              .from(TABLE_BARNHEM_SETTINGS)
              .update({ data: item.data, updated_by: user.id })
              .eq('id', item.id);
            if (updErr) throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'UPDATE', updErr);
          }
        } else {
          throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'INSERT', error);
        }
      }
    }
  }

  for (const item of toUpdate) {
    const { data: updatedRows, error } = await client
      .from(TABLE_BARNHEM_SETTINGS)
      .update({ data: item.data, updated_by: user.id })
      .eq('id', item.id)
      .select('id');
    if (error) throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'UPDATE', error);
    if (!updatedRows || updatedRows.length === 0) {
      const { error: insErr } = await client.from(TABLE_BARNHEM_SETTINGS).insert({
        id: item.id,
        data: item.data,
        created_by: user.id,
        updated_by: user.id,
      });
      if (insErr) throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'INSERT', insErr);
    }
  }

  if (toDeleteIds.length > 0) {
    const CHUNK = 100;
    for (let i = 0; i < toDeleteIds.length; i += CHUNK) {
      const chunk = toDeleteIds.slice(i, i + CHUNK);
      const { error } = await client
        .from(TABLE_BARNHEM_SETTINGS)
        .delete()
        .in('id', chunk);
      if (error) throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'DELETE', error);
    }
  }

  // Update main settings row (including allowed_emails)
  const prevAllowed = buildMergedAllowedEmails(prevState.settings, prevState.members, user.email);
  const nextAllowed = buildMergedAllowedEmails(nextState.settings, nextState.members, user.email);
  const settingsChanged =
    JSON.stringify(serializeSettingsData(prevState.settings)) !==
      JSON.stringify(serializeSettingsData(nextState.settings)) ||
    JSON.stringify(prevAllowed) !== JSON.stringify(nextAllowed);

  if (settingsChanged) {
    const nextMainData = { settings: serializeSettingsData(nextState.settings) };
    const { data: updatedRows, error } = await client
      .from(TABLE_BARNHEM_SETTINGS)
      .update({
        data: nextMainData,
        allowed_emails: nextAllowed,
        updated_by: user.id,
      })
      .eq('id', MAIN_SETTINGS_ROW_ID)
      .select('id');
    if (error) throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'UPDATE', error);
    if (!updatedRows || updatedRows.length === 0) {
      const { error: insErr } = await client.from(TABLE_BARNHEM_SETTINGS).insert({
        id: MAIN_SETTINGS_ROW_ID,
        data: nextMainData,
        allowed_emails: nextAllowed,
        created_by: user.id,
        updated_by: user.id,
      });
      if (insErr) throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'INSERT', insErr);
    }
  }
}

export async function checkSupabaseFoundationMembership(): Promise<boolean> {
  const client = requireSupabaseClient();
  const { data, error } = await client.rpc('barnhem_is_foundation_member');
  if (error) {
    throw formatSupabaseError('barnhem_is_foundation_member', 'RPC', error);
  }
  return Boolean(data);
}

export async function seedSupabaseIfEmpty(
  localState: AppState,
  user: CloudUser
): Promise<boolean> {
  const client = requireSupabaseClient();
  const isAllowed = await checkSupabaseFoundationMembership();
  if (!isAllowed) {
    throw new Error(
      `อีเมล ${user.email ?? '(ไม่ระบุ)'} ยังไม่อยู่ในรายการ allowed_emails ของ barnhem_settings.main (กรุณาล็อกอินด้วย ${MASTER_ADMIN_EMAIL} ก่อน หรือให้ผู้ดูแลเพิ่มอีเมลนี้ในระบบ)`
    );
  }

  // Check if barnhem_settings.main exists
  const { data: mainSettingsRows, error: settingsCheckErr } = await client
    .from(TABLE_BARNHEM_SETTINGS)
    .select(SETTINGS_ROW_COLUMNS)
    .eq('id', MAIN_SETTINGS_ROW_ID)
    .limit(1);

  if (settingsCheckErr) {
    throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'SELECT', settingsCheckErr);
  }

  const hasMainSettings = Array.isArray(mainSettingsRows) && mainSettingsRows.length > 0;
  if (hasMainSettings) {
    return false;
  }

  // Only allow first-run seeding if members table is also empty OR creating missing main settings
  const { data: existingMembers, error: memberCheckErr } = await client
    .from(TABLE_BARNHEM_MEMBERS)
    .select('id')
    .limit(1);

  if (memberCheckErr) {
    throw formatSupabaseError(TABLE_BARNHEM_MEMBERS, 'SELECT', memberCheckErr);
  }

  const allowedEmails = buildMergedAllowedEmails(
    localState.settings,
    localState.members,
    user.email
  );

  // Insert barnhem_settings.main (deliberately not created by the SQL script)
  const { error: insMainErr } = await client.from(TABLE_BARNHEM_SETTINGS).insert({
    id: MAIN_SETTINGS_ROW_ID,
    data: { settings: serializeSettingsData(localState.settings) },
    allowed_emails: allowedEmails,
    created_by: user.id,
    updated_by: user.id,
  });
  if (insMainErr && insMainErr.code !== '23505') {
    throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'INSERT', insMainErr);
  }

  const hasExistingMembers = Array.isArray(existingMembers) && existingMembers.length > 0;
  if (!hasExistingMembers) {
    const emptyState: AppState = {
      ...localState,
      members: [],
      shopItems: [],
      sickReports: [],
      snackBills: [],
      kitchenLogs: [],
      returnHomePhotos: [],
      announcements: [],
      polls: [],
      trips: [],
      privateMessages: [],
      lostFoundItems: [],
      supplyRequests: [],
      kindnessCards: [],
      deedRedemptions: [],
      friendVisits: [],
      goldenPoolLogs: [],
      staffLeaves: [],
      weeklyActivityLogs: [],
    };
    await syncStateDiffToCloud(emptyState, localState, user);
  }

  return true;
}

export async function syncStateDiffToCloud(
  prevState: AppState,
  nextState: AppState,
  user: CloudUser
): Promise<void> {
  const prevMembers = new Map(
    prevState.members.map((m) => [m.id, serializeMemberData(m)])
  );
  const nextMembers = new Map(
    nextState.members.map((m) => [m.id, serializeMemberData(m)])
  );

  await Promise.all([
    syncJsonTableDiff(TABLE_BARNHEM_MEMBERS, prevMembers, nextMembers, user.id),
    syncJsonTableDiff(
      TABLE_BARNHEM_REWARDS,
      buildRewardsRowsMap(prevState),
      buildRewardsRowsMap(nextState),
      user.id
    ),
    syncJsonTableDiff(
      TABLE_BARNHEM_SICK_REPORTS,
      buildSickReportsRowsMap(prevState),
      buildSickReportsRowsMap(nextState),
      user.id
    ),
    syncJsonTableDiff(
      TABLE_BARNHEM_SNACK_BILLS,
      buildSnackBillsRowsMap(prevState),
      buildSnackBillsRowsMap(nextState),
      user.id
    ),
    syncJsonTableDiff(
      TABLE_BARNHEM_SUPPLY_REQUESTS,
      buildSupplyRequestsRowsMap(prevState),
      buildSupplyRequestsRowsMap(nextState),
      user.id
    ),
    syncSettingsTableDiff(prevState, nextState, user),
  ]);
}

export async function pullFoundationCloudOnce(): Promise<{
  members: Member[] | null;
  recordsPatch: Partial<AppState> | null;
  settings: AppSettings | null;
}> {
  const client = requireSupabaseClient();

  const [membersRes, rewardsRes, sickRes, snackRes, supplyRes, settingsRes] = await Promise.all([
    client.from(TABLE_BARNHEM_MEMBERS).select(BASE_ROW_COLUMNS),
    client.from(TABLE_BARNHEM_REWARDS).select(BASE_ROW_COLUMNS),
    client.from(TABLE_BARNHEM_SICK_REPORTS).select(BASE_ROW_COLUMNS),
    client.from(TABLE_BARNHEM_SNACK_BILLS).select(BASE_ROW_COLUMNS),
    client.from(TABLE_BARNHEM_SUPPLY_REQUESTS).select(BASE_ROW_COLUMNS),
    client.from(TABLE_BARNHEM_SETTINGS).select(SETTINGS_ROW_COLUMNS),
  ]);

  if (membersRes.error) throw formatSupabaseError(TABLE_BARNHEM_MEMBERS, 'SELECT', membersRes.error);
  if (rewardsRes.error) throw formatSupabaseError(TABLE_BARNHEM_REWARDS, 'SELECT', rewardsRes.error);
  if (sickRes.error) throw formatSupabaseError(TABLE_BARNHEM_SICK_REPORTS, 'SELECT', sickRes.error);
  if (snackRes.error) throw formatSupabaseError(TABLE_BARNHEM_SNACK_BILLS, 'SELECT', snackRes.error);
  if (supplyRes.error) {
    throw formatSupabaseError(TABLE_BARNHEM_SUPPLY_REQUESTS, 'SELECT', supplyRes.error);
  }
  if (settingsRes.error) throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'SELECT', settingsRes.error);

  const memberRows = (membersRes.data ?? []) as BarnhemMemberRow[];
  const rewardRows = (rewardsRes.data ?? []) as BarnhemRewardRow[];
  const sickRows = (sickRes.data ?? []) as BarnhemSickReportRow[];
  const snackRows = (snackRes.data ?? []) as BarnhemSnackBillRow[];
  const supplyRows = (supplyRes.data ?? []) as BarnhemSupplyRequestRow[];
  const settingsRows = (settingsRes.data ?? []) as BarnhemSettingsRow[];

  const mainRow = settingsRows.find((r) => r.id === MAIN_SETTINGS_ROW_ID) ?? null;

  return {
    members: memberRows.length > 0 ? parseMembersRows(memberRows) : null,
    recordsPatch: {
      ...parseRewardsRows(rewardRows),
      sickReports: parseSickReportRows(sickRows),
      snackBills: parseSnackBillRows(snackRows),
      supplyRequests: parseSupplyRequestRows(supplyRows),
      ...parseSettingsRecordRows(settingsRows),
    },
    settings: mainRow ? deserializeSettingsRow(mainRow) : null,
  };
}

export function subscribeFoundationCloud(
  user: CloudUser,
  onMembersUpdate: (members: Member[]) => void,
  onRecordsUpdate: (patch: Partial<AppState>) => void,
  onSettingsUpdate: (settings: AppSettings) => void,
  onSyncError?: (err: unknown) => void
): () => void {
  if (!supabase) {
    onSyncError?.(new Error(getSupabaseConfigError('th') || 'Supabase is not configured.'));
    return () => {};
  }

  const client = supabase;
  let cancelled = false;

  const membersMap = new Map<string, BarnhemMemberRow>();
  const rewardsMap = new Map<string, BarnhemRewardRow>();
  const sickMap = new Map<string, BarnhemSickReportRow>();
  const snackMap = new Map<string, BarnhemSnackBillRow>();
  const supplyMap = new Map<string, BarnhemSupplyRequestRow>();
  const settingsMap = new Map<string, BarnhemSettingsRow>();

  const emitRewardsAndSettingsRecords = () => {
    onRecordsUpdate({
      ...parseRewardsRows(Array.from(rewardsMap.values())),
      sickReports: parseSickReportRows(Array.from(sickMap.values())),
      snackBills: parseSnackBillRows(Array.from(snackMap.values())),
      supplyRequests: parseSupplyRequestRows(Array.from(supplyMap.values())),
      ...parseSettingsRecordRows(Array.from(settingsMap.values())),
    });
  };

  // Initial SELECT across all 6 tables
  const loadInitial = async () => {
    try {
      const [membersRes, rewardsRes, sickRes, snackRes, supplyRes, settingsRes] = await Promise.all([
        client.from(TABLE_BARNHEM_MEMBERS).select(BASE_ROW_COLUMNS),
        client.from(TABLE_BARNHEM_REWARDS).select(BASE_ROW_COLUMNS),
        client.from(TABLE_BARNHEM_SICK_REPORTS).select(BASE_ROW_COLUMNS),
        client.from(TABLE_BARNHEM_SNACK_BILLS).select(BASE_ROW_COLUMNS),
        client.from(TABLE_BARNHEM_SUPPLY_REQUESTS).select(BASE_ROW_COLUMNS),
        client.from(TABLE_BARNHEM_SETTINGS).select(SETTINGS_ROW_COLUMNS),
      ]);

      if (cancelled) return;
      if (membersRes.error) throw formatSupabaseError(TABLE_BARNHEM_MEMBERS, 'SELECT', membersRes.error);
      if (rewardsRes.error) throw formatSupabaseError(TABLE_BARNHEM_REWARDS, 'SELECT', rewardsRes.error);
      if (sickRes.error) throw formatSupabaseError(TABLE_BARNHEM_SICK_REPORTS, 'SELECT', sickRes.error);
      if (snackRes.error) throw formatSupabaseError(TABLE_BARNHEM_SNACK_BILLS, 'SELECT', snackRes.error);
      if (supplyRes.error) {
        throw formatSupabaseError(TABLE_BARNHEM_SUPPLY_REQUESTS, 'SELECT', supplyRes.error);
      }
      if (settingsRes.error) throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'SELECT', settingsRes.error);

      membersMap.clear();
      for (const r of (membersRes.data ?? []) as BarnhemMemberRow[]) membersMap.set(r.id, r);
      rewardsMap.clear();
      for (const r of (rewardsRes.data ?? []) as BarnhemRewardRow[]) rewardsMap.set(r.id, r);
      sickMap.clear();
      for (const r of (sickRes.data ?? []) as BarnhemSickReportRow[]) sickMap.set(r.id, r);
      snackMap.clear();
      for (const r of (snackRes.data ?? []) as BarnhemSnackBillRow[]) snackMap.set(r.id, r);
      supplyMap.clear();
      for (const r of (supplyRes.data ?? []) as BarnhemSupplyRequestRow[]) supplyMap.set(r.id, r);
      settingsMap.clear();
      for (const r of (settingsRes.data ?? []) as BarnhemSettingsRow[]) settingsMap.set(r.id, r);

      if (membersMap.size > 0) {
        onMembersUpdate(parseMembersRows(Array.from(membersMap.values())));
      }
      emitRewardsAndSettingsRecords();
      const mainRow = settingsMap.get(MAIN_SETTINGS_ROW_ID);
      if (mainRow) {
        onSettingsUpdate(deserializeSettingsRow(mainRow));
      }
    } catch (err) {
      if (!cancelled) {
        console.error('Supabase initial SELECT error:', err);
        onSyncError?.(err);
      }
    }
  };

  void loadInitial();

  const applyRowChange = <T extends { id: string }>(
    map: Map<string, T>,
    payload: RealtimePostgresChangesPayload<T>
  ) => {
    if (payload.eventType === 'DELETE') {
      const oldId = (payload.old as Partial<T>)?.id;
      if (oldId) map.delete(oldId);
    } else {
      const row = payload.new as T;
      if (row?.id) map.set(row.id, row);
    }
  };

  const channel = client
    .channel(`barnhem_realtime_${user.id}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_MEMBERS },
      (payload) => {
        if (cancelled) return;
        applyRowChange(membersMap, payload as RealtimePostgresChangesPayload<BarnhemMemberRow>);
        if (membersMap.size > 0) {
          onMembersUpdate(parseMembersRows(Array.from(membersMap.values())));
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_REWARDS },
      (payload) => {
        if (cancelled) return;
        applyRowChange(rewardsMap, payload as RealtimePostgresChangesPayload<BarnhemRewardRow>);
        emitRewardsAndSettingsRecords();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_SICK_REPORTS },
      (payload) => {
        if (cancelled) return;
        applyRowChange(sickMap, payload as RealtimePostgresChangesPayload<BarnhemSickReportRow>);
        emitRewardsAndSettingsRecords();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_SNACK_BILLS },
      (payload) => {
        if (cancelled) return;
        applyRowChange(snackMap, payload as RealtimePostgresChangesPayload<BarnhemSnackBillRow>);
        emitRewardsAndSettingsRecords();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_SUPPLY_REQUESTS },
      (payload) => {
        if (cancelled) return;
        applyRowChange(
          supplyMap,
          payload as RealtimePostgresChangesPayload<BarnhemSupplyRequestRow>
        );
        emitRewardsAndSettingsRecords();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_SETTINGS },
      (payload) => {
        if (cancelled) return;
        applyRowChange(settingsMap, payload as RealtimePostgresChangesPayload<BarnhemSettingsRow>);
        const changedId =
          (payload.new as Partial<BarnhemSettingsRow>)?.id ??
          (payload.old as Partial<BarnhemSettingsRow>)?.id;
        if (changedId === MAIN_SETTINGS_ROW_ID) {
          const mainRow = settingsMap.get(MAIN_SETTINGS_ROW_ID);
          if (mainRow) onSettingsUpdate(deserializeSettingsRow(mainRow));
        } else {
          emitRewardsAndSettingsRecords();
        }
      }
    )
    .subscribe((status, err) => {
      if (cancelled) return;
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        const message =
          err?.message || `Realtime subscription status: ${status}`;
        console.error('Supabase realtime error:', message);
        onSyncError?.(new Error(message));
      }
    });

  return () => {
    cancelled = true;
    void client.removeChannel(channel);
  };
}

export interface LinkedKidCloudUpdate {
  member: Member;
  session: LinkedKidSession;
}

export function subscribeLinkedKidCloud(
  user: CloudUser,
  onKidUpdate: (update: LinkedKidCloudUpdate) => void,
  onNotFound: () => void,
  onSafeRecordsUpdate?: (patch: Partial<AppState>) => void,
  onSettingsUpdate?: (settings: AppSettings) => void,
  onSyncError?: (err: unknown) => void
): () => void {
  const email = normalizeEmail(user.email);
  if (!email || !supabase) {
    onNotFound();
    return () => {};
  }

  const client = supabase;
  let cancelled = false;

  const init = async () => {
    try {
      const isAllowed = await checkSupabaseFoundationMembership();
      if (!isAllowed || cancelled) {
        onNotFound();
        return;
      }

      const [membersRes, rewardsRes, settingsRes, supplyRes] = await Promise.all([
        client.from(TABLE_BARNHEM_MEMBERS).select(BASE_ROW_COLUMNS),
        client.from(TABLE_BARNHEM_REWARDS).select(BASE_ROW_COLUMNS),
        client.from(TABLE_BARNHEM_SETTINGS).select(SETTINGS_ROW_COLUMNS),
        client.from(TABLE_BARNHEM_SUPPLY_REQUESTS).select(BASE_ROW_COLUMNS),
      ]);

      if (cancelled) return;
      if (membersRes.error) throw formatSupabaseError(TABLE_BARNHEM_MEMBERS, 'SELECT', membersRes.error);
      if (rewardsRes.error) throw formatSupabaseError(TABLE_BARNHEM_REWARDS, 'SELECT', rewardsRes.error);
      if (settingsRes.error) throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'SELECT', settingsRes.error);

      const members = parseMembersRows((membersRes.data ?? []) as BarnhemMemberRow[]);
      const matched = members.find(
        (m) => normalizeEmail(m.linkedEmail) === email && m.role === 'kid'
      ) ?? members.find((m) => normalizeEmail(m.linkedEmail) === email);

      if (!matched) {
        onNotFound();
        return;
      }

      const mainRow = ((settingsRes.data ?? []) as BarnhemSettingsRow[]).find(
        (r) => r.id === MAIN_SETTINGS_ROW_ID
      );
      const allowedEmails = mainRow?.allowed_emails ?? [email];

      const session: LinkedKidSession = {
        orgId: DEFAULT_ORG_ID,
        memberDocId: matched.id,
        memberId: matched.id,
        email,
        ownerUid: user.uid,
        sharedEmails: allowedEmails,
      };
      onKidUpdate({ member: matched, session });

      if (onSafeRecordsUpdate) {
        const rewardsPatch = parseRewardsRows((rewardsRes.data ?? []) as BarnhemRewardRow[]);
        const settingsRecs = parseSettingsRecordRows(
          (settingsRes.data ?? []) as BarnhemSettingsRow[]
        );
        const cloudSupplyRequests = !supplyRes.error
          ? parseSupplyRequestRows((supplyRes.data ?? []) as BarnhemSupplyRequestRow[])
          : undefined;
        onSafeRecordsUpdate({
          announcements: settingsRecs.announcements ?? [],
          polls: settingsRecs.polls ?? [],
          trips: settingsRecs.trips ?? [],
          ...(cloudSupplyRequests ? { supplyRequests: cloudSupplyRequests } : {}),
          ...(rewardsPatch.shopItems ? { shopItems: rewardsPatch.shopItems } : {}),
        });
      }

      if (onSettingsUpdate && mainRow) {
        onSettingsUpdate(deserializeSettingsRow(mainRow));
      }
    } catch (err) {
      if (!cancelled) {
        console.error('Linked kid Supabase load error:', err);
        onSyncError?.(err);
        onNotFound();
      }
    }
  };

  void init();

  const channel = client
    .channel(`barnhem_kid_realtime_${user.id}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_MEMBERS },
      () => {
        if (!cancelled) void init();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_REWARDS },
      () => {
        if (!cancelled) void init();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_SUPPLY_REQUESTS },
      () => {
        if (!cancelled) void init();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_BARNHEM_SETTINGS },
      () => {
        if (!cancelled) void init();
      }
    )
    .subscribe();

  return () => {
    cancelled = true;
    void client.removeChannel(channel);
  };
}

export async function syncLinkedKidSelfToCloud(
  prevMember: Member,
  nextMember: Member,
  session: LinkedKidSession,
  user: CloudUser
): Promise<void> {
  if (JSON.stringify(prevMember) === JSON.stringify(nextMember)) return;
  const client = requireSupabaseClient();
  const { error } = await client
    .from(TABLE_BARNHEM_MEMBERS)
    .update({
      data: serializeMemberData(nextMember),
      updated_by: user.id,
    })
    .eq('id', session.memberDocId);
  if (error) {
    throw formatSupabaseError(TABLE_BARNHEM_MEMBERS, 'UPDATE', error);
  }
}

export async function syncLinkedKidPollVoteToCloud(
  poll: SecretPoll,
  _session: LinkedKidSession,
  user: CloudUser
): Promise<void> {
  const client = requireSupabaseClient();
  const cleanPoll = sanitizeSaturdayLatePenaltyPoll(poll).poll;
  const rowId = `poll__${poll.id}`;
  const { error } = await client
    .from(TABLE_BARNHEM_SETTINGS)
    .update({
      data: {
        recordType: 'poll',
        payload: stripUndefined(cleanPoll as unknown as Record<string, unknown>),
      },
      updated_by: user.id,
    })
    .eq('id', rowId);
  if (error) {
    throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'UPDATE', error);
  }
}

export async function testSupabaseConnection(): Promise<{
  ok: boolean;
  memberCount: number | null;
  signedInEmail: string | null;
  detailTh: string;
  detailEn: string;
}> {
  if (!supabase) {
    return {
      ok: false,
      memberCount: null,
      signedInEmail: null,
      detailTh:
        getSupabaseConfigError('th') ||
        'ยังไม่ได้ตั้งค่าคีย์เชื่อมต่อ Supabase (EXTERNAL_SUPABASE_ANON_KEY) ใน Secrets ค่ะ',
      detailEn:
        getSupabaseConfigError('en') ||
        'Supabase Anon Key (EXTERNAL_SUPABASE_ANON_KEY) is not configured in Secrets.',
    };
  }

  try {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr) {
      return {
        ok: false,
        memberCount: null,
        signedInEmail: null,
        detailTh: `ตรวจสอบเซสชันไม่สำเร็จ: ${sessionErr.message}`,
        detailEn: `Session check failed: ${sessionErr.message}`,
      };
    }

    const signedInEmail = sessionData.session?.user?.email ?? null;
    if (!signedInEmail) {
      return {
        ok: false,
        memberCount: null,
        signedInEmail: null,
        detailTh: 'ไคลเอนต์ Supabase พร้อมใช้งานแล้ว แต่ยังไม่ได้เข้าสู่ระบบ Google ค่ะ กรุณากดปุ่ม "เชื่อมต่อ Google (Supabase)" ด้านบนได้เลยค่ะ',
        detailEn: 'Supabase client is ready, but not signed in with Google yet.',
      };
    }

    const [settingsRes, membersRes] = await Promise.all([
      supabase.from(TABLE_BARNHEM_SETTINGS).select('id').limit(1),
      supabase.from(TABLE_BARNHEM_MEMBERS).select('id', { count: 'exact', head: true }),
    ]);

    if (settingsRes.error) {
      return {
        ok: false,
        memberCount: null,
        signedInEmail,
        detailTh: `เชื่อมต่อบัญชี ${signedInEmail} แล้ว แต่ไม่สามารถอ่านตาราง settings (${settingsRes.error.message}) กรุณาตรวจสอบว่าอีเมลนี้อยู่ใน allowed_emails ค่ะ`,
        detailEn: `Signed in as ${signedInEmail}, but cannot read settings table: ${settingsRes.error.message}`,
      };
    }
    if (membersRes.error) {
      return {
        ok: false,
        memberCount: null,
        signedInEmail,
        detailTh: `เชื่อมต่อบัญชี ${signedInEmail} แล้ว แต่ไม่สามารถอ่านตารางสมาชิก (${membersRes.error.message})`,
        detailEn: `Signed in as ${signedInEmail}, but cannot read members table: ${membersRes.error.message}`,
      };
    }

    const count = typeof membersRes.count === 'number' ? membersRes.count : 0;
    return {
      ok: true,
      memberCount: count,
      signedInEmail,
      detailTh: `เชื่อมต่อฐานข้อมูล Supabase สำเร็จ! (${signedInEmail}) · พบข้อมูลสมาชิกบนคลาวด์ ${count} รายการ`,
      detailEn: `Connected to Supabase (${signedInEmail}) · ${count} member records synced on cloud.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      memberCount: null,
      signedInEmail: null,
      detailTh: `เกิดข้อผิดพลาดระหว่างทดสอบการเชื่อมต่อ: ${msg}`,
      detailEn: `Connection test failed: ${msg}`,
    };
  }
}

export const NANNY_2027_ROW_ID = 'nanny_2027__main';

export async function loadNanny2027FromSupabase(): Promise<unknown | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from(TABLE_BARNHEM_SETTINGS)
    .select(BASE_ROW_COLUMNS)
    .eq('id', NANNY_2027_ROW_ID)
    .limit(1);
  if (error) {
    throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'SELECT', error);
  }
  const row = (data ?? [])[0] as BarnhemSettingsRow | undefined;
  if (!row || !row.data) return null;
  const raw = row.data as Record<string, unknown>;
  return raw.payload ?? raw;
}

export async function saveNanny2027ToSupabase(
  statePayload: unknown,
  user?: CloudUser | null
): Promise<void> {
  const client = requireSupabaseClient();
  const wrapped = {
    recordType: 'nanny_2027_state',
    payload: stripUndefined(statePayload),
  };
  const { data: updatedRows, error: updateErr } = await client
    .from(TABLE_BARNHEM_SETTINGS)
    .update({
      data: wrapped,
      ...(user?.id ? { updated_by: user.id } : {}),
    })
    .eq('id', NANNY_2027_ROW_ID)
    .select('id');
  if (updateErr) {
    throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'UPDATE', updateErr);
  }
  if (!updatedRows || updatedRows.length === 0) {
    const { error: insertErr } = await client.from(TABLE_BARNHEM_SETTINGS).insert({
      id: NANNY_2027_ROW_ID,
      data: wrapped,
      ...(user?.id ? { created_by: user.id, updated_by: user.id } : {}),
    });
    if (insertErr) {
      throw formatSupabaseError(TABLE_BARNHEM_SETTINGS, 'INSERT', insertErr);
    }
  }
}

export function subscribeNanny2027Realtime(
  onPayload: (payload: unknown) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  let cancelled = false;

  void loadNanny2027FromSupabase()
    .then((payload) => {
      if (!cancelled && payload) onPayload(payload);
    })
    .catch((err) => {
      if (!cancelled) onError?.(err);
    });

  const channel = client
    .channel(`nanny_2027_realtime_${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: TABLE_BARNHEM_SETTINGS,
        filter: `id=eq.${NANNY_2027_ROW_ID}`,
      },
      (payload) => {
        if (cancelled) return;
        const nextRow = payload.new as BarnhemSettingsRow | undefined;
        if (nextRow?.data) {
          const raw = nextRow.data as Record<string, unknown>;
          onPayload(raw.payload ?? raw);
        }
      }
    )
    .subscribe();

  return () => {
    cancelled = true;
    void client.removeChannel(channel);
  };
}

export interface BarnhemAuditLogRow {
  id: number;
  table_name: string;
  record_id: string;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  record_type?: string | null;
  actor_uid?: string | null;
  actor_email?: string | null;
  old_data?: Record<string, unknown> | null;
  new_data?: Record<string, unknown> | null;
  changed_fields: string[];
  changed_at: string;
}

export function subscribeBarnhemAuditLogs(
  limit: number,
  onUpdate: (logs: BarnhemAuditLogRow[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  let cancelled = false;
  let currentLogs: BarnhemAuditLogRow[] = [];

  const loadInitial = async () => {
    try {
      const { data, error } = await client
        .from(TABLE_BARNHEM_AUDIT_LOGS)
        .select(
          'id, table_name, record_id, action, record_type, actor_uid, actor_email, old_data, new_data, changed_fields, changed_at'
        )
        .order('changed_at', { ascending: false })
        .limit(limit);
      if (cancelled) return;
      if (error) {
        onError?.(formatSupabaseError(TABLE_BARNHEM_AUDIT_LOGS, 'SELECT', error));
        return;
      }
      currentLogs = (data ?? []) as BarnhemAuditLogRow[];
      onUpdate(currentLogs);
    } catch (err) {
      if (!cancelled) onError?.(err);
    }
  };

  void loadInitial();

  const channel = client
    .channel(`barnhem_audit_logs_rt_${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: TABLE_BARNHEM_AUDIT_LOGS },
      (payload) => {
        if (cancelled) return;
        const inserted = payload.new as BarnhemAuditLogRow | undefined;
        if (inserted && typeof inserted.id === 'number') {
          currentLogs = [inserted, ...currentLogs.filter((l) => l.id !== inserted.id)].slice(
            0,
            limit
          );
          onUpdate(currentLogs);
        }
      }
    )
    .subscribe();

  return () => {
    cancelled = true;
    void client.removeChannel(channel);
  };
}

