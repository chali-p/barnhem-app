import {
  ActiveTeamRoundProgress,
  AppSettings,
  KidTeamStarLedger,
  Member,
  MentorBonusEntry,
  TeamRoundSnapshot,
  TeamStarConfig,
  TeamStarGroup,
} from '../types/barnhem';
import { getDateKey } from './timeRules';

export const DEFAULT_ROUND_FULL_STARS_CAP = 10;

export function roundStarValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function formatStarCount(value: number): string {
  const clean = roundStarValue(value);
  if (Math.abs(clean - Math.round(clean)) < 0.005) {
    return String(Math.round(clean));
  }
  return clean.toFixed(2).replace(/\.?0+$/, '');
}

export function getTaskWeightPerItem(roundCapStars: number, totalTasks: number): number {
  if (totalTasks <= 0 || roundCapStars <= 0) return 0;
  return roundStarValue(roundCapStars / totalTasks);
}

export function computeActiveRoundTaskStars(
  completedCount: number,
  totalTasks: number,
  roundCapStars: number
): number {
  if (totalTasks <= 0 || completedCount <= 0 || roundCapStars <= 0) return 0;
  const clampedDone = Math.min(completedCount, totalTasks);
  if (clampedDone >= totalTasks) {
    return roundStarValue(roundCapStars);
  }
  return roundStarValue((roundCapStars * clampedDone) / totalTasks);
}

export function createDefaultTeamStarGroups(): TeamStarGroup[] {
  return [
    {
      id: 'team_1',
      groupNumber: 1,
      emoji: '🐣',
      nameTh: 'ทีม 1 · น้องเล็ก (ประถม)',
      nameEn: 'Team 1 · Little Stars',
      tasks: [
        { id: 't1_breakfast', emoji: '🍚', titleTh: 'กินข้าวเช้าตรงเวลา', titleEn: 'Breakfast On Time' },
        { id: 't1_school', emoji: '🚌', titleTh: 'ขึ้นรถตู้ไปโรงเรียน', titleEn: 'School Van Check-In' },
        { id: 't1_chore', emoji: '🧹', titleTh: 'ทำเวรประจำบ้าน', titleEn: 'Daily House Chore' },
        { id: 't1_uniform', emoji: '👕', titleTh: 'ซัก-ตาก-เก็บชุด & อาบน้ำ', titleEn: 'Laundry & Shower' },
        { id: 't1_study', emoji: '📖', titleTh: 'ทบทวนภาษา & เตรียมตัวนอน', titleEn: 'Language Study & Bedtime' },
      ],
    },
    {
      id: 'team_2',
      groupNumber: 2,
      emoji: '🌟',
      nameTh: 'ทีม 2 · พี่โต (มัธยม)',
      nameEn: 'Team 2 · Junior Teens',
      tasks: [
        { id: 't2_school', emoji: '🚌', titleTh: 'ขึ้นรถตู้ไปโรงเรียน', titleEn: 'School Van Check-In' },
        { id: 't2_home', emoji: '🏡', titleTh: 'กลับบ้าน & เก็บอุปกรณ์ตรงเวลา', titleEn: 'Return Home On Time' },
        { id: 't2_chore', emoji: '🧹', titleTh: 'ทำเวรโซนรับผิดชอบ', titleEn: 'House Zone Chore' },
        { id: 't2_uniform', emoji: '👕', titleTh: 'ซัก-ตาก-รีดชุด & อาบน้ำเรียบร้อย', titleEn: 'Uniform & Shower' },
        { id: 't2_homework', emoji: '📝', titleTh: 'ทำการบ้าน / อ่านหนังสือครบ', titleEn: 'Homework Complete' },
        { id: 't2_phone', emoji: '🌙', titleTh: 'คืนมือถือเข้าตู้ตรงเวลา', titleEn: 'Return Phone On Time' },
      ],
    },
    {
      id: 'team_3',
      groupNumber: 3,
      emoji: '🎓',
      nameTh: 'ทีม 3 · พี่ใหญ่ (วิทยาลัย/ฝึกงาน)',
      nameEn: 'Team 3 · Senior Youth',
      tasks: [
        { id: 't3_go', emoji: '🚌', titleTh: 'ออกเดินทางไปเรียน / ฝึกงานตรงเวลา', titleEn: 'Depart On Time' },
        { id: 't3_back', emoji: '🏡', titleTh: 'รายงานตัวกลับบ้านเรียบร้อย', titleEn: 'Return Check-In' },
        { id: 't3_chore', emoji: '🧹', titleTh: 'ดูแลโซนรับผิดชอบ & ของใช้ส่วนตัว', titleEn: 'Zone & Personal Care' },
        { id: 't3_phone', emoji: '🌙', titleTh: 'เก็บอุปกรณ์ / คืนมือถือตรงเวลา', titleEn: 'Return Phone On Time' },
      ],
    },
  ];
}

