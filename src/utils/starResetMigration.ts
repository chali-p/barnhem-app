import { Member, StarTransaction } from '../types/barnhem';

export const CLEAR_STARS_ZERO_NOV28_TX_ID = 'tx_clear_stars_zero_20261128';
export const CLEAR_STARS_ZERO_NOV28_STORAGE_KEY = 'barnhem_clear_stars_zero_20261128_v1';

export function hasZeroStarMigrationMarker(members: Member[]): boolean {
  return members.some((m) =>
    (m.starHistory ?? []).some((tx) => tx.id === CLEAR_STARS_ZERO_NOV28_TX_ID)
  );
}

export function resetAllMembersStarsToZero(
  members: Member[],
  now: Date = new Date(),
  options: { preserveMarker?: boolean } = {}
): Member[] {
  const preserveMarker = options.preserveMarker !== false;
  const markerCarrier =
    members.find((m) => m.role !== 'kid') ?? members[0] ?? null;

  const markerTx: StarTransaction = {
    id: CLEAR_STARS_ZERO_NOV28_TX_ID,
    timestamp: now.toISOString(),
    amount: 0,
    reason: '🧹 เคลียร์ยอดดาวทุกคนเป็น 0 ⭐',
  };

  return members.map((m) => {
    const isCarrier = preserveMarker && markerCarrier?.id === m.id;
    return {
      ...m,
      stars: 0,
      starHistory: isCarrier ? [markerTx] : [],
      teamStarLedger: {
        snapshots: [],
        mentorBonuses: [],
      },
    };
  });
}

export function applyOneTimeZeroStarMigration(
  members: Member[],
  now: Date = new Date()
): { members: Member[]; changed: boolean } {
  if (members.length === 0 || hasZeroStarMigrationMarker(members)) {
    return { members, changed: false };
  }
  return {
    members: resetAllMembersStarsToZero(members, now, { preserveMarker: true }),
    changed: true,
  };
}
