import { Nanny2027State } from '../types/nanny2027';
import {
  createInitialNanny2027State,
  DEFAULT_NANNY_POLICY,
  INITIAL_NANNY_STAFF,
} from './nanny2027Logic';

export const NANNY_2027_STORAGE_KEY = 'barnhem_nanny_2027_state_v1';

export function normalizeNanny2027State(raw: unknown): Nanny2027State {
  const base = createInitialNanny2027State();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<Nanny2027State>;
  const initialMap = new Map(INITIAL_NANNY_STAFF.map((s) => [s.id, s]));
  const normalizedStaff =
    Array.isArray(r.staff) && r.staff.length > 0
      ? r.staff.map((s) => {
          const seed = initialMap.get(s.id);
          if (!s.weeklyShifts && seed?.weeklyShifts) {
            return {
              ...s,
              defaultShift: seed.defaultShift,
              weeklyShifts: { ...seed.weeklyShifts },
              weeklyOffDay:
                typeof s.weeklyOffDay === 'number' ? s.weeklyOffDay : seed.weeklyOffDay,
              nightWatchDays:
                Array.isArray(s.nightWatchDays) && s.nightWatchDays.length > 0
                  ? s.nightWatchDays
                  : [...seed.nightWatchDays],
            };
          }
          return s;
        })
      : base.staff;

  return {
    version: typeof r.version === 'number' ? r.version : 2,
    staff: normalizedStaff,
    clockLogs: Array.isArray(r.clockLogs) ? r.clockLogs : [],
    leaveEntries: Array.isArray(r.leaveEntries) ? r.leaveEntries : [],
    specialSchedules: Array.isArray(r.specialSchedules) ? r.specialSchedules : [],
    settings: {
      adminPin:
        r.settings?.adminPin && /^\d{4}$/.test(r.settings.adminPin)
          ? r.settings.adminPin
          : base.settings.adminPin,
      dailySecretCode: typeof r.settings?.dailySecretCode === 'string' ? r.settings.dailySecretCode : '',
      dailySecretDateKey: r.settings?.dailySecretDateKey ?? null,
      testModeEnabled: Boolean(r.settings?.testModeEnabled),
      testDateKey: r.settings?.testDateKey || base.settings.testDateKey,
      testTimeHHMM: r.settings?.testTimeHHMM || base.settings.testTimeHHMM,
      policy: {
        linesTh:
          Array.isArray(r.settings?.policy?.linesTh) && r.settings.policy.linesTh.length > 0
            ? r.settings.policy.linesTh
            : [...DEFAULT_NANNY_POLICY.linesTh],
        linesEn:
          Array.isArray(r.settings?.policy?.linesEn) && r.settings.policy.linesEn.length > 0
            ? r.settings.policy.linesEn
            : [...DEFAULT_NANNY_POLICY.linesEn],
      },
    },
    lastUpdatedAt: typeof r.lastUpdatedAt === 'string' ? r.lastUpdatedAt : new Date().toISOString(),
  };
}

export function loadNanny2027State(): Nanny2027State {
  try {
    const raw = localStorage.getItem(NANNY_2027_STORAGE_KEY);
    if (!raw) return createInitialNanny2027State();
    return normalizeNanny2027State(JSON.parse(raw));
  } catch {
    return createInitialNanny2027State();
  }
}

export function saveNanny2027StateLocal(state: Nanny2027State): void {
  try {
    localStorage.setItem(NANNY_2027_STORAGE_KEY, JSON.stringify(state));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('barnhem-nanny2027-updated', { detail: state }));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function downloadNanny2027JsonBackup(state: Nanny2027State, prefix = 'barnhem_nanny_2027_backup'): void {
  const json = JSON.stringify(state, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${prefix}_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