export function getEffectiveTeamStarConfig(
  settings?: Partial<AppSettings>,
  now: Date = new Date()
): TeamStarConfig {
  const todayKey = getDateKey(now);
  const raw = settings?.teamStarConfig;
  const teams =
    Array.isArray(raw?.teams) && raw.teams.length > 0
      ? raw.teams.map((t) => ({
          ...t,
          tasks: Array.isArray(t.tasks) ? t.tasks : [],
        }))
      : createDefaultTeamStarGroups();
  const cap =
    typeof raw?.roundFullStarsCap === 'number' && Number.isFinite(raw.roundFullStarsCap)
      ? Math.max(1, Math.min(500, roundStarValue(raw.roundFullStarsCap)))
      : DEFAULT_ROUND_FULL_STARS_CAP;
  const currentRoundKey =
    typeof raw?.currentRoundKey === 'string' && raw.currentRoundKey.trim()
      ? raw.currentRoundKey.trim()
      : todayKey;
  return {
    roundFullStarsCap: cap,
    currentRoundKey,
    currentRoundLabel: raw?.currentRoundLabel || `รอบวันที่ ${currentRoundKey}`,
    teams,
  };
}

export function resolveTeamForKid(
  kid: Member,
  config: TeamStarConfig
): TeamStarGroup | null {
  if (!config.teams.length) return null;
  const byExplicit = config.teams.find(
    (t) => Array.isArray(t.memberIds) && t.memberIds.includes(kid.id)
  );
  if (byExplicit) return byExplicit;
  const byGroup = config.teams.find(
    (t) => typeof t.groupNumber === 'number' && t.groupNumber === kid.group
  );
  return byGroup ?? config.teams[0];
}

export function getKidsInTeam(
  team: TeamStarGroup,
  allKids: Member[],
  config: TeamStarConfig
): Member[] {
  return allKids.filter((k) => resolveTeamForKid(k, config)?.id === team.id);
}

export function getEmptyLedger(): KidTeamStarLedger {
  return {
    snapshots: [],
    mentorBonuses: [],
  };
}

export function getNormalizedLedger(kid: Member): KidTeamStarLedger {
  const raw = kid.teamStarLedger;
  return {
    activeRound: raw?.activeRound,
    snapshots: Array.isArray(raw?.snapshots) ? raw.snapshots : [],
    mentorBonuses: Array.isArray(raw?.mentorBonuses) ? raw.mentorBonuses : [],
  };
}

