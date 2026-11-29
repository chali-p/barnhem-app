import {
  Member,
  MysteryBoardEvent,
  MysteryBoardLimitedPrizeItem,
  MysteryBoardPlayer,
  MysteryBoardStarBonusItem,
  MysteryBoardTile,
} from '../types/barnhem';

export const DEFAULT_CONSOLATION_MESSAGES: string[] = [
  '💖 ขอให้น้องมีความสุข ร่าเริง และยิ้มกว้างๆ ทุกวันนะคะ',
  '🌟 คำอวยพรพิเศษ: ความพยายามวันนี้จะเป็นพลังใจให้วันพรุ่งนี้',
  '🍬 รางวัลปลอบใจ: ขนมหวานเติมพลังความสดใส 1 ชิ้น',
  '🌈 ขอให้สมหวังในสิ่งที่ตั้งใจ และสุขภาพแข็งแรงตลอดปี',
  '✨ คนเก่งของบ้าน Barnhem! สู้ๆ กับทุกภารกิจนะคะ',
  '🎵 ได้สิทธิ์เปิดเพลงโปรด 1 เพลงในช่วงเวลาพักผ่อน',
];

export const DEFAULT_MODE_C_ITEMS: MysteryBoardStarBonusItem[] = [
  {
    id: 'mc_star_1',
    label: '+1 ดาว',
    emoji: '⭐',
    rewardType: 'stars',
    starAmount: 1,
    count: 5,
    hint: 'แสงดาวน้อยๆ ที่ช่วยเติมพลังความดี',
  },
  {
    id: 'mc_star_3',
    label: '+3 ดาว',
    emoji: '🌟',
    rewardType: 'stars',
    starAmount: 3,
    count: 4,
    hint: 'ดาวประกายวิบวับระดับกลาง รอคนเก่งมาเปิด!',
  },
  {
    id: 'mc_star_5',
    label: '+5 ดาว',
    emoji: '💫',
    rewardType: 'stars',
    starAmount: 5,
    count: 2,
    hint: 'ว้าว! ป้ายนี้มีประกายดาวพิเศษซ่อนอยู่หลายดวงเลย',
  },
  {
    id: 'mc_menu_choice',
    label: 'สิทธิ์พิเศษเลือกเมนูอาหาร',
    emoji: '🍽️',
    rewardType: 'bonus',
    starAmount: 0,
    count: 2,
    hint: 'กลิ่นหอมๆ ลอยมาจากห้องครัว... สิทธิ์พิเศษสุดฟิน!',
  },
];

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a single-cycle derangement (Sattolo's algorithm) so p[i] !== i for all i >= 2.
 */
export function generateDerangementIndices(n: number): number[] {
  if (n <= 1) return [0];
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * i); // strictly < i => guaranteed single cycle (no fixed points)
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playMysterySound(kind: 'flip' | 'reveal' | 'grand' | 'shuffle'): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const playNote = (freq: number, startOffset: number, duration: number, type: OscillatorType, vol = 0.14) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (kind === 'flip') {
      playNote(440, 0, 0.1, 'sine', 0.1);
      playNote(587.33, 0.06, 0.14, 'triangle', 0.12);
    } else if (kind === 'reveal') {
      playNote(523.25, 0, 0.14, 'triangle', 0.14);
      playNote(659.25, 0.09, 0.16, 'triangle', 0.14);
      playNote(783.99, 0.18, 0.28, 'sine', 0.16);
    } else if (kind === 'grand') {
      playNote(523.25, 0, 0.14, 'triangle', 0.15);
      playNote(659.25, 0.1, 0.14, 'triangle', 0.15);
      playNote(783.99, 0.2, 0.16, 'triangle', 0.16);
      playNote(1046.5, 0.3, 0.42, 'sine', 0.18);
    } else if (kind === 'shuffle') {
      playNote(392, 0, 0.08, 'sine', 0.09);
      playNote(493.88, 0.07, 0.08, 'sine', 0.09);
      playNote(587.33, 0.14, 0.12, 'sine', 0.1);
    }
  } catch {
    // Ignore Web Audio errors gracefully
  }
}

export function memberToMysteryPlayer(m: Member, hintText = ''): MysteryBoardPlayer {
  return {
    id: `mp_${m.id}`,
    name: m.nickname,
    emoji: m.emoji || (m.role === 'kid' ? '🌟' : '👩‍🏫'),
    memberId: m.id,
    role: m.role,
    isExternal: false,
    hintText: hintText.trim() || undefined,
  };
}

