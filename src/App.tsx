import { useCallback, useEffect, useRef, useState } from 'react';
import { CenteredAlertModal, QrScannerModal } from './components/CenteredAlertModal';
import { ChefView } from './components/ChefView';
import { CreatorView } from './components/CreatorView';
import { HouseRulesGuideView } from './components/HouseRulesGuideView';
import { KidActivityHistoryView } from './components/KidActivityHistoryView';
import { KidDutyRosterView } from './components/KidDutyRosterView';
import { KidHubView } from './components/KidHubView';
import { KidLostFoundView } from './components/KidLostFoundView';
import { KidSecretVoteView } from './components/KidSecretVoteView';
import { KidStarSummaryView } from './components/KidStarSummaryView';
import { KidSupplyRequestView } from './components/KidSupplyRequestView';
import { MagicDoorView } from './components/MagicDoorView';
import { ManagerView } from './components/ManagerView';
import { MysteryBoardView } from './components/MysteryBoardView';
import { PlatformPortalView } from './components/PlatformPortalView';
import { ShortcutManualView } from './components/ShortcutManualView';
import { StaffSystemGuideView } from './components/StaffSystemGuideView';
import { StaffView } from './components/StaffView';
import { TimestampCameraModal } from './components/TimestampCameraModal';
import { TutorView } from './components/TutorView';
import { BarnhemNanny2027View } from './components/BarnhemNanny2027View';
import { EveningHomeworkDutyView } from './components/EveningHomeworkDutyView';
import { createEmptyDaily, INITIAL_KID_BIRTHDAYS } from './data/initialData';
import {
  CloudUser,
  emitPendingOAuthUrl,
  getSupabaseConfigError,
  isSupabaseConfigured,
  signInWithGoogleCloud,
  signOutCloud,
  subscribeCloudAuth,
  subscribePendingOAuthUrl,
} from './supabase';
import {
  checkSupabaseFoundationMembership,
  isMasterAdminEmail,
  MASTER_ADMIN_EMAIL,
  normalizeEmail,
  pullFoundationCloudOnce,
  seedSupabaseIfEmpty,
  subscribeFoundationCloud,
  subscribeLinkedKidCloud,
  subscribePublicSupplyRequests,
  syncLinkedKidPollVoteToCloud,
  syncLinkedKidSelfToCloud,
  syncStateDiffToCloud,
  upsertSupplyRequestToSupabase,
} from './services/supabaseSync';
import { subscribeMyRegistration } from './services/platformRegistrations';
import {
  ActiveTenantContext,
  Announcement,
  AppMode,
  AppSettings,
  AppState,
  CommandAccessRule,
  CustomQuickCommand,
  DeedRedemption,
  FestivalId,
  FriendVisitRequest,
  GoldenPoolLog,
  KindnessCard,
  Language,
  LinkedKidSession,
  LostFoundItem,
  Member,
  ModalAlertPayload,
  MysteryBoardEvent,
  OutingTrip,
  PastelTheme,
  PrivateCareMessage,
  ReturnHomePhoto,
  SecretPoll,
  ShopItem,
  SickReport,
  SnackBill,
  StaffLeaveRecord,
  SupplyRequest,
  TimedScheduleSlot,
  WeeklyActivityLog,
  WeeklyActivityStatus,
} from './types/barnhem';
import {
  evaluateExpressKioskScan,
  evaluateOneTapCustomCommand,
  evaluateOneTapGoToSchool,
  evaluateOneTapHomeAction,
  HOME_QUICK_ACTIONS,
  HomeQuickActionId,
  isCustomCommandDoneForKid,
  isHomeActionDoneForKid,
  playKioskChime,
  sanitizeSaturdayLatePenaltyPoll,
} from './utils/expressKiosk';
import {
  applyDefaultKidBirthdaysMigration,
  KID_BIRTHDAYS_BATCH_DEC03_STORAGE_KEY,
} from './utils/birthday';
import {
  applyDailySchoolDeduction,
  applyRulePenaltyToKidAndPool,
  ensureCurrentWeekAllowance,
  getMondayWeekKey,
  triggerManualMondayReset,
} from './utils/piggyBank';
import {
  loadAppState,
  postSyncToDriveOrSheet,
  saveAppStateLocal,
} from './utils/syncStorage';
import {
  loadTenantAppState,
  saveTenantAppStateLocal,
} from './utils/tenantTemplate';
import {
  hasExpiredWeeklyActivityLogs,
  pruneWeeklyActivityLogs,
} from './utils/activityLogRetention';
import {
  applyOneTimeZeroStarMigration,
  CLEAR_STARS_ZERO_NOV28_STORAGE_KEY,
  hasZeroStarMigrationMarker,
  resetAllMembersStarsToZero,
} from './utils/starResetMigration';
import { FESTIVAL_CATALOG, getActiveFestival } from './utils/festivalAndEvents';
import { getFestivalHomeTheme } from './utils/festivalThemes';
import {
  grantManualMentorBonusToKid,
  rolloverTeamRoundIfNewDay,
} from './utils/teamStars';
import { getDateKey, getEffectiveNow } from './utils/timeRules';

const THEME_OPTIONS: { id: PastelTheme; swatch: string; labelTh: string; labelEn: string }[] = [
  { id: 'rose', swatch: '#F5B0C0', labelTh: 'ชมพูครีม', labelEn: 'Cream Rose' },
  { id: 'mint', swatch: '#9DE2D6', labelTh: 'เขียวมิ้นท์', labelEn: 'Soft Mint' },
  { id: 'sky', swatch: '#9ED2F2', labelTh: 'ฟ้าอ่อน', labelEn: 'Sky Blue' },
  { id: 'yellow', swatch: '#FBE07E', labelTh: 'เหลืองละมุน', labelEn: 'Butter Yellow' },
  { id: 'lavender', swatch: '#CEBBE8', labelTh: 'ม่วงลาเวนเดอร์', labelEn: 'Lavender' },
  { id: 'peach', swatch: '#F5C4A8', labelTh: 'ส้มพีช', labelEn: 'Soft Peach' },
];

const ACTIVE_TENANT_STORAGE_KEY = 'barnhem_active_tenant_v1';


function isAuthorizedFoundationUser(
  user: CloudUser | null,
  settings: AppSettings,
  tenant: ActiveTenantContext | null
): boolean {
  if (!user) return false;
  if (tenant && tenant.ownerUid === user.uid) return true;
  const email = normalizeEmail(user.email);
  if (!email) return false;
  if (isMasterAdminEmail(email)) return true;
  return (settings.allowedEmails ?? []).some((e) => normalizeEmail(e) === email);
}