export function extractRoundDatePrefix(roundKey: string): string | null {
  const m = roundKey.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

export function buildRoundDisplayLabel(roundKey: string): string {
  const baseDate = extractRoundDatePrefix(roundKey);
  const roundSuffixMatch = roundKey.match(/_r(\d+)$/);
  if (baseDate && roundSuffixMatch) {
    return `รอบ ${baseDate} (ครั้งที่ ${roundSuffixMatch[1]})`;
  }
  return `รอบวันที่ ${roundKey}`;
}

/**
 * Freeze a kid's unclosed active round into an immutable Snapshot if its roundKey
 * is from an older round (e.g. yesterday) and has progress, OR when forceClose = true.
 * Snapshot earnedStars are NEVER recalculated retroactively.
 */
export function snapshotActiveRoundIfNeeded(
  kid: Member,
  config: TeamStarConfig,
  now: Date,
  forceClose = false
): Member {
  if (kid.role !== 'kid') return kid;
  const ledger = getNormalizedLedger(kid);
  const active = ledger.activeRound;
  if (!active) return kid;

  const isStaleRound = active.roundKey !== config.currentRoundKey;
  if (!forceClose && !isStaleRound) {
    return kid;
  }

  // Already snapshotted this exact roundKey? Avoid duplicating snapshot.
  const alreadySnapshotted = ledger.snapshots.some((s) => s.roundKey === active.roundKey);
  const team =
    config.teams.find((t) => t.id === active.teamId) ?? resolveTeamForKid(kid, config);
  const totalTasks = team ? team.tasks.length : Math.max(active.completedTaskIds.length, 1);
  const completedCount = active.completedTaskIds.length;
  const lockedEarned = roundStarValue(active.calculatedStars);

  if (alreadySnapshotted || (completedCount === 0 && lockedEarned === 0)) {
    return {
      ...kid,
      teamStarLedger: {
        ...ledger,
        activeRound: undefined,
      },
    };
  }

  const snapshot: TeamRoundSnapshot = {
    id: `snap_${active.roundKey}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    roundKey: active.roundKey,
    labelTh: buildRoundDisplayLabel(active.roundKey),
    teamId: team?.id ?? active.teamId,
    teamNameTh: team?.nameTh ?? 'ทีมของน้อง',
    totalTasks,
    completedTasks: completedCount,
    roundCapStars: config.roundFullStarsCap,
    weightPerTask: getTaskWeightPerItem(config.roundFullStarsCap, totalTasks),
    earnedStars: lockedEarned,
    closedAt: now.toISOString(),
  };

  return {
    ...kid,
    teamStarLedger: {
      ...ledger,
      activeRound: undefined,
      snapshots: [snapshot, ...ledger.snapshots].slice(0, 60),
    },
  };
}

/**
 * Recalculates ONLY the current open (unclosed) round's task stars for every kid
 * when admin adds/removes tasks or changes the round star cap.
 * Past/closed Snapshots are completely untouched!
 */
export function reconcileActiveRoundStarsForMembers(
  members: Member[],
  nextConfig: TeamStarConfig,
  now: Date
): Member[] {
  return members.map((m) => {
    if (m.role !== 'kid') return m;
    const afterStaleSnap = snapshotActiveRoundIfNeeded(m, nextConfig, now, false);
    const ledger = getNormalizedLedger(afterStaleSnap);
    const active = ledger.activeRound;
    if (!active || active.roundKey !== nextConfig.currentRoundKey) {
      return afterStaleSnap;
    }

    const team = resolveTeamForKid(afterStaleSnap, nextConfig);
    if (!team) return afterStaleSnap;

    const validTaskIds = new Set(team.tasks.map((t) => t.id));
    const filteredCompleted = active.completedTaskIds.filter((id) => validTaskIds.has(id));
    const prevStars = roundStarValue(active.calculatedStars);
    const nextStars = computeActiveRoundTaskStars(
      filteredCompleted.length,
      team.tasks.length,
      nextConfig.roundFullStarsCap
    );
    const delta = roundStarValue(nextStars - prevStars);

    const nextActive: ActiveTeamRoundProgress = {
      ...active,
      teamId: team.id,
      completedTaskIds: filteredCompleted,
      calculatedStars: nextStars,
      updatedAt: now.toISOString(),
    };

    return {
      ...afterStaleSnap,
      stars: roundStarValue(Math.max(0, afterStaleSnap.stars + delta)),
      teamStarLedger: {
        ...ledger,
        activeRound: nextActive,
      },
    };
  });
}

/**
 * Close current open round and lock every kid's active progress into an immutable Snapshot,
 * advancing to the next round key cleanly.
 */
export function closeCurrentRoundAndAdvance(
  members: Member[],
  currentConfig: TeamStarConfig,
  now: Date
): { nextConfig: TeamStarConfig; nextMembers: Member[] } {
  const closedMembers = members.map((m) =>
    snapshotActiveRoundIfNeeded(m, currentConfig, now, true)
  );
  const todayKey = getDateKey(now);
  const baseDate = extractRoundDatePrefix(currentConfig.currentRoundKey) ?? todayKey;
  const suffixMatch = currentConfig.currentRoundKey.match(/_r(\d+)$/);
  const nextSeq =
    baseDate === todayKey ? (suffixMatch ? Number(suffixMatch[1]) + 1 : 2) : 1;
  const nextRoundKey = nextSeq > 1 ? `${todayKey}_r${nextSeq}` : todayKey;

  const nextConfig: TeamStarConfig = {
    ...currentConfig,
    currentRoundKey: nextRoundKey,
    currentRoundLabel: buildRoundDisplayLabel(nextRoundKey),
  };
  return { nextConfig, nextMembers: closedMembers };
}

/**
 * Roll over stale calendar day rounds automatically (e.g. midnight rollover)
 * so previous day's earned task stars become immutable Snapshots.
 */
export function rolloverTeamRoundIfNewDay(
  members: Member[],
  settings: AppSettings,
  now: Date
): { members: Member[]; settings: AppSettings; changed: boolean } {
  const todayKey = getDateKey(now);
  const config = getEffectiveTeamStarConfig(settings, now);
  const roundDate = extractRoundDatePrefix(config.currentRoundKey);
  if (!roundDate || roundDate >= todayKey) {
    return { members, settings, changed: false };
  }
  const nextMembers = members.map((m) =>
    snapshotActiveRoundIfNeeded(m, config, now, true)
  );
  const nextConfig: TeamStarConfig = {
    ...config,
    currentRoundKey: todayKey,
    currentRoundLabel: buildRoundDisplayLabel(todayKey),
  };
  return {
    changed: true,
    members: nextMembers,
    settings: {
      ...settings,
      teamStarConfig: nextConfig,
    },
  };
}

/**
 * Toggle a kid's completion of one primary task in the current active round.
 */
export function toggleKidTeamTask(
  kid: Member,
  taskId: string,
  config: TeamStarConfig,
  now: Date,
  actorLabel = 'เช็คภารกิจทีม'
): { updatedKid: Member; starsDelta: number; newActiveStars: number } {
  const prepared = snapshotActiveRoundIfNeeded(kid, config, now, false);
  const ledger = getNormalizedLedger(prepared);
  const team = resolveTeamForKid(prepared, config);
  if (!team) {
    return { updatedKid: prepared, starsDelta: 0, newActiveStars: 0 };
  }

  const prevActive = ledger.activeRound;
  const prevCompleted =
    prevActive && prevActive.roundKey === config.currentRoundKey
      ? prevActive.completedTaskIds.filter((id) => team.tasks.some((t) => t.id === id))
      : [];
  const prevStars =
    prevActive && prevActive.roundKey === config.currentRoundKey
      ? roundStarValue(prevActive.calculatedStars)
      : 0;

  const isDone = prevCompleted.includes(taskId);
  const nextCompleted = isDone
    ? prevCompleted.filter((id) => id !== taskId)
    : [...prevCompleted, taskId];
  const nextStars = computeActiveRoundTaskStars(
    nextCompleted.length,
    team.tasks.length,
    config.roundFullStarsCap
  );
  const delta = roundStarValue(nextStars - prevStars);
  const taskObj = team.tasks.find((t) => t.id === taskId);
  const weight = getTaskWeightPerItem(config.roundFullStarsCap, team.tasks.length);

  const nextActive: ActiveTeamRoundProgress = {
    roundKey: config.currentRoundKey,
    teamId: team.id,
    completedTaskIds: nextCompleted,
    calculatedStars: nextStars,
    updatedAt: now.toISOString(),
  };

  const reasonText = isDone
    ? `↩️ ยกเลิกภารกิจทีม "${taskObj?.titleTh ?? taskId}" (${delta >= 0 ? `+${formatStarCount(delta)}` : formatStarCount(delta)} ⭐ · รอบนี้ ${formatStarCount(nextStars)}/${formatStarCount(config.roundFullStarsCap)} ⭐)`
    : `${taskObj?.emoji ?? '✅'} ภารกิจหลัก (${team.nameTh}): ${taskObj?.titleTh ?? taskId} (ข้อละ ${formatStarCount(weight)} ⭐ · รอบนี้ ${formatStarCount(nextStars)}/${formatStarCount(config.roundFullStarsCap)} ⭐) [${actorLabel}]`;

  const updatedKid: Member = {
    ...prepared,
    stars: roundStarValue(Math.max(0, prepared.stars + delta)),
    teamStarLedger: {
      ...ledger,
      activeRound: nextActive,
    },
    starHistory: [
      {
        id: `tx_team_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now.toISOString(),
        reason: reasonText,
        amount: delta,
      },
      ...(prepared.starHistory ?? []),
    ].slice(0, 60),
  };

  return { updatedKid, starsDelta: delta, newActiveStars: nextStars };
}