export function buildModeATiles(players: MysteryBoardPlayer[]): MysteryBoardTile[] {
  if (players.length === 0) return [];
  const shuffledPlayers = shuffleArray(players);
  const derangement = generateDerangementIndices(shuffledPlayers.length);

  return shuffledPlayers.map((_, idx) => {
    const recipient = shuffledPlayers[derangement[idx]];
    return {
      id: `mt_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      tileNumber: idx + 1,
      status: 'unopened',
      rewardType: 'person',
      rewardTitle: recipient.name,
      rewardEmoji: recipient.emoji || '🎁',
      hintText:
        recipient.hintText?.trim() ||
        `ลองทายดูสิคะว่าเจ้าของขวัญชิ้นนี้เป็นใครในบ้าน Barnhem?`,
      recipientPlayerId: recipient.id,
      recipientMemberId: recipient.memberId,
    };
  });
}

export function buildModeBTiles(
  totalTiles: number,
  grandPrizes: MysteryBoardLimitedPrizeItem[],
  consolationMessages: string[]
): MysteryBoardTile[] {
  const safeTotal = Math.max(1, Math.min(120, Math.round(totalTiles)));
  const payloads: Omit<MysteryBoardTile, 'id' | 'tileNumber' | 'status'>[] = [];

  for (const prize of grandPrizes) {
    const qty = Math.max(0, Math.round(prize.count));
    for (let i = 0; i < qty && payloads.length < safeTotal; i++) {
      payloads.push({
        rewardType: 'grand_prize',
        rewardTitle: prize.label.trim() || 'ของขวัญใหญ่พิเศษ',
        rewardEmoji: prize.emoji || '🏆',
        hintText: prize.hint?.trim() || 'ป้ายนี้ดูเปล่งประกายพิเศษ... อาจจะมีของขวัญใหญ่ซ่อนอยู่!',
      });
    }
  }

  const cleanConsolations = consolationMessages
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const fallbackPool =
    cleanConsolations.length > 0 ? cleanConsolations : DEFAULT_CONSOLATION_MESSAGES;

  let cIdx = 0;
  while (payloads.length < safeTotal) {
    const msg = fallbackPool[cIdx % fallbackPool.length];
    cIdx += 1;
    payloads.push({
      rewardType: 'consolation',
      rewardTitle: msg,
      rewardEmoji: '💌',
      hintText: 'คำอวยพรและกำลังใจสุดน่ารักกำลังรออยู่หลังแผ่นป้ายนี้',
    });
  }

  return shuffleArray(payloads).map((payload, idx) => ({
    ...payload,
    id: `mt_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    tileNumber: idx + 1,
    status: 'unopened',
  }));
}