export default function App() {
  const [activeTenant, setActiveTenant] = useState<ActiveTenantContext | null>(() => {
    try {
      const raw = sessionStorage.getItem(ACTIVE_TENANT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ActiveTenantContext;
      if (!parsed?.orgId || parsed.orgId === 'org_minimart_studio') {
        sessionStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });
  const [state, setState] = useState<AppState>(() => {
    try {
      const raw = sessionStorage.getItem(ACTIVE_TENANT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ActiveTenantContext;
        if (parsed?.orgId && parsed.orgId !== 'org_minimart_studio') {
          return loadTenantAppState(
            parsed.orgId,
            parsed.orgName,
            parsed.ownerName,
            parsed.organizationPreset
          );
        }
      }
    } catch {
      // fallback to default home state
    }
    return loadAppState();
  });
  const [lang, setLang] = useState<Language>('th');
  const [pastelTheme, setPastelTheme] = useState<PastelTheme>(() => {
    const saved = localStorage.getItem('barnhem_pastel_theme');
    return saved === 'mint' ||
      saved === 'sky' ||
      saved === 'yellow' ||
      saved === 'lavender' ||
      saved === 'peach'
      ? saved
      : 'rose';
  });
  const [homeFestivalPreview, setHomeFestivalPreview] = useState<
    FestivalId | 'auto' | 'none' | null
  >(() => {
    try {
      const saved = localStorage.getItem('barnhem_home_festival_preview_v1');
      if (saved === 'auto' || saved === 'none') return saved;
      if (saved && FESTIVAL_CATALOG.some((f) => f.id === saved)) {
        return saved as FestivalId;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [mode, setMode] = useState<AppMode>('magic_door');
  const [selectedKidId, setSelectedKidId] = useState<string | null>(null);
  const [returnToManagerAfterKid, setReturnToManagerAfterKid] = useState(false);
  const [returnToKidId, setReturnToKidId] = useState<string | null>(null);

  const [loggedInStaff, setLoggedInStaff] = useState<Member | null>(null);
  const [loggedInChef, setLoggedInChef] = useState<Member | null>(null);
  const [loggedInTutor, setLoggedInTutor] = useState<Member | null>(null);
  const [loggedInManager, setLoggedInManager] = useState<Member | null>(null);
  const [creatorUnlocked, setCreatorUnlocked] = useState(false);
  const [creatorReadOnly, setCreatorReadOnly] = useState(false);
  const [creatorKioskOpen, setCreatorKioskOpen] = useState(false);
  const [manualTimestampCamOpen, setManualTimestampCamOpen] = useState(false);

  const [now, setNow] = useState<Date>(() =>
    getEffectiveNow(state.settings.simulatedTimeIso)
  );
  const [alertPayload, setAlertPayload] = useState<ModalAlertPayload | null>(null);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [pendingOAuthUrl, setPendingOAuthUrl] = useState<string | null>(null);
  const [linkedKidSession, setLinkedKidSession] = useState<LinkedKidSession | null>(null);

  const stateRef = useRef<AppState>(state);
  stateRef.current = state;
  const cloudUserRef = useRef<CloudUser | null>(cloudUser);
  cloudUserRef.current = cloudUser;
  const activeTenantRef = useRef<ActiveTenantContext | null>(activeTenant);
  activeTenantRef.current = activeTenant;
  const linkedKidSessionRef = useRef<LinkedKidSession | null>(linkedKidSession);
  linkedKidSessionRef.current = linkedKidSession;
  const foundationSyncAuthorizedRef = useRef(false);
  const manualLeftTenantRef = useRef(false);
  const langRef = useRef<Language>(lang);
  langRef.current = lang;
  const pendingRetryBaseStateRef = useRef<AppState | null>(null);
  const hasMergedInitialCloudMembersRef = useRef(false);
  const hasMergedInitialCloudRecordsRef = useRef(false);
  const lastCloudPullAtRef = useRef(0);

  const persistActiveStateLocal = useCallback((nextState: AppState, tenant: ActiveTenantContext | null) => {
    if (linkedKidSessionRef.current) {
      return;
    }
    if (tenant) {
      saveTenantAppStateLocal(tenant.orgId, nextState);
    } else {
      saveAppStateLocal(nextState);
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-pastel-theme', pastelTheme);
    localStorage.setItem('barnhem_pastel_theme', pastelTheme);
  }, [pastelTheme]);

  useEffect(() => {
    try {
      if (homeFestivalPreview === null) {
        localStorage.removeItem('barnhem_home_festival_preview_v1');
      } else {
        localStorage.setItem('barnhem_home_festival_preview_v1', homeFestivalPreview);
      }
    } catch {
      // ignore storage errors
    }
  }, [homeFestivalPreview]);

  // Auto-activate approved external foundation workspace when signed in
  useEffect(() => {
    if (!cloudUser || isMasterAdminEmail(cloudUser.email)) return;
    if (activeTenant || manualLeftTenantRef.current) return;

    const unsub = subscribeMyRegistration(cloudUser.uid, (reg) => {
      if (
        reg &&
        reg.status === 'approved' &&
        reg.applicationType === 'open_organization' &&
        !manualLeftTenantRef.current &&
        !activeTenantRef.current
      ) {
        const ctx: ActiveTenantContext = {
          orgId: reg.assignedOrgId,
          orgName: reg.organizationName,
          ownerName: reg.nickname || reg.applicantName,
          ownerUid: reg.uid,
          ownerEmail: reg.email,
        };
        sessionStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, JSON.stringify(ctx));
        activeTenantRef.current = ctx;
        setActiveTenant(ctx);
        const tenantState = loadTenantAppState(
          ctx.orgId,
          ctx.orgName,
          ctx.ownerName,
          reg.organizationPreset,
          reg.automationAddons
        );
        stateRef.current = tenantState;
        setState(tenantState);
        setSelectedKidId(null);
        setLoggedInStaff(null);
        setLoggedInChef(null);
        setLoggedInTutor(null);
        setLoggedInManager(null);
        setCreatorUnlocked(false);
      }
    });
    return () => unsub();
  }, [cloudUser, activeTenant]);

  useEffect(() => {
    return subscribePendingOAuthUrl((url) => {
      setPendingOAuthUrl(url);
    });
  }, []);

  // Supabase Auth & Real-Time PostgreSQL Sync across all 6 barnhem_* tables
  useEffect(() => {
    let cancelled = false;
    let unsubCloud: (() => void) | null = null;

    const unsubAuth = subscribeCloudAuth(
      async (user) => {
        if (cancelled) return;
        setCloudUser(user);
        cloudUserRef.current = user;
        setCloudSyncError(null);
        hasMergedInitialCloudMembersRef.current = false;
        hasMergedInitialCloudRecordsRef.current = false;
        foundationSyncAuthorizedRef.current = false;
        if (unsubCloud) {
          unsubCloud();
          unsubCloud = null;
        }
        if (!user) {
          manualLeftTenantRef.current = false;
          pendingRetryBaseStateRef.current = null;
          if (linkedKidSessionRef.current) {
            linkedKidSessionRef.current = null;
            setLinkedKidSession(null);
            setSelectedKidId(null);
            const restored = loadAppState();
            stateRef.current = restored;
            setState(restored);
          }
          if (activeTenantRef.current) {
            sessionStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
            activeTenantRef.current = null;
            setActiveTenant(null);
            const mainState = loadAppState();
            stateRef.current = mainState;
            setState(mainState);
          }
          setCloudSyncing(false);
          return;
        }

        const tenant = activeTenantRef.current;
        const canSyncTenant = Boolean(tenant && tenant.ownerUid === user.uid);
        const isMaster = isMasterAdminEmail(user.email);

        // Skip Supabase writes/subscriptions when external org uses its own local + Sheet/Drive storage
        if (canSyncTenant && stateRef.current.settings.useOwnStorageOnly) {
          setCloudSyncing(false);
          return;
        }

        setCloudSyncing(true);
        try {
          const isAllowed = await checkSupabaseFoundationMembership();
          if (cancelled) return;

          if (!isAllowed) {
            const msg =
              langRef.current === 'th'
                ? `อีเมล ${user.email ?? '(ไม่ระบุ)'} ยังไม่อยู่ในรายการ allowed_emails ของ barnhem_settings.main (กรุณาล็อกอินด้วย ${MASTER_ADMIN_EMAIL} ก่อน หรือให้ผู้ดูแลเพิ่มอีเมลนี้ในระบบค่ะ)`
                : `Email ${user.email ?? '(unknown)'} is not listed in barnhem_settings.main.allowed_emails yet.`;
            setCloudSyncError(msg);
            setAlertPayload({
              icon: '🔒',
              title:
                langRef.current === 'th'
                  ? 'ไม่มีสิทธิ์เข้าถึงฐานข้อมูล Supabase'
                  : 'Supabase Access Not Permitted',
              message: msg,
              tone: 'pink',
            });
            setCloudSyncing(false);
            return;
          }

          if (!isMaster && !canSyncTenant) {
            const pulled = await pullFoundationCloudOnce();
            if (cancelled) return;
            const email = normalizeEmail(user.email);
            const matchedKid = (pulled.members ?? []).find(
              (m) => m.role === 'kid' && normalizeEmail(m.linkedEmail) === email
            );

            if (matchedKid) {
              unsubCloud = subscribeLinkedKidCloud(
                user,
                ({ member, session }) => {
                  if (activeTenantRef.current) return;
                  const isInitialKidActivation =
                    !linkedKidSessionRef.current ||
                    linkedKidSessionRef.current.memberDocId !== session.memberDocId;
                  linkedKidSessionRef.current = session;
                  setLinkedKidSession(session);
                  setCloudSyncError(null);
                  setState((prev) => {
                    const next: AppState = {
                      ...prev,
                      members: [member],
                      lastSyncedAt: new Date().toISOString(),
                    };
                    stateRef.current = next;
                    return next;
                  });
                  if (isInitialKidActivation) {
                    setMode('magic_door');
                    setSelectedKidId(member.id);
                  }
                  setCloudSyncing(false);
                },
                () => {
                  if (linkedKidSessionRef.current) {
                    linkedKidSessionRef.current = null;
                    setLinkedKidSession(null);
                    setSelectedKidId(null);
                    const restored = loadAppState();
                    stateRef.current = restored;
                    setState(restored);
                  }
                  setCloudSyncing(false);
                },
                (patch) => {
                  if (!linkedKidSessionRef.current) return;
                  setState((prev) => {
                    const next: AppState = {
                      ...prev,
                      ...patch,
                      lastSyncedAt: new Date().toISOString(),
                    };
                    stateRef.current = next;
                    return next;
                  });
                },
                (settings) => {
                  if (!linkedKidSessionRef.current) return;
                  setState((prev) => {
                    const next: AppState = {
                      ...prev,
                      settings,
                      lastSyncedAt: new Date().toISOString(),
                    };
                    stateRef.current = next;
                    return next;
                  });
                },
                (err) => {
                  const msg = err instanceof Error ? err.message : String(err);
                  setCloudSyncError(msg);
                }
              );
              return;
            }
          }

          if (linkedKidSessionRef.current) {
            linkedKidSessionRef.current = null;
            setLinkedKidSession(null);
          }

          foundationSyncAuthorizedRef.current = true;
          await seedSupabaseIfEmpty(stateRef.current, user);
          if (cancelled) return;

          unsubCloud = subscribeFoundationCloud(
            user,
            (cloudMembers) => {
              const isFirstMerge = !hasMergedInitialCloudMembersRef.current;
              hasMergedInitialCloudMembersRef.current = true;
              let resolvedMembers = cloudMembers;
              let shouldPushMergedTrash = false;

              if (isFirstMerge) {
                const prevLocal = stateRef.current;
                const localTodayKey = getDateKey(
                  getEffectiveNow(prevLocal.settings.simulatedTimeIso)
                );
                const localById = new Map(prevLocal.members.map((m) => [m.id, m]));
                resolvedMembers = cloudMembers.map((cm) => {
                  const lm = localById.get(cm.id);
                  if (!lm) return cm;
                  const mergedByDate = {
                    ...(lm.daily?.trashDutyByDate ?? {}),
                    ...(cm.daily?.trashDutyByDate ?? {}),
                  };
                  if (
                    lm.daily?.dateKey &&
                    lm.daily.trashDutyDone &&
                    !mergedByDate[lm.daily.dateKey]?.done
                  ) {
                    mergedByDate[lm.daily.dateKey] = {
                      done: true,
                      doneAt: lm.daily.trashDutyDoneAt ?? null,
                      confirmedBy: lm.daily.trashDutyConfirmedBy ?? cm.nickname,
                    };
                  }
                  const hasNewLocalDateEntries =
                    Object.keys(mergedByDate).length >
                    Object.keys(cm.daily?.trashDutyByDate ?? {}).length;
                  const needsSameDayTrashMerge =
                    lm.daily?.dateKey === localTodayKey &&
                    cm.daily?.dateKey === localTodayKey &&
                    lm.daily.trashDutyDone &&
                    !cm.daily.trashDutyDone &&
                    lm.daily.trashDutyDoneAt;
                  if (needsSameDayTrashMerge || hasNewLocalDateEntries) {
                    shouldPushMergedTrash = true;
                    return {
                      ...cm,
                      daily: {
                        ...cm.daily,
                        ...(needsSameDayTrashMerge
                          ? {
                              trashDutyDone: true,
                              trashDutyDoneAt: lm.daily.trashDutyDoneAt,
                              trashDutyConfirmedBy: lm.daily.trashDutyConfirmedBy ?? cm.nickname,
                            }
                          : {}),
                        trashDutyByDate: mergedByDate,
                      },
                    };
                  }
                  return cm;
                });
              }

              let shouldPushClearedStars = false;
              if (!hasZeroStarMigrationMarker(resolvedMembers)) {
                const starMig = applyOneTimeZeroStarMigration(resolvedMembers, new Date());
                if (starMig.changed) {
                  resolvedMembers = starMig.members;
                  shouldPushClearedStars = true;
                  try {
                    localStorage.setItem(CLEAR_STARS_ZERO_NOV28_STORAGE_KEY, 'done');
                  } catch {
                    // Ignore storage errors
                  }
                }
              }

              let shouldPushDefaultBirthdays = false;
              let needBirthdayBatch = true;
              try {
                needBirthdayBatch =
                  localStorage.getItem(KID_BIRTHDAYS_BATCH_DEC03_STORAGE_KEY) !== 'done';
              } catch {
                needBirthdayBatch = true;
              }
              if (needBirthdayBatch || isFirstMerge) {
                const bdayMig = applyDefaultKidBirthdaysMigration(
                  resolvedMembers,
                  INITIAL_KID_BIRTHDAYS
                );
                if (bdayMig.changed) {
                  resolvedMembers = bdayMig.members;
                  shouldPushDefaultBirthdays = true;
                }
                if (needBirthdayBatch) {
                  try {
                    localStorage.setItem(KID_BIRTHDAYS_BATCH_DEC03_STORAGE_KEY, 'done');
                  } catch {
                    // Ignore storage errors
                  }
                }
              }

              setCloudSyncError(null);
              const baseForPush = stateRef.current;
              setState((prev) => {
                const next: AppState = {
                  ...prev,
                  members: resolvedMembers,
                  lastSyncedAt: new Date().toISOString(),
                };
                stateRef.current = next;
                persistActiveStateLocal(next, activeTenantRef.current);
                return next;
              });

              if (shouldPushMergedTrash || shouldPushClearedStars || shouldPushDefaultBirthdays) {
                const cloudOnlyPrev: AppState = { ...baseForPush, members: cloudMembers };
                const nextForPush: AppState = { ...baseForPush, members: resolvedMembers };
                void syncStateDiffToCloud(cloudOnlyPrev, nextForPush, user).catch((err) => {
                  console.error('Auto-merge local sync error:', err);
                  pendingRetryBaseStateRef.current =
                    pendingRetryBaseStateRef.current ?? cloudOnlyPrev;
                  setCloudSyncError(err instanceof Error ? err.message : String(err));
                });
              }
            },
            (patch) => {
              const isFirstRecordsMerge = !hasMergedInitialCloudRecordsRef.current;
              hasMergedInitialCloudRecordsRef.current = true;
              setCloudSyncError(null);
              const baseLocal = stateRef.current;
              let resolvedPatch = patch;
              let shouldPushLocalPolls = false;

              if (
                isFirstRecordsMerge &&
                (patch.polls?.length ?? 0) === 0 &&
                baseLocal.polls.length > 0
              ) {
                const sanitizedLocalPolls = baseLocal.polls
                  .filter((p) => p && p.id !== 'poll_weekend_activity')
                  .map((p) => sanitizeSaturdayLatePenaltyPoll(p).poll);
                if (sanitizedLocalPolls.length > 0) {
                  resolvedPatch = { ...patch, polls: sanitizedLocalPolls };
                  shouldPushLocalPolls = true;
                }
              }

              setState((prev) => {
                const next: AppState = {
                  ...prev,
                  ...resolvedPatch,
                  lastSyncedAt: new Date().toISOString(),
                };
                stateRef.current = next;
                persistActiveStateLocal(next, activeTenantRef.current);
                return next;
              });

              if (shouldPushLocalPolls) {
                const cloudOnlyPrev: AppState = { ...baseLocal, polls: patch.polls ?? [] };
                const nextStateForPush: AppState = { ...baseLocal, ...resolvedPatch };
                void syncStateDiffToCloud(cloudOnlyPrev, nextStateForPush, user).catch((err) => {
                  console.error('Auto-merge local polls sync error:', err);
                  pendingRetryBaseStateRef.current =
                    pendingRetryBaseStateRef.current ?? cloudOnlyPrev;
                  setCloudSyncError(err instanceof Error ? err.message : String(err));
                });
              }
            },
            (settings) => {
              setCloudSyncError(null);
              setState((prev) => {
                const next: AppState = {
                  ...prev,
                  settings,
                  lastSyncedAt: new Date().toISOString(),
                };
                stateRef.current = next;
                persistActiveStateLocal(next, activeTenantRef.current);
                return next;
              });
            },
            (err) => {
              const msg = err instanceof Error ? err.message : String(err);
              setCloudSyncError(msg);
            }
          );
        } catch (err) {
          console.error('Supabase sync initialization error:', err);
          const msg = err instanceof Error ? err.message : String(err);
          setCloudSyncError(msg);
        } finally {
          if (!cancelled) {
            setCloudSyncing(false);
          }
        }
      },
      (authErr) => {
        if (cancelled) return;
        const msg = authErr instanceof Error ? authErr.message : String(authErr);
        setCloudSyncError(msg);
        setCloudSyncing(false);
      }
    );

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubCloud) unsubCloud();
    };
  }, [activeTenant?.orgId, state.settings.useOwnStorageOnly, persistActiveStateLocal]);

  // Keep barnhem_supply_requests synced even on kiosk/tablet devices without Google login (RLS unlocked)
  useEffect(() => {
    if (cloudUser || activeTenant || state.settings.useOwnStorageOnly || !isSupabaseConfigured()) {
      return;
    }
    const unsub = subscribePublicSupplyRequests((cloudItems) => {
      setState((prev) => {
        const mergedById = new Map<string, SupplyRequest>();
        for (const item of cloudItems) {
          if (item?.id) mergedById.set(item.id, item);
        }
        for (const localItem of prev.supplyRequests) {
          if (localItem?.id && !mergedById.has(localItem.id)) {
            mergedById.set(localItem.id, localItem);
          }
        }
        const mergedList = Array.from(mergedById.values())
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          .slice(0, 120);
        if (JSON.stringify(mergedList) === JSON.stringify(prev.supplyRequests)) {
          return prev;
        }
        const next: AppState = {
          ...prev,
          supplyRequests: mergedList,
        };
        stateRef.current = next;
        persistActiveStateLocal(next, activeTenantRef.current);
        return next;
      });
    });
    return () => {
      unsub();
    };
  }, [cloudUser, activeTenant, state.settings.useOwnStorageOnly, persistActiveStateLocal]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = getEffectiveNow(state.settings.simulatedTimeIso);
      setNow(current);
      const todayKey = getDateKey(current);
      const currentWeekKey = getMondayWeekKey(current);
      setState((prev) => {
        const needsDailyReset = prev.members.some(
          (m) => m.daily && m.daily.dateKey !== todayKey
        );
        const needsWeekRollover = prev.members.some(
          (m) => m.role === 'kid' && m.allowance?.weekKey !== currentWeekKey
        );
        const needsLogRetentionPrune = hasExpiredWeeklyActivityLogs(prev.weeklyActivityLogs, current);
        const rolledTeamCheck = rolloverTeamRoundIfNewDay(prev.members, prev.settings, current);
        if (!needsDailyReset && !needsWeekRollover && !needsLogRetentionPrune && !rolledTeamCheck.changed) {
          return prev;
        }
        const baseMembers = rolledTeamCheck.changed ? rolledTeamCheck.members : prev.members;
        const nextSettings = rolledTeamCheck.changed ? rolledTeamCheck.settings : prev.settings;
        const next: AppState = {
          ...prev,
          settings: nextSettings,
          members: baseMembers.map((m) => {
            let nextMember =
              m.daily.dateKey === todayKey ? m : { ...m, daily: createEmptyDaily(todayKey, m.daily) };
            if (nextMember.role === 'kid' && nextMember.allowance?.weekKey !== currentWeekKey) {
              const { allowance } = ensureCurrentWeekAllowance(nextMember, current, nextSettings);
              nextMember = { ...nextMember, allowance };
            }
            return nextMember;
          }),
          weeklyActivityLogs: needsLogRetentionPrune
            ? pruneWeeklyActivityLogs(prev.weeklyActivityLogs, current)
            : prev.weeklyActivityLogs,
        };
        stateRef.current = next;
        persistActiveStateLocal(next, activeTenantRef.current);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state.settings.simulatedTimeIso, persistActiveStateLocal]);

  const showAlert = useCallback((payload: ModalAlertPayload) => {
    setAlertPayload(payload);
  }, []);

  const pushStateDiffSafely = useCallback(
    async (prev: AppState, next: AppState, user: CloudUser) => {
      const effectivePrev = pendingRetryBaseStateRef.current ?? prev;
      try {
        await syncStateDiffToCloud(effectivePrev, next, user);
        pendingRetryBaseStateRef.current = null;
        setCloudSyncError(null);
      } catch (err) {
        console.error('Supabase write error:', err);
        pendingRetryBaseStateRef.current = pendingRetryBaseStateRef.current ?? prev;
        const msg = err instanceof Error ? err.message : String(err);
        setCloudSyncError(msg);
      }
    },
    []
  );

  const commitStateChange = useCallback(
    (updater: (prev: AppState) => AppState, eventLabel: string) => {
      const prev = stateRef.current;
      const next = updater(prev);
      const effectiveNow = getEffectiveNow(next.settings.simulatedTimeIso);
      const withSyncMeta: AppState = {
        ...next,
        weeklyActivityLogs: pruneWeeklyActivityLogs(next.weeklyActivityLogs, effectiveNow),
        lastSyncedAt: new Date().toISOString(),
      };
      const tenant = activeTenantRef.current;
      const kidSession = linkedKidSessionRef.current;
      stateRef.current = withSyncMeta;
      setState(withSyncMeta);
      persistActiveStateLocal(withSyncMeta, tenant);
      const user = cloudUserRef.current;
      if (kidSession && user) {
        const prevKid = prev.members.find((m) => m.id === kidSession.memberId);
        const nextKid = withSyncMeta.members.find((m) => m.id === kidSession.memberId);
        if (prevKid && nextKid) {
          void syncLinkedKidSelfToCloud(prevKid, nextKid, kidSession, user).catch((err) => {
            console.error('Linked kid sync error:', err);
            const msg = err instanceof Error ? err.message : String(err);
            setCloudSyncError(msg);
            showAlert({
              icon: '⚠️',
              title: langRef.current === 'th' ? 'บันทึกข้อมูลลง Supabase ไม่สำเร็จ' : 'Supabase Save Error',
              message: msg,
              tone: 'pink',
            });
          });
        }
        if (withSyncMeta.polls !== prev.polls) {
          const changedPolls = withSyncMeta.polls.filter((nextPoll) => {
            const prevPoll = prev.polls.find((p) => p.id === nextPoll.id);
            return !prevPoll || JSON.stringify(prevPoll) !== JSON.stringify(nextPoll);
          });
          for (const poll of changedPolls) {
            void syncLinkedKidPollVoteToCloud(poll, kidSession, user).catch((err) => {
              console.error('Linked kid poll vote sync error:', err);
              const msg = err instanceof Error ? err.message : String(err);
              setCloudSyncError(msg);
              showAlert({
                icon: '⚠️',
                title: langRef.current === 'th' ? 'บันทึกคะแนนโหวตไม่สำเร็จ' : 'Vote Save Error',
                message: msg,
                tone: 'pink',
              });
            });
          }
        }
        return;
      }
      void postSyncToDriveOrSheet(withSyncMeta, eventLabel);
      if (user) {
        const canSyncTenant = Boolean(tenant && tenant.ownerUid === user.uid);
        const canSyncFoundation =
          foundationSyncAuthorizedRef.current ||
          isAuthorizedFoundationUser(user, withSyncMeta.settings, tenant);
        if (canSyncTenant && withSyncMeta.settings.useOwnStorageOnly) {
          return;
        }
        if (canSyncFoundation) {
          void pushStateDiffSafely(prev, withSyncMeta, user);
        }
      }
    },
    [persistActiveStateLocal, pushStateDiffSafely, showAlert]
  );

  const handlePullFromCloud = useCallback(
    async (options?: { silent?: boolean }) => {
      const user = cloudUserRef.current;
      if (!user) {
        const msg =
          getSupabaseConfigError(langRef.current) ||
          (langRef.current === 'th'
            ? 'กรุณาเชื่อมต่อ Google Account เพื่อดึงข้อมูลจาก Supabase ค่ะ'
            : 'Please sign in with Google to pull data from Supabase.');
        if (!options?.silent) {
          setCloudSyncError(msg);
          showAlert({
            icon: '🔐',
            title: langRef.current === 'th' ? 'ยังไม่ได้เข้าสู่ระบบคลาวด์' : 'Not Signed In',
            message: msg,
            tone: 'peach',
          });
        }
        return;
      }
      const tenant = activeTenantRef.current;
      const canSyncTenant = Boolean(tenant && tenant.ownerUid === user.uid);
      if (canSyncTenant && stateRef.current.settings.useOwnStorageOnly) return;
      const canPullFoundation =
        foundationSyncAuthorizedRef.current ||
        isAuthorizedFoundationUser(user, stateRef.current.settings, tenant);
      if (!canPullFoundation) return;

      lastCloudPullAtRef.current = Date.now();
      if (!options?.silent) setCloudSyncing(true);
      try {
        if (pendingRetryBaseStateRef.current) {
          await pushStateDiffSafely(
            pendingRetryBaseStateRef.current,
            stateRef.current,
            user
          );
        }
        const pulled = await pullFoundationCloudOnce();
        setCloudSyncError(null);
        setState((prev) => {
          const next: AppState = {
            ...prev,
            ...(pulled.members ? { members: pulled.members } : {}),
            ...(pulled.recordsPatch ?? {}),
            ...(pulled.settings ? { settings: pulled.settings } : {}),
            lastSyncedAt: new Date().toISOString(),
          };
          stateRef.current = next;
          persistActiveStateLocal(next, activeTenantRef.current);
          return next;
        });
        if (!options?.silent) {
          showAlert({
            icon: '☁️✅',
            title:
              langRef.current === 'th'
                ? 'ดึงข้อมูลล่าสุดจาก Supabase แล้ว!'
                : 'Synced Latest Supabase Data!',
            message:
              langRef.current === 'th'
                ? 'อัปเดตสถานะเวรทิ้งขยะ รายชื่อ และข้อมูลทั้งหมดให้ตรงกับฐานข้อมูล Supabase ล่าสุดเรียบร้อยค่ะ'
                : 'Members, logs, polls, and records are now refreshed from Supabase.',
            tone: 'mint',
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setCloudSyncError(msg);
        if (!options?.silent) {
          showAlert({
            icon: '⚠️',
            title:
              langRef.current === 'th'
                ? 'ดึงข้อมูลจาก Supabase ไม่สำเร็จ'
                : 'Supabase Refresh Failed',
            message: msg,
            tone: 'pink',
          });
        }
      } finally {
        if (!options?.silent) setCloudSyncing(false);
      }
    },
    [persistActiveStateLocal, pushStateDiffSafely, showAlert]
  );

  const handleRefreshSecretPolls = useCallback(async () => {
    const user = cloudUserRef.current;
    if (!user) {
      const configErr = getSupabaseConfigError(langRef.current);
      const msg =
        configErr ||
        (langRef.current === 'th'
          ? 'กรุณาเชื่อมต่อ Google Account เพื่อดึงหัวข้อโหวตล่าสุดจากฐานข้อมูล Supabase ค่ะ'
          : 'Please sign in with Google to load latest secret polls from Supabase.');
      setCloudSyncError(msg);
      showAlert({
        icon: '🔐',
        title: langRef.current === 'th' ? 'กรุณาเชื่อมต่อคลาวด์ก่อน' : 'Sign In Required',
        message: msg,
        tone: 'peach',
      });
      return;
    }
    await handlePullFromCloud({ silent: false });
  }, [handlePullFromCloud, showAlert]);

  // Auto-refresh from Supabase when browser wakes/focuses tab or regains internet
  useEffect(() => {
    const triggerRefreshIfDue = () => {
      if (Date.now() - lastCloudPullAtRef.current < 8000) return;
      void handlePullFromCloud({ silent: true });
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerRefreshIfDue();
      }
    };
    const handleOnline = () => {
      lastCloudPullAtRef.current = 0;
      triggerRefreshIfDue();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [handlePullFromCloud]);

  const handleForceSeedCloud = useCallback(async () => {
    const user = cloudUserRef.current;
    if (!user) {
      const msg =
        getSupabaseConfigError(langRef.current) ||
        (langRef.current === 'th'
          ? 'กรุณาล็อกอิน Google ก่อนอัปโหลดข้อมูลขึ้น Supabase ค่ะ'
          : 'Please sign in with Google before uploading to Supabase.');
      setCloudSyncError(msg);
      showAlert({
        icon: '🔐',
        title: langRef.current === 'th' ? 'ยังไม่ได้เข้าสู่ระบบคลาวด์' : 'Not Signed In',
        message: msg,
        tone: 'peach',
      });
      return;
    }
    const tenant = activeTenantRef.current;
    const canSyncTenant = Boolean(tenant && tenant.ownerUid === user.uid);
    if (canSyncTenant && stateRef.current.settings.useOwnStorageOnly) return;
    const canUpload =
      foundationSyncAuthorizedRef.current ||
      isAuthorizedFoundationUser(user, stateRef.current.settings, tenant);
    if (!canUpload) {
      const msg =
        langRef.current === 'th'
          ? `อีเมล ${user.email ?? ''} ยังไม่มีสิทธิ์อัปโหลดข้อมูล (กรุณาเพิ่มใน allowed_emails ของ barnhem_settings.main)`
          : `Email ${user.email ?? ''} is not authorized to upload.`;
      setCloudSyncError(msg);
      showAlert({
        icon: '🔒',
        title: langRef.current === 'th' ? 'ไม่มีสิทธิ์บันทึกข้อมูล' : 'Upload Unauthorized',
        message: msg,
        tone: 'pink',
      });
      return;
    }

    setCloudSyncing(true);
    try {
      const emptyPrev: AppState = {
        ...stateRef.current,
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
        mysteryBoards: [],
      };
      await syncStateDiffToCloud(emptyPrev, stateRef.current, user);
      pendingRetryBaseStateRef.current = null;
      setCloudSyncError(null);
      showAlert({
        icon: '☁️⬆️',
        title:
          langRef.current === 'th'
            ? 'อัปโหลดข้อมูลจากเครื่องนี้ขึ้น Supabase แล้ว!'
            : 'Uploaded Local Data to Supabase!',
        message:
          langRef.current === 'th'
            ? 'ข้อมูลทั้งหมดของเครื่องนี้ถูกบันทึกขึ้นฐานข้อมูล Supabase แล้ว เครื่องอื่นสามารถกดรีเฟรชหรือรอรับข้อมูลอัตโนมัติได้เลยค่ะ'
            : 'All data from this device has been pushed to Supabase.',
        tone: 'mint',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setCloudSyncError(msg);
      showAlert({
        icon: '⚠️',
        title:
          langRef.current === 'th'
            ? 'อัปโหลดขึ้น Supabase ไม่สำเร็จ'
            : 'Upload to Supabase Failed',
        message: msg,
        tone: 'pink',
      });
    } finally {
      setCloudSyncing(false);
    }
  }, [showAlert]);

  const makeWeeklyLog = useCallback(
    (
      kid: Member,
      actionLabel: string,
      status: WeeklyActivityStatus,
      recordedBy: string,
      note?: string
    ): WeeklyActivityLog => {
      const timeText = now.toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      return {
        id: `wal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kidId: kid.id,
        kidNickname: kid.nickname,
        kidEmoji: kid.emoji,
        kidGroup: kid.group,
        dateKey: getDateKey(now),
        timeText: `${timeText} น.`,
        actionLabel,
        status,
        ...(note ? { note } : {}),
        recordedBy,
        createdAt: now.toISOString(),
      };
    },
    [now]
  );

  const handleUpdateKid = useCallback(
    (kidId: string, updater: (prev: Member) => Member, eventLabel: string) => {
      commitStateChange((prev) => {
        const prevKid = prev.members.find((m) => m.id === kidId);
        if (!prevKid) return prev;
        const nextKid = updater(prevKid);
        let extraLogs: WeeklyActivityLog[] = [];

        if (prevKid.role === 'kid') {
          const prevFine = prevKid.penalty?.lateFineThb ?? 0;
          const nextFine = nextKid.penalty?.lateFineThb ?? 0;
          const prevAway = prevKid.allowance?.awayUntilDateKey ?? '';
          const nextAway = nextKid.allowance?.awayUntilDateKey ?? '';
          const dailyChanged = JSON.stringify(prevKid.daily) !== JSON.stringify(nextKid.daily);
          const starHistoryChanged =
            (nextKid.starHistory?.length ?? 0) !== (prevKid.starHistory?.length ?? 0) ||
            nextKid.stars !== prevKid.stars;
          const shopChanged =
            (nextKid.ownedShopItemIds?.length ?? 0) !== (prevKid.ownedShopItemIds?.length ?? 0);
          const coinChanged =
            (nextKid.allowance?.coinHistory?.length ?? 0) !==
            (prevKid.allowance?.coinHistory?.length ?? 0);
          const isLateLabel =
            eventLabel.toLowerCase().includes('late') || eventLabel.includes('สาย');

          if (nextAway && nextAway !== prevAway) {
            extraLogs = [
              makeWeeklyLog(
                nextKid,
                'ลา / กลับบ้าน / ไม่อยู่',
                'sick_leave',
                'ระบบเช็คชื่อ',
                nextKid.allowance?.awayReason
              ),
            ];
          } else if (nextFine > prevFine || isLateLabel) {
            extraLogs = [
              makeWeeklyLog(nextKid, eventLabel || 'ทำรายการสาย', 'late', 'ระบบเช็คชื่อ'),
            ];
          } else if (dailyChanged) {
            extraLogs = [
              makeWeeklyLog(nextKid, eventLabel || 'ใช้งาน / เช็คอินประจำวัน', 'on_time', 'น้องกดเช็คอิน'),
            ];
          } else if (starHistoryChanged || shopChanged || coinChanged) {
            const latestReason = nextKid.starHistory?.[0]?.reason;
            extraLogs = [
              makeWeeklyLog(
                nextKid,
                eventLabel || latestReason || 'ทำรายการโปรไฟล์ / มินิมาร์ท',
                'on_time',
                'น้องทำรายการ',
                latestReason && latestReason !== eventLabel ? latestReason : undefined
              ),
            ];
          }
        }

        return {
          ...prev,
          members: prev.members.map((m) => (m.id === kidId ? nextKid : m)),
          ...(extraLogs.length > 0
            ? {
                weeklyActivityLogs: pruneWeeklyActivityLogs(
                  [...extraLogs, ...(prev.weeklyActivityLogs ?? [])],
                  now
                ),
              }
            : {}),
        };
      }, eventLabel);
    },
    [commitStateChange, makeWeeklyLog]
  );

  const handleAddSickReport = useCallback(
    (report: SickReport) => {
      commitStateChange(
        (prev) => {
          const targetKid = prev.members.find((m) => m.id === report.kidId);
          const logEntry = targetKid
            ? makeWeeklyLog(
                targetKid,
                'แจ้งป่วย / พักรักษาตัว',
                'sick_leave',
                report.kidNickname,
                report.symptoms
              )
            : null;
          return {
            ...prev,
            sickReports: [report, ...prev.sickReports],
            ...(logEntry
              ? {
                  weeklyActivityLogs: [logEntry, ...(prev.weeklyActivityLogs ?? [])].slice(
                    0,
                    300
                  ),
                }
              : {}),
          };
        },
        'Add Sick Report'
      );
    },
    [commitStateChange, makeWeeklyLog]
  );

  const handleAddSnackBill = useCallback(
    (bill: SnackBill) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          snackBills: [bill, ...prev.snackBills],
        }),
        'Add Snack/Shop Bill'
      );
    },
    [commitStateChange]
  );

  const handleSaveReturnHomePhoto = useCallback(
    (photo: ReturnHomePhoto) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          returnHomePhotos: [photo, ...prev.returnHomePhotos].slice(0, 60),
        }),
        `Return Home Photo (${photo.kidNickname})`
      );
    },
    [commitStateChange]
  );

  const handleDeleteReturnHomePhoto = useCallback(
    (photoId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          returnHomePhotos: prev.returnHomePhotos.filter((p) => p.id !== photoId),
        }),
        'Delete Timestamp Check-In Photo'
      );
    },
    [commitStateChange]
  );

  // --- Community Features: Announcements, Secret Polls, Outing Trips & Private Backchannel ---
  const handleCastSecretVote = useCallback(
    (pollId: string, optionId: string, kidId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          polls: prev.polls.map((poll) => {
            if (poll.id !== pollId || poll.closed || poll.votedKidIds.includes(kidId)) {
              return poll;
            }
            return {
              ...poll,
              options: poll.options.map((opt) =>
                opt.id === optionId ? { ...opt, votes: opt.votes + 1 } : opt
              ),
              votedKidIds: [...poll.votedKidIds, kidId],
              kidChoices: {
                ...(poll.kidChoices ?? {}),
                [kidId]: optionId,
              },
            };
          }),
        }),
        'Cast Anonymous Secret Vote'
      );
    },
    [commitStateChange]
  );

  const handleToggleTripRsvp = useCallback(
    (tripId: string, kidId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          trips: prev.trips.map((trip) => {
            if (trip.id !== tripId) return trip;
            const exists = trip.attendeeIds.includes(kidId);
            return {
              ...trip,
              attendeeIds: exists
                ? trip.attendeeIds.filter((id) => id !== kidId)
                : [...trip.attendeeIds, kidId],
            };
          }),
        }),
        'Toggle Outing Trip RSVP'
      );
    },
    [commitStateChange]
  );

  const handleSendPrivateMessage = useCallback(
    (msg: PrivateCareMessage) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          privateMessages: [msg, ...prev.privateMessages],
        }),
        `Private Care Message (${msg.kidNickname})`
      );
    },
    [commitStateChange]
  );

  const handleAddAnnouncement = useCallback(
    (ann: Announcement) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          announcements: [ann, ...prev.announcements],
        }),
        `Add Announcement (${ann.title})`
      );
    },
    [commitStateChange]
  );

  const handleUpdateAnnouncement = useCallback(
    (annId: string, updates: Partial<Announcement>) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          announcements: prev.announcements.map((a) =>
            a.id === annId
              ? { ...a, ...updates, updatedAt: new Date().toISOString() }
              : a
          ),
        }),
        'Update Announcement'
      );
    },
    [commitStateChange]
  );

  const handleTogglePinAnnouncement = useCallback(
    (annId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          announcements: prev.announcements.map((a) =>
            a.id === annId ? { ...a, pinned: !a.pinned } : a
          ),
        }),
        'Toggle Pin Announcement'
      );
    },
    [commitStateChange]
  );

  const handleDeleteAnnouncement = useCallback(
    (annId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          announcements: prev.announcements.filter((a) => a.id !== annId),
        }),
        'Delete Announcement'
      );
    },
    [commitStateChange]
  );

  const handleToggleStaffTaskDone = useCallback(
    (annId: string, actorName: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          announcements: prev.announcements.map((a) =>
            a.id === annId
              ? {
                  ...a,
                  taskCompleted: !a.taskCompleted,
                  taskCompletedBy: !a.taskCompleted ? actorName : undefined,
                  taskCompletedAt: !a.taskCompleted ? now.toISOString() : undefined,
                }
              : a
          ),
        }),
        'Toggle Staff Work Task Status'
      );
    },
    [commitStateChange, now]
  );

  const handleCreatePoll = useCallback(
    (poll: SecretPoll) => {
      const cleanPoll = sanitizeSaturdayLatePenaltyPoll(poll).poll;
      commitStateChange(
        (prev) => ({
          ...prev,
          polls: [cleanPoll, ...prev.polls],
        }),
        `Create Secret Poll (${cleanPoll.question})`
      );
    },
    [commitStateChange]
  );

  const handleToggleClosePoll = useCallback(
    (pollId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          polls: prev.polls.map((p) => {
            if (p.id !== pollId) return p;
            const nextClosed = !p.closed;
            return {
              ...p,
              closed: nextClosed,
              reopenedAfterAutoClose: !nextClosed ? true : p.reopenedAfterAutoClose,
            };
          }),
        }),
        'Toggle Poll Closed'
      );
    },
    [commitStateChange]
  );

  const handleDeletePoll = useCallback(
    (pollId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          polls: prev.polls.filter((p) => p.id !== pollId),
        }),
        'Delete Poll'
      );
    },
    [commitStateChange]
  );

  const handleCreateTrip = useCallback(
    (trip: OutingTrip) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          trips: [trip, ...prev.trips],
        }),
        `Create Outing Trip (${trip.title})`
      );
    },
    [commitStateChange]
  );

  const handleDeleteTrip = useCallback(
    (tripId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          trips: prev.trips.filter((t) => t.id !== tripId),
        }),
        'Delete Outing Trip'
      );
    },
    [commitStateChange]
  );

  const handleReplyPrivateMessage = useCallback(
    (msgId: string, replyText: string, staffName: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          privateMessages: prev.privateMessages.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  readByStaff: true,
                  staffReply: replyText,
                  staffReplyBy: staffName,
                  repliedAt: new Date().toISOString(),
                }
              : m
          ),
        }),
        'Reply Private Message'
      );
    },
    [commitStateChange]
  );

  const handleMarkMessageRead = useCallback(
    (msgId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          privateMessages: prev.privateMessages.map((m) =>
            m.id === msgId ? { ...m, readByStaff: true } : m
          ),
        }),
        'Mark Private Message Read'
      );
    },
    [commitStateChange]
  );

  // --- New Useful Care Features: Lost & Found, Supplies Wishlist, Kindness Cards, Deed Redemption ---
  const handleAddLostFound = useCallback(
    (item: LostFoundItem) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          lostFoundItems: [item, ...prev.lostFoundItems].slice(0, 60),
        }),
        `Post Lost/Found: ${item.title}`
      );
    },
    [commitStateChange]
  );

  const handleClaimLostFound = useCallback(
    (itemId: string, kid: Member) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          lostFoundItems: prev.lostFoundItems.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  status: 'claimed',
                  claimedByKidId: kid.id,
                  claimedByNickname: kid.nickname,
                }
              : item
          ),
        }),
        `Claim Lost/Found (${kid.nickname})`
      );
    },
    [commitStateChange]
  );

  const handleResolveLostFound = useCallback(
    (itemId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          lostFoundItems: prev.lostFoundItems.map((item) =>
            item.id === itemId ? { ...item, status: 'claimed' } : item
          ),
        }),
        'Resolve Lost/Found Item'
      );
    },
    [commitStateChange]
  );

  const handleDeleteLostFound = useCallback(
    (itemId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          lostFoundItems: prev.lostFoundItems.filter((item) => item.id !== itemId),
        }),
        'Delete Lost/Found Item'
      );
    },
    [commitStateChange]
  );

  const persistSupplyRequestNow = useCallback(
    (req: SupplyRequest) => {
      const tenant = activeTenantRef.current;
      if (tenant && stateRef.current.settings.useOwnStorageOnly) return;
      if (!isSupabaseConfigured()) {
        const msg =
          getSupabaseConfigError(langRef.current) ||
          'ยังไม่ได้ตั้งค่า Supabase Anon Key (EXTERNAL_SUPABASE_ANON_KEY)';
        setCloudSyncError(msg);
        return;
      }
      void upsertSupplyRequestToSupabase(req, cloudUserRef.current?.id)
        .then(() => {
          setCloudSyncError(null);
        })
        .catch((err) => {
          console.error('Supabase barnhem_supply_requests save error:', err);
          const msg = err instanceof Error ? err.message : String(err);
          setCloudSyncError(msg);
          showAlert({
            icon: '⚠️',
            title:
              langRef.current === 'th'
                ? 'บันทึกลงตาราง barnhem_supply_requests ไม่สำเร็จ'
                : 'Failed to Save Supply Request to Supabase',
            message: msg,
            tone: 'pink',
          });
        });
    },
    [showAlert]
  );

  const handleSubmitSupplyRequest = useCallback(
    (req: SupplyRequest) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          supplyRequests: [req, ...prev.supplyRequests].slice(0, 120),
        }),
        `Supply Request: ${req.itemName}`
      );
      persistSupplyRequestNow(req);
    },
    [commitStateChange, persistSupplyRequestNow]
  );

  const handleUpdateSupplyStatus = useCallback(
    (reqId: string, status: 'approved' | 'delivered', staffName: string) => {
      const targetReq = stateRef.current.supplyRequests.find((r) => r.id === reqId);
      const updatedReq: SupplyRequest | null = targetReq
        ? { ...targetReq, status, approvedBy: staffName }
        : null;
      commitStateChange(
        (prev) => ({
          ...prev,
          supplyRequests: prev.supplyRequests.map((r) =>
            r.id === reqId ? { ...r, status, approvedBy: staffName } : r
          ),
        }),
        `Update Supply Request (${status})`
      );
      if (updatedReq) {
        persistSupplyRequestNow(updatedReq);
      }
    },
    [commitStateChange, persistSupplyRequestNow]
  );

  const handleSendKindnessCard = useCallback(
    (card: KindnessCard) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          kindnessCards: [card, ...prev.kindnessCards].slice(0, 100),
          members: prev.members.map((m) => {
            if (m.id === card.fromKidId) {
              return {
                ...m,
                stars: m.stars + 2,
                starHistory: [
                  {
                    id: `tx_kind_from_${Date.now()}`,
                    timestamp: card.createdAt,
                    reason: `💛 ส่งการ์ดขอบคุณให้ ${card.toNickname} (+2 ⭐)`,
                    amount: 2,
                  },
                  ...m.starHistory,
                ].slice(0, 60),
              };
            }
            if (m.id === card.toMemberId && m.role === 'kid') {
              return {
                ...m,
                stars: m.stars + 2,
                starHistory: [
                  {
                    id: `tx_kind_to_${Date.now()}`,
                    timestamp: card.createdAt,
                    reason: `💛 ได้รับการ์ดขอบคุณจาก น้อง${card.fromNickname} (+2 ⭐)`,
                    amount: 2,
                  },
                  ...m.starHistory,
                ].slice(0, 60),
              };
            }
            return m;
          }),
        }),
        `Kindness Card: ${card.fromNickname} -> ${card.toNickname}`
      );
    },
    [commitStateChange]
  );

  const handleAssignDeedRedemption = useCallback(
    (deed: DeedRedemption) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          deedRedemptions: [deed, ...prev.deedRedemptions].slice(0, 80),
        }),
        `Assign Deed Redemption (${deed.kidNickname})`
      );
    },
    [commitStateChange]
  );

  const handleSubmitDeedRedemption = useCallback(
    (deedId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          deedRedemptions: prev.deedRedemptions.map((d) =>
            d.id === deedId && d.status === 'assigned'
              ? { ...d, status: 'kid_submitted' }
              : d
          ),
        }),
        'Submit Deed Redemption'
      );
    },
    [commitStateChange]
  );

  const handleApproveDeedRedemption = useCallback(
    (deedId: string) => {
      commitStateChange((prev) => {
        const targetDeed = prev.deedRedemptions.find((d) => d.id === deedId);
        if (!targetDeed || targetDeed.status === 'approved') return prev;
        const approvedAt = new Date().toISOString();
        return {
          ...prev,
          deedRedemptions: prev.deedRedemptions.map((d) =>
            d.id === deedId ? { ...d, status: 'approved', approvedAt } : d
          ),
          members: prev.members.map((m) => {
            if (m.id !== targetDeed.kidId) return m;
            const nextFine = Math.max(
              0,
              m.penalty.lateFineThb - targetDeed.fineReductionThb
            );
            return {
              ...m,
              stars: m.stars + targetDeed.starsBonus,
              penalty: {
                ...m.penalty,
                lateFineThb: nextFine,
              },
              starHistory: [
                {
                  id: `tx_deed_${Date.now()}`,
                  timestamp: approvedAt,
                  reason: `⚖️ ไถ่ค่าปรับด้วยความดี: ${targetDeed.deedTitle} (ลดค่าปรับ ฿${targetDeed.fineReductionThb}${
                    targetDeed.starsBonus > 0 ? ` · +${targetDeed.starsBonus} ⭐` : ''
                  })`,
                  amount: targetDeed.starsBonus,
                },
                ...m.starHistory,
              ].slice(0, 60),
            };
          }),
        };
      }, 'Approve Deed Redemption');
    },
    [commitStateChange]
  );

  const handleSendFriendVisitRequest = useCallback(
    (req: FriendVisitRequest) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          friendVisits: [req, ...(prev.friendVisits ?? [])].slice(0, 80),
        }),
        `Friend Visit Request: ${req.fromKidNickname} -> ${req.toKidNickname}`
      );
    },
    [commitStateChange]
  );

  const handleRespondFriendVisit = useCallback(
    (visitId: string, decision: 'accepted' | 'declined' | 'ended') => {
      commitStateChange((prev) => {
        const visits = prev.friendVisits ?? [];
        const target = visits.find((v) => v.id === visitId);
        if (!target) return prev;
        const nowIso = new Date().toISOString();
        return {
          ...prev,
          friendVisits: visits.map((v) => {
            if (v.id === visitId) {
              return { ...v, status: decision, respondedAt: nowIso };
            }
            // When accepting a new hangout, gracefully close older active hangouts for either kid
            if (
              decision === 'accepted' &&
              v.status === 'accepted' &&
              (v.fromKidId === target.fromKidId ||
                v.toKidId === target.fromKidId ||
                v.fromKidId === target.toKidId ||
                v.toKidId === target.toKidId)
            ) {
              return { ...v, status: 'ended', respondedAt: nowIso };
            }
            return v;
          }),
        };
      }, `Friend Visit Response (${decision})`);
    },
    [commitStateChange]
  );

  const handleRecordRulePenalty = useCallback(
    (
      kidId: string,
      amountThb: number,
      reason: string,
      recordedBy: string,
      extraMemberUpdater?: (prev: Member) => Member
    ) => {
      commitStateChange((prev) => {
        const target = prev.members.find((m) => m.id === kidId);
        if (!target) return prev;
        const baseMember = extraMemberUpdater ? extraMemberUpdater(target) : target;
        const { nextAllowance, poolLog } = applyRulePenaltyToKidAndPool(
          baseMember,
          amountThb,
          reason,
          recordedBy,
          now,
          prev.settings
        );
        const weeklyEntry = makeWeeklyLog(
          baseMember,
          reason || 'มาสาย / ผิดกฎ',
          'late',
          recordedBy,
          amountThb > 0 ? `หัก ${amountThb} ฿` : undefined
        );
        return {
          ...prev,
          goldenPoolLogs: [poolLog, ...(prev.goldenPoolLogs ?? [])].slice(0, 120),
          weeklyActivityLogs: [weeklyEntry, ...(prev.weeklyActivityLogs ?? [])].slice(0, 300),
          members: prev.members.map((m) =>
            m.id === kidId
              ? {
                  ...baseMember,
                  allowance: nextAllowance,
                }
              : m
          ),
        };
      }, `Rule Penalty -> Golden Pool (${reason})`);
    },
    [commitStateChange, makeWeeklyLog, now]
  );

  const handleSimulateNextSchoolDay = useCallback(
    (kidId: string) => {
      commitStateChange((prev) => {
        const target = prev.members.find((m) => m.id === kidId);
        if (!target) return prev;
        const res = applyDailySchoolDeduction(target, now, prev.settings, true);
        if (!res.deducted) {
          showAlert({
            icon: '📅',
            title: lang === 'th' ? 'หักครบทุกวันเรียนของสัปดาห์นี้แล้ว' : 'All School Days Deducted This Week',
            message:
              lang === 'th'
                ? 'สัปดาห์นี้หักค่าไปโรงเรียนครบ 5 วันแล้ว กด "เริ่มสัปดาห์ใหม่วันจันทร์" เพื่อเติมรอบใหม่ได้เลย'
                : 'All weekdays this week are already deducted.',
            tone: 'yellow',
          });
          return prev;
        }
        return {
          ...prev,
          members: prev.members.map((m) =>
            m.id === kidId ? { ...m, allowance: res.allowance } : m
          ),
        };
      }, 'Simulate Next School Day Deduction');
    },
    [commitStateChange, lang, now, showAlert]
  );

  const handleTriggerMondayReset = useCallback(
    (kidId?: string) => {
      commitStateChange((prev) => {
        return {
          ...prev,
          members: prev.members.map((m) => {
            if (m.role !== 'kid') return m;
            if (kidId && m.id !== kidId) return m;
            const res = triggerManualMondayReset(m, now, prev.settings);
            return {
              ...m,
              allowance: res.allowance,
            };
          }),
        };
      }, kidId ? `Monday Reset (${kidId})` : 'Monday Reset (All Kids)');
      showAlert({
        icon: '📅🐷',
        title:
          lang === 'th'
            ? kidId
              ? 'เริ่มสัปดาห์ใหม่วันจันทร์สำเร็จ!'
              : 'เริ่มสัปดาห์ใหม่วันจันทร์ให้น้องๆ ทุกคนแล้ว!'
            : 'Monday Rollover Applied!',
        message:
          lang === 'th'
            ? 'ระบบคำนวณยอดตั้งต้น (เช่น 350 - ยอดผิดกฎสัปดาห์ก่อน) และเติมเข้ากระปุกหมูสีชมพูเรียบร้อย'
            : 'Weekly school allowance (base minus previous penalties) loaded into Pink Piggy Banks.',
        tone: 'mint',
      });
    },
    [commitStateChange, lang, now, showAlert]
  );

  const handleApplyTeamStarsState = useCallback(
    (
      updater: (prevSettings: AppSettings, prevMembers: Member[]) => {
        settings: AppSettings;
        members: Member[];
      },
      eventLabel: string
    ) => {
      commitStateChange((prev) => {
        const result = updater(prev.settings, prev.members);
        return {
          ...prev,
          settings: result.settings,
          members: result.members,
        };
      }, eventLabel);
    },
    [commitStateChange]
  );

  const handleAddGoldenPoolPayout = useCallback(
    (amountThb: number, reason: string, recordedBy: string) => {
      const cleanAmt = Math.max(1, Math.round(amountThb));
      const log: GoldenPoolLog = {
        id: `gp_out_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kidId: 'house_all',
        kidNickname: 'ส่วนรวมทั้งบ้าน',
        amount: -cleanAmt,
        kind: 'group_payout',
        reason,
        recordedBy,
        createdAt: now.toISOString(),
      };
      commitStateChange(
        (prev) => ({
          ...prev,
          goldenPoolLogs: [log, ...(prev.goldenPoolLogs ?? [])].slice(0, 120),
        }),
        `Golden Pool Group Payout (-${cleanAmt} THB)`
      );
      showAlert({
        icon: '🎁🪙',
        title: lang === 'th' ? `บันทึกเบิกกองทุนกลาง -${cleanAmt} ฿ แล้ว!` : `Pool Payout -${cleanAmt} THB Saved!`,
        message: reason,
        tone: 'mint',
      });
    },
    [commitStateChange, lang, now, showAlert]
  );

  const handleSubmitStaffLeave = useCallback(
    (leave: StaffLeaveRecord) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          staffLeaves: [leave, ...(prev.staffLeaves ?? [])].slice(0, 120),
        }),
        `Staff Leave: ${leave.staffName} (${leave.dateKey})`
      );
    },
    [commitStateChange]
  );

  const handleUpdateStaffLeaveSubstitute = useCallback(
    (leaveId: string, substituteName: string) => {
      const cleanSub = substituteName.trim();
      commitStateChange(
        (prev) => ({
          ...prev,
          staffLeaves: (prev.staffLeaves ?? []).map((l) =>
            l.id === leaveId
              ? {
                  ...l,
                  substituteName: cleanSub || undefined,
                }
              : l
          ),
        }),
        `Update Staff Leave Substitute (${cleanSub || 'Cleared'})`
      );
    },
    [commitStateChange]
  );

  const handleAcknowledgeStaffLeave = useCallback(
    (leaveId: string, byName: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          staffLeaves: (prev.staffLeaves ?? []).map((l) =>
            l.id === leaveId
              ? {
                  ...l,
                  acknowledgedBy: byName,
                  acknowledgedAt: now.toISOString(),
                }
              : l
          ),
        }),
        `Acknowledge Staff Leave (${byName})`
      );
    },
    [commitStateChange, now]
  );

  const handleCancelStaffLeave = useCallback(
    (leaveId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          staffLeaves: (prev.staffLeaves ?? []).map((l) =>
            l.id === leaveId ? { ...l, status: 'cancelled' } : l
          ),
        }),
        'Cancel Staff Leave'
      );
    },
    [commitStateChange]
  );

  const handleExpressKioskScan = useCallback(
    (rawCode: string) => {
      const currentState = stateRef.current;
      const clean = rawCode.trim().toLowerCase();
      const kid = currentState.members.find(
        (m) =>
          m.role === 'kid' &&
          (m.id.toLowerCase() === clean || m.pin === rawCode.trim())
      );
      if (!kid) {
        playKioskChime(false);
        return null;
      }
      const todayKey = getDateKey(now);
      const isSickToday = currentState.sickReports.some(
        (r) => r.kidId === kid.id && r.dateKey === todayKey && !r.resolved
      );
      const result = evaluateExpressKioskScan(kid, now, lang, currentState.settings, isSickToday);
      playKioskChime(result.success);
      if (result.updatedKid) {
        const updated = result.updatedKid;
        const isLateScan = Boolean(result.fineThb && result.fineThb > 0) || result.bannerTitle.includes('สาย');
        const scanLog = makeWeeklyLog(
          updated,
          result.bannerTitle,
          isLateScan ? 'late' : 'on_time',
          'QR Kiosk',
          result.fineReason
        );
        commitStateChange(
          (prev) => ({
            ...prev,
            members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
            weeklyActivityLogs: [scanLog, ...(prev.weeklyActivityLogs ?? [])].slice(0, 300),
          }),
          `Express Kiosk Scan: ${updated.nickname}`
        );
      }
      return result;
    },
    [commitStateChange, lang, makeWeeklyLog, now]
  );

  const handleOneTapGoToSchool = useCallback(
    (kidId: string) => {
      const currentState = stateRef.current;
      const kid = currentState.members.find((m) => m.role === 'kid' && m.id === kidId);
      if (!kid) {
        playKioskChime(false);
        return null;
      }
      const todayKey = getDateKey(now);
      const isSickToday = currentState.sickReports.some(
        (r) => r.kidId === kid.id && r.dateKey === todayKey && !r.resolved
      );
      const result = evaluateOneTapGoToSchool(
        kid,
        now,
        lang,
        currentState.settings,
        isSickToday,
        currentState.polls
      );
      playKioskChime(result.success);
      if (result.updatedKid) {
        commitStateChange((prev) => {
          const freshKid = prev.members.find((m) => m.id === kidId && m.role === 'kid');
          if (!freshKid || freshKid.daily.vanOrMorningChecked) return prev;
          const freshSick = prev.sickReports.some(
            (r) => r.kidId === freshKid.id && r.dateKey === todayKey && !r.resolved
          );
          const freshRes = evaluateOneTapGoToSchool(
            freshKid,
            now,
            lang,
            prev.settings,
            freshSick,
            prev.polls
          );
          const updated = freshRes.updatedKid;
          if (!updated) return prev;
          const isLate = Boolean(freshRes.fineThb && freshRes.fineThb > 0);
          const logEntry = makeWeeklyLog(
            updated,
            'ไปโรงเรียน (ปุ่มด่วน)',
            isLate ? 'late' : 'on_time',
            'ปุ่มด่วนหน้าแรก',
            freshRes.fineReason
          );
          if (freshRes.fineThb && freshRes.fineThb > 0) {
            const { nextAllowance, poolLog } = applyRulePenaltyToKidAndPool(
              updated,
              freshRes.fineThb,
              freshRes.fineReason ?? 'ไปโรงเรียนสาย',
              'ปุ่มด่วนไปโรงเรียน',
              now,
              prev.settings
            );
            return {
              ...prev,
              goldenPoolLogs: [poolLog, ...(prev.goldenPoolLogs ?? [])].slice(0, 120),
              weeklyActivityLogs: [logEntry, ...(prev.weeklyActivityLogs ?? [])].slice(0, 300),
              members: prev.members.map((m) =>
                m.id === updated.id ? { ...updated, allowance: nextAllowance } : m
              ),
            };
          }
          return {
            ...prev,
            weeklyActivityLogs: [logEntry, ...(prev.weeklyActivityLogs ?? [])].slice(0, 300),
            members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
          };
        }, `One-Tap Go To School: ${kid.nickname}`);
      }
      return result;
    },
    [commitStateChange, lang, makeWeeklyLog, now]
  );

  const handleOneTapHomeAction = useCallback(
    (actionId: HomeQuickActionId, kidId: string, detailOverride?: string) => {
      if (actionId === 'morning_school') {
        return handleOneTapGoToSchool(kidId);
      }
      const currentState = stateRef.current;
      const kid = currentState.members.find((m) => m.role === 'kid' && m.id === kidId);
      if (!kid) {
        playKioskChime(false);
        return null;
      }
      const todayKey = getDateKey(now);
      const isSickToday = currentState.sickReports.some(
        (r) => r.kidId === kid.id && r.dateKey === todayKey && !r.resolved
      );
      const result = evaluateOneTapHomeAction(
        actionId,
        kid,
        now,
        lang,
        currentState.settings,
        isSickToday,
        detailOverride
      );
      playKioskChime(result.success);
      if (result.updatedKid) {
        const actionMeta = HOME_QUICK_ACTIONS.find((a) => a.id === actionId);
        commitStateChange((prev) => {
          const freshKid = prev.members.find((m) => m.id === kidId && m.role === 'kid');
          if (!freshKid) return prev;
          const isPenaltyAction =
            actionId === 'daily_penalty' ||
            prev.settings.timedCommandSchedule?.[actionId]?.commandType === 'penalty';
          if (
            !isPenaltyAction &&
            actionId !== 'night_homework_permission' &&
            isHomeActionDoneForKid(actionId, freshKid)
          ) {
            return prev;
          }
          const freshSick = prev.sickReports.some(
            (r) => r.kidId === freshKid.id && r.dateKey === todayKey && !r.resolved
          );
          const freshRes = evaluateOneTapHomeAction(
            actionId,
            freshKid,
            now,
            lang,
            prev.settings,
            freshSick,
            detailOverride
          );
          const updated = freshRes.updatedKid;
          if (!updated) return prev;
          const customTitle = prev.settings.timedCommandSchedule?.[actionId]?.titleTh?.trim();
          const logEntry = makeWeeklyLog(
            updated,
            customTitle || actionMeta?.titleTh || actionId,
            isPenaltyAction || Boolean(freshRes.fineReason) ? 'late' : 'on_time',
            'ปุ่มด่วนหน้าแรก',
            detailOverride || freshRes.fineReason
          );
          return {
            ...prev,
            weeklyActivityLogs: [logEntry, ...(prev.weeklyActivityLogs ?? [])].slice(0, 300),
            members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
          };
        }, `One-Tap Home Action (${actionId}): ${kid.nickname}`);
      }
      return result;
    },
    [commitStateChange, handleOneTapGoToSchool, lang, makeWeeklyLog, now]
  );

  const handleRunCustomQuickCommand = useCallback(
    (cmd: CustomQuickCommand, kidId: string, subjectOrNote?: string) => {
      const currentState = stateRef.current;
      const kid = currentState.members.find((m) => m.role === 'kid' && m.id === kidId);
      if (!kid) {
        playKioskChime(false);
        return null;
      }
      const result = evaluateOneTapCustomCommand(
        cmd,
        kid,
        now,
        lang,
        subjectOrNote,
        currentState.settings
      );
      playKioskChime(result.success);
      if (result.updatedKid) {
        commitStateChange((prev) => {
          const freshKid = prev.members.find((m) => m.id === kidId && m.role === 'kid');
          if (!freshKid) return prev;
          const allowRepeat =
            cmd.kind === 'penalty' ||
            (cmd.kind === 'homework_permission' && Boolean(subjectOrNote?.trim()));
          if (!allowRepeat && isCustomCommandDoneForKid(cmd, freshKid, now)) return prev;
          const freshRes = evaluateOneTapCustomCommand(
            cmd,
            freshKid,
            now,
            lang,
            subjectOrNote,
            prev.settings
          );
          const updated = freshRes.updatedKid;
          if (!updated) return prev;
          const logEntry = makeWeeklyLog(
            updated,
            `${cmd.emoji} ${cmd.titleTh}`,
            cmd.kind === 'penalty' ? 'late' : 'on_time',
            'คีย์ลัดหน้าแรก',
            subjectOrNote || freshRes.fineReason || cmd.defaultNote
          );
          return {
            ...prev,
            weeklyActivityLogs: [logEntry, ...(prev.weeklyActivityLogs ?? [])].slice(0, 300),
            members: prev.members.map((m) => (m.id === updated.id ? updated : m)),
          };
        }, `Custom Quick Command (${cmd.titleTh}): ${kid.nickname}`);
      }
      return result;
    },
    [commitStateChange, lang, makeWeeklyLog, now]
  );

  const handleSaveCustomQuickCommands = useCallback(
    (nextCommands: CustomQuickCommand[]) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            customQuickCommands: nextCommands.slice(0, 20),
          },
        }),
        'Update Custom Quick Commands'
      );
    },
    [commitStateChange]
  );

  const handleSaveTimedSchedule = useCallback(
    (nextSchedule: Record<string, TimedScheduleSlot>, nextCurfewMins: number) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            timedCommandSchedule: nextSchedule,
            homeworkCurfewMins: nextCurfewMins,
          },
        }),
        'Update Timed Command Schedule'
      );
    },
    [commitStateChange]
  );

  const handleSaveCommandPermissions = useCallback(
    (
      nextKidsWithoutPhoneIds: string[],
      nextCommandPermissions: Record<string, CommandAccessRule>
    ) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            kidsWithoutPhoneIds: nextKidsWithoutPhoneIds.slice(0, 100),
            commandPermissions: nextCommandPermissions,
          },
        }),
        'Update Kid Phone Status & Command Permissions'
      );
    },
    [commitStateChange]
  );

  const handleAddWeeklyActivityLog = useCallback(
    (entry: WeeklyActivityLog) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          weeklyActivityLogs: [entry, ...(prev.weeklyActivityLogs ?? [])].slice(0, 300),
        }),
        `Weekly Log (${entry.status}): ${entry.kidNickname}`
      );
    },
    [commitStateChange]
  );

  const handleDeleteWeeklyActivityLog = useCallback(
    (logId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          weeklyActivityLogs: (prev.weeklyActivityLogs ?? []).filter((l) => l.id !== logId),
        }),
        'Delete Weekly Activity Log'
      );
    },
    [commitStateChange]
  );

  const handleClearWeeklyActivityLogs = useCallback(() => {
    const clearedAt = now.toISOString();
    commitStateChange(
      (prev) => ({
        ...prev,
        weeklyActivityLogs: [],
        settings: {
          ...prev.settings,
          lastWeeklyClearedAt: clearedAt,
        },
      }),
      'Clear Weekly Activity Logs (Sunday Reset)'
    );
    showAlert({
      icon: '🧹',
      title: lang === 'th' ? 'ล้างประวัติสัปดาห์นี้เรียบร้อยแล้ว!' : 'Weekly Logs Cleared!',
      message:
        lang === 'th'
          ? 'เริ่มต้นเก็บบันทึกสัปดาห์ใหม่เรียบร้อยค่ะ'
          : 'Ready to record logs for the new week.',
      tone: 'mint',
    });
  }, [commitStateChange, lang, now, showAlert]);

  const handleResetAllKidsPenalties = useCallback(() => {
    commitStateChange(
      (prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.role === 'kid'
            ? {
                ...m,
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
              }
            : m
        ),
      }),
      'Creator Reset All Kids Penalties'
    );
    showAlert({
      icon: '🧹',
      title: lang === 'th' ? 'ล้างความผิด & ค่าปรับทุกคนเรียบร้อย!' : 'All Kid Penalties Cleared!',
      message:
        lang === 'th'
          ? 'รีเซตค่าปรับเป็น 0 บาท และคืนสิทธิ์การ์ตูน/มือถือให้น้องทุกคนเป็นปกติแล้วค่ะ'
          : 'All kids fines and device restrictions have been reset to normal.',
      tone: 'mint',
    });
  }, [commitStateChange, lang, showAlert]);

  const handleResetAllKidsStarsToZero = useCallback(() => {
    commitStateChange(
      (prev) => ({
        ...prev,
        members: resetAllMembersStarsToZero(prev.members, now, { preserveMarker: true }),
      }),
      'Creator Clear All Kids Stars to 0'
    );
    try {
      localStorage.setItem(CLEAR_STARS_ZERO_NOV28_STORAGE_KEY, 'done');
    } catch {
      // Ignore storage errors
    }
    showAlert({
      icon: '⭐',
      title: lang === 'th' ? 'เคลียร์ดาวทุกคนเป็น 0 เรียบร้อย!' : 'All Stars Reset to 0!',
      message:
        lang === 'th'
          ? 'รีเซ็ตยอดดาวสะสมและประวัติดาวของน้องทุกคนเป็น 0 ⭐ เรียบร้อยแล้วค่ะ'
          : 'All kids’ star balances and star histories have been cleared to 0 ⭐.',
      tone: 'mint',
    });
  }, [commitStateChange, lang, now, showAlert]);

  const handleSendManagerGift = useCallback(
    (params: {
      target: 'all' | 'group1' | 'group2' | 'group3' | string;
      mode: 'angpao' | 'gift';
      emoji: string;
      title: string;
      message: string;
      amountThb: number;
      bonusStars: number;
      senderName: string;
    }) => {
      const todayKey = getDateKey(now);
      const sentAt = now.toISOString();
      let recipientCount = 0;

      commitStateChange((prev) => {
        const matchesTarget = (m: Member): boolean => {
          if (m.role !== 'kid') return false;
          if (params.target === 'all') return true;
          if (params.target === 'group1') return m.group === 1;
          if (params.target === 'group2') return m.group === 2;
          if (params.target === 'group3') return m.group === 3;
          return m.id === params.target;
        };

        return {
          ...prev,
          members: prev.members.map((m) => {
            if (!matchesTarget(m)) return m;
            recipientCount += 1;
            const { allowance } = ensureCurrentWeekAllowance(m, now, prev.settings);
            const cleanAmt = params.mode === 'angpao' ? Math.max(0, Math.round(params.amountThb)) : 0;
            const cleanStars = Math.max(0, Math.round(params.bonusStars));
            const nextCoins = allowance.coins + cleanAmt;
            const giftRecord = {
              id: `gift_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              emoji: params.emoji,
              title: params.title,
              message: params.message,
              ...(cleanAmt > 0 ? { amountThb: cleanAmt } : {}),
              senderName: params.senderName,
              sentDateKey: todayKey,
              sentAt,
            };

            return {
              ...m,
              stars: m.stars + cleanStars,
              mySpace: {
                ...m.mySpace,
                activeGift: giftRecord,
              },
              allowance: {
                ...allowance,
                coins: nextCoins,
                coinHistory:
                  cleanAmt > 0
                    ? [
                        {
                          id: `coin_angpao_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                          timestamp: sentAt,
                          reason: `${params.emoji} ${params.title} จากผู้จัดการ (${params.senderName}) (+${cleanAmt.toLocaleString()} ฿)`,
                          amount: cleanAmt,
                          kind: 'angpao' as const,
                        },
                        ...allowance.coinHistory,
                      ].slice(0, 40)
                    : allowance.coinHistory,
              },
              starHistory:
                cleanStars > 0 || params.mode === 'gift'
                  ? [
                      {
                        id: `tx_gift_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                        timestamp: sentAt,
                        reason: `${params.emoji} ได้รับ${params.title} จาก${params.senderName}${
                          cleanStars > 0 ? ` (+${cleanStars} ⭐)` : ''
                        }`,
                        amount: cleanStars,
                      },
                      ...m.starHistory,
                    ].slice(0, 60)
                  : m.starHistory,
            };
          }),
        };
      }, `Manager Gift (${params.mode}: ${params.title})`);

      showAlert({
        icon: params.emoji,
        title:
          lang === 'en'
            ? `Sent to ${recipientCount} kid(s)!`
            : `ส่ง${params.mode === 'angpao' ? 'อั่งเปา' : 'ของขวัญ'}ให้น้อง ${recipientCount} คนแล้ว!`,
        message:
          lang === 'en'
            ? `${params.title}${params.amountThb > 0 ? ` (+${params.amountThb} THB)` : ''} will show on their profile today.`
            : `${params.title}${
                params.amountThb > 0 ? ` (+${params.amountThb.toLocaleString()} ฿ เข้าออมสินแล้ว)` : ''
              } และแสดงรูป${params.emoji} บนโปรไฟล์น้องวันนี้เป็นเวลา 1 วันค่ะ`,
        tone: 'yellow',
      });
    },
    [commitStateChange, lang, now, showAlert]
  );

  const handleConfirmKitchenDuty = useCallback(
    (
      kidId: string,
      slot: 'evening1530' | 'sat0930' | 'sun0915',
      chef: Member,
      starsAwarded: number
    ) => {
      const todayKey = getDateKey(now);
      const slotLabel =
        slot === 'evening1530'
          ? 'เวรครัวเย็น 15:30 น. (เสาร์/อาทิตย์/นักขัตฯ)'
          : slot === 'sat0930'
          ? 'เวรครัวเช้า เสาร์–นักขัตฤกษ์ (09:30 น.)'
          : 'เวรครัวเช้า วันอาทิตย์ (09:15 น.)';

      commitStateChange(
        (prev) => {
          const targetKid = prev.members.find((m) => m.id === kidId);
          if (!targetKid) return prev;
          const logEntry = {
            id: `klog_${Date.now()}`,
            kidId,
            kidNickname: targetKid.nickname,
            slot,
            slotLabel,
            chefId: chef.id,
            chefName: chef.nickname,
            starsAwarded,
            dateKey: todayKey,
            verifiedAt: now.toISOString(),
          };

          const weeklyEntry = makeWeeklyLog(
            targetKid,
            slotLabel,
            'on_time',
            `แม่ครัว (${chef.nickname})`,
            `+${starsAwarded} ⭐`
          );

          return {
            ...prev,
            kitchenLogs: [logEntry, ...prev.kitchenLogs],
            weeklyActivityLogs: [weeklyEntry, ...(prev.weeklyActivityLogs ?? [])].slice(0, 300),
            members: prev.members.map((m) => {
              if (m.id !== kidId) return m;
              return {
                ...m,
                stars: m.stars + starsAwarded,
                daily: {
                  ...m.daily,
                  kitchenEveningDone:
                    slot === 'evening1530' ? true : m.daily.kitchenEveningDone,
                  kitchenSatDone: slot === 'sat0930' ? true : m.daily.kitchenSatDone,
                  kitchenSunDone: slot === 'sun0915' ? true : m.daily.kitchenSunDone,
                },
                starHistory: [
                  {
                    id: `tx_${Date.now()}`,
                    timestamp: now.toISOString(),
                    reason: `${chef.nickname} ยืนยัน${slotLabel} (+${starsAwarded} ⭐)`,
                    amount: starsAwarded,
                  },
                  ...m.starHistory,
                ],
              };
            }),
          };
        },
        `Chef Verify Kitchen ${slot}`
      );
    },
    [commitStateChange, makeWeeklyLog, now]
  );

  const handleAwardStudyStars = useCallback(
    (kidId: string, stars: number, reason: string, markExtraStudy?: boolean) => {
      const todayKey = getDateKey(now);
      commitStateChange(
        (prevState) => {
          const dailyCap = Math.min(
            10,
            Math.max(0, Math.floor(prevState.settings.tutorMaxStarsPerKidPerDay ?? 10))
          );
          return {
            ...prevState,
            members: prevState.members.map((m) => {
              if (m.id !== kidId) return m;
              const usedToday = (m.starHistory ?? [])
                .filter(
                  (tx) =>
                    tx.timestamp.slice(0, 10) === todayKey &&
                    (tx.reason.includes('คุณครู') || tx.reason.includes('Tutor'))
                )
                .reduce((sum, tx) => sum + Math.max(0, tx.amount), 0);
              const remaining = Math.max(0, dailyCap - usedToday);
              const requested = Math.max(0, Math.floor(stars));
              const awarded = Math.min(requested, remaining);
              if (awarded === 0 && !markExtraStudy) return m;
              return {
                ...m,
                stars: Math.max(0, m.stars + awarded),
                daily: markExtraStudy ? { ...m.daily, extraStudyChecked: true } : m.daily,
                starHistory: [
                  {
                    id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                    timestamp: now.toISOString(),
                    reason,
                    amount: awarded,
                  },
                  ...(m.starHistory ?? []),
                ].slice(0, 60),
              };
            }),
          };
        },
        'Tutor Study Stars'
      );
    },
    [commitStateChange, now]
  );

  const handleSaveMysteryBoard = useCallback(
    (board: MysteryBoardEvent, eventLabel: string) => {
      commitStateChange(
        (prev) => {
          const existing = prev.mysteryBoards ?? [];
          const exists = existing.some((b) => b.id === board.id);
          const nextBoards = exists
            ? existing.map((b) => (b.id === board.id ? board : b))
            : [board, ...existing];
          return {
            ...prev,
            mysteryBoards: nextBoards,
          };
        },
        eventLabel
      );
    },
    [commitStateChange]
  );

  const handleDeleteMysteryBoard = useCallback(
    (boardId: string) => {
      commitStateChange(
        (prev) => ({
          ...prev,
          mysteryBoards: (prev.mysteryBoards ?? []).filter((b) => b.id !== boardId),
        }),
        'Delete Mystery Board'
      );
    },
    [commitStateChange]
  );

  const handleAwardMysteryStars = useCallback(
    (
      boardId: string,
      tileId: string,
      kidId: string,
      starAmount: number,
      eventTitle: string
    ) => {
      const actor = loggedInStaff
        ? `พี่เลี้ยง (${loggedInStaff.nickname})`
        : creatorUnlocked
        ? 'พี่กิ๊ก (Creator)'
        : 'พี่เลี้ยง / ผู้ดูแล';
      commitStateChange(
        (prev) => {
          const targetBoard = (prev.mysteryBoards ?? []).find((b) => b.id === boardId);
          const targetTile = targetBoard?.tiles.find((t) => t.id === tileId);
          const targetKid = prev.members.find((m) => m.id === kidId && m.role === 'kid');
          if (!targetBoard || !targetTile || !targetKid || targetTile.starsSentToProfile) {
            return prev;
          }
          const updatedKid = grantManualMentorBonusToKid(
            targetKid,
            starAmount,
            `เกมเปิดแผ่นป้าย: ${eventTitle}`,
            actor,
            now
          );
          return {
            ...prev,
            members: prev.members.map((m) => (m.id === kidId ? updatedKid : m)),
            mysteryBoards: (prev.mysteryBoards ?? []).map((b) =>
              b.id !== boardId
                ? b
                : {
                    ...b,
                    updatedAt: now.toISOString(),
                    tiles: b.tiles.map((t) =>
                      t.id === tileId
                        ? {
                            ...t,
                            starsSentToProfile: true,
                            starsSentAt: now.toISOString(),
                            starsSentToMemberId: kidId,
                            starsSentToName: targetKid.nickname,
                          }
                        : t
                    ),
                  }
            ),
          };
        },
        'Award Mystery Board Stars'
      );
    },
    [commitStateChange, creatorUnlocked, loggedInStaff, now]
  );

  const handleAutoLoginRole = (
    target:
      | Member
      | 'creator'
      | 'creator_viewer'
      | 'activity_log'
      | 'star_summary'
      | 'duty_roster'
      | 'secret_vote'
      | 'supply_request'
      | 'lost_found'
      | 'house_rules_guide'
      | 'staff_system_guide'
      | 'evening_homework_duty'
      | 'shortcut_manual'
      | 'mystery_board'
      | 'nanny_2027'
  ) => {
    setSelectedKidId(null);
    setReturnToManagerAfterKid(false);
    setReturnToKidId(null);
    if (target === 'nanny_2027') {
      setMode('nanny_2027');
      return;
    }
    if (target === 'mystery_board') {
      setMode('mystery_board');
      return;
    }
    if (target === 'shortcut_manual') {
      setMode('shortcut_manual');
      return;
    }
    if (target === 'activity_log') {
      setMode('activity_log');
      return;
    }
    if (target === 'star_summary') {
      setMode('star_summary');
      return;
    }
    if (target === 'duty_roster') {
      setMode('duty_roster');
      return;
    }
    if (target === 'secret_vote') {
      setMode('secret_vote');
      return;
    }
    if (target === 'supply_request') {
      setMode('supply_request');
      return;
    }
    if (target === 'lost_found') {
      setMode('lost_found');
      return;
    }
    if (target === 'house_rules_guide') {
      setMode('house_rules_guide');
      return;
    }
    if (target === 'staff_system_guide') {
      setMode('staff_system_guide');
      return;
    }
    if (target === 'evening_homework_duty') {
      setMode('evening_homework_duty');
      return;
    }
    if (target === 'creator') {
      setCreatorReadOnly(false);
      setCreatorUnlocked(true);
      setMode('creator');
      return;
    }
    if (target === 'creator_viewer' || target.role === 'creator_viewer') {
      setCreatorReadOnly(true);
      setCreatorUnlocked(true);
      setMode('creator');
      return;
    }
    if (target.role === 'staff') {
      setLoggedInStaff(target);
      setMode('staff');
    } else if (target.role === 'chef') {
      setLoggedInChef(target);
      setMode('chef');
    } else if (target.role === 'tutor') {
      setLoggedInTutor(target);
      setMode('tutor');
    } else if (target.role === 'manager') {
      if (target.pin === '9015' || target.id === 'mgr_susan') {
        setLang('en');
      } else if (target.pin === '4382' || target.id === 'mgr_wao') {
        setLang('th');
      }
      setLoggedInManager(target);
      setMode('manager');
    }
  };

  const selectedKid = selectedKidId
    ? state.members.find((m) => m.id === selectedKidId && m.role === 'kid') ?? null
    : null;

  const isCleanHomeScreen = mode === 'magic_door' && !selectedKid;
  const effectiveFestivalChoice: FestivalId | 'auto' | 'none' =
    homeFestivalPreview ?? state.settings.activeFestivalOverride ?? 'auto';
  const activeHomeFestival = getActiveFestival(now, effectiveFestivalChoice);
  const activeFestivalTheme = activeHomeFestival
    ? getFestivalHomeTheme(activeHomeFestival.id)
    : null;
  const homeThemeStyle =
    isCleanHomeScreen && activeFestivalTheme
      ? ({
          background: activeFestivalTheme.pageBgGradient,
          '--bg-canvas': activeFestivalTheme.frameBg,
          '--theme-border': activeFestivalTheme.frameBorder,
          '--theme-border-alt': activeFestivalTheme.softBorder,
          '--theme-frame-bg': activeFestivalTheme.frameBg,
          '--theme-soft-bg': activeFestivalTheme.softBg,
          '--theme-btn-bg': activeFestivalTheme.btnBg,
          '--theme-btn-border': activeFestivalTheme.btnBorder,
          '--theme-accent-text': activeFestivalTheme.accentText,
        } as React.CSSProperties)
      : undefined;

  useEffect(() => {
    if (isCleanHomeScreen && activeFestivalTheme) {
      document.body.style.backgroundColor = activeFestivalTheme.softBg;
      return () => {
        document.body.style.backgroundColor = '';
      };
    }
    document.body.style.backgroundColor = '';
    return undefined;
  }, [isCleanHomeScreen, activeFestivalTheme]);

  return (
    <div
      className="min-h-screen flex flex-col overflow-x-hidden transition-colors duration-300"
      style={homeThemeStyle}
    >
      {/* Clean minimal brand bar on Home screen */}
      {isCleanHomeScreen && (
        <header
          className="no-print sticky top-0 z-30 border-b backdrop-blur-md transition-colors duration-300"
          style={{
            backgroundColor: activeFestivalTheme
              ? activeFestivalTheme.headerBg
              : 'rgba(255, 255, 255, 0.85)',
            borderColor: activeFestivalTheme
              ? activeFestivalTheme.headerBorder
              : 'var(--theme-border-alt)',
          }}
        >
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-1.5 sm:gap-2 text-sm sm:text-base font-extrabold text-[#3D322C] truncate min-w-0">
              <span className="shrink-0">
                {activeHomeFestival ? activeHomeFestival.emoji : '🏡'}
              </span>
              <span className="truncate">
                {activeTenant ? activeTenant.orgName : 'Barnhem Care & Kids'}
              </span>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {linkedKidSession ? (
                <button
                  type="button"
                  onClick={() => void signOutCloud()}
                  className="min-h-[36px] rounded-xl border border-[#F3B7C0] bg-[#FFF0F3] hover:bg-[#FFE0E7] px-2.5 sm:px-3 py-1.5 text-xs font-extrabold text-[#8B1D36] whitespace-nowrap cursor-pointer transition-colors"
                >
                  🚪 {lang === 'th' ? 'ออกจากระบบน้อง' : 'Sign Out Kid'}
                </button>
              ) : activeTenant ? (
                <button
                  type="button"
                  onClick={() => setMode('portal')}
                  className="min-h-[36px] rounded-xl border border-[#8FD4C6] bg-[#E8FAF6] hover:bg-[#D5F4EE] px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-extrabold text-[#114A42] whitespace-nowrap cursor-pointer transition-colors"
                >
                  {lang === 'th' ? '🏛️ พื้นที่มูลนิธิของฉัน' : '🏛️ My Foundation Portal'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'th' ? 'en' : 'th'))}
                className="text-xs font-semibold text-[#7B695F] hover:text-[#3D322C] cursor-pointer whitespace-nowrap"
              >
                {lang === 'th' ? '🇬🇧 EN' : '🇹🇭 ไทย'}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Compact top bar inside Staff/Chef/Manager/Creator/Portal modes */}
      {!isCleanHomeScreen && mode !== 'magic_door' && mode !== 'nanny_2027' && (
        <header className="no-print sticky top-0 z-30 border-b border-[#EBD8C3] bg-[#FFFDF9]/90 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMode('magic_door');
                  setSelectedKidId(null);
                  setReturnToManagerAfterKid(false);
                  setReturnToKidId(null);
                }}
                className="min-h-[40px] rounded-2xl bg-white border border-[#EBD8C3] hover:bg-[#FADADD]/40 px-4 py-1.5 text-sm font-bold text-[#3D322C] whitespace-nowrap shrink-0 cursor-pointer"
              >
                ← {lang === 'th' ? 'กลับหน้าแรก' : 'Back to Home'}
              </button>
              {mode === 'mystery_board' && creatorUnlocked && (
                <button
                  type="button"
                  onClick={() => setMode('creator')}
                  className="min-h-[40px] rounded-2xl bg-[#F5ECFF] border border-[#DFC7F2] hover:bg-[#EAD9FF] px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-[#552C6D] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  👑 {lang === 'th' ? 'กลับหน้าผู้สร้าง' : 'Creator Mode'}
                </button>
              )}
            </div>

            <span className="text-sm sm:text-base font-bold text-[#3D322C] truncate">
              {mode === 'staff' && (lang === 'th' ? '👩‍🏫 โหมดพี่เลี้ยง' : '👩‍🏫 Staff Mode')}
              {mode === 'chef' && (lang === 'th' ? '👩‍🍳 โหมดแม่ครัว' : '👩‍🍳 Kitchen Chef Mode')}
              {mode === 'tutor' && (lang === 'th' ? '📚 โหมดคุณครูสอนพิเศษ' : '📚 Tutor Study Mode')}
              {mode === 'manager' && (lang === 'th' ? '📊 โหมดผู้จัดการ' : '📊 Manager Dashboard')}
              {mode === 'creator' &&
                (creatorReadOnly
                  ? lang === 'th'
                    ? '📱 โหมดรองผู้สร้าง — barnhem (ดูได้อย่างเดียว)'
                    : '📱 Tablet View-Only Mode — barnhem'
                  : lang === 'th'
                  ? '👑 โหมดผู้สร้างสูงสุด'
                  : '👑 Creator Admin')}
              {mode === 'portal' && (lang === 'th' ? '🌐 พอร์ทัลสมัครใช้งานระบบ' : '🌐 Platform Portal')}
              {mode === 'activity_log' &&
                (lang === 'th'
                  ? '📋 ประวัติทำรายการเด็ก (PIN 0001)'
                  : '📋 Kid Activity History (PIN 0001)')}
              {mode === 'star_summary' &&
                (lang === 'th'
                  ? '⭐ ยอดดาวของเด็กๆ ทั้งหมด (PIN 0002)'
                  : '⭐ All Kids Star Balances (PIN 0002)')}
              {mode === 'duty_roster' &&
                (lang === 'th'
                  ? '📅 ตารางเวรเด็กทั้งหมด (PIN 0003)'
                  : '📅 All Kids Duty Roster (PIN 0003)')}
              {mode === 'secret_vote' &&
                (lang === 'th'
                  ? '🗳️ โหวตลับ (PIN 0004)'
                  : '🗳️ Secret Polls (PIN 0004)')}
              {mode === 'supply_request' &&
                (lang === 'th'
                  ? '📦 ขอเบิกของใช้ & แฟ้มใบเสร็จ (PIN 0005)'
                  : '📦 Supplies & Receipts (PIN 0005)')}
              {mode === 'lost_found' &&
                (lang === 'th'
                  ? '🔎 แจ้งของหาย / เก็บของได้ (PIN 0006)'
                  : '🔎 Lost & Found (PIN 0006)')}
              {mode === 'house_rules_guide' &&
                (lang === 'th'
                  ? '📜 ข้อตกลงและขั้นตอนการกดระบบ (PIN 0007)'
                  : '📜 House Rules & Check-In Guide (PIN 0007)')}
              {mode === 'staff_system_guide' &&
                (lang === 'th'
                  ? '📋 ตารางสรุปการทำงานของพี่เลี้ยงและระบบ (PIN 0009)'
                  : '📋 Staff & System Summary Table (PIN 0009)')}
              {mode === 'evening_homework_duty' &&
                (lang === 'th'
                  ? '👕 ตารางเวรตรวจชุด & ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน (PIN 9999)'
                  : '👕 Uniform Check & iPad / Homework Roster (PIN 9999)')}
              {mode === 'shortcut_manual' &&
                (lang === 'th'
                  ? '📖 คู่มือการใช้งาน & รวมรหัสลัด 0001–0009 (PIN 0000)'
                  : '📖 User Manual & Shortcut PINs 0001–0009 (PIN 0000)')}
              {mode === 'mystery_board' &&
                (lang === 'th'
                  ? '🎁 เกมเปิดแผ่นป้าย (Multi-Mode Mystery Board)'
                  : '🎁 Multi-Mode Mystery Board')}
            </span>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'th' ? 'en' : 'th'))}
              className="min-h-[40px] rounded-2xl border border-[#EBD8C3] bg-white hover:bg-[#FFF5BA] px-3.5 py-1.5 text-xs sm:text-sm font-bold text-[#3D322C] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'th' ? '🇬🇧 EN' : '🇹🇭 ไทย'}
            </button>
          </div>
        </header>
      )}

      {/* Global visible error alert banner when any Supabase fetch/save error occurs */}
      {cloudSyncError && (
        <div
          role="alert"
          className="no-print max-w-7xl w-full mx-auto px-3 sm:px-6 pt-3"
        >
          <div className="rounded-2xl border-2 border-[#E69AAA] bg-[#FFF0F3] px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <span className="text-lg shrink-0" aria-hidden="true">
                ⚠️
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-[#8B1D36]">
                  {lang === 'th'
                    ? 'แจ้งเตือนข้อผิดพลาดการเชื่อมต่อฐานข้อมูล Supabase'
                    : 'Supabase Database Sync Error'}
                </p>
                <p className="text-xs text-[#6E1F32] break-words mt-0.5">{cloudSyncError}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {cloudUser && (
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void handlePullFromCloud()}
                  className="min-h-[34px] rounded-xl border border-[#D48A9B] bg-white hover:bg-[#FFE4EA] px-3 py-1 text-xs font-extrabold text-[#8B1D36] cursor-pointer disabled:opacity-60"
                >
                  🔄 {lang === 'th' ? 'ลองซิงค์อีกครั้ง' : 'Retry Sync'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setCloudSyncError(null)}
                aria-label={lang === 'th' ? 'ปิดการแจ้งเตือน' : 'Dismiss error'}
                className="min-h-[34px] min-w-[34px] rounded-xl border border-[#F3B7C0] bg-white hover:bg-[#FFE4EA] px-2 py-1 text-xs font-extrabold text-[#8B1D36] cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      {mode === 'nanny_2027' ? (
        <BarnhemNanny2027View
          lang={lang}
          now={now}
          cloudUser={cloudUser}
          onToggleLang={() => setLang((prev) => (prev === 'th' ? 'en' : 'th'))}
          onShowAlert={showAlert}
          onBackHome={() => {
            setMode('magic_door');
            setSelectedKidId(null);
          }}
          orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
          returnHomePhotos={state.returnHomePhotos ?? []}
          returnHomeDriveUrl={state.settings.returnHomeDriveUrl}
          syncWebhookUrl={state.settings.syncWebhookUrl}
          onSaveReturnHomePhoto={handleSaveReturnHomePhoto}
          onDeleteReturnHomePhoto={handleDeleteReturnHomePhoto}
        />
      ) : (
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-8">
        {mode === 'magic_door' && !selectedKid && (
          <MagicDoorView
            members={state.members}
            creatorPins={state.settings.creatorPins}
            now={now}
            lang={lang}
            pastelTheme={pastelTheme}
            themeOptions={THEME_OPTIONS}
            onChangeTheme={setPastelTheme}
            appState={state}
            cloudUser={cloudUser}
            cloudSyncing={cloudSyncing}
            cloudSyncError={cloudSyncError}
            onForceSeedCloud={handleForceSeedCloud}
            onPullFromCloud={handlePullFromCloud}
            onSelectKid={(kidId) => {
              setReturnToManagerAfterKid(false);
              setSelectedKidId(kidId);
            }}
            onAutoLoginRole={handleAutoLoginRole}
            onExpressKioskScan={handleExpressKioskScan}
            onQuickGoToSchool={handleOneTapGoToSchool}
            onQuickHomeAction={handleOneTapHomeAction}
            onRunCustomQuickCommand={handleRunCustomQuickCommand}
            onSaveCustomQuickCommands={handleSaveCustomQuickCommands}
            onSaveTimedSchedule={handleSaveTimedSchedule}
            onSaveCommandPermissions={handleSaveCommandPermissions}
            onAddSickReport={handleAddSickReport}
            onUpdateKid={handleUpdateKid}
            onSubmitStaffLeave={handleSubmitStaffLeave}
            onUpdateLeaveSubstitute={handleUpdateStaffLeaveSubstitute}
            onAcknowledgeLeave={handleAcknowledgeStaffLeave}
            onCancelLeave={handleCancelStaffLeave}
            onAddAnnouncement={handleAddAnnouncement}
            onUpdateAnnouncement={handleUpdateAnnouncement}
            onTogglePinAnnouncement={handleTogglePinAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
            onToggleStaffTaskDone={handleToggleStaffTaskDone}
            onUpdateSettings={(partial) =>
              commitStateChange(
                (prev) => ({
                  ...prev,
                  settings: { ...prev.settings, ...partial },
                }),
                'Home Update Settings'
              )
            }
            onShowAlert={showAlert}
            onSaveReturnHomePhoto={handleSaveReturnHomePhoto}
            onDeleteReturnHomePhoto={handleDeleteReturnHomePhoto}
            organizationName={activeTenant?.orgName}
            linkedKidSession={linkedKidSession}
            linkedKidMember={
              linkedKidSession
                ? state.members.find((m) => m.id === linkedKidSession.memberId) ?? null
                : null
            }
            onOpenLinkedKid={() => {
              if (linkedKidSession) {
                setSelectedKidId(linkedKidSession.memberId);
              }
            }}
            onSignOutLinkedKid={() => void signOutCloud()}
            activeFestival={activeHomeFestival}
            activeFestivalTheme={activeFestivalTheme}
            festivalSwitcherChoice={effectiveFestivalChoice}
            isFestivalPreview={
              homeFestivalPreview !== null &&
              homeFestivalPreview !== (state.settings.activeFestivalOverride ?? 'auto')
            }
            onChangeFestivalPreview={(choice) =>
              setHomeFestivalPreview(
                choice === (state.settings.activeFestivalOverride ?? 'auto')
                  ? null
                  : choice
              )
            }
            onSaveFestivalHouseWide={(choice) => {
              setHomeFestivalPreview(null);
              commitStateChange(
                (prev) => ({
                  ...prev,
                  settings: { ...prev.settings, activeFestivalOverride: choice },
                }),
                'Update Home Festival Theme'
              );
            }}
          />
        )}

        {mode === 'magic_door' && selectedKid && (
          <KidHubView
            kid={selectedKid}
            allMembers={state.members}
            creatorPins={state.settings.creatorPins}
            shopItems={state.shopItems}
            snackBills={state.snackBills}
            sickReports={state.sickReports}
            returnHomePhotos={state.returnHomePhotos}
            returnHomeDriveUrl={state.settings.returnHomeDriveUrl}
            announcements={state.announcements}
            polls={state.polls}
            trips={state.trips}
            privateMessages={state.privateMessages}
            lostFoundItems={state.lostFoundItems}
            supplyRequests={state.supplyRequests}
            kindnessCards={state.kindnessCards}
            deedRedemptions={state.deedRedemptions}
            friendVisits={state.friendVisits ?? []}
            goldenPoolLogs={state.goldenPoolLogs ?? []}
            staffLeaves={state.staffLeaves ?? []}
            settings={state.settings}
            now={now}
            isPublicHolidayToday={state.settings.isPublicHolidayToday}
            activeFestivalOverride={state.settings.activeFestivalOverride ?? 'auto'}
            lang={lang}
            openedFromManager={returnToManagerAfterKid}
            enableSelfieCheckIn0008={Boolean(state.settings.enableSelfieCheckIn0008)}
            syncWebhookUrl={state.settings.syncWebhookUrl}
            linkedKidSession={linkedKidSession}
            cloudUserEmail={cloudUser?.email ?? null}
            onSignOutLinkedKid={() => void signOutCloud()}
            onBack={() => {
              setSelectedKidId(null);
              setReturnToKidId(null);
              if (returnToManagerAfterKid && loggedInManager) {
                setReturnToManagerAfterKid(false);
                setMode('manager');
              }
            }}
            onNavigateShortcutMode={(targetMode) => {
              setReturnToKidId(selectedKid.id);
              setMode(targetMode);
            }}
            onUpdateKid={handleUpdateKid}
            onRecordRulePenalty={handleRecordRulePenalty}
            onAddSickReport={handleAddSickReport}
            onAddSnackBill={handleAddSnackBill}
            onSaveReturnHomePhoto={handleSaveReturnHomePhoto}
            onDeleteReturnHomePhoto={handleDeleteReturnHomePhoto}
            onCastSecretVote={handleCastSecretVote}
            onToggleTripRsvp={handleToggleTripRsvp}
            onSendPrivateMessage={handleSendPrivateMessage}
            onAddLostFound={handleAddLostFound}
            onClaimLostFound={handleClaimLostFound}
            onSubmitSupplyRequest={handleSubmitSupplyRequest}
            onSendKindnessCard={handleSendKindnessCard}
            onSubmitDeedRedemption={handleSubmitDeedRedemption}
            onSendFriendVisitRequest={handleSendFriendVisitRequest}
            onRespondFriendVisit={handleRespondFriendVisit}
            onShowAlert={showAlert}
          />
        )}

        {mode === 'staff' && (
          <StaffView
            state={state}
            cloudUser={cloudUser}
            cloudSyncing={cloudSyncing}
            onForceSeedCloud={handleForceSeedCloud}
            members={state.members}
            sickReports={state.sickReports}
            snackBills={state.snackBills}
            announcements={state.announcements}
            polls={state.polls}
            trips={state.trips}
            privateMessages={state.privateMessages}
            lostFoundItems={state.lostFoundItems}
            supplyRequests={state.supplyRequests}
            kindnessCards={state.kindnessCards}
            deedRedemptions={state.deedRedemptions}
            now={now}
            lang={lang}
            loggedInStaff={loggedInStaff}
            onLoginStaff={(staff) => setLoggedInStaff(staff)}
            onLogoutStaff={() => setLoggedInStaff(null)}
            onSwitchToCreatorMode={() => {
              setCreatorUnlocked(true);
              setMode('creator');
            }}
            onUpdateKid={handleUpdateKid}
            onAddKid={(newKid) =>
              commitStateChange(
                (prev) => ({ ...prev, members: [...prev.members, newKid] }),
                'Add Kid'
              )
            }
            onDeleteKid={(kidId) =>
              commitStateChange(
                (prev) => ({
                  ...prev,
                  members: prev.members.filter((m) => m.id !== kidId),
                }),
                'Delete Kid'
              )
            }
            onAddSickReport={handleAddSickReport}
            onResolveSick={(reportId) =>
              commitStateChange(
                (prev) => ({
                  ...prev,
                  sickReports: prev.sickReports.map((r) =>
                    r.id === reportId
                      ? { ...r, resolved: true, resolvedAt: now.toISOString() }
                      : r
                  ),
                }),
                'Resolve Sick Case'
              )
            }
            onFulfillBill={(billId) =>
              commitStateChange(
                (prev) => ({
                  ...prev,
                  snackBills: prev.snackBills.map((b) =>
                    b.id === billId ? { ...b, fulfilled: true } : b
                  ),
                }),
                'Fulfill Snack Bill'
              )
            }
            onAddAnnouncement={handleAddAnnouncement}
            onTogglePinAnnouncement={handleTogglePinAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
            onCreatePoll={handleCreatePoll}
            onToggleClosePoll={handleToggleClosePoll}
            onDeletePoll={handleDeletePoll}
            onCreateTrip={handleCreateTrip}
            onDeleteTrip={handleDeleteTrip}
            onReplyPrivateMessage={handleReplyPrivateMessage}
            onMarkMessageRead={handleMarkMessageRead}
            onAddLostFound={handleAddLostFound}
            onResolveLostFound={handleResolveLostFound}
            onDeleteLostFound={handleDeleteLostFound}
            onUpdateSupplyStatus={handleUpdateSupplyStatus}
            onAssignDeedRedemption={handleAssignDeedRedemption}
            onApproveDeedRedemption={handleApproveDeedRedemption}
            onExpressKioskScan={handleExpressKioskScan}
            onQuickGoToSchool={handleOneTapGoToSchool}
            onUpdateSettings={(partial) =>
              commitStateChange(
                (prev) => ({
                  ...prev,
                  settings: { ...prev.settings, ...partial },
                }),
                'Staff Update Settings'
              )
            }
            onRecordRulePenalty={handleRecordRulePenalty}
            onSimulateNextSchoolDay={handleSimulateNextSchoolDay}
            onTriggerMondayReset={handleTriggerMondayReset}
            onAddGoldenPoolPayout={handleAddGoldenPoolPayout}
            onSubmitStaffLeave={handleSubmitStaffLeave}
            onUpdateLeaveSubstitute={handleUpdateStaffLeaveSubstitute}
            onAcknowledgeLeave={handleAcknowledgeStaffLeave}
            onCancelLeave={handleCancelStaffLeave}
            onShowAlert={showAlert}
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            onAddWeeklyActivityLog={handleAddWeeklyActivityLog}
            onDeleteWeeklyActivityLog={handleDeleteWeeklyActivityLog}
            onClearWeeklyActivityLogs={handleClearWeeklyActivityLogs}
            onSaveReturnHomePhoto={handleSaveReturnHomePhoto}
            onDeleteReturnHomePhoto={handleDeleteReturnHomePhoto}
            onApplyTeamStarsState={handleApplyTeamStarsState}
            onOpenMysteryBoard={() => setMode('mystery_board')}
          />
        )}

        {mode === 'chef' && (
          <ChefView
            members={state.members}
            kitchenLogs={state.kitchenLogs}
            now={now}
            lang={lang}
            loggedInChef={loggedInChef}
            onLoginChef={(chef) => setLoggedInChef(chef)}
            onLogoutChef={() => setLoggedInChef(null)}
            onConfirmKitchenDuty={handleConfirmKitchenDuty}
            onShowAlert={showAlert}
          />
        )}

        {mode === 'tutor' && (
          <TutorView
            members={state.members}
            now={now}
            lang={lang}
            maxStarsPerKidPerDay={Math.min(
              10,
              Math.max(0, Math.floor(Number(state.settings.tutorMaxStarsPerKidPerDay ?? 10)))
            )}
            loggedInTutor={loggedInTutor}
            onLoginTutor={(tutor) => setLoggedInTutor(tutor)}
            onLogoutTutor={() => setLoggedInTutor(null)}
            onAwardStudyStars={handleAwardStudyStars}
            onShowAlert={showAlert}
          />
        )}

        {mode === 'manager' && (
          <ManagerView
            state={state}
            cloudUser={cloudUser}
            cloudSyncing={cloudSyncing}
            onForceSeedCloud={handleForceSeedCloud}
            members={state.members}
            sickReports={state.sickReports}
            kitchenLogs={state.kitchenLogs}
            announcements={state.announcements}
            polls={state.polls}
            trips={state.trips}
            privateMessages={state.privateMessages}
            lostFoundItems={state.lostFoundItems}
            supplyRequests={state.supplyRequests}
            kindnessCards={state.kindnessCards}
            deedRedemptions={state.deedRedemptions}
            now={now}
            lang={lang}
            loggedInManager={loggedInManager}
            onLoginManager={(mgr) => setLoggedInManager(mgr)}
            onLogoutManager={() => setLoggedInManager(null)}
            onSetLanguage={(newLang) => setLang(newLang)}
            onAddAnnouncement={handleAddAnnouncement}
            onTogglePinAnnouncement={handleTogglePinAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
            onCreatePoll={handleCreatePoll}
            onToggleClosePoll={handleToggleClosePoll}
            onDeletePoll={handleDeletePoll}
            onCreateTrip={handleCreateTrip}
            onDeleteTrip={handleDeleteTrip}
            onReplyPrivateMessage={handleReplyPrivateMessage}
            onMarkMessageRead={handleMarkMessageRead}
            onAddLostFound={handleAddLostFound}
            onResolveLostFound={handleResolveLostFound}
            onDeleteLostFound={handleDeleteLostFound}
            onUpdateSupplyStatus={handleUpdateSupplyStatus}
            onAssignDeedRedemption={handleAssignDeedRedemption}
            onApproveDeedRedemption={handleApproveDeedRedemption}
            onOpenKidProfile={(kidId) => {
              setReturnToManagerAfterKid(true);
              setSelectedKidId(kidId);
              setMode('magic_door');
            }}
            onSendManagerGift={handleSendManagerGift}
            onSubmitStaffLeave={handleSubmitStaffLeave}
            onUpdateLeaveSubstitute={handleUpdateStaffLeaveSubstitute}
            onAcknowledgeLeave={handleAcknowledgeStaffLeave}
            onCancelLeave={handleCancelStaffLeave}
            onAddSickReport={handleAddSickReport}
            onResolveSick={(reportId) =>
              commitStateChange(
                (prev) => ({
                  ...prev,
                  sickReports: prev.sickReports.map((r) =>
                    r.id === reportId
                      ? { ...r, resolved: true, resolvedAt: now.toISOString() }
                      : r
                  ),
                }),
                'Resolve Sick Case'
              )
            }
            onOpenNanny2027={() => setMode('nanny_2027')}
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            onSaveReturnHomePhoto={handleSaveReturnHomePhoto}
            onDeleteReturnHomePhoto={handleDeleteReturnHomePhoto}
            onShowAlert={showAlert}
          />
        )}

        {mode === 'creator' && (() => {
          const blockReadOnlyEdit = () => {
            showAlert({
              icon: '🔒',
              title:
                lang === 'th'
                  ? 'โหมดดูข้อมูล (barnhem) — ไม่สามารถแก้ไขได้'
                  : 'View-Only Mode (barnhem)',
              message:
                lang === 'th'
                  ? 'บัญชีแท็บเล็ตตัวกลาง (รหัส 4512) อยู่ในโหมดรองจากผู้สร้าง สามารถดูข้อมูลได้ทั้งหมด แต่ไม่สามารถแก้ไขหรือบันทึกข้อมูลได้ค่ะ'
                  : 'This shared tablet mode can view all Creator data but cannot edit or save changes.',
              tone: 'lavender',
            });
          };
          const guardVoid =
            <Args extends unknown[]>(fn: (...args: Args) => void) =>
            (...args: Args) => {
              if (creatorReadOnly) {
                blockReadOnlyEdit();
                return;
              }
              fn(...args);
            };

          return (
            <CreatorView
              state={state}
              cloudUser={cloudUser}
              cloudSyncing={cloudSyncing}
              cloudSyncError={cloudSyncError}
              onForceSeedCloud={
                creatorReadOnly
                  ? async () => {
                      blockReadOnlyEdit();
                    }
                  : handleForceSeedCloud
              }
              onPullFromCloud={async () => {
                await handlePullFromCloud();
              }}
              now={now}
              lang={lang}
              unlocked={creatorUnlocked}
              readOnly={creatorReadOnly}
              onUnlock={() => {
                setCreatorReadOnly(false);
                setCreatorUnlocked(true);
              }}
              onUnlockReadOnly={() => {
                setCreatorReadOnly(true);
                setCreatorUnlocked(true);
              }}
              onLock={() => {
                const wasReadOnly = creatorReadOnly;
                setCreatorUnlocked(false);
                setCreatorReadOnly(false);
                if (wasReadOnly) setMode('magic_door');
              }}
              onUpdateMemberPin={guardVoid((memberId, newPin) =>
                commitStateChange(
                  (prev) => ({
                    ...prev,
                    members: prev.members.map((m) =>
                      m.id === memberId ? { ...m, pin: newPin } : m
                    ),
                  }),
                  'Update Member PIN'
                )
              )}
              onUpdateKid={guardVoid(handleUpdateKid)}
              onAddShopItem={guardVoid((item: ShopItem) =>
                commitStateChange(
                  (prev) => ({
                    ...prev,
                    shopItems: [item, ...prev.shopItems],
                  }),
                  'Add Shop Item'
                )
              )}
              onUpdateShopItemPrice={guardVoid((itemId, priceStars) =>
                commitStateChange(
                  (prev) => ({
                    ...prev,
                    shopItems: prev.shopItems.map((i) =>
                      i.id === itemId ? { ...i, priceStars: Math.max(1, priceStars) } : i
                    ),
                  }),
                  'Update Shop Item Price'
                )
              )}
              onDeleteShopItem={guardVoid((itemId) =>
                commitStateChange(
                  (prev) => ({
                    ...prev,
                    shopItems: prev.shopItems.filter((i) => i.id !== itemId),
                  }),
                  'Delete Shop Item'
                )
              )}
              onUpdateSettings={guardVoid((partial) =>
                commitStateChange(
                  (prev) => ({
                    ...prev,
                    settings: { ...prev.settings, ...partial },
                  }),
                  'Update Settings'
                )
              )}
              onManualSync={async () => {
                if (creatorReadOnly) {
                  blockReadOnlyEdit();
                  return;
                }
                await postSyncToDriveOrSheet(state, 'Manual Sync');
              }}
              onOpenExpressKiosk={guardVoid(() => setCreatorKioskOpen(true))}
              onSwitchToStaffMode={
                creatorReadOnly
                  ? undefined
                  : () => {
                      const staffKik =
                        state.members.find((m) => m.id === 'staff_kik') ??
                        state.members.find((m) => m.role === 'staff') ??
                        null;
                      if (staffKik) setLoggedInStaff(staffKik);
                      setMode('staff');
                    }
              }
              onAddAnnouncement={guardVoid(handleAddAnnouncement)}
              onUpdateAnnouncement={guardVoid(handleUpdateAnnouncement)}
              onTogglePinAnnouncement={guardVoid(handleTogglePinAnnouncement)}
              onDeleteAnnouncement={guardVoid(handleDeleteAnnouncement)}
              onCreatePoll={guardVoid(handleCreatePoll)}
              onToggleClosePoll={guardVoid(handleToggleClosePoll)}
              onDeletePoll={guardVoid(handleDeletePoll)}
              onCreateTrip={guardVoid(handleCreateTrip)}
              onDeleteTrip={guardVoid(handleDeleteTrip)}
              onReplyPrivateMessage={guardVoid(handleReplyPrivateMessage)}
              onMarkMessageRead={guardVoid(handleMarkMessageRead)}
              onAddLostFound={guardVoid(handleAddLostFound)}
              onResolveLostFound={guardVoid(handleResolveLostFound)}
              onDeleteLostFound={guardVoid(handleDeleteLostFound)}
              onUpdateSupplyStatus={guardVoid(handleUpdateSupplyStatus)}
              onAssignDeedRedemption={guardVoid(handleAssignDeedRedemption)}
              onApproveDeedRedemption={guardVoid(handleApproveDeedRedemption)}
              onSubmitStaffLeave={guardVoid(handleSubmitStaffLeave)}
              onUpdateLeaveSubstitute={guardVoid(handleUpdateStaffLeaveSubstitute)}
              onAcknowledgeLeave={guardVoid(handleAcknowledgeStaffLeave)}
              onCancelLeave={guardVoid(handleCancelStaffLeave)}
              onShowAlert={showAlert}
              isExternalTenant={Boolean(activeTenant)}
              orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
              onResetAllKidsPenalties={guardVoid(handleResetAllKidsPenalties)}
              onResetAllKidsStarsToZero={guardVoid(handleResetAllKidsStarsToZero)}
              onAddWeeklyActivityLog={guardVoid(handleAddWeeklyActivityLog)}
              onDeleteWeeklyActivityLog={guardVoid(handleDeleteWeeklyActivityLog)}
              onClearWeeklyActivityLogs={guardVoid(handleClearWeeklyActivityLogs)}
              onAddSickReport={guardVoid(handleAddSickReport)}
              onOpenNanny2027={() => setMode('nanny_2027')}
              onResolveSick={guardVoid((reportId) =>
                commitStateChange(
                  (prev) => ({
                    ...prev,
                    sickReports: prev.sickReports.map((r) =>
                      r.id === reportId
                        ? { ...r, resolved: true, resolvedAt: now.toISOString() }
                        : r
                    ),
                  }),
                  'Resolve Sick Case'
                )
              )}
              onSaveReturnHomePhoto={guardVoid(handleSaveReturnHomePhoto)}
              onDeleteReturnHomePhoto={guardVoid(handleDeleteReturnHomePhoto)}
              onApplyTeamStarsState={guardVoid(handleApplyTeamStarsState)}
              onOpenMysteryBoard={creatorReadOnly ? undefined : () => setMode('mystery_board')}
            />
          );
        })()}

        {mode === 'activity_log' && (
          <KidActivityHistoryView
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            kids={state.members.filter((m) => m.role === 'kid')}
            logs={state.weeklyActivityLogs ?? []}
            now={now}
            lang={lang}
            onShowAlert={showAlert}
            onBackHome={() => {
              if (returnToKidId) {
                const kidId = returnToKidId;
                setReturnToKidId(null);
                setSelectedKidId(kidId);
                setMode('magic_door');
                return;
              }
              setMode('magic_door');
              setSelectedKidId(null);
            }}
          />
        )}

        {mode === 'star_summary' && (
          <KidStarSummaryView
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            kids={state.members.filter((m) => m.role === 'kid')}
            teamStarConfig={state.settings.teamStarConfig}
            now={now}
            lang={lang}
            onShowAlert={showAlert}
            onBackHome={() => {
              if (returnToKidId) {
                const kidId = returnToKidId;
                setReturnToKidId(null);
                setSelectedKidId(kidId);
                setMode('magic_door');
                return;
              }
              setMode('magic_door');
              setSelectedKidId(null);
            }}
          />
        )}

        {mode === 'duty_roster' && (
          <KidDutyRosterView
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            kids={state.members.filter((m) => m.role === 'kid')}
            now={now}
            lang={lang}
            isPublicHolidayToday={state.settings.isPublicHolidayToday}
            onShowAlert={showAlert}
            onBackHome={() => {
              if (returnToKidId) {
                const kidId = returnToKidId;
                setReturnToKidId(null);
                setSelectedKidId(kidId);
                setMode('magic_door');
                return;
              }
              setMode('magic_door');
              setSelectedKidId(null);
            }}
          />
        )}

        {mode === 'secret_vote' && (
          <KidSecretVoteView
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            kids={state.members.filter((m) => m.role === 'kid')}
            polls={state.polls}
            linkedKidMember={
              linkedKidSession
                ? state.members.find((m) => m.id === linkedKidSession.memberId) ?? null
                : null
            }
            lang={lang}
            cloudUserEmail={cloudUser?.email ?? null}
            cloudSyncing={cloudSyncing}
            isCloudAuthorizedForVotes={Boolean(
              cloudUser &&
                (isAuthorizedFoundationUser(cloudUser, state.settings, activeTenant) ||
                  linkedKidSession)
            )}
            onRefreshPolls={handleRefreshSecretPolls}
            onConnectCloud={async () => {
              try {
                await signInWithGoogleCloud();
              } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                setCloudSyncError(msg);
                showAlert({
                  icon: '⚠️',
                  title: lang === 'th' ? 'เข้าสู่ระบบคลาวด์ไม่สำเร็จ' : 'Cloud Sign-In Failed',
                  message: msg,
                  tone: 'pink',
                });
              }
            }}
            onCastSecretVote={handleCastSecretVote}
            onShowAlert={showAlert}
            onBackHome={() => {
              if (returnToKidId) {
                const kidId = returnToKidId;
                setReturnToKidId(null);
                setSelectedKidId(kidId);
                setMode('magic_door');
                return;
              }
              setMode('magic_door');
              setSelectedKidId(null);
            }}
          />
        )}

        {mode === 'supply_request' && (
          <KidSupplyRequestView
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            kids={state.members.filter((m) => m.role === 'kid')}
            supplyRequests={state.supplyRequests}
            linkedKidMember={
              linkedKidSession
                ? state.members.find((m) => m.id === linkedKidSession.memberId) ?? null
                : null
            }
            now={now}
            lang={lang}
            onSubmitSupplyRequest={handleSubmitSupplyRequest}
            onShowAlert={showAlert}
            onBackHome={() => {
              if (returnToKidId) {
                const kidId = returnToKidId;
                setReturnToKidId(null);
                setSelectedKidId(kidId);
                setMode('magic_door');
                return;
              }
              setMode('magic_door');
              setSelectedKidId(null);
            }}
          />
        )}

        {mode === 'lost_found' && (
          <KidLostFoundView
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            members={state.members}
            lostFoundItems={state.lostFoundItems}
            linkedKidMember={
              linkedKidSession
                ? state.members.find((m) => m.id === linkedKidSession.memberId) ?? null
                : null
            }
            now={now}
            lang={lang}
            onAddLostFound={handleAddLostFound}
            onClaimLostFound={handleClaimLostFound}
            onResolveLostFound={handleResolveLostFound}
            onShowAlert={showAlert}
            onBackHome={() => {
              if (returnToKidId) {
                const kidId = returnToKidId;
                setReturnToKidId(null);
                setSelectedKidId(kidId);
                setMode('magic_door');
                return;
              }
              setMode('magic_door');
              setSelectedKidId(null);
            }}
          />
        )}

        {mode === 'house_rules_guide' && (
          <HouseRulesGuideView
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            now={now}
            lang={lang}
            settings={state.settings}
            onBackHome={() => {
              if (returnToKidId) {
                const kidId = returnToKidId;
                setReturnToKidId(null);
                setSelectedKidId(kidId);
                setMode('magic_door');
                return;
              }
              setMode('magic_door');
              setSelectedKidId(null);
            }}
          />
        )}

        {mode === 'staff_system_guide' && (
          <StaffSystemGuideView
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            now={now}
            lang={lang}
            staffLeaves={state.staffLeaves}
            isPublicHolidayToday={Boolean(state.settings.isPublicHolidayToday)}
            onBackHome={() => {
              if (returnToKidId) {
                const kidId = returnToKidId;
                setReturnToKidId(null);
                setSelectedKidId(kidId);
                setMode('magic_door');
                return;
              }
              setMode('magic_door');
              setSelectedKidId(null);
            }}
          />
        )}

        {mode === 'evening_homework_duty' && (
          <EveningHomeworkDutyView
            orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
            now={now}
            lang={lang}
            onBackHome={() => {
              if (returnToKidId) {
                const kidId = returnToKidId;
                setReturnToKidId(null);
                setSelectedKidId(kidId);
                setMode('magic_door');
                return;
              }
              setMode('magic_door');
              setSelectedKidId(null);
            }}
          />
        )}

        {mode === 'shortcut_manual' && (
          <>
            <ShortcutManualView
              orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
              now={now}
              lang={lang}
              enableSelfieCheckIn0008={Boolean(state.settings.enableSelfieCheckIn0008)}
              onNavigateMode={(targetMode) => {
                setSelectedKidId(null);
                setManualTimestampCamOpen(false);
                setMode(targetMode);
              }}
              onOpenTimestampCamera={() => {
                if (!state.settings.enableSelfieCheckIn0008) {
                  showAlert({
                    icon: '🔒',
                    title:
                      lang === 'th'
                        ? 'ระบบเซลฟี่เช็คอิน (0008) ปิดอยู่ค่ะ'
                        : 'Selfie Check-In (0008) is Locked',
                    message:
                      lang === 'th'
                        ? 'ผู้สร้างยังไม่ได้กดสั่งอนุญาตให้เปิดใช้งานรหัส 0008 ในขณะนี้ค่ะ\nกรุณาให้ผู้สร้างเปิดสวิตช์ในหน้าโหมดผู้สร้างก่อนใช้งานนะคะ'
                        : 'Creator has not enabled Selfie Check-In (0008) yet.',
                    tone: 'pink',
                  });
                  return;
                }
                setManualTimestampCamOpen(true);
              }}
              onBackHome={() => {
                setManualTimestampCamOpen(false);
                setMode('magic_door');
                setSelectedKidId(null);
              }}
            />
            <TimestampCameraModal
              open={manualTimestampCamOpen && Boolean(state.settings.enableSelfieCheckIn0008)}
              kids={state.members.filter((m) => m.role === 'kid')}
              kidsWithoutPhoneIds={state.settings.kidsWithoutPhoneIds ?? []}
              staffPins={Array.from(
                new Set([
                  ...state.members
                    .filter((m) => m.role === 'staff' || m.role === 'manager')
                    .map((m) => m.pin),
                  ...state.settings.creatorPins,
                ])
              )}
              now={now}
              lang={lang}
              orgName={activeTenant?.orgName ?? 'Barnhem Care & Kids'}
              todayPhotos={(state.returnHomePhotos ?? []).filter(
                (p) => p.dateKey === getDateKey(now)
              )}
              allPhotos={state.returnHomePhotos ?? []}
              returnHomeDriveUrl={state.settings.returnHomeDriveUrl}
              syncWebhookUrl={state.settings.syncWebhookUrl}
              onSavePhoto={handleSaveReturnHomePhoto}
              onDeletePhoto={handleDeleteReturnHomePhoto}
              onClose={() => setManualTimestampCamOpen(false)}
              onShowAlert={showAlert}
            />
          </>
        )}

        {mode === 'mystery_board' && (
          <MysteryBoardView
            members={state.members}
            boards={state.mysteryBoards ?? []}
            now={now}
            lang={lang}
            actorName={
              loggedInStaff
                ? `พี่เลี้ยง (${loggedInStaff.nickname})`
                : creatorUnlocked
                ? 'พี่กิ๊ก (Creator)'
                : 'พี่เลี้ยง / ผู้ดูแล'
            }
            onSaveBoard={handleSaveMysteryBoard}
            onDeleteBoard={handleDeleteMysteryBoard}
            onAwardMysteryStars={handleAwardMysteryStars}
            onShowAlert={showAlert}
          />
        )}

        {mode === 'portal' && (
          <PlatformPortalView
            cloudUser={cloudUser}
            lang={lang}
            activeTenant={activeTenant}
            appState={state}
            onUpdateSettings={(partial) =>
              commitStateChange(
                (prev) => ({
                  ...prev,
                  settings: { ...prev.settings, ...partial },
                }),
                'Update Org Storage Settings'
              )
            }
            onEnterTenantWorkspace={(reg) => {
              manualLeftTenantRef.current = false;
              const ctx: ActiveTenantContext = {
                orgId: reg.assignedOrgId,
                orgName: reg.organizationName,
                ownerName: reg.nickname || reg.applicantName,
                ownerUid: reg.uid,
                ownerEmail: reg.email,
                organizationPreset: reg.organizationPreset,
              };
              sessionStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, JSON.stringify(ctx));
              activeTenantRef.current = ctx;
              setActiveTenant(ctx);
              const tenantState = loadTenantAppState(
                ctx.orgId,
                ctx.orgName,
                ctx.ownerName,
                reg.organizationPreset,
                reg.automationAddons
              );
              stateRef.current = tenantState;
              setState(tenantState);
              setSelectedKidId(null);
              setLoggedInStaff(null);
              setLoggedInChef(null);
              setLoggedInTutor(null);
              setLoggedInManager(null);
              setCreatorUnlocked(false);
              setMode('magic_door');
            }}
            onLeaveTenantWorkspace={() => {
              manualLeftTenantRef.current = true;
              sessionStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
              activeTenantRef.current = null;
              setActiveTenant(null);
              const mainState = loadAppState();
              stateRef.current = mainState;
              setState(mainState);
              setSelectedKidId(null);
              setLoggedInStaff(null);
              setLoggedInChef(null);
              setLoggedInTutor(null);
              setLoggedInManager(null);
              setCreatorUnlocked(false);
            }}
            onBackHome={() => setMode('magic_door')}
            onShowAlert={showAlert}
          />
        )}
      </main>
      )}

      {/* Quiet bottom theme swatches & language switch for inner screens */}
      {!isCleanHomeScreen && mode !== 'nanny_2027' && (
        <footer className="no-print py-5 px-4 flex flex-wrap items-center justify-center gap-4 text-xs text-[#9B897E]">
          <div className="flex items-center gap-2" role="group" aria-label="Pastel Theme">
            {THEME_OPTIONS.map((t) => {
              const active = pastelTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPastelTheme(t.id)}
                  title={lang === 'th' ? t.labelTh : t.labelEn}
                  aria-label={lang === 'th' ? t.labelTh : t.labelEn}
                  className={`h-6 w-6 rounded-full border-2 transition-transform cursor-pointer ${
                    active ? 'border-[#3D322C] scale-110 shadow-sm' : 'border-white hover:scale-105'
                  }`}
                  style={{ backgroundColor: t.swatch }}
                />
              );
            })}
          </div>

          <span aria-hidden="true">·</span>

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'th' ? 'en' : 'th'))}
            className="font-semibold hover:text-[#3D322C] cursor-pointer"
          >
            {lang === 'th' ? '🇬🇧 English' : '🇹🇭 ภาษาไทย'}
          </button>
        </footer>
      )}

      <QrScannerModal
        open={creatorKioskOpen}
        lang={lang}
        initialKioskMode={true}
        onClose={() => setCreatorKioskOpen(false)}
        onExpressKioskScan={handleExpressKioskScan}
        onDetectedCode={(code) => {
          const clean = code.trim().toLowerCase();
          const kid = state.members.find(
            (m) => m.role === 'kid' && (m.id.toLowerCase() === clean || m.pin === code.trim())
          );
          if (kid) {
            setCreatorKioskOpen(false);
            setMode('magic_door');
            setSelectedKidId(kid.id);
          } else {
            showAlert({
              icon: '🔍',
              title: lang === 'th' ? 'ไม่พบรหัสน้อง' : 'ID Not Found',
              message: lang === 'th' ? `ไม่พบรหัส "${code}" ในระบบ` : `ID "${code}" not found`,
              tone: 'pink',
            });
          }
        }}
      />

      <CenteredAlertModal
        alert={alertPayload}
        lang={lang}
        onClose={() => setAlertPayload(null)}
      />

      {/* Safe new-tab Google OAuth launcher when running inside an iframe */}
      {pendingOAuthUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full rounded-3xl border-2 border-[#B3E0DF] bg-white p-6 shadow-xl text-center space-y-4">
            <div className="text-4xl">🔐</div>
            <h3 className="text-lg font-extrabold text-[#3D322C]">
              {lang === 'th'
                ? 'เปิดหน้าต่าง Google เพื่อยืนยันตัวตน'
                : 'Complete Google Sign-In in New Tab'}
            </h3>
            <p className="text-xs sm:text-sm text-[#5C4E46] leading-relaxed">
              {lang === 'th'
                ? 'เนื่องจากแอปกำลังทำงานในกรอบแสดงผล Google จึงต้องยืนยันตัวตนในแท็บใหม่ เมื่อเลือกอีเมลเสร็จแล้ว กลับมาที่หน้านี้ระบบจะเชื่อมต่อฐานข้อมูล Supabase ให้อัตโนมัติค่ะ'
                : 'Because this preview runs inside a frame, Google sign-in opens in a new tab. Once you sign in, return here and Supabase will sync automatically.'}
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              <a
                href={pendingOAuthUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  window.setTimeout(() => emitPendingOAuthUrl(null), 800);
                }}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#67B7B3] bg-[#D4F0F0] hover:bg-[#BCE7E7] px-5 py-2.5 text-sm font-extrabold text-[#1D5452] shadow-sm transition-colors"
              >
                🔑 {lang === 'th' ? 'คลิกเพื่อเข้าสู่ระบบ Google ในแท็บใหม่' : 'Continue to Google Sign-In'}
              </a>
              <button
                type="button"
                onClick={() => emitPendingOAuthUrl(null)}
                className="min-h-[38px] rounded-xl border border-[#EBD8C3] bg-[#FFFDF9] hover:bg-[#FAF1E4] px-4 py-1.5 text-xs font-bold text-[#7B695F] cursor-pointer"
              >
                {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