/**
 * Grant manual mentor bonus stars directly to a kid (no 10-star cap, never averaged).
 */
export function grantManualMentorBonusToKid(
  kid: Member,
  amount: number,
  note: string,
  mentorName: string,
  now: Date
): Member {
  const cleanAmt = roundStarValue(Math.max(0.5, Math.min(500, amount)));
  const cleanNote = note.trim() || 'ความดีพิเศษจากพี่เลี้ยง';
  const ledger = getNormalizedLedger(kid);
  const entry: MentorBonusEntry = {
    id: `mb_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    timestamp: now.toISOString(),
    dateKey: getDateKey(now),
    amount: cleanAmt,
    note: cleanNote,
    mentorName: mentorName.trim() || 'พี่เลี้ยง',
  };

  return {
    ...kid,
    stars: roundStarValue(Math.max(0, kid.stars + cleanAmt)),
    teamStarLedger: {
      ...ledger,
      mentorBonuses: [entry, ...ledger.mentorBonuses].slice(0, 100),
    },
    starHistory: [
      {
        id: `tx_mentor_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now.toISOString(),
        reason: `🌟 ดาวพิเศษจากพี่เลี้ยง (${entry.mentorName}): ${cleanNote} (+${formatStarCount(cleanAmt)} ⭐)`,
        amount: cleanAmt,
      },
      ...(kid.starHistory ?? []),
    ].slice(0, 60),
  };
}

