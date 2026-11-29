import React, { useEffect, useMemo, useState } from 'react';
import {
  Language,
  Member,
  ModalAlertPayload,
  MysteryBoardEvent,
  MysteryBoardLimitedPrizeItem,
  MysteryBoardMode,
  MysteryBoardPlayer,
  MysteryBoardStarBonusItem,
  MysteryBoardTile,
} from '../types/barnhem';
import {
  addLatePlayerToMysteryBoard,
  buildModeATiles,
  buildModeBTiles,
  buildModeCTiles,
  DEFAULT_CONSOLATION_MESSAGES,
  DEFAULT_MODE_C_ITEMS,
  extractStarNumberFromLabel,
  memberToMysteryPlayer,
  playMysterySound,
  prepareSafeTileForOpener,
} from '../utils/mysteryBoard';
import { formatStarCount } from '../utils/teamStars';
import { getDateKey } from '../utils/timeRules';
import { MysteryConfettiOverlay } from './MysteryConfettiOverlay';

interface MysteryBoardViewProps {
  members: Member[];
  boards: MysteryBoardEvent[];
  now: Date;
  lang: Language;
  actorName: string;
  onSaveBoard: (board: MysteryBoardEvent, eventLabel: string) => void;
  onDeleteBoard: (boardId: string) => void;
  onAwardMysteryStars: (
    boardId: string,
    tileId: string,
    kidId: string,
    starAmount: number,
    eventTitle: string
  ) => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
}

const MODE_META: Record<
  MysteryBoardMode,
  {
    icon: string;
    titleTh: string;
    titleEn: string;
    descTh: string;
    descEn: string;
    accentCls: string;
  }
> = {
  gift_exchange: {
    icon: '🎁',
    titleTh: 'โหมด A · จับคู่แลกของขวัญ',
    titleEn: 'Mode A · Secret Gift Exchange',
    descTh: 'สุ่มจับคู่ลับจากรายชื่อในบ้าน + คนนอก ห้ามเปิดเจอชื่อตัวเอง มีคำใบ้ก่อนเฉลย',
    descEn: 'Secret pairing from house roster + guests with zero self-matches and custom hints.',
    accentCls: 'border-[#EE9CAF] bg-[#FFF2F5] text-[#8B1D36]',
  },
  limited_prizes: {
    icon: '🏆',
    titleTh: 'โหมด B · ลุ้นรางวัลจำนวนจำกัด',
    titleEn: 'Mode B · Limited Grand Prizes',
    descTh: 'กำหนดจำนวนป้ายและจำนวนของขวัญใหญ่ (เช่น 1 ชิ้น) ที่เหลือเป็นคำอวยพร/ปลอบใจ',
    descEn: 'Set total tiles and exact grand prize counts; remaining tiles hold wishes.',
    accentCls: 'border-[#F0C84B] bg-[#FFFBEB] text-[#6B4800]',
  },
  star_bonus: {
    icon: '⭐',
    titleTh: 'โหมด C · เปิดป้ายรับดาว & โบนัส',
    titleEn: 'Mode C · Stars & Special Bonus',
    descTh: 'ตั้งรางวัลหลังป้ายอิสระ (+1, +3, +5 ดาว หรือสิทธิ์พิเศษ) พร้อมปุ่มส่งดาวเข้าโปรไฟล์น้อง',
    descEn: 'Custom star & privilege rewards with 1-click Mentor Bonus star transfer.',
    accentCls: 'border-[#7CC6B8] bg-[#EFFAF7] text-[#114A42]',
  },
};