export function buildModeCTiles(
  items: MysteryBoardStarBonusItem[],
  minimumTileCount = 0
): MysteryBoardTile[] {
  const payloads: Omit<MysteryBoardTile, 'id' | 'tileNumber' | 'status'>[] = [];
  const validItems = items.filter((it) => it.label.trim().length > 0 && it.count > 0);
  const pool = validItems.length > 0 ? validItems : DEFAULT_MODE_C_ITEMS;

  for (const item of pool) {
    const qty = Math.max(1, Math.round(item.count));
    for (let i = 0; i < qty; i++) {
      const starAmt =
        item.rewardType === 'stars' ? Math.max(0.5, Number(item.starAmount) || 1) : 0;
      payloads.push({
        rewardType: item.rewardType,
        rewardTitle: item.label.trim(),
        rewardEmoji: item.emoji || (item.rewardType === 'stars' ? '⭐' : '🎁'),
        starAmount: starAmt,
        hintText:
          item.hint?.trim() ||
          (item.rewardType === 'stars'
            ? 'เปิดป้ายนี้มีสิทธิ์ได้รับดาวสะสมความดีเข้าโปรไฟล์!'
            : 'หลังป้ายนี้มีสิทธิ์พิเศษสุดเซอร์ไพรส์รออยู่ค่ะ!'),
      });
    }
  }

  let extraIdx = 0;
  while (payloads.length < minimumTileCount && pool.length > 0) {
    const src = pool[extraIdx % pool.length];
    extraIdx += 1;
    payloads.push({
      rewardType: src.rewardType,
      rewardTitle: src.label.trim(),
      rewardEmoji: src.emoji || (src.rewardType === 'stars' ? '⭐' : '🎁'),
      starAmount: src.rewardType === 'stars' ? Math.max(0.5, Number(src.starAmount) || 1) : 0,
      hintText: src.hint?.trim() || 'เปิดป้ายลุ้นดาวและโบนัสพิเศษได้เลย!',
    });
  }

  return shuffleArray(payloads).map((payload, idx) => ({
    ...payload,
    id: `mt_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    tileNumber: idx + 1,
    status: 'unopened',
  }));
}

type TilePayload = Pick<
  MysteryBoardTile,
  | 'rewardType'
  | 'rewardTitle'
  | 'rewardEmoji'
  | 'hintText'
  | 'recipientPlayerId'
  | 'recipientMemberId'
  | 'starAmount'
>;

function extractPayload(tile: MysteryBoardTile): TilePayload {
  return {
    rewardType: tile.rewardType,
    rewardTitle: tile.rewardTitle,
    rewardEmoji: tile.rewardEmoji,
    hintText: tile.hintText,
    recipientPlayerId: tile.recipientPlayerId,
    recipientMemberId: tile.recipientMemberId,
    starAmount: tile.starAmount,
  };
}

/**
 * Adds a Late Player mid-game:
 * 1) Appends the player to board.players
 * 2) Creates 1 new unopened tile at the end (tileNumber = max + 1)
 * 3) Shuffles ONLY the unopened tiles' payloads (already-opened tiles remain 100% untouched!)
 */
export function addLatePlayerToMysteryBoard(
  board: MysteryBoardEvent,
  newPlayer: MysteryBoardPlayer,
  now: Date,
  customModeReward?: {
    rewardType: 'grand_prize' | 'consolation' | 'stars' | 'bonus';
    rewardTitle: string;
    rewardEmoji: string;
    starAmount?: number;
    hintText?: string;
  }
): MysteryBoardEvent {
  const maxTileNum = board.tiles.reduce((max, t) => Math.max(max, t.tileNumber), 0);
  let newPayload: TilePayload;

  if (board.mode === 'gift_exchange') {
    newPayload = {
      rewardType: 'person',
      rewardTitle: newPlayer.name,
      rewardEmoji: newPlayer.emoji || '🎁',
      hintText:
        newPlayer.hintText?.trim() ||
        'ผู้เล่นมาใหม่! ลองทายดูสิคะว่าใครกำลังถือของขวัญชิ้นนี้',
      recipientPlayerId: newPlayer.id,
      recipientMemberId: newPlayer.memberId,
    };
  } else if (customModeReward && customModeReward.rewardTitle.trim()) {
    newPayload = {
      rewardType: customModeReward.rewardType,
      rewardTitle: customModeReward.rewardTitle.trim(),
      rewardEmoji: customModeReward.rewardEmoji || '🎁',
      starAmount: customModeReward.starAmount ?? 0,
      hintText: customModeReward.hintText?.trim() || 'แผ่นป้ายพิเศษสำหรับรอบเสริม!',
    };
  } else if (board.mode === 'limited_prizes') {
    const pool =
      board.consolationMessages && board.consolationMessages.length > 0
        ? board.consolationMessages
        : DEFAULT_CONSOLATION_MESSAGES;
    const msg = pool[Math.floor(Math.random() * pool.length)];
    newPayload = {
      rewardType: 'consolation',
      rewardTitle: msg,
      rewardEmoji: '💌',
      hintText: 'คำอวยพรและกำลังใจสุดน่ารักกำลังรออยู่หลังแผ่นป้ายนี้',
    };
  } else {
    const templates =
      board.bonusTemplates && board.bonusTemplates.length > 0
        ? board.bonusTemplates
        : DEFAULT_MODE_C_ITEMS;
    const picked = templates[Math.floor(Math.random() * templates.length)];
    newPayload = {
      rewardType: picked.rewardType,
      rewardTitle: picked.label,
      rewardEmoji: picked.emoji || '⭐',
      starAmount: picked.rewardType === 'stars' ? picked.starAmount : 0,
      hintText: picked.hint || 'เปิดป้ายลุ้นดาวและโบนัสพิเศษได้เลย!',
    };
  }

  const newTile: MysteryBoardTile = {
    id: `mt_${Date.now()}_late_${Math.random().toString(36).slice(2, 6)}`,
    tileNumber: maxTileNum + 1,
    status: 'unopened',
    ...newPayload,
  };

  const combinedTiles = [...board.tiles, newTile];
  const unopenedIndices: number[] = [];
  const unopenedPayloads: TilePayload[] = [];

  combinedTiles.forEach((tile, idx) => {
    if (tile.status === 'unopened') {
      unopenedIndices.push(idx);
      unopenedPayloads.push(extractPayload(tile));
    }
  });

  const shuffledPayloads = shuffleArray(unopenedPayloads);
  const nextTiles = combinedTiles.map((tile) => ({ ...tile }));
  unopenedIndices.forEach((tileIdx, k) => {
    nextTiles[tileIdx] = {
      ...nextTiles[tileIdx],
      ...shuffledPayloads[k],
    };
  });

  return {
    ...board,
    players: [...board.players, newPlayer],
    tiles: nextTiles,
    updatedAt: now.toISOString(),
  };
}

/**
 * Mode A Zero Self-Match Guarantee:
 * Before flipping an unopened tile for `openerPlayer`, ensure:
 * 1) The tile's hidden recipient is NOT `openerPlayer.id`
 * 2) When only 2 unopened tiles remain, choosing this tile won't force the final remaining
 *    player to draw their own name on the very last tile!
 */
export function prepareSafeTileForOpener(
  board: MysteryBoardEvent,
  tileId: string,
  openerPlayer: MysteryBoardPlayer | null
): MysteryBoardEvent {
  if (board.mode !== 'gift_exchange' || !openerPlayer) {
    return board;
  }

  const targetIdx = board.tiles.findIndex((t) => t.id === tileId);
  if (targetIdx === -1) return board;
  const targetTile = board.tiles[targetIdx];
  if (targetTile.status !== 'unopened') return board;

  const unopenedIndices = board.tiles
    .map((t, idx) => ({ t, idx }))
    .filter(({ t }) => t.status === 'unopened')
    .map(({ idx }) => idx);

  if (unopenedIndices.length <= 1) return board;

  const swapTiles = (idxA: number, idxB: number): MysteryBoardEvent => {
    const nextTiles = board.tiles.map((t) => ({ ...t }));
    const payloadA = extractPayload(nextTiles[idxA]);
    const payloadB = extractPayload(nextTiles[idxB]);
    nextTiles[idxA] = { ...nextTiles[idxA], ...payloadB };
    nextTiles[idxB] = { ...nextTiles[idxB], ...payloadA };
    return { ...board, tiles: nextTiles };
  };

  // Special check when 2 unopened tiles remain: don't trap the last player with themselves
  if (unopenedIndices.length === 2) {
    const otherIdx = unopenedIndices.find((i) => i !== targetIdx)!;
    const otherTile = board.tiles[otherIdx];

    const openedPlayerIds = new Set(
      board.tiles.filter((t) => t.status === 'revealed' && t.openedByPlayerId).map((t) => t.openedByPlayerId!)
    );
    const remainingPlayers = board.players.filter(
      (p) => !openedPlayerIds.has(p.id) && p.id !== openerPlayer.id
    );
    const lastPlayer = remainingPlayers[0];

    const targetIsSelf = targetTile.recipientPlayerId === openerPlayer.id;
    const leavesLastSelf =
      lastPlayer && otherTile.recipientPlayerId === lastPlayer.id;

    if (targetIsSelf || leavesLastSelf) {
      const swapWouldFixTarget = otherTile.recipientPlayerId !== openerPlayer.id;
      const swapWouldFixLast =
        !lastPlayer || targetTile.recipientPlayerId !== lastPlayer.id;
      if (swapWouldFixTarget && swapWouldFixLast) {
        return swapTiles(targetIdx, otherIdx);
      }
    }
    return board;
  }

  // General case (>= 3 unopened tiles): swap away if target holds opener's own name
  if (targetTile.recipientPlayerId === openerPlayer.id) {
    const candidateIdx = unopenedIndices.find(
      (idx) =>
        idx !== targetIdx &&
        board.tiles[idx].recipientPlayerId !== openerPlayer.id
    );
    if (candidateIdx !== undefined) {
      return swapTiles(targetIdx, candidateIdx);
    }
  }

  return board;
}

export function extractStarNumberFromLabel(text: string): number {
  const match = text.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 ? val : 0;
}