export interface KidStarBreakdown {
  team: TeamStarGroup | null;
  totalStars: number;
  primaryTaskStarsTotal: number;
  activeRoundTaskStars: number;
  snapshotTaskStarsTotal: number;
  mentorBonusTotal: number;
  otherStarsDiff: number;
  activeCompletedCount: number;
  activeTotalTasks: number;
  weightPerTask: number;
  roundCapStars: number;
  snapshots: TeamRoundSnapshot[];
  mentorBonuses: MentorBonusEntry[];
  completedTaskIds: string[];
}

export function getKidStarBreakdown(
  kid: Member,
  config: TeamStarConfig
): KidStarBreakdown {
  const team = resolveTeamForKid(kid, config);
  const ledger = getNormalizedLedger(kid);

  const snapshotTaskStarsTotal = roundStarValue(
    ledger.snapshots.reduce((sum, s) => sum + (Number(s.earnedStars) || 0), 0)
  );
  const active = ledger.activeRound;
  const hasCurrentActive = Boolean(active && active.roundKey === config.currentRoundKey);
  const validTaskIds = new Set((team?.tasks ?? []).map((t) => t.id));
  const completedTaskIds = hasCurrentActive
    ? active!.completedTaskIds.filter((id) => validTaskIds.has(id))
    : [];
  const activeRoundTaskStars = hasCurrentActive
    ? roundStarValue(active!.calculatedStars)
    : 0;
  // Note: if an older unclosed activeRound hasn't been rolled over yet, include its locked stars too
  const unrolledStaleStars =
    active && !hasCurrentActive ? roundStarValue(active.calculatedStars) : 0;

  const primaryTaskStarsTotal = roundStarValue(
    snapshotTaskStarsTotal + activeRoundTaskStars + unrolledStaleStars
  );
  const mentorBonusTotal = roundStarValue(
    ledger.mentorBonuses.reduce((sum, b) => sum + (Number(b.amount) || 0), 0)
  );
  const totalStars = roundStarValue(Math.max(0, Number(kid.stars) || 0));
  const otherStarsDiff = roundStarValue(
    totalStars - (primaryTaskStarsTotal + mentorBonusTotal)
  );

  const totalTasks = team?.tasks.length ?? 0;
  const weightPerTask = getTaskWeightPerItem(config.roundFullStarsCap, totalTasks);

  return {
    team,
    totalStars,
    primaryTaskStarsTotal,
    activeRoundTaskStars,
    snapshotTaskStarsTotal: roundStarValue(snapshotTaskStarsTotal + unrolledStaleStars),
    mentorBonusTotal,
    otherStarsDiff,
    activeCompletedCount: completedTaskIds.length,
    activeTotalTasks: totalTasks,
    weightPerTask,
    roundCapStars: config.roundFullStarsCap,
    snapshots: ledger.snapshots,
    mentorBonuses: ledger.mentorBonuses,
    completedTaskIds,
  };
}