function formatDateKeyTh(dateKey: string, lang: Language): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export const MysteryBoardView: React.FC<MysteryBoardViewProps> = ({
  members,
  boards,
  now,
  lang,
  actorName,
  onSaveBoard,
  onDeleteBoard,
  onAwardMysteryStars,
  onShowAlert,
}) => {
  const kids = useMemo(() => members.filter((m) => m.role === 'kid'), [members]);
  const staffMembers = useMemo(() => members.filter((m) => m.role !== 'kid'), [members]);
  const todayKey = getDateKey(now);

  const [activeTab, setActiveTab] = useState<'play' | 'setup' | 'history'>(() =>
    boards.length > 0 ? 'play' : 'setup'
  );
  const [activeBoardId, setActiveBoardId] = useState<string>(() => boards[0]?.id ?? '');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [confettiBurstKey, setConfettiBurstKey] = useState(0);

  useEffect(() => {
    if (boards.length > 0 && !boards.some((b) => b.id === activeBoardId)) {
      setActiveBoardId(boards[0].id);
    }
  }, [boards, activeBoardId]);

  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) ?? boards[0] ?? null,
    [boards, activeBoardId]
  );

  // ---------------- SETUP STATE ----------------
  const [setupTitle, setSetupTitle] = useState<string>('กิจกรรมเปิดแผ่นป้ายหรรษา');
  const [setupDateKey, setSetupDateKey] = useState<string>(todayKey);
  const [setupMode, setSetupMode] = useState<MysteryBoardMode>('star_bonus');

  // Players list for setup (Mode A required >=2; B & C optional convenience list)
  const [setupPlayers, setSetupPlayers] = useState<MysteryBoardPlayer[]>(() =>
    kids.map((k) => memberToMysteryPlayer(k))
  );
  const [extPlayerName, setExtPlayerName] = useState('');
  const [extPlayerEmoji, setExtPlayerEmoji] = useState('🎈');
  const [extPlayerHint, setExtPlayerHint] = useState('');

  // Mode B setup state
  const [modeBTotalTiles, setModeBTotalTiles] = useState<number>(15);
  const [modeBGrandPrizes, setModeBGrandPrizes] = useState<MysteryBoardLimitedPrizeItem[]>([
    {
      id: 'gp_main_1',
      label: 'ของขวัญใหญ่พิเศษ',
      emoji: '🎁',
      count: 1,
      hint: 'กล่องใหญ่สีทองกำลังรอผู้โชคดีอยู่หลังป้ายนี้!',
    },
  ]);
  const [newPrizeLabel, setNewPrizeLabel] = useState('');
  const [newPrizeEmoji, setNewPrizeEmoji] = useState('🏆');
  const [newPrizeCount, setNewPrizeCount] = useState(1);
  const [newPrizeHint, setNewPrizeHint] = useState('');
  const [modeBConsolationsText, setModeBConsolationsText] = useState<string>(
    DEFAULT_CONSOLATION_MESSAGES.join('\n')
  );

  // Mode C setup state
  const [modeCItems, setModeCItems] = useState<MysteryBoardStarBonusItem[]>(() =>
    DEFAULT_MODE_C_ITEMS.map((it) => ({ ...it }))
  );
  const [newMcType, setNewMcType] = useState<'stars' | 'bonus'>('stars');
  const [newMcStarAmt, setNewMcStarAmt] = useState<number>(2);
  const [newMcLabel, setNewMcLabel] = useState<string>('');
  const [newMcEmoji, setNewMcEmoji] = useState<string>('⭐');
  const [newMcCount, setNewMcCount] = useState<number>(2);
  const [newMcHint, setNewMcHint] = useState<string>('');

  // ---------------- PLAY STATE ----------------
  const [selectedOpenerPlayerId, setSelectedOpenerPlayerId] = useState<string>('');
  const [revealModalTileId, setRevealModalTileId] = useState<string | null>(null);
  const [modalCardFlipped, setModalCardFlipped] = useState(false);
  const [modalRevealedStep, setModalRevealedStep] = useState(false);
  const [modalOpenerId, setModalOpenerId] = useState<string>('');
  const [starTargetKidByTile, setStarTargetKidByTile] = useState<Record<string, string>>({});

  // Late player mid-game modal state
  const [latePlayerModalOpen, setLatePlayerModalOpen] = useState(false);
  const [latePickMemberId, setLatePickMemberId] = useState<string>('');
  const [lateCustomName, setLateCustomName] = useState('');
  const [lateCustomEmoji, setLateCustomEmoji] = useState('🌟');
  const [lateHint, setLateHint] = useState('');
  const [lateRewardType, setLateRewardType] = useState<'default' | 'stars' | 'bonus'>('default');
  const [lateStarAmt, setLateStarAmt] = useState<number>(3);
  const [lateRewardLabel, setLateRewardLabel] = useState<string>('');

  // History tab filter
  const [historyDateFilter, setHistoryDateFilter] = useState<string>('');
  const [historySearch, setHistorySearch] = useState<string>('');

  // Auto-select next unplayed player whenever activeBoard changes
  useEffect(() => {
    if (!activeBoard) return;
    const openedPlayerIds = new Set(
      activeBoard.tiles
        .filter((t) => t.status === 'revealed' && t.openedByPlayerId)
        .map((t) => t.openedByPlayerId!)
    );
    const nextUnplayed = activeBoard.players.find((p) => !openedPlayerIds.has(p.id));
    if (nextUnplayed) {
      setSelectedOpenerPlayerId(nextUnplayed.id);
    } else if (activeBoard.players[0]) {
      setSelectedOpenerPlayerId(activeBoard.players[0].id);
    } else {
      setSelectedOpenerPlayerId('');
    }
  }, [activeBoard?.id, activeBoard?.tiles.length]);

  const toggleMemberInSetup = (member: Member) => {
    setSetupPlayers((prev) => {
      const exists = prev.some((p) => p.memberId === member.id);
      if (exists) {
        return prev.filter((p) => p.memberId !== member.id);
      }
      return [...prev, memberToMysteryPlayer(member)];
    });
  };

  const handleAddExternalSetupPlayer = () => {
    const clean = extPlayerName.trim();
    if (!clean) return;
    const newPlayer: MysteryBoardPlayer = {
      id: `mp_ext_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: clean,
      emoji: extPlayerEmoji.trim() || '🎈',
      isExternal: true,
      hintText: extPlayerHint.trim() || undefined,
    };
    setSetupPlayers((prev) => [...prev, newPlayer]);
    setExtPlayerName('');
    setExtPlayerHint('');
  };

  const handleCreateBoard = () => {
    const cleanTitle = setupTitle.trim() || 'กิจกรรมเปิดแผ่นป้าย';
    const dateKey = setupDateKey || todayKey;

    if (setupMode === 'gift_exchange' && setupPlayers.length < 2) {
      onShowAlert({
        icon: '🎁',
        title: lang === 'th' ? 'ต้องมีผู้เล่นอย่างน้อย 2 คน' : 'Need at least 2 players',
        message:
          lang === 'th'
            ? 'โหมดจับคู่แลกของขวัญ (ห้ามเจอชื่อตัวเอง) ต้องมีรายชื่อผู้เล่นอย่างน้อย 2 คนค่ะ'
            : 'Secret Gift Exchange requires at least 2 players so no one draws themselves.',
        tone: 'pink',
      });
      return;
    }

    let tiles: MysteryBoardTile[] = [];
    let consolationMessages: string[] | undefined;
    let bonusTemplates: MysteryBoardStarBonusItem[] | undefined;

    if (setupMode === 'gift_exchange') {
      tiles = buildModeATiles(setupPlayers);
    } else if (setupMode === 'limited_prizes') {
      const totalGrand = modeBGrandPrizes.reduce((s, p) => s + Math.max(0, p.count), 0);
      const safeTotal = Math.max(totalGrand, Math.max(2, Math.round(modeBTotalTiles)));
      consolationMessages = modeBConsolationsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      tiles = buildModeBTiles(safeTotal, modeBGrandPrizes, consolationMessages);
    } else {
      const validMc = modeCItems.filter((it) => it.label.trim() && it.count > 0);
      if (validMc.length === 0) {
        onShowAlert({
          icon: '⭐',
          title: lang === 'th' ? 'กรุณาเพิ่มรายการรางวัลอย่างน้อย 1 รายการ' : 'Add at least 1 reward item',
          message:
            lang === 'th'
              ? 'เพิ่มรายการหลังแผ่นป้าย เช่น +1 ดาว, +3 ดาว หรือสิทธิ์พิเศษก่อนสร้างกระดานค่ะ'
              : 'Please define at least one star or bonus tile item.',
          tone: 'yellow',
        });
        return;
      }
      bonusTemplates = validMc;
      tiles = buildModeCTiles(validMc, 0);
    }

    const newBoard: MysteryBoardEvent = {
      id: `mb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      eventDateKey: dateKey,
      mode: setupMode,
      players: setupPlayers,
      tiles,
      consolationMessages,
      bonusTemplates,
      createdBy: actorName,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    if (soundEnabled) playMysterySound('shuffle');
    onSaveBoard(newBoard, `Create Mystery Board: ${cleanTitle}`);
    setActiveBoardId(newBoard.id);
    setActiveTab('play');
  };

  // ---------------- PLAY HANDLERS ----------------
  const activeModalTile = useMemo(() => {
    if (!activeBoard || !revealModalTileId) return null;
    return activeBoard.tiles.find((t) => t.id === revealModalTileId) ?? null;
  }, [activeBoard, revealModalTileId]);

  const openTileInModal = (tile: MysteryBoardTile) => {
    if (!activeBoard) return;
    setRevealModalTileId(tile.id);

    if (tile.status === 'revealed') {
      setModalCardFlipped(true);
      setModalRevealedStep(true);
      setModalOpenerId(tile.openedByPlayerId ?? '');
      return;
    }

    setModalCardFlipped(false);
    setModalRevealedStep(false);

    // Choose initial opener in modal
    const openedIds = new Set(
      activeBoard.tiles
        .filter((t) => t.status === 'revealed' && t.openedByPlayerId)
        .map((t) => t.openedByPlayerId!)
    );
    const fallbackOpener =
      activeBoard.players.find((p) => p.id === selectedOpenerPlayerId) ??
      activeBoard.players.find((p) => !openedIds.has(p.id)) ??
      activeBoard.players[0] ??
      null;
    setModalOpenerId(fallbackOpener?.id ?? '');

    if (soundEnabled) playMysterySound('flip');
    window.setTimeout(() => {
      setModalCardFlipped(true);
    }, 60);
  };

  const handleRevealPrizeConfirm = () => {
    if (!activeBoard || !activeModalTile) return;
    if (activeModalTile.status === 'revealed') return;

    const opener =
      activeBoard.players.find((p) => p.id === modalOpenerId) ?? null;

    if (activeBoard.mode === 'gift_exchange' && !opener) {
      onShowAlert({
        icon: '👆',
        title: lang === 'th' ? 'เลือกชื่อผู้เปิดป้ายก่อนนะคะ' : 'Select Opener First',
        message:
          lang === 'th'
            ? 'ในโหมดจับคู่แลกของขวัญ กรุณาเลือกชื่อผู้เปิดป้ายเพื่อป้องกันการเปิดเจอชื่อตัวเองค่ะ'
            : 'Select who is opening this tile so the system prevents self-matching.',
        tone: 'pink',
      });
      return;
    }

    // Apply Mode A safe anti-self-match swap BEFORE revealing
    const safeBoard = prepareSafeTileForOpener(
      activeBoard,
      activeModalTile.id,
      opener
    );
    const safeTile =
      safeBoard.tiles.find((t) => t.id === activeModalTile.id) ?? activeModalTile;

    const updatedTiles = safeBoard.tiles.map((t) => {
      if (t.id !== safeTile.id) return t;
      return {
        ...t,
        status: 'revealed' as const,
        openedAt: now.toISOString(),
        openedByPlayerId: opener?.id,
        openedByName: opener?.name ?? (lang === 'th' ? 'ผู้ร่วมสนุก' : 'Guest'),
        openedByEmoji: opener?.emoji ?? '🎉',
        openedByMemberId: opener?.memberId,
      };
    });

    const nextBoard: MysteryBoardEvent = {
      ...safeBoard,
      tiles: updatedTiles,
      updatedAt: now.toISOString(),
    };

    onSaveBoard(nextBoard, `Reveal Tile #${safeTile.tileNumber} (${activeBoard.title})`);
    setModalRevealedStep(true);

    // Pre-select kid target if Mode C stars and opener is a kid
    if (
      nextBoard.mode === 'star_bonus' &&
      safeTile.rewardType === 'stars' &&
      opener?.memberId &&
      kids.some((k) => k.id === opener.memberId)
    ) {
      setStarTargetKidByTile((prev) => ({ ...prev, [safeTile.id]: opener.memberId! }));
    }

    // Sound + Confetti celebration
    const isBigCelebrate =
      safeTile.rewardType === 'grand_prize' ||
      safeTile.rewardType === 'person' ||
      (safeTile.starAmount ?? 0) >= 3;
    if (soundEnabled) playMysterySound(isBigCelebrate ? 'grand' : 'reveal');
    setConfettiBurstKey((k) => k + 1);

    // Advance next unplayed opener
    const openedNowIds = new Set(
      updatedTiles
        .filter((t) => t.status === 'revealed' && t.openedByPlayerId)
        .map((t) => t.openedByPlayerId!)
    );
    const nextUp = nextBoard.players.find((p) => !openedNowIds.has(p.id));
    if (nextUp) {
      setSelectedOpenerPlayerId(nextUp.id);
    }
  };

  const handleConfirmAddLatePlayer = () => {
    if (!activeBoard) return;

    let newPlayer: MysteryBoardPlayer | null = null;
    if (latePickMemberId) {
      const m = members.find((mem) => mem.id === latePickMemberId);
      if (m) {
        newPlayer = memberToMysteryPlayer(m, lateHint);
      }
    } else if (lateCustomName.trim()) {
      newPlayer = {
        id: `mp_late_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: lateCustomName.trim(),
        emoji: lateCustomEmoji.trim() || '🌟',
        isExternal: true,
        hintText: lateHint.trim() || undefined,
      };
    }

    if (!newPlayer) {
      onShowAlert({
        icon: '👤',
        title: lang === 'th' ? 'กรุณาเลือกหรือพิมพ์ชื่อผู้เล่น' : 'Player Name Required',
        message:
          lang === 'th'
            ? 'เลือกสมาชิกจากบ้าน หรือพิมพ์ชื่อผู้เล่นเพิ่มเติมก่อนกดยืนยันค่ะ'
            : 'Pick a member or type a guest name.',
        tone: 'peach',
      });
      return;
    }

    let customReward:
      | {
          rewardType: 'grand_prize' | 'consolation' | 'stars' | 'bonus';
          rewardTitle: string;
          rewardEmoji: string;
          starAmount?: number;
          hintText?: string;
        }
      | undefined;

    if (activeBoard.mode !== 'gift_exchange' && lateRewardType !== 'default') {
      if (lateRewardType === 'stars') {
        const amt = Math.max(0.5, Number(lateStarAmt) || 1);
        customReward = {
          rewardType: 'stars',
          rewardTitle: `+${formatStarCount(amt)} ดาว`,
          rewardEmoji: '⭐',
          starAmount: amt,
          hintText: lateHint.trim() || 'แผ่นป้ายดาวพิเศษสำหรับผู้เล่นรอบเสริม!',
        };
      } else {
        customReward = {
          rewardType: 'bonus',
          rewardTitle: lateRewardLabel.trim() || 'โบนัสพิเศษจากพี่เลี้ยง',
          rewardEmoji: '🎁',
          starAmount: 0,
          hintText: lateHint.trim() || 'โบนัสพิเศษเพิ่มใหม่ในรอบนี้!',
        };
      }
    }

    const updatedBoard = addLatePlayerToMysteryBoard(
      activeBoard,
      newPlayer,
      now,
      customReward
    );

    if (soundEnabled) playMysterySound('shuffle');
    onSaveBoard(updatedBoard, `Add Late Player: ${newPlayer.name}`);
    setSelectedOpenerPlayerId(newPlayer.id);
    setLatePlayerModalOpen(false);
    setLatePickMemberId('');
    setLateCustomName('');
    setLateHint('');
    setLateRewardType('default');
    setLateRewardLabel('');

    onShowAlert({
      icon: '🔀✨',
      title: lang === 'th' ? 'เพิ่มผู้เล่นระหว่างเกมเรียบร้อย!' : 'Late Player Added!',
      message:
        lang === 'th'
          ? `เพิ่ม "${newPlayer.emoji} ${newPlayer.name}" สร้างป้ายใหม่ต่อท้าย และสุ่มสลับเฉพาะป้ายที่ยังไม่เปิดแล้ว (ไม่กระทบป้ายที่เปิดไปแล้ว)`
          : `Added "${newPlayer.name}", created a new tile, and shuffled only unopened tiles.`,
      tone: 'mint',
    });
  };

  // ---------------- HISTORY GROUPED BY DATE ----------------
  const groupedHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const filtered = boards.filter((b) => {
      if (historyDateFilter && b.eventDateKey !== historyDateFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.players.some((p) => p.name.toLowerCase().includes(q)) ||
        b.tiles.some(
          (t) =>
            t.status === 'revealed' &&
            (t.rewardTitle.toLowerCase().includes(q) ||
              (t.openedByName ?? '').toLowerCase().includes(q))
        )
      );
    });

    const map = new Map<string, MysteryBoardEvent[]>();
    for (const b of filtered) {
      const key = b.eventDateKey || todayKey;
      const list = map.get(key) ?? [];
      list.push(b);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [boards, historyDateFilter, historySearch, todayKey]);

  // Available DB members not yet added to activeBoard (for Late Player dropdown)
  const remainingDbMembersForLate = useMemo(() => {
    if (!activeBoard) return members;
    const existingIds = new Set(
      activeBoard.players.map((p) => p.memberId).filter(Boolean) as string[]
    );
    return members.filter((m) => !existingIds.has(m.id));
  }, [activeBoard, members]);

  const sendStarsForTile = (board: MysteryBoardEvent, tile: MysteryBoardTile) => {
    const starAmt =
      tile.starAmount && tile.starAmount > 0
        ? tile.starAmount
        : extractStarNumberFromLabel(tile.rewardTitle);
    if (starAmt <= 0) return;

    const chosenKidId =
      starTargetKidByTile[tile.id] ||
      (tile.openedByMemberId && kids.some((k) => k.id === tile.openedByMemberId)
        ? tile.openedByMemberId
        : kids[0]?.id ?? '');

    const targetKid = kids.find((k) => k.id === chosenKidId);
    if (!targetKid) {
      onShowAlert({
        icon: '👧',
        title: lang === 'th' ? 'ไม่พบโปรไฟล์น้อง' : 'Kid Profile Not Found',
        message:
          lang === 'th'
            ? 'กรุณาเลือกชื่อน้องที่ต้องการรับดาวเข้าโปรไฟล์ก่อนนะคะ'
            : 'Please pick a kid profile to receive the stars.',
        tone: 'pink',
      });
      return;
    }

    onAwardMysteryStars(board.id, tile.id, targetKid.id, starAmt, board.title);
    onShowAlert({
      icon: '⭐🎉',
      title: lang === 'th' ? 'ส่งดาวเข้าโปรไฟล์น้องเรียบร้อย!' : 'Stars Added to Kid Profile!',
      message:
        lang === 'th'
          ? `บวก +${formatStarCount(starAmt)} ดวง เข้าช่อง "ดาวพิเศษจากพี่เลี้ยง" ของน้อง${targetKid.nickname} แล้ว (หมายเหตุ: เกมเปิดแผ่นป้าย: ${board.title})`
          : `Added +${formatStarCount(starAmt)} ⭐ to ${targetKid.nickname}'s Mentor Bonus.`,
      tone: 'mint',
    });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <MysteryConfettiOverlay burstKey={confettiBurstKey} />

      {/* Top Header & Navigation Tabs (TV & Tablet Friendly) */}
      <section className="rounded-[28px] border-2 border-[#F2BAC7] bg-[#FFFDF9] p-4 sm:p-6 pastel-shadow space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#3D322C] tracking-tight">
              🎁 {lang === 'th' ? 'เกมเปิดแผ่นป้าย (Mystery Board)' : 'Multi-Mode Mystery Board'}
            </h1>
            <p className="text-sm text-[#6E5C52] mt-0.5">
              {lang === 'th'
                ? 'รองรับจอทีวี & แท็บเล็ต · 3 โหมดสนุก (จับคู่ลับ · รางวัลจำนวนจำกัด · เปิดป้ายรับดาว)'
                : 'Big-screen party board with 3 modes: Secret Pairing, Limited Prizes, and Star Bonuses'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSoundEnabled((p) => !p)}
              className={`min-h-[42px] rounded-2xl border px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                soundEnabled
                  ? 'border-[#8FD4C6] bg-[#E8FAF6] text-[#114A42]'
                  : 'border-[#EBD8C3] bg-white text-[#7B695F]'
              }`}
            >
              {soundEnabled
                ? lang === 'th'
                  ? '🔊 เสียงเอฟเฟกต์: เปิด'
                  : '🔊 Sound: ON'
                : lang === 'th'
                ? '🔇 เสียงเอฟเฟกต์: ปิด'
                : '🔇 Sound: OFF'}
            </button>
          </div>
        </div>

        {/* 3 Segmented Navigation Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-2xl bg-[#F5ECE3] p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('play')}
            className={`min-h-[46px] rounded-xl px-4 py-2 text-sm sm:text-base font-extrabold cursor-pointer transition-all ${
              activeTab === 'play'
                ? 'bg-white text-[#3D322C] shadow-xs'
                : 'text-[#6E5C52] hover:text-[#3D322C]'
            }`}
          >
            🎮 {lang === 'th' ? `กระดานเล่นเกม (${boards.length})` : `Game Board (${boards.length})`}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('setup')}
            className={`min-h-[46px] rounded-xl px-4 py-2 text-sm sm:text-base font-extrabold cursor-pointer transition-all ${
              activeTab === 'setup'
                ? 'bg-white text-[#8B1D36] shadow-xs'
                : 'text-[#6E5C52] hover:text-[#3D322C]'
            }`}
          >
            ✨ {lang === 'th' ? 'สร้างกิจกรรมใหม่ (3 โหมด)' : 'Create New Event (3 Modes)'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`min-h-[46px] rounded-xl px-4 py-2 text-sm sm:text-base font-extrabold cursor-pointer transition-all ${
              activeTab === 'history'
                ? 'bg-white text-[#114A42] shadow-xs'
                : 'text-[#6E5C52] hover:text-[#3D322C]'
            }`}
          >
            📅 {lang === 'th' ? 'ประวัติย้อนหลังตามวันที่' : 'History by Date'}
          </button>
        </div>
      </section>

      {/* ==================== TAB 1: PLAY BOARD ==================== */}
      {activeTab === 'play' && (
        <div className="space-y-5">
          {!activeBoard ? (
            <section className="rounded-[28px] border-2 border-dashed border-[#E5C97B] bg-[#FFFDF9] p-8 sm:p-12 text-center space-y-4">
              <div className="text-5xl">🎴✨</div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#3D322C]">
                {lang === 'th'
                  ? 'ยังไม่มีกระดานกิจกรรมเปิดแผ่นป้ายค่ะ'
                  : 'No Mystery Board Created Yet'}
              </h2>
              <p className="text-sm text-[#6E5C52] max-w-lg mx-auto">
                {lang === 'th'
                  ? 'กดปุ่มด้านล่างเพื่อสร้างกิจกรรมใหม่ เลือกวันที่จัดกิจกรรม และตั้งค่ารางวัลทั้ง 3 โหมดได้เลยค่ะ'
                  : 'Tap below to create a new event, pick a date, and choose from 3 game modes.'}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('setup')}
                className="min-h-[48px] rounded-2xl bg-[#3D322C] hover:bg-[#29211C] text-white px-6 py-3 text-base font-extrabold cursor-pointer"
              >
                ✨ {lang === 'th' ? 'สร้างกระดานกิจกรรมแรกเลย!' : 'Create Your First Board'}
              </button>
            </section>
          ) : (
            <>
              {/* Active Event Info & Controls Bar */}
              <section className="rounded-[28px] border-2 border-[#EBD8C3] bg-white p-4 sm:p-5 pastel-shadow space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-[#6E5C52]">
                      <span>{MODE_META[activeBoard.mode].icon} {lang === 'th' ? MODE_META[activeBoard.mode].titleTh : MODE_META[activeBoard.mode].titleEn}</span>
                      <span aria-hidden="true">·</span>
                      <span>📅 {formatDateKeyTh(activeBoard.eventDateKey, lang)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-extrabold text-[#114A42]">
                        {lang === 'th'
                          ? `เปิดแล้ว ${activeBoard.tiles.filter((t) => t.status === 'revealed').length}/${activeBoard.tiles.length} ป้าย`
                          : `Opened ${activeBoard.tiles.filter((t) => t.status === 'revealed').length}/${activeBoard.tiles.length}`}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-3xl font-extrabold text-[#3D322C] truncate">
                      {activeBoard.title}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {boards.length > 1 && (
                      <select
                        value={activeBoard.id}
                        onChange={(e) => setActiveBoardId(e.target.value)}
                        className="min-h-[44px] rounded-2xl border-2 border-[#EBD8C3] bg-[#FFFDF9] px-3 py-2 text-xs sm:text-sm font-bold text-[#3D322C]"
                        aria-label="Select active event board"
                      >
                        {boards.map((b) => (
                          <option key={b.id} value={b.id}>
                            [{b.eventDateKey}] {b.title}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => setLatePlayerModalOpen(true)}
                      className="min-h-[44px] rounded-2xl border-2 border-[#7CC6B8] bg-[#E8FAF6] hover:bg-[#D4F3EC] px-4 py-2 text-xs sm:text-sm font-extrabold text-[#114A42] cursor-pointer whitespace-nowrap"
                    >
                      ➕ {lang === 'th' ? 'เพิ่มผู้เล่นระหว่างเกม (Add Late Player)' : 'Add Late Player'}
                    </button>
                  </div>
                </div>

                {/* Current Opener Quick Picker Bar (for fast live play on TV / Tablet) */}
                {activeBoard.players.length > 0 && (
                  <div className="rounded-2xl border border-[#EFE6DC] bg-[#FFFDF9] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#6E5C52]">
                      <span>
                        👆{' '}
                        {lang === 'th'
                          ? 'เลือกชื่อผู้เปิดป้ายคนถัดไป (แล้วจิ้มแผ่นป้ายด้านล่างได้เลย):'
                          : 'Pick next player, then tap any numbered card below:'}
                      </span>
                      <span className="tabular-nums">
                        {lang === 'th'
                          ? `ผู้เล่นทั้งหมด ${activeBoard.players.length} คน`
                          : `${activeBoard.players.length} Players`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeBoard.players.map((player) => {
                        const alreadyOpened = activeBoard.tiles.some(
                          (t) => t.status === 'revealed' && t.openedByPlayerId === player.id
                        );
                        const isSelected = selectedOpenerPlayerId === player.id;
                        return (
                          <button
                            key={player.id}
                            type="button"
                            onClick={() => setSelectedOpenerPlayerId(player.id)}
                            className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs sm:text-sm font-extrabold cursor-pointer transition-all flex items-center gap-1.5 ${
                              isSelected
                                ? 'border-[#3D322C] bg-[#3D322C] text-white shadow-xs scale-[1.03]'
                                : alreadyOpened
                                ? 'border-[#CFE7E2] bg-[#F2FBF8] text-[#2F685E]'
                                : 'border-[#EBD8C3] bg-white hover:bg-[#FFF5BA]/60 text-[#3D322C]'
                            }`}
                          >
                            <span>{player.emoji}</span>
                            <span>{player.name}</span>
                            {alreadyOpened && <span className="text-[11px]">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Big-Screen Card Grid */}
              <section className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                {activeBoard.tiles.map((tile) => {
                  const isRevealed = tile.status === 'revealed';
                  const isGrandOrBig =
                    tile.rewardType === 'grand_prize' || (tile.starAmount ?? 0) >= 5;
                  const canSendModeCStars =
                    activeBoard.mode === 'star_bonus' &&
                    tile.rewardType === 'stars' &&
                    (tile.starAmount ?? extractStarNumberFromLabel(tile.rewardTitle)) > 0;

                  if (!isRevealed) {
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => openTileInModal(tile)}
                        className="group relative min-h-[152px] sm:min-h-[178px] rounded-[26px] border-2 border-[#EEB5C2] bg-gradient-to-br from-[#FFF9FB] via-[#FFEBF0] to-[#FFF6DF] hover:from-[#FFEBF0] hover:to-[#FFEAA7] p-4 flex flex-col items-center justify-between text-center cursor-pointer transition-all duration-200 hover:-translate-y-1 hover:shadow-md active:scale-[0.98]"
                      >
                        <span className="text-xs font-extrabold tracking-wide text-[#8B1D36]/75 tabular-nums">
                          {lang === 'th' ? `ป้ายที่ ${tile.tileNumber}` : `Card #${tile.tileNumber}`}
                        </span>
                        <div className="my-1 flex flex-col items-center">
                          <span className="text-4xl sm:text-5xl font-extrabold text-[#3D322C] tabular-nums leading-none group-hover:scale-110 transition-transform">
                            {tile.tileNumber}
                          </span>
                          <span className="text-2xl mt-2" aria-hidden="true">
                            🎁
                          </span>
                        </div>
                        <span className="text-xs sm:text-sm font-extrabold text-[#8B1D36]">
                          {lang === 'th' ? 'แตะเพื่อเปิดป้าย' : 'Tap to Flip'}
                        </span>
                      </button>
                    );
                  }

                  // Revealed Card State ("เปิดแล้ว")
                  return (
                    <div
                      key={tile.id}
                      className={`min-h-[152px] sm:min-h-[178px] rounded-[26px] border-2 p-3.5 sm:p-4 flex flex-col justify-between gap-2 transition-all ${
                        isGrandOrBig
                          ? 'border-[#E8B838] bg-gradient-to-br from-[#FFFDF2] to-[#FFF3C4]'
                          : 'border-[#9EDAD0] bg-gradient-to-br from-[#FFFFFF] to-[#EFFAF7]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[11px] font-extrabold">
                        <span className="text-[#6E5C52] tabular-nums">
                          #{tile.tileNumber}
                        </span>
                        <span className="text-[#114A42]">
                          ✅ {lang === 'th' ? 'เปิดแล้ว' : 'Opened'}
                        </span>
                      </div>

                      <div className="text-center space-y-1 my-auto py-1">
                        <div className="text-3xl sm:text-4xl leading-none">{tile.rewardEmoji}</div>
                        <div className="text-sm sm:text-base font-extrabold text-[#3D322C] leading-snug break-words">
                          {tile.rewardTitle}
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1 border-t border-[#E8DED2]">
                        <div className="text-xs font-bold text-[#5E4E45] truncate text-center">
                          {lang === 'th' ? 'ผู้เปิด: ' : 'By: '}
                          <span className="text-[#3D322C] font-extrabold">
                            {tile.openedByEmoji} {tile.openedByName}
                          </span>
                        </div>

                        {canSendModeCStars && (
                          tile.starsSentToProfile ? (
                            <div className="rounded-xl bg-[#D6F5EE] border border-[#7CC6B8] px-2 py-1 text-[11px] font-extrabold text-[#114A42] text-center">
                              ✅ {lang === 'th' ? `ส่งดาวให้${tile.starsSentToName ?? 'น้อง'}แล้ว` : 'Stars Sent'}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openTileInModal(tile)}
                              className="w-full min-h-[34px] rounded-xl bg-[#3D322C] hover:bg-[#29211C] text-[#FFF5BA] px-2.5 py-1 text-[11px] font-extrabold cursor-pointer"
                            >
                              ⭐ {lang === 'th' ? 'กดส่งดาวเข้าโปรไฟล์น้อง' : 'Send Stars to Kid'}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            </>
          )}
        </div>
      )}

      {/* ==================== TAB 2: SETUP 3 MODES ==================== */}
      {activeTab === 'setup' && (
        <section className="rounded-[28px] border-2 border-[#EBD8C3] bg-white p-5 sm:p-6 pastel-shadow space-y-6">
          {/* 1. Event Name & Date Picker */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-1.5">
              <label className="block text-sm font-extrabold text-[#3D322C]">
                🏷️ {lang === 'th' ? 'ชื่อกิจกรรมเปิดแผ่นป้าย' : 'Event Title'}
              </label>
              <input
                type="text"
                value={setupTitle}
                onChange={(e) => setSetupTitle(e.target.value)}
                placeholder="เช่น จับฉลากปีใหม่บ้าน Barnhem · เปิดป้ายสะสมดาววันเสาร์"
                className="w-full min-h-[48px] rounded-2xl border-2 border-[#EBD8C3] bg-[#FFFDF9] px-4 py-2.5 text-base font-bold text-[#3D322C]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-extrabold text-[#3D322C]">
                📅 {lang === 'th' ? 'วันที่จัดกิจกรรม (Date Picker)' : 'Event Date'}
              </label>
              <input
                type="date"
                value={setupDateKey}
                onChange={(e) => setSetupDateKey(e.target.value)}
                className="w-full min-h-[48px] rounded-2xl border-2 border-[#EBD8C3] bg-[#FFFDF9] px-4 py-2.5 text-base font-bold text-[#3D322C] tabular-nums"
              />
            </div>
          </div>

          {/* 2. Choose 1 of 3 Modes */}
          <div className="space-y-2.5">
            <div className="text-sm font-extrabold text-[#3D322C]">
              🎯 {lang === 'th' ? 'เลือกโหมดเกมก่อนเริ่มเล่น (3 โหมด)' : 'Choose Mystery Board Mode'}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(['gift_exchange', 'limited_prizes', 'star_bonus'] as MysteryBoardMode[]).map((m) => {
                const meta = MODE_META[m];
                const selected = setupMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSetupMode(m)}
                    className={`rounded-2xl border-2 p-4 text-left cursor-pointer transition-all space-y-1.5 ${
                      selected
                        ? `${meta.accentCls} ring-2 ring-[#3D322C]/20 shadow-xs`
                        : 'border-[#EFE6DC] bg-[#FFFDF9] hover:bg-[#FAF5EF] text-[#3D322C]'
                    }`}
                  >
                    <div className="text-2xl">{meta.icon}</div>
                    <div className="text-base font-extrabold">
                      {lang === 'th' ? meta.titleTh : meta.titleEn}
                    </div>
                    <p className="text-xs opacity-85 leading-relaxed">
                      {lang === 'th' ? meta.descTh : meta.descEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Players Selection (Database + External Unlimited) */}
          <div className="rounded-2xl border border-[#EBD8C3] bg-[#FFFDF9] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#3D322C]">
                  👥{' '}
                  {setupMode === 'gift_exchange'
                    ? lang === 'th'
                      ? `รายชื่อผู้เล่นจับคู่ & คำใบ้ (${setupPlayers.length} คน · ต้อง ≥ 2 คน)`
                      : `Players & Hints (${setupPlayers.length})`
                    : lang === 'th'
                    ? `รายชื่อผู้เล่นที่เข้าร่วม (${setupPlayers.length} คน · เพิ่ม/ลบไม่จำกัด)`
                    : `Participants (${setupPlayers.length} players)`}
                </h3>
                <p className="text-xs text-[#6E5C52]">
                  {lang === 'th'
                    ? 'ดึงรายชื่อน้องๆ และพี่เลี้ยงจากฐานข้อมูลเดิม หรือพิมพ์เพิ่มชื่อคนนอกได้ไม่จำกัด'
                    : 'Pull kids & staff from database or add unlimited external participants.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSetupPlayers((prev) => {
                      const existing = new Set(prev.map((p) => p.memberId));
                      const toAdd = kids
                        .filter((k) => !existing.has(k.id))
                        .map((k) => memberToMysteryPlayer(k));
                      return [...prev, ...toAdd];
                    });
                  }}
                  className="rounded-xl border border-[#8FD4C6] bg-[#E8FAF6] hover:bg-[#D5F4EE] px-3 py-1.5 text-xs font-bold text-[#114A42] cursor-pointer"
                >
                  + {lang === 'th' ? `เลือกเด็กทั้งหมด (${kids.length})` : `All Kids (${kids.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSetupPlayers((prev) => {
                      const existing = new Set(prev.map((p) => p.memberId));
                      const toAdd = staffMembers
                        .filter((s) => !existing.has(s.id))
                        .map((s) => memberToMysteryPlayer(s));
                      return [...prev, ...toAdd];
                    });
                  }}
                  className="rounded-xl border border-[#C8B7EB] bg-[#F3EEFC] hover:bg-[#E7DDF9] px-3 py-1.5 text-xs font-bold text-[#3E2B63] cursor-pointer"
                >
                  + {lang === 'th' ? `เลือกพี่เลี้ยงทั้งหมด (${staffMembers.length})` : `All Staff (${staffMembers.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setSetupPlayers([])}
                  className="rounded-xl border border-[#F3B7C0] bg-[#FFF0F3] hover:bg-[#FFE0E6] px-3 py-1.5 text-xs font-bold text-[#8B1D36] cursor-pointer"
                >
                  🧹 {lang === 'th' ? 'ล้างรายชื่อ' : 'Clear'}
                </button>
              </div>
            </div>

            {/* Quick toggle chips for DB members */}
            <div className="flex flex-wrap gap-1.5">
              {members.map((m) => {
                const picked = setupPlayers.some((p) => p.memberId === m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleMemberInSetup(m)}
                    className={`rounded-xl border px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors ${
                      picked
                        ? 'border-[#3D322C] bg-[#3D322C] text-white'
                        : 'border-[#EBD8C3] bg-white hover:bg-[#FFF5BA]/60 text-[#3D322C]'
                    }`}
                  >
                    {m.emoji} {m.nickname} {m.role !== 'kid' ? '(ทีมงาน)' : ''}
                  </button>
                );
              })}
            </div>

            {/* Add External Guest Input */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                value={extPlayerEmoji}
                onChange={(e) => setExtPlayerEmoji(e.target.value)}
                className="w-14 min-h-[42px] rounded-xl border border-[#EBD8C3] bg-white text-center text-lg"
                aria-label="External player emoji"
              />
              <input
                type="text"
                value={extPlayerName}
                onChange={(e) => setExtPlayerName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddExternalSetupPlayer();
                  }
                }}
                placeholder={lang === 'th' ? 'เพิ่มชื่อคนนอก / แขกรับเชิญ...' : 'Add external player name...'}
                className="flex-1 min-w-[180px] min-h-[42px] rounded-xl border border-[#EBD8C3] bg-white px-3 py-2 text-sm text-[#3D322C]"
              />
              {setupMode === 'gift_exchange' && (
                <input
                  type="text"
                  value={extPlayerHint}
                  onChange={(e) => setExtPlayerHint(e.target.value)}
                  placeholder={lang === 'th' ? 'คำใบ้ของคนนี้ (ไม่บังคับ)' : 'Optional hint'}
                  className="flex-1 min-w-[180px] min-h-[42px] rounded-xl border border-[#EBD8C3] bg-white px-3 py-2 text-sm text-[#3D322C]"
                />
              )}
              <button
                type="button"
                onClick={handleAddExternalSetupPlayer}
                className="min-h-[42px] rounded-xl bg-[#3D322C] hover:bg-[#29211C] text-white px-4 py-2 text-xs sm:text-sm font-bold cursor-pointer"
              >
                + {lang === 'th' ? 'เพิ่มรายชื่อ' : 'Add Player'}
              </button>
            </div>

            {/* Roster List (with Hint editors in Mode A) */}
            {setupPlayers.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {setupPlayers.map((p, idx) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-[#EFE6DC] bg-white px-3 py-2 flex items-center gap-2"
                  >
                    <span className="text-xs font-bold text-[#8C7A6B] tabular-nums w-5">
                      {idx + 1}.
                    </span>
                    <span className="text-sm font-extrabold text-[#3D322C] shrink-0">
                      {p.emoji} {p.name}
                    </span>
                    {setupMode === 'gift_exchange' && (
                      <input
                        type="text"
                        value={p.hintText ?? ''}
                        onChange={(e) =>
                          setSetupPlayers((prev) =>
                            prev.map((item) =>
                              item.id === p.id ? { ...item, hintText: e.target.value } : item
                            )
                          )
                        }
                        placeholder={lang === 'th' ? 'คำใบ้ประจำตัว...' : 'Personal hint...'}
                        className="flex-1 min-w-0 rounded-lg border border-[#EBD8C3] bg-[#FFFDF9] px-2.5 py-1 text-xs text-[#3D322C]"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setSetupPlayers((prev) => prev.filter((item) => item.id !== p.id))
                      }
                      aria-label={`Remove ${p.name}`}
                      className="ml-auto rounded-lg bg-[#FFF0F3] hover:bg-[#FFD6DF] px-2 py-1 text-xs font-bold text-[#8B1D36] cursor-pointer shrink-0"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Mode-Specific Configuration */}
          {setupMode === 'gift_exchange' && (
            <div className="rounded-2xl border border-[#F3B7C0] bg-[#FFF5F7] p-4 text-sm text-[#7B2E3B] space-y-1">
              <div className="font-extrabold">
                🎁 {lang === 'th' ? 'ระบบจับคู่ลับอัตโนมัติ (ห้ามเปิดเจอชื่อตัวเอง 100%)' : 'Strict Derangement Guarantee'}
              </div>
              <p className="text-xs">
                {lang === 'th'
                  ? `ระบบจะสร้างแผ่นป้ายทั้งหมด ${setupPlayers.length} ป้าย และแสดง "คำใบ้" ของผู้รับขวัญก่อนกดเฉลยชื่อจริง โดยรับประกันว่าไม่มีใครเปิดเจอชื่อตัวเองแน่นอนค่ะ`
                  : `Generates ${setupPlayers.length} tiles with personal hints shown before revealing the secret match.`}
              </p>
            </div>
          )}

          {setupMode === 'limited_prizes' && (
            <div className="rounded-2xl border border-[#F2DA84] bg-[#FFFDF4] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-[#5A3B00]">
                    🏆 {lang === 'th' ? 'ตั้งค่าจำนวนป้าย & ของขวัญใหญ่ (โหมด B)' : 'Limited Grand Prizes Setup'}
                  </h3>
                  <p className="text-xs text-[#7B695F]">
                    {lang === 'th'
                      ? 'ระบุจำนวนแผ่นป้ายทั้งหมดและจำนวนของขวัญใหญ่ ส่วนป้ายที่เหลือจะเป็นคำอวยพร/รางวัลปลอบใจอัตโนมัติ'
                      : 'Configure total tiles and grand prize counts; remaining tiles hold consolation wishes.'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#5A3B00]">
                    {lang === 'th' ? 'จำนวนป้ายทั้งหมด:' : 'Total Tiles:'}
                  </span>
                  <input
                    type="number"
                    min={2}
                    max={120}
                    value={modeBTotalTiles}
                    onChange={(e) => setModeBTotalTiles(Math.max(2, Math.min(120, Number(e.target.value) || 2)))}
                    className="w-20 min-h-[40px] rounded-xl border-2 border-[#E7C958] bg-white text-center text-base font-extrabold tabular-nums"
                  />
                  {[10, 15, 20].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setModeBTotalTiles(preset)}
                      className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                        modeBTotalTiles === preset
                          ? 'border-[#3D322C] bg-[#3D322C] text-white'
                          : 'border-[#E7C958] bg-white text-[#5A3B00]'
                      }`}
                    >
                      {preset} ป้าย
                    </button>
                  ))}
                </div>
              </div>

              {/* Grand Prizes List */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#5A3B00]">
                  🎁 {lang === 'th' ? 'รายการของขวัญใหญ่:' : 'Grand Prizes:'}
                </div>
                {modeBGrandPrizes.map((gp) => (
                  <div
                    key={gp.id}
                    className="rounded-xl border border-[#F0D568] bg-white px-3 py-2 flex flex-wrap items-center gap-2 text-xs"
                  >
                    <span className="text-lg">{gp.emoji}</span>
                    <input
                      type="text"
                      value={gp.label}
                      onChange={(e) =>
                        setModeBGrandPrizes((prev) =>
                          prev.map((x) => (x.id === gp.id ? { ...x, label: e.target.value } : x))
                        )
                      }
                      className="flex-1 min-w-[150px] rounded-lg border border-[#EBD8C3] px-2.5 py-1 font-bold text-[#3D322C]"
                    />
                    <div className="flex items-center gap-1">
                      <span>จำนวน</span>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={gp.count}
                        onChange={(e) =>
                          setModeBGrandPrizes((prev) =>
                            prev.map((x) =>
                              x.id === gp.id
                                ? { ...x, count: Math.max(1, Number(e.target.value) || 1) }
                                : x
                            )
                          )
                        }
                        className="w-14 rounded-lg border border-[#EBD8C3] px-1.5 py-1 text-center font-extrabold tabular-nums"
                      />
                      <span>ชิ้น</span>
                    </div>
                    <input
                      type="text"
                      value={gp.hint ?? ''}
                      onChange={(e) =>
                        setModeBGrandPrizes((prev) =>
                          prev.map((x) => (x.id === gp.id ? { ...x, hint: e.target.value } : x))
                        )
                      }
                      placeholder={lang === 'th' ? 'คำใบ้...' : 'Hint...'}
                      className="flex-1 min-w-[140px] rounded-lg border border-[#EBD8C3] px-2.5 py-1"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setModeBGrandPrizes((prev) => prev.filter((x) => x.id !== gp.id))
                      }
                      className="rounded-lg bg-[#FFF0F3] px-2.5 py-1 font-bold text-[#8B1D36] cursor-pointer"
                    >
                      ลบ
                    </button>
                  </div>
                ))}

                {/* Add another Grand Prize */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newPrizeEmoji}
                    onChange={(e) => setNewPrizeEmoji(e.target.value)}
                    className="w-12 min-h-[38px] rounded-xl border border-[#EBD8C3] bg-white text-center"
                  />
                  <input
                    type="text"
                    value={newPrizeLabel}
                    onChange={(e) => setNewPrizeLabel(e.target.value)}
                    placeholder={lang === 'th' ? 'เพิ่มของขวัญใหญ่อื่นๆ...' : 'Add grand prize...'}
                    className="flex-1 min-w-[150px] min-h-[38px] rounded-xl border border-[#EBD8C3] bg-white px-3 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={newPrizeCount}
                    onChange={(e) => setNewPrizeCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 min-h-[38px] rounded-xl border border-[#EBD8C3] bg-white text-center text-xs font-bold"
                  />
                  <input
                    type="text"
                    value={newPrizeHint}
                    onChange={(e) => setNewPrizeHint(e.target.value)}
                    placeholder={lang === 'th' ? 'คำใบ้ (ไม่บังคับ)' : 'Optional hint'}
                    className="flex-1 min-w-[130px] min-h-[38px] rounded-xl border border-[#EBD8C3] bg-white px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newPrizeLabel.trim()) return;
                      setModeBGrandPrizes((prev) => [
                        ...prev,
                        {
                          id: `gp_${Date.now()}`,
                          label: newPrizeLabel.trim(),
                          emoji: newPrizeEmoji.trim() || '🏆',
                          count: newPrizeCount,
                          hint: newPrizeHint.trim() || undefined,
                        },
                      ]);
                      setNewPrizeLabel('');
                      setNewPrizeHint('');
                    }}
                    className="min-h-[38px] rounded-xl bg-[#3D322C] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    + เพิ่มรางวัลใหญ่
                  </button>
                </div>
              </div>

              {/* Remaining Consolation / Wish messages */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold text-[#5A3B00]">
                  💌{' '}
                  {lang === 'th'
                    ? `ข้อความคำอวยพร / รางวัลปลอบใจสำหรับป้ายที่เหลือ (${Math.max(
                        0,
                        modeBTotalTiles - modeBGrandPrizes.reduce((s, p) => s + p.count, 0)
                      )} ป้าย) — บรรทัดละ 1 ข้อความ:`
                    : 'Consolation / Wish messages (one per line):'}
                </div>
                <textarea
                  rows={4}
                  value={modeBConsolationsText}
                  onChange={(e) => setModeBConsolationsText(e.target.value)}
                  className="w-full rounded-xl border border-[#EBD8C3] bg-white p-3 text-xs text-[#3D322C]"
                />
              </div>
            </div>
          )}

          {setupMode === 'star_bonus' && (
            <div className="rounded-2xl border border-[#8FD4C6] bg-[#EFFAF7] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-[#114A42]">
                    ⭐ {lang === 'th' ? 'ตั้งค่ารางวัลหลังแผ่นป้าย (โหมด C — ดาว & โบนัส)' : 'Stars & Bonus Items Setup'}
                  </h3>
                  <p className="text-xs text-[#2E5E56]">
                    {lang === 'th'
                      ? `รวมป้ายทั้งหมดตอนนี้: ${modeCItems.reduce((s, it) => s + Math.max(0, it.count), 0)} ป้าย · ป้ายที่เป็น "ดาว" จะมีปุ่มส่งเข้าช่องดาวพิเศษจากพี่เลี้ยงทันที`
                      : `Total tiles: ${modeCItems.reduce((s, it) => s + Math.max(0, it.count), 0)}`}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {modeCItems.map((it) => (
                  <div
                    key={it.id}
                    className="rounded-xl border border-[#BCE5DC] bg-white px-3 py-2 flex flex-wrap items-center gap-2 text-xs"
                  >
                    <span className="text-lg">{it.emoji}</span>
                    <span
                      className={`rounded-lg px-2 py-0.5 font-extrabold ${
                        it.rewardType === 'stars'
                          ? 'bg-[#FFF5BA] text-[#6B4800]'
                          : 'bg-[#EAE4F2] text-[#3E2B63]'
                      }`}
                    >
                      {it.rewardType === 'stars' ? '⭐ ดาว' : '🎁 โบนัส'}
                    </span>
                    <input
                      type="text"
                      value={it.label}
                      onChange={(e) =>
                        setModeCItems((prev) =>
                          prev.map((x) => (x.id === it.id ? { ...x, label: e.target.value } : x))
                        )
                      }
                      className="flex-1 min-w-[140px] rounded-lg border border-[#EBD8C3] px-2.5 py-1 font-bold text-[#3D322C]"
                    />
                    {it.rewardType === 'stars' && (
                      <div className="flex items-center gap-1">
                        <span>ดาว</span>
                        <input
                          type="number"
                          min={0.5}
                          max={100}
                          step="0.5"
                          value={it.starAmount}
                          onChange={(e) =>
                            setModeCItems((prev) =>
                              prev.map((x) =>
                                x.id === it.id
                                  ? { ...x, starAmount: Math.max(0.5, Number(e.target.value) || 1) }
                                  : x
                              )
                            )
                          }
                          className="w-14 rounded-lg border border-[#EBD8C3] px-1.5 py-1 text-center font-extrabold tabular-nums"
                        />
                      </div>
                    )}
                    <div className="flex items-center gap-1">
                      <span>จำนวน</span>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={it.count}
                        onChange={(e) =>
                          setModeCItems((prev) =>
                            prev.map((x) =>
                              x.id === it.id
                                ? { ...x, count: Math.max(1, Number(e.target.value) || 1) }
                                : x
                            )
                          )
                        }
                        className="w-14 rounded-lg border border-[#EBD8C3] px-1.5 py-1 text-center font-extrabold tabular-nums"
                      />
                      <span>ป้าย</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setModeCItems((prev) => prev.filter((x) => x.id !== it.id))
                      }
                      className="rounded-lg bg-[#FFF0F3] px-2.5 py-1 font-bold text-[#8B1D36] cursor-pointer"
                    >
                      ลบ
                    </button>
                  </div>
                ))}
              </div>

              {/* Add custom Mode C reward */}
              <div className="rounded-xl border border-[#BCE5DC] bg-white p-3 flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={newMcType}
                  onChange={(e) => {
                    const nextType = e.target.value as 'stars' | 'bonus';
                    setNewMcType(nextType);
                    setNewMcEmoji(nextType === 'stars' ? '⭐' : '🍽️');
                  }}
                  className="min-h-[38px] rounded-xl border border-[#EBD8C3] bg-[#FFFDF9] px-2.5 font-bold"
                >
                  <option value="stars">⭐ รางวัลดาว</option>
                  <option value="bonus">🎁 สิทธิ์พิเศษ/โบนัส</option>
                </select>
                <input
                  type="text"
                  value={newMcEmoji}
                  onChange={(e) => setNewMcEmoji(e.target.value)}
                  className="w-12 min-h-[38px] rounded-xl border border-[#EBD8C3] text-center"
                />
                {newMcType === 'stars' && (
                  <div className="flex items-center gap-1">
                    <span className="font-bold">+</span>
                    <input
                      type="number"
                      min={0.5}
                      max={100}
                      step="0.5"
                      value={newMcStarAmt}
                      onChange={(e) => setNewMcStarAmt(Math.max(0.5, Number(e.target.value) || 1))}
                      className="w-16 min-h-[38px] rounded-xl border border-[#EBD8C3] text-center font-extrabold"
                    />
                    <span className="font-bold">ดาว</span>
                  </div>
                )}
                <input
                  type="text"
                  value={newMcLabel}
                  onChange={(e) => setNewMcLabel(e.target.value)}
                  placeholder={
                    newMcType === 'stars'
                      ? 'ชื่อป้าย (ว่างไว้ = +X ดาวอัตโนมัติ)'
                      : 'เช่น สิทธิ์พิเศษเลือกเมนูอาหาร / ดูการ์ตูนเพิ่ม'
                  }
                  className="flex-1 min-w-[180px] min-h-[38px] rounded-xl border border-[#EBD8C3] px-3"
                />
                <div className="flex items-center gap-1">
                  <span>จำนวน</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={newMcCount}
                    onChange={(e) => setNewMcCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-14 min-h-[38px] rounded-xl border border-[#EBD8C3] text-center font-bold"
                  />
                  <span>ป้าย</span>
                </div>
                <input
                  type="text"
                  value={newMcHint}
                  onChange={(e) => setNewMcHint(e.target.value)}
                  placeholder="คำใบ้ (ไม่บังคับ)"
                  className="flex-1 min-w-[120px] min-h-[38px] rounded-xl border border-[#EBD8C3] px-3"
                />
                <button
                  type="button"
                  onClick={() => {
                    const computedLabel =
                      newMcLabel.trim() ||
                      (newMcType === 'stars'
                        ? `+${formatStarCount(newMcStarAmt)} ดาว`
                        : 'โบนัสพิเศษ');
                    setModeCItems((prev) => [
                      ...prev,
                      {
                        id: `mc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                        label: computedLabel,
                        emoji: newMcEmoji.trim() || (newMcType === 'stars' ? '⭐' : '🎁'),
                        rewardType: newMcType,
                        starAmount: newMcType === 'stars' ? newMcStarAmt : 0,
                        count: newMcCount,
                        hint: newMcHint.trim() || undefined,
                      },
                    ]);
                    setNewMcLabel('');
                    setNewMcHint('');
                  }}
                  className="min-h-[38px] rounded-xl bg-[#114A42] hover:bg-[#0D3A34] text-white px-3.5 py-1.5 font-bold cursor-pointer"
                >
                  + เพิ่มรายการป้าย
                </button>
              </div>
            </div>
          )}

          {/* Create & Launch Button */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleCreateBoard}
              className="min-h-[52px] rounded-2xl bg-[#3D322C] hover:bg-[#29211C] text-white px-7 py-3 text-base font-extrabold cursor-pointer shadow-sm"
            >
              🚀 {lang === 'th' ? 'สร้างกระดานและเริ่มเล่นเลย!' : 'Create Board & Start Playing!'}
            </button>
          </div>
        </section>
      )}

      {/* ==================== TAB 3: HISTORY BY DATE ==================== */}
      {activeTab === 'history' && (
        <section className="rounded-[28px] border-2 border-[#EBD8C3] bg-white p-5 sm:p-6 pastel-shadow space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#3D322C]">
                📅 {lang === 'th' ? 'ประวัติการเล่นเกมเปิดแผ่นป้ายย้อนหลัง (แยกตามวันที่)' : 'Mystery Board History by Date'}
              </h2>
              <p className="text-xs text-[#6E5C52]">
                {lang === 'th'
                  ? 'เลือกกรองตามวันที่จัดกิจกรรมเพื่อดูผลรางวัลย้อนหลัง หรือกดเปิดกระดานเพื่อเล่นต่อได้ทันทีค่ะ'
                  : 'Filter by event date to inspect past winners or resume any saved board.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={historyDateFilter}
                onChange={(e) => setHistoryDateFilter(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[#EBD8C3] bg-[#FFFDF9] px-3 py-1.5 text-xs font-bold text-[#3D322C] tabular-nums"
              />
              {historyDateFilter && (
                <button
                  type="button"
                  onClick={() => setHistoryDateFilter('')}
                  className="min-h-[40px] rounded-xl border border-[#EBD8C3] bg-[#FFFDF9] hover:bg-[#FAF1E6] px-3 py-1.5 text-xs font-bold text-[#3D322C] cursor-pointer"
                >
                  {lang === 'th' ? 'ดูทุกวัน' : 'All Dates'}
                </button>
              )}
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={lang === 'th' ? '🔍 ค้นหากิจกรรม / ชื่อผู้เล่น...' : '🔍 Search events...'}
                className="min-h-[40px] rounded-xl border border-[#EBD8C3] bg-[#FFFDF9] px-3 py-1.5 text-xs text-[#3D322C] w-52"
              />
            </div>
          </div>

          {groupedHistory.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFD2C3] bg-[#FFFDF9] p-8 text-center text-sm text-[#7B695F]">
              {lang === 'th' ? 'ไม่พบประวัติกิจกรรมในวันที่เลือกค่ะ' : 'No boards found for this filter.'}
            </div>
          ) : (
            <div className="space-y-6">
              {groupedHistory.map(([dateKey, dayBoards]) => (
                <div key={dateKey} className="space-y-3">
                  <div className="text-sm sm:text-base font-extrabold text-[#114A42] border-b border-[#DCEEE9] pb-1.5">
                    📅 {formatDateKeyTh(dateKey, lang)} ({dayBoards.length}{' '}
                    {lang === 'th' ? 'กิจกรรม' : 'events'})
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    {dayBoards.map((board) => {
                      const revealedTiles = board.tiles.filter((t) => t.status === 'revealed');
                      return (
                        <div
                          key={board.id}
                          className="rounded-2xl border border-[#EFE6DC] bg-[#FFFDF9] p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#6E5C52]">
                                {MODE_META[board.mode].icon}{' '}
                                {lang === 'th' ? MODE_META[board.mode].titleTh : MODE_META[board.mode].titleEn}
                                {' · '}
                                <span className="tabular-nums">
                                  เปิดแล้ว {revealedTiles.length}/{board.tiles.length} ป้าย
                                </span>
                              </div>
                              <h3 className="text-base sm:text-lg font-extrabold text-[#3D322C] truncate mt-0.5">
                                {board.title}
                              </h3>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveBoardId(board.id);
                                  setActiveTab('play');
                                }}
                                className="rounded-xl bg-[#3D322C] hover:bg-[#29211C] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                              >
                                🎮 {lang === 'th' ? 'เปิดกระดาน' : 'Open'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onShowAlert({
                                    icon: '🗑️',
                                    title: lang === 'th' ? 'ลบกระดานกิจกรรมนี้?' : 'Delete Mystery Board?',
                                    message: `"${board.title}" (${board.eventDateKey})`,
                                    tone: 'pink',
                                    confirmLabel: lang === 'th' ? 'ยืนยันลบ' : 'Delete',
                                    onConfirm: () => onDeleteBoard(board.id),
                                  })
                                }
                                className="rounded-xl bg-[#FFF0F3] hover:bg-[#FFD6DF] border border-[#F3B7C0] text-[#8B1D36] px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                              >
                                🗑️
                              </button>
                            </div>
                          </div>

                          {revealedTiles.length === 0 ? (
                            <div className="text-xs text-[#8C7A6B]">
                              {lang === 'th' ? 'ยังไม่มีป้ายที่ถูกเปิดในกิจกรรมนี้' : 'No tiles revealed yet.'}
                            </div>
                          ) : (
                            <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                              {revealedTiles.map((rt) => (
                                <div
                                  key={rt.id}
                                  className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#F2E9DF] px-3 py-1.5 text-xs"
                                >
                                  <span className="truncate font-semibold text-[#3D322C]">
                                    <span className="text-[#8C7A6B] tabular-nums mr-1.5">
                                      #{rt.tileNumber}
                                    </span>
                                    {rt.openedByEmoji} {rt.openedByName}
                                  </span>
                                  <span className="font-extrabold text-[#114A42] truncate">
                                    → {rt.rewardEmoji} {rt.rewardTitle}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ==================== 3D FLIP & REVEAL MODAL ==================== */}
      {activeBoard && activeModalTile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#3D322C]/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl space-y-4">
            {/* 3D Flip Container */}
            <div className="[perspective:1200px]">
              <div
                className={`relative w-full transition-transform duration-700 [transform-style:preserve-3d] ${
                  modalCardFlipped ? '[transform:rotateY(180deg)]' : ''
                }`}
              >
                {/* Card Front (Before flip completes) */}
                <div className="[backface-visibility:hidden] rounded-[32px] border-4 border-[#EEB5C2] bg-gradient-to-br from-[#FFFDF9] to-[#FFEBF0] p-8 text-center min-h-[340px] flex flex-col items-center justify-center gap-4">
                  <span className="text-sm font-extrabold text-[#8B1D36]">
                    {lang === 'th' ? `ป้ายหมายเลข ${activeModalTile.tileNumber}` : `Card #${activeModalTile.tileNumber}`}
                  </span>
                  <div className="text-7xl font-extrabold text-[#3D322C] tabular-nums">
                    {activeModalTile.tileNumber}
                  </div>
                  <div className="text-4xl">🎁</div>
                </div>

                {/* Card Back (Hint -> Reveal Stage) */}
                <div className="[backface-visibility:hidden] [transform:rotateY(180deg)] absolute inset-0 overflow-y-auto rounded-[32px] border-4 border-[#F2DA84] bg-[#FFFDF9] p-5 sm:p-7 pastel-shadow flex flex-col justify-between gap-4 min-h-[360px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-[#6E5C52] tabular-nums">
                      {MODE_META[activeBoard.mode].icon}{' '}
                      {lang === 'th'
                        ? `แผ่นป้ายที่ ${activeModalTile.tileNumber}`
                        : `Tile #${activeModalTile.tileNumber}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRevealModalTileId(null)}
                      className="min-h-[38px] min-w-[38px] rounded-full bg-[#FADADD] hover:bg-[#F3B7C0] font-extrabold text-[#3D322C] cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  {!modalRevealedStep ? (
                    <div className="space-y-4 my-auto">
                      {/* Select Opener */}
                      {activeBoard.players.length > 0 && (
                        <div className="space-y-1.5">
                          <label className="block text-xs sm:text-sm font-extrabold text-[#3D322C]">
                            🙋 {lang === 'th' ? 'ใครเป็นคนเปิดป้ายนี้?' : 'Who is opening this tile?'}
                          </label>
                          <select
                            value={modalOpenerId}
                            onChange={(e) => setModalOpenerId(e.target.value)}
                            className="w-full min-h-[44px] rounded-2xl border-2 border-[#EBD8C3] bg-white px-3.5 py-2 text-sm sm:text-base font-bold text-[#3D322C]"
                          >
                            {activeBoard.mode !== 'gift_exchange' && (
                              <option value="">
                                {lang === 'th' ? '-- ผู้ร่วมสนุกทั่วไป --' : '-- Guest --'}
                              </option>
                            )}
                            {activeBoard.players.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.emoji} {p.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Hint Box BEFORE Reveal */}
                      <div className="rounded-2xl border-2 border-[#C8B7EB] bg-[#F8F5FF] p-4 sm:p-5 text-center space-y-2">
                        <div className="text-xs font-extrabold text-[#4B3573]">
                          💡 {lang === 'th' ? 'คำใบ้ก่อนเฉลย' : 'Mystery Hint'}
                        </div>
                        <div className="text-lg sm:text-xl font-extrabold text-[#3D322C] leading-relaxed">
                          “{activeModalTile.hintText || 'ลุ้นระทึก! ลองทายดูสิคะว่ามีอะไรซ่อนอยู่หลังป้ายนี้?'}”
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleRevealPrizeConfirm}
                        className="w-full min-h-[54px] rounded-2xl bg-[#3D322C] hover:bg-[#29211C] text-[#FFF5BA] text-lg sm:text-xl font-extrabold cursor-pointer shadow-sm transition-transform active:scale-[0.98]"
                      >
                        🎉 {lang === 'th' ? 'เฉลยรางวัลเลย!' : 'Reveal Reward!'}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4 my-auto text-center">
                      <div className="text-xs sm:text-sm font-bold text-[#5E4E45]">
                        {lang === 'th' ? 'ผู้เปิดป้าย: ' : 'Opened by: '}
                        <span className="font-extrabold text-[#3D322C]">
                          {activeModalTile.openedByEmoji} {activeModalTile.openedByName}
                        </span>
                      </div>

                      <div className="rounded-2xl border-2 border-[#F0C84B] bg-gradient-to-br from-[#FFFDF4] to-[#FFF4C8] p-5 space-y-2">
                        <div className="text-5xl sm:text-6xl">{activeModalTile.rewardEmoji}</div>
                        <div className="text-xl sm:text-3xl font-extrabold text-[#3D322C] leading-snug break-words">
                          {activeModalTile.rewardTitle}
                        </div>
                        {activeBoard.mode === 'gift_exchange' && (
                          <div className="text-xs font-bold text-[#8B1D36]">
                            🎁 {lang === 'th' ? 'จับคู่แลกของขวัญสำเร็จ (ไม่ซ้ำตัวเอง)' : 'Secret match revealed!'}
                          </div>
                        )}
                      </div>

                      {/* Mode C Auto-Connect to Mentor Bonus Stars */}
                      {activeBoard.mode === 'star_bonus' &&
                        activeModalTile.rewardType === 'stars' &&
                        ((activeModalTile.starAmount ?? 0) > 0 ||
                          extractStarNumberFromLabel(activeModalTile.rewardTitle) > 0) && (
                          <div className="rounded-2xl border-2 border-[#8FD4C6] bg-[#EFFAF7] p-3.5 space-y-2.5 text-left">
                            {activeModalTile.starsSentToProfile ? (
                              <div className="text-center text-sm font-extrabold text-[#114A42]">
                                ✅{' '}
                                {lang === 'th'
                                  ? `ส่งดาว +${formatStarCount(
                                      activeModalTile.starAmount ||
                                        extractStarNumberFromLabel(activeModalTile.rewardTitle)
                                    )} ดวง เข้าโปรไฟล์น้อง${activeModalTile.starsSentToName ?? ''} (ดาวพิเศษจากพี่เลี้ยง) เรียบร้อยแล้ว!`
                                  : 'Stars credited to Kid Mentor Bonus!'}
                              </div>
                            ) : (
                              <>
                                <div className="text-xs font-extrabold text-[#114A42]">
                                  ⭐{' '}
                                  {lang === 'th'
                                    ? 'ส่งดาวเข้าช่อง "ดาวพิเศษจากพี่เลี้ยง" ของน้อง:'
                                    : 'Send stars to Kid Mentor Bonus:'}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <select
                                    value={
                                      starTargetKidByTile[activeModalTile.id] ||
                                      (activeModalTile.openedByMemberId &&
                                      kids.some((k) => k.id === activeModalTile.openedByMemberId)
                                        ? activeModalTile.openedByMemberId
                                        : kids[0]?.id ?? '')
                                    }
                                    onChange={(e) =>
                                      setStarTargetKidByTile((prev) => ({
                                        ...prev,
                                        [activeModalTile.id]: e.target.value,
                                      }))
                                    }
                                    className="flex-1 min-w-[140px] min-h-[42px] rounded-xl border border-[#8FD4C6] bg-white px-3 text-xs sm:text-sm font-bold text-[#3D322C]"
                                  >
                                    {kids.map((k) => (
                                      <option key={k.id} value={k.id}>
                                        {k.emoji} {k.nickname} ({k.fullName})
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => sendStarsForTile(activeBoard, activeModalTile)}
                                    className="min-h-[42px] rounded-xl bg-[#114A42] hover:bg-[#0D3A34] text-white px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer whitespace-nowrap"
                                  >
                                    ⭐{' '}
                                    {lang === 'th'
                                      ? `กดส่งดาวเข้าโปรไฟล์น้อง (+${formatStarCount(
                                          activeModalTile.starAmount ||
                                            extractStarNumberFromLabel(activeModalTile.rewardTitle)
                                        )})`
                                      : 'Send Stars to Profile'}
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        )}

                      <button
                        type="button"
                        onClick={() => setRevealModalTileId(null)}
                        className="w-full min-h-[46px] rounded-2xl border-2 border-[#EBD8C3] bg-white hover:bg-[#FAF1E6] text-sm sm:text-base font-extrabold text-[#3D322C] cursor-pointer"
                      >
                        {lang === 'th' ? 'กลับสู่กระดานแผ่นป้าย' : 'Back to Board'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ADD LATE PLAYER MODAL ==================== */}
      {activeBoard && latePlayerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#3D322C]/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-[28px] border-4 border-[#8FD4C6] bg-[#FFFDF9] p-5 sm:p-6 pastel-shadow space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-[#114A42]">
                ➕ {lang === 'th' ? 'เพิ่มผู้เล่นระหว่างเกม (Add Late Player)' : 'Add Late Player Mid-Game'}
              </h3>
              <button
                type="button"
                onClick={() => setLatePlayerModalOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-full bg-[#FADADD] font-bold text-[#3D322C] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-[#5E4E45]">
              {lang === 'th'
                ? 'ระบบจะสร้างแผ่นป้ายใบใหม่ต่อท้าย และสุ่มสลับเฉพาะแผ่นป้ายที่ยังไม่ถูกเปิด (ไม่กระทบป้ายที่เปิดไปแล้วแน่นอนค่ะ)'
                : 'Creates a new tile at the end and shuffles only unopened tiles (opened tiles remain untouched).'}
            </p>

            {remainingDbMembersForLate.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-[#3D322C]">
                  {lang === 'th' ? 'เลือกจากสมาชิกบ้านที่ยังไม่ได้เข้าร่วม:' : 'Pick from remaining members:'}
                </label>
                <select
                  value={latePickMemberId}
                  onChange={(e) => setLatePickMemberId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#EBD8C3] bg-white px-3 text-sm font-bold text-[#3D322C]"
                >
                  <option value="">
                    {lang === 'th' ? '-- หรือพิมพ์ชื่อคนนอกด้านล่าง --' : '-- Or enter custom name below --'}
                  </option>
                  {remainingDbMembersForLate.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.emoji} {m.nickname} ({m.fullName})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!latePickMemberId && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={lateCustomEmoji}
                  onChange={(e) => setLateCustomEmoji(e.target.value)}
                  className="w-14 min-h-[42px] rounded-xl border border-[#EBD8C3] bg-white text-center text-lg"
                />
                <input
                  type="text"
                  value={lateCustomName}
                  onChange={(e) => setLateCustomName(e.target.value)}
                  placeholder={lang === 'th' ? 'พิมพ์ชื่อผู้เล่นเพิ่มเติม...' : 'Enter player name...'}
                  className="flex-1 min-h-[42px] rounded-xl border border-[#EBD8C3] bg-white px-3 text-sm font-bold"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#3D322C]">
                💡 {lang === 'th' ? 'คำใบ้ (ไม่บังคับ)' : 'Optional Hint'}
              </label>
              <input
                type="text"
                value={lateHint}
                onChange={(e) => setLateHint(e.target.value)}
                placeholder={lang === 'th' ? 'คำใบ้สำหรับป้ายใหม่...' : 'Hint for the new tile...'}
                className="w-full min-h-[40px] rounded-xl border border-[#EBD8C3] bg-white px-3 text-xs"
              />
            </div>

            {activeBoard.mode !== 'gift_exchange' && (
              <div className="rounded-xl border border-[#EFE6DC] bg-white p-3 space-y-2 text-xs">
                <div className="font-bold text-[#3D322C]">
                  🎁 {lang === 'th' ? 'รางวัลหลังป้ายใบใหม่:' : 'Reward for New Tile:'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLateRewardType('default')}
                    className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
                      lateRewardType === 'default'
                        ? 'border-[#3D322C] bg-[#3D322C] text-white'
                        : 'border-[#EBD8C3] bg-[#FFFDF9]'
                    }`}
                  >
                    {lang === 'th' ? 'สุ่มจากตั้งค่าเดิมของบอร์ด' : 'Auto from Board Pool'}
                  </button>
                  {activeBoard.mode === 'star_bonus' && (
                    <button
                      type="button"
                      onClick={() => setLateRewardType('stars')}
                      className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
                        lateRewardType === 'stars'
                          ? 'border-[#6B4800] bg-[#FFF5BA] text-[#6B4800]'
                          : 'border-[#EBD8C3] bg-[#FFFDF9]'
                      }`}
                    >
                      ⭐ กำหนดดาวเอง
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLateRewardType('bonus')}
                    className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
                      lateRewardType === 'bonus'
                        ? 'border-[#114A42] bg-[#E8FAF6] text-[#114A42]'
                        : 'border-[#EBD8C3] bg-[#FFFDF9]'
                    }`}
                  >
                    🎁 กำหนดข้อความรางวัลเอง
                  </button>
                </div>

                {lateRewardType === 'stars' && (
                  <div className="flex items-center gap-2 pt-1">
                    <span>จำนวนดาว:</span>
                    <input
                      type="number"
                      min={0.5}
                      max={100}
                      step="0.5"
                      value={lateStarAmt}
                      onChange={(e) => setLateStarAmt(Math.max(0.5, Number(e.target.value) || 1))}
                      className="w-20 rounded-lg border border-[#EBD8C3] px-2 py-1 text-center font-bold"
                    />
                    <span>⭐</span>
                  </div>
                )}

                {lateRewardType === 'bonus' && (
                  <input
                    type="text"
                    value={lateRewardLabel}
                    onChange={(e) => setLateRewardLabel(e.target.value)}
                    placeholder="เช่น สิทธิ์พิเศษเลือกเมนูอาหาร / ขนมพิเศษ"
                    className="w-full rounded-lg border border-[#EBD8C3] px-3 py-1.5"
                  />
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setLatePlayerModalOpen(false)}
                className="min-h-[42px] rounded-xl border border-[#EBD8C3] bg-white px-4 py-2 text-xs font-bold text-[#6E5C52] cursor-pointer"
              >
                {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmAddLatePlayer}
                className="min-h-[42px] rounded-xl bg-[#114A42] hover:bg-[#0D3A34] text-white px-5 py-2 text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                🔀 {lang === 'th' ? 'เพิ่มป้ายและสุ่มสลับป้ายที่ยังไม่เปิด' : 'Add Tile & Shuffle Unopened'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
