import React, { useEffect, useMemo, useState } from 'react';
import {
  AppSettings,
  Language,
  Member,
  ModalAlertPayload,
  TeamStarConfig,
  TeamStarGroup,
} from '../types/barnhem';
import {
  closeCurrentRoundAndAdvance,
  formatStarCount,
  getEffectiveTeamStarConfig,
  getKidsInTeam,
  getKidStarBreakdown,
  getTaskWeightPerItem,
  grantManualMentorBonusToKid,
  reconcileActiveRoundStarsForMembers,
  roundStarValue,
  toggleKidTeamTask,
} from '../utils/teamStars';

interface TeamStarsManagerPanelProps {
  members: Member[];
  settings: AppSettings;
  now: Date;
  lang: Language;
  actorName: string;
  onApplyTeamStarsState: (
    updater: (prevSettings: AppSettings, prevMembers: Member[]) => {
      settings: AppSettings;
      members: Member[];
    },
    eventLabel: string
  ) => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const TeamStarsManagerPanel: React.FC<TeamStarsManagerPanelProps> = ({
  members,
  settings,
  now,
  lang,
  actorName,
  onApplyTeamStarsState,
  onShowAlert,
  collapsed = false,
  onToggleCollapse,
}) => {
  const kids = useMemo(() => members.filter((m) => m.role === 'kid'), [members]);
  const config = useMemo(() => getEffectiveTeamStarConfig(settings, now), [settings, now]);

  const [capInput, setCapInput] = useState<string>(String(config.roundFullStarsCap));
  useEffect(() => {
    setCapInput(String(config.roundFullStarsCap));
  }, [config.roundFullStarsCap]);

  // Task add/edit state per team
  const [newTaskInputs, setNewTaskInputs] = useState<Record<string, { emoji: string; title: string }>>({});
  const [editingTaskKey, setEditingTaskKey] = useState<string | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState<string>('');
  const [selectedKidPerTeam, setSelectedKidPerTeam] = useState<Record<string, string>>({});

  // Add new team form
  const [showAddTeam, setShowAddTeam] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamEmoji, setNewTeamEmoji] = useState('🌈');

  // Manual Mentor Bonus state
  const [bonusKidId, setBonusKidId] = useState<string>(() => kids[0]?.id ?? '');
  const [bonusAmountInput, setBonusAmountInput] = useState<string>('2');
  const [bonusNoteInput, setBonusNoteInput] = useState<string>('');

  useEffect(() => {
    if (kids.length > 0 && !kids.some((k) => k.id === bonusKidId)) {
      setBonusKidId(kids[0].id);
    }
  }, [kids, bonusKidId]);

  const recentMentorLogs = useMemo(() => {
    const entries: Array<{
      id: string;
      kidId: string;
      kidNickname: string;
      kidEmoji: string;
      amount: number;
      note: string;
      mentorName: string;
      timestamp: string;
    }> = [];
    for (const k of kids) {
      for (const mb of k.teamStarLedger?.mentorBonuses ?? []) {
        entries.push({
          id: mb.id,
          kidId: k.id,
          kidNickname: k.nickname,
          kidEmoji: k.emoji,
          amount: mb.amount,
          note: mb.note,
          mentorName: mb.mentorName,
          timestamp: mb.timestamp,
        });
      }
    }
    return entries.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 16);
  }, [kids]);

  const commitConfigAndReconcile = (
    buildNextConfig: (curCfg: TeamStarConfig) => TeamStarConfig,
    eventLabel: string
  ) => {
    onApplyTeamStarsState((prevSettings, prevMembers) => {
      const curCfg = getEffectiveTeamStarConfig(prevSettings, now);
      const nextConfig = buildNextConfig(curCfg);
      const nextMembers = reconcileActiveRoundStarsForMembers(prevMembers, nextConfig, now);
      return {
        settings: {
          ...prevSettings,
          teamStarConfig: nextConfig,
        },
        members: nextMembers,
      };
    }, eventLabel);
  };

  const handleSaveCap = () => {
    const parsed = roundStarValue(Number(capInput));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 500) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'กรุณาระบุเพดานดาว 1–500 ดวง' : 'Enter Star Cap 1–500',
        message:
          lang === 'th'
            ? 'เพดานดาวเต็มต่อรอบต้องอยู่ระหว่าง 1 ถึง 500 ดวงค่ะ'
            : 'Round star ceiling must be between 1 and 500.',
        tone: 'pink',
      });
      return;
    }
    commitConfigAndReconcile(
      (curCfg) => ({
        ...curCfg,
        roundFullStarsCap: parsed,
      }),
      `Update Team Round Star Cap (${parsed})`
    );
    onShowAlert({
      icon: '🎯⭐',
      title:
        lang === 'th'
          ? `อัปเดตเพดานดาวเต็มเป็น ${formatStarCount(parsed)} ดวง/รอบแล้ว!`
          : `Round Cap Updated to ${formatStarCount(parsed)} Stars!`,
      message:
        lang === 'th'
          ? 'ระบบคำนวณค่าน้ำหนักต่อภารกิจและยอดรอบปัจจุบันที่ยังไม่ปิดยอดให้อัตโนมัติแล้วค่ะ (ยอดรอบก่อนหน้าที่ Snapshot ไว้ยังคงเดิม 100%)'
          : 'Task weights and active unclosed round totals updated automatically (past snapshots preserved).',
      tone: 'mint',
    });
  };

  const handleCloseRoundSnapshot = () => {
    onShowAlert({
      icon: '🔒📸',
      title:
        lang === 'th'
          ? 'ยืนยันปิดยอดรอบปัจจุบัน & บันทึก Snapshot?'
          : 'Close Current Round & Lock Snapshot?',
      message:
        lang === 'th'
          ? 'ระบบจะล็อคยอดดาวหน้าที่หลักของรอบนี้เป็นค่าคงที่ (Snapshot) ให้น้องทุกคนทันที เพื่อไม่ให้เปลี่ยนตามการแก้ภารกิจในอนาคต แล้วเปิดรอบใหม่ทันทีค่ะ'
          : 'Freezes every kid’s current active round task stars as an immutable Snapshot and starts a fresh round.',
      tone: 'yellow',
      confirmLabel:
        lang === 'th' ? '🔒 ยืนยันปิดรอบ & ล็อค Snapshot' : '🔒 Close & Lock Snapshot',
      onConfirm: () => {
        onApplyTeamStarsState((prevSettings, prevMembers) => {
          const curCfg = getEffectiveTeamStarConfig(prevSettings, now);
          const { nextConfig, nextMembers } = closeCurrentRoundAndAdvance(
            prevMembers,
            curCfg,
            now
          );
          return {
            settings: {
              ...prevSettings,
              teamStarConfig: nextConfig,
            },
            members: nextMembers,
          };
        }, 'Close Team Round & Save Snapshot');
        onShowAlert({
          icon: '🔒✨',
          title:
            lang === 'th'
              ? 'ปิดยอดรอบ & บันทึก Snapshot สำเร็จ!'
              : 'Round Snapshot Locked!',
          message:
            lang === 'th'
              ? 'ยอดดาวรอบที่ผ่านมาถูกล็อคเป็นค่าคงที่เรียบร้อย และเปิดรอบใหม่พร้อมใช้งานแล้วค่ะ'
              : 'Previous round stars are permanently snapshotted and a fresh round is open.',
          tone: 'mint',
        });
      },
    });
  };

  const handleAddTask = (team: TeamStarGroup) => {
    const draft = newTaskInputs[team.id] ?? { emoji: '✅', title: '' };
    const cleanTitle = draft.title.trim();
    if (!cleanTitle) return;
    const cleanEmoji = draft.emoji.trim() || '✅';

    commitConfigAndReconcile(
      (curCfg) => ({
        ...curCfg,
        teams: curCfg.teams.map((t) =>
          t.id === team.id
            ? {
                ...t,
                tasks: [
                  ...t.tasks,
                  {
                    id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                    emoji: cleanEmoji,
                    titleTh: cleanTitle,
                    titleEn: cleanTitle,
                  },
                ],
              }
            : t
        ),
      }),
      `Add Task to ${team.nameTh}: ${cleanTitle}`
    );
    setNewTaskInputs((prev) => ({
      ...prev,
      [team.id]: { emoji: '✅', title: '' },
    }));
  };

  const handleDeleteTask = (teamId: string, taskId: string, taskTitle: string) => {
    commitConfigAndReconcile(
      (curCfg) => ({
        ...curCfg,
        teams: curCfg.teams.map((t) =>
          t.id === teamId
            ? { ...t, tasks: t.tasks.filter((tk) => tk.id !== taskId) }
            : t
        ),
      }),
      `Remove Task (${taskTitle})`
    );
  };

  const handleSaveTaskTitle = (teamId: string, taskId: string) => {
    const clean = editingTaskTitle.trim();
    if (!clean) {
      setEditingTaskKey(null);
      return;
    }
    commitConfigAndReconcile(
      (curCfg) => ({
        ...curCfg,
        teams: curCfg.teams.map((t) =>
          t.id === teamId
            ? {
                ...t,
                tasks: t.tasks.map((tk) =>
                  tk.id === taskId ? { ...tk, titleTh: clean, titleEn: clean } : tk
                ),
              }
            : t
        ),
      }),
      `Rename Task: ${clean}`
    );
    setEditingTaskKey(null);
  };

  const handleToggleTaskForKid = (kidId: string, taskId: string) => {
    onApplyTeamStarsState((prevSettings, prevMembers) => {
      const curCfg = getEffectiveTeamStarConfig(prevSettings, now);
      const nextMembers = prevMembers.map((m) => {
        if (m.id !== kidId) return m;
        return toggleKidTeamTask(m, taskId, curCfg, now, actorName).updatedKid;
      });
      return { settings: prevSettings, members: nextMembers };
    }, `Check Team Task (${actorName})`);
  };

  const handleAssignKidTeam = (kidId: string, targetTeamId: string) => {
    commitConfigAndReconcile(
      (curCfg) => ({
        ...curCfg,
        teams: curCfg.teams.map((t) => {
          const existingExplicit = Array.isArray(t.memberIds) ? t.memberIds : [];
          if (t.id === targetTeamId) {
            return {
              ...t,
              memberIds: existingExplicit.includes(kidId)
                ? existingExplicit
                : [...existingExplicit, kidId],
            };
          }
          return {
            ...t,
            memberIds: existingExplicit.filter((id) => id !== kidId),
          };
        }),
      }),
      `Assign Kid ${kidId} -> ${targetTeamId}`
    );
  };

  const handleAddTeam = () => {
    const cleanName = newTeamName.trim();
    if (!cleanName) return;
    const id = `team_${Date.now()}`;
    commitConfigAndReconcile(
      (curCfg) => ({
        ...curCfg,
        teams: [
          ...curCfg.teams,
          {
            id,
            emoji: newTeamEmoji.trim() || '🌈',
            nameTh: cleanName,
            nameEn: cleanName,
            memberIds: [],
            tasks: [
              {
                id: `${id}_t1`,
                emoji: '✅',
                titleTh: 'ภารกิจที่ 1',
                titleEn: 'Task 1',
              },
            ],
          },
        ],
      }),
      `Add Team: ${cleanName}`
    );
    setNewTeamName('');
    setShowAddTeam(false);
  };

  const handleGrantMentorBonus = (e: React.FormEvent) => {
    e.preventDefault();
    const targetKid = kids.find((k) => k.id === bonusKidId);
    if (!targetKid) return;
    const amt = roundStarValue(Number(bonusAmountInput));
    if (!Number.isFinite(amt) || amt <= 0 || amt > 500) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'กรุณาระบุจำนวนดาว 0.5–500 ดวง' : 'Enter 0.5–500 Stars',
        message:
          lang === 'th'
            ? 'จำนวนดาวพิเศษต้องมากกว่า 0 ดวงค่ะ'
            : 'Bonus star amount must be greater than 0.',
        tone: 'pink',
      });
      return;
    }
    const cleanNote = bonusNoteInput.trim() || 'ช่วยงานบ้าน / ทำความดีพิเศษ';

    onApplyTeamStarsState((prevSettings, prevMembers) => {
      return {
        settings: prevSettings,
        members: prevMembers.map((m) =>
          m.id === targetKid.id
            ? grantManualMentorBonusToKid(m, amt, cleanNote, actorName, now)
            : m
        ),
      };
    }, `Manual Mentor Bonus +${formatStarCount(amt)} (${targetKid.nickname})`);

    setBonusNoteInput('');
    onShowAlert({
      icon: '🌟💛',
      title:
        lang === 'th'
          ? `มอบดาวพิเศษ +${formatStarCount(amt)} ดวง ให้น้อง${targetKid.nickname} แล้ว!`
          : `Granted +${formatStarCount(amt)} Mentor Bonus Stars to ${targetKid.nickname}!`,
      message:
        lang === 'th'
          ? `หมายเหตุ: "${cleanNote}" · ดาวพิเศษจากพี่เลี้ยงบวกเข้ายอดรวมโดยตรง (ไม่ติดเพดาน ${formatStarCount(config.roundFullStarsCap)} ดวง และไม่ถูกหารเฉลี่ย)`
          : `Note: "${cleanNote}" · Added directly to total balance without cap or averaging.`,
      tone: 'yellow',
    });
  };

  const selectedBonusKid = kids.find((k) => k.id === bonusKidId) ?? null;
  const selectedBonusBreakdown = selectedBonusKid
    ? getKidStarBreakdown(selectedBonusKid, config)
    : null;

  return (
    <section className="no-print rounded-[28px] border-2 border-[#F0D568] bg-gradient-to-br from-[#FFFDF7] via-[#FFFDF9] to-[#F4FBF9] p-5 pastel-shadow space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#3D322C] flex flex-wrap items-center gap-2">
            <span>⚖️🌟</span>
            <span>
              {lang === 'th'
                ? 'หน้าจัดการทีม · ดาวหน้าที่หลักหารเฉลี่ยอัตโนมัติ & ดาวพิเศษจากพี่เลี้ยง'
                : 'Team Task Stars (Auto-Weighted) & Manual Mentor Bonus'}
            </span>
          </h3>
          <p className="text-xs text-[#6E5C52] mt-0.5">
            {lang === 'th'
              ? `สูตรคำนวณ: ค่าน้ำหนักต่อ 1 ภารกิจ = เพดานดาวเต็มของรอบ (${formatStarCount(config.roundFullStarsCap)} ดวง) ÷ จำนวนภารกิจทั้งหมดของทีม · ครบ 100% ได้ ${formatStarCount(config.roundFullStarsCap)} ดวงเท่ากันทุกทีม`
              : `Formula: Task Weight = Round Cap (${formatStarCount(config.roundFullStarsCap)}) ÷ Team Task Count · 100% completion equals ${formatStarCount(config.roundFullStarsCap)} stars across every team.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="rounded-xl border border-[#E8C84A] bg-[#FFF5BA] hover:bg-[#FCEB8E] px-3 py-1.5 text-xs font-bold text-[#5A4208] cursor-pointer"
            >
              {collapsed
                ? lang === 'th'
                  ? '👁️ แสดงส่วนนี้'
                  : '👁️ Show'
                : lang === 'th'
                ? '🙈 ซ่อนส่วนนี้'
                : '🙈 Hide'}
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="space-y-5">
          {/* Top Controls: Round Full Star Cap + Active Round Snapshot Lock */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-5 rounded-2xl border-2 border-[#F4DB73] bg-[#FFFDF0] p-4 space-y-2.5">
              <div className="text-xs font-extrabold text-[#5A4208]">
                🎯 {lang === 'th' ? 'เพดานดาวเต็มต่อรอบ (เท่ากันทุกทีม)' : 'Full Stars Ceiling per Round (All Teams Equal)'}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={500}
                  step="0.5"
                  value={capInput}
                  onChange={(e) => setCapInput(e.target.value)}
                  className="w-24 rounded-xl border border-[#E8C84A] bg-white px-3 py-2 text-center font-extrabold text-base text-[#3D322C] tabular-nums"
                />
                <span className="text-xs font-bold text-[#7A5B14]">
                  {lang === 'th' ? 'ดวง / รอบ (ค่าเริ่มต้น 10)' : 'stars / round (default 10)'}
                </span>
                <button
                  type="button"
                  onClick={handleSaveCap}
                  className="ml-auto rounded-xl bg-[#3D322C] hover:bg-[#2A221D] text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
                >
                  💾 {lang === 'th' ? 'บันทึกเพดาน' : 'Save Cap'}
                </button>
              </div>
              <p className="text-[11px] text-[#7A5B14]">
                {lang === 'th'
                  ? 'เมื่อปรับเพดานหรือเพิ่ม/ลดภารกิจ ตัวหารและค่าน้ำหนักจะอัปเดตให้รอบปัจจุบันทันที โดยไม่แตะยอด Snapshot เก่า'
                  : 'Updating cap or team tasks recalculates the active round automatically while keeping past snapshots frozen.'}
              </p>
            </div>

            <div className="lg:col-span-7 rounded-2xl border-2 border-[#B9E8DF] bg-[#F2FCF9] p-4 flex flex-col justify-between gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-[#114A42]">
                    🔒 {lang === 'th' ? `รอบปัจจุบัน (ยังไม่ปิดยอด): ${config.currentRoundLabel || config.currentRoundKey}` : `Open Round: ${config.currentRoundKey}`}
                  </div>
                  <div className="text-[11px] text-[#2E5D55] mt-0.5">
                    {lang === 'th'
                      ? 'ยอดดาวของวันที่ผ่านมา / รอบที่ปิดแล้วถูกบันทึกเป็น Snapshot ค่าคงที่ถาวร (เปลี่ยนวันใหม่ระบบล็อคให้อัตโนมัติ หรือกดปุ่มด้านขวาเพื่อปิดรอบทันที)'
                      : 'Previous rounds are locked as permanent Snapshots automatically at day rollover or anytime you click Close Round.'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddTeam((v) => !v)}
                    className="rounded-xl border border-[#A7D3EC] bg-white hover:bg-[#EEF7FC] px-3 py-2 text-xs font-bold text-[#1E445C] cursor-pointer"
                  >
                    ➕ {lang === 'th' ? 'เพิ่มทีมใหม่' : 'Add Team'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseRoundSnapshot}
                    className="rounded-xl bg-[#114A42] hover:bg-[#0D3B34] text-white px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    🔒 {lang === 'th' ? 'ปิดยอดรอบนี้ (บันทึก Snapshot)' : 'Close Round (Snapshot)'}
                  </button>
                </div>
              </div>

              {showAddTeam && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#CBEFE8]">
                  <input
                    type="text"
                    value={newTeamEmoji}
                    onChange={(e) => setNewTeamEmoji(e.target.value)}
                    className="w-12 rounded-xl border border-[#B9E8DF] bg-white px-2 py-1.5 text-center text-sm"
                    placeholder="🌈"
                  />
                  <input
                    type="text"
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    placeholder={lang === 'th' ? 'ชื่อทีมใหม่ เช่น ทีม 4 · ช่วยครัว' : 'New team name'}
                    className="flex-1 min-w-[180px] rounded-xl border border-[#B9E8DF] bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddTeam}
                    className="rounded-xl bg-[#114A42] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    ✓ {lang === 'th' ? 'สร้างทีม' : 'Create'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Teams Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            {config.teams.map((team) => {
              const teamKids = getKidsInTeam(team, kids, config);
              const taskCount = team.tasks.length;
              const weightPerTask = getTaskWeightPerItem(config.roundFullStarsCap, taskCount);
              const draft = newTaskInputs[team.id] ?? { emoji: '✅', title: '' };
              const activeKidId =
                selectedKidPerTeam[team.id] && teamKids.some((k) => k.id === selectedKidPerTeam[team.id])
                  ? selectedKidPerTeam[team.id]
                  : teamKids[0]?.id ?? '';
              const activeKid = teamKids.find((k) => k.id === activeKidId) ?? null;
              const activeKidBreakdown = activeKid ? getKidStarBreakdown(activeKid, config) : null;

              return (
                <div
                  key={team.id}
                  className="rounded-2xl border-2 border-[#D7E8F5] bg-white p-4 space-y-3 shadow-xs"
                >
                  {/* Team Header + Exact Required Label */}
                  <div className="space-y-1.5 pb-2.5 border-b border-[#EFE6DE]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-extrabold text-sm sm:text-base text-[#3D322C] flex items-center gap-1.5 min-w-0">
                        <span>{team.emoji}</span>
                        <span className="truncate">{team.nameTh}</span>
                      </div>
                      <span className="rounded-lg bg-[#EEF6FF] border border-[#C3DCF4] px-2 py-0.5 text-[11px] font-bold text-[#1E445C] shrink-0">
                        👧👦 {teamKids.length} {lang === 'th' ? 'คน' : ''}
                      </span>
                    </div>

                    {/* Exact required badge: มีทั้งหมด [X] ภารกิจ (เฉลี่ยข้อละ [Y] ดาว) */}
                    <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-[#8FD4C6] bg-[#E8FAF6] px-2.5 py-1 text-xs font-extrabold text-[#114A42] tabular-nums">
                      <span>⚖️</span>
                      <span>
                        มีทั้งหมด {taskCount} ภารกิจ (เฉลี่ยข้อละ {formatStarCount(weightPerTask)} ดาว)
                      </span>
                      <span className="text-[10px] font-bold text-[#256D61]">
                        · ครบ 100% = {formatStarCount(config.roundFullStarsCap)} ⭐
                      </span>
                    </div>

                    {/* Kid Roster Chips + Move Kid */}
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {teamKids.length === 0 ? (
                        <span className="text-[11px] text-[#8D7B70]">
                          {lang === 'th' ? 'ยังไม่มีสมาชิกในทีมนี้' : 'No kids in this team'}
                        </span>
                      ) : (
                        teamKids.map((tk) => (
                          <button
                            key={tk.id}
                            type="button"
                            onClick={() =>
                              setSelectedKidPerTeam((prev) => ({ ...prev, [team.id]: tk.id }))
                            }
                            className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold cursor-pointer transition-colors ${
                              activeKidId === tk.id
                                ? 'border-[#3D322C] bg-[#3D322C] text-white'
                                : 'border-[#EBD8C3] bg-[#FFFDF9] text-[#5E4E45] hover:bg-[#FFF5BA]/60'
                            }`}
                          >
                            {tk.emoji} {tk.nickname}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Active Kid Quick Check-Off Toggle for this Team */}
                  {activeKid && activeKidBreakdown && (
                    <div className="rounded-xl border border-[#F4DB73] bg-[#FFFDF0] p-2.5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                        <span className="font-extrabold text-[#5A4208]">
                          ตรวจงานรอบนี้: {activeKid.emoji} {activeKid.nickname}
                        </span>
                        <span className="font-extrabold text-[#114A42] tabular-nums">
                          {activeKidBreakdown.activeCompletedCount}/{taskCount} ข้อ ={' '}
                          {formatStarCount(activeKidBreakdown.activeRoundTaskStars)}/
                          {formatStarCount(config.roundFullStarsCap)} ⭐
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-[#6E5C52]">
                        <span>
                          รวม {formatStarCount(activeKidBreakdown.totalStars)} ดวง (หน้าที่หลัก{' '}
                          {formatStarCount(activeKidBreakdown.primaryTaskStarsTotal)} + พิเศษ{' '}
                          {formatStarCount(activeKidBreakdown.mentorBonusTotal)})
                        </span>
                        {config.teams.length > 1 && (
                          <select
                            value={team.id}
                            onChange={(e) => handleAssignKidTeam(activeKid.id, e.target.value)}
                            className="rounded-lg border border-[#E8C84A] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#3D322C]"
                            title="ย้ายทีม"
                          >
                            {config.teams.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                ทีม: {opt.nameTh}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Task List */}
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                    {team.tasks.map((task, idx) => {
                      const isDoneForSelected = activeKidBreakdown?.completedTaskIds.includes(task.id);
                      const isEditing = editingTaskKey === `${team.id}::${task.id}`;
                      return (
                        <div
                          key={task.id}
                          className={`rounded-xl border px-2.5 py-2 text-xs flex items-center justify-between gap-2 ${
                            isDoneForSelected
                              ? 'border-[#8FD4C6] bg-[#EFFAF7]'
                              : 'border-[#EDE3DA] bg-[#FFFDF9]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {activeKid && (
                              <button
                                type="button"
                                onClick={() => handleToggleTaskForKid(activeKid.id, task.id)}
                                className={`h-6 w-6 rounded-lg border flex items-center justify-center text-xs shrink-0 cursor-pointer ${
                                  isDoneForSelected
                                    ? 'border-[#114A42] bg-[#114A42] text-white'
                                    : 'border-[#D5C7BA] bg-white text-[#8D7B70] hover:bg-[#FFF5BA]'
                                }`}
                                title={`เช็คภารกิจให้น้อง${activeKid.nickname}`}
                              >
                                {isDoneForSelected ? '✓' : idx + 1}
                              </button>
                            )}
                            {isEditing ? (
                              <div className="flex items-center gap-1 flex-1">
                                <input
                                  type="text"
                                  value={editingTaskTitle}
                                  onChange={(e) => setEditingTaskTitle(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveTaskTitle(team.id, task.id);
                                  }}
                                  className="flex-1 rounded-lg border border-[#A7D3EC] bg-white px-2 py-1 text-xs"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveTaskTitle(team.id, task.id)}
                                  className="rounded-lg bg-[#114A42] text-white px-2 py-1 text-[10px] font-bold cursor-pointer"
                                >
                                  ✓
                                </button>
                              </div>
                            ) : (
                              <div className="min-w-0 flex-1">
                                <div className="font-bold text-[#3D322C] truncate">
                                  {task.emoji} {task.titleTh}
                                </div>
                                <div className="text-[10px] text-[#7B695F] tabular-nums">
                                  {formatStarCount(weightPerTask)} ⭐ / ข้อ
                                </div>
                              </div>
                            )}
                          </div>

                          {!isEditing && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTaskKey(`${team.id}::${task.id}`);
                                  setEditingTaskTitle(task.titleTh);
                                }}
                                className="rounded-lg border border-[#DCEEF8] bg-[#F4F9FD] hover:bg-[#DCEEF8] px-1.5 py-1 text-[10px] font-bold text-[#1E445C] cursor-pointer"
                                title="แก้ไขชื่อภารกิจ"
                              >
                                ✏️
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(team.id, task.id, task.titleTh)}
                                className="rounded-lg border border-[#F3C5CE] bg-[#FFF0F3] hover:bg-[#FADADD] px-1.5 py-1 text-[10px] font-bold text-[#8B1D36] cursor-pointer"
                                title="ลบภารกิจ (อัปเดตตัวหารใหม่อัตโนมัติ)"
                              >
                                🗑️
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Add Task Row */}
                  <div className="flex items-center gap-1.5 pt-1 border-t border-[#EFE6DE]">
                    <input
                      type="text"
                      value={draft.emoji}
                      onChange={(e) =>
                        setNewTaskInputs((prev) => ({
                          ...prev,
                          [team.id]: { ...draft, emoji: e.target.value },
                        }))
                      }
                      className="w-10 rounded-xl border border-[#EBD8C3] bg-white px-1.5 py-1.5 text-center text-xs"
                      aria-label="Emoji"
                    />
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) =>
                        setNewTaskInputs((prev) => ({
                          ...prev,
                          [team.id]: { ...draft, title: e.target.value },
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTask(team);
                        }
                      }}
                      placeholder={lang === 'th' ? '+ เพิ่มภารกิจใหม่ในทีมนี้...' : '+ Add task...'}
                      className="flex-1 min-w-0 rounded-xl border border-[#EBD8C3] bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddTask(team)}
                      className="rounded-xl bg-[#3D322C] hover:bg-[#2A221D] text-white px-3 py-1.5 text-xs font-bold cursor-pointer shrink-0"
                    >
                      + เพิ่ม
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3. Manual Mentor Bonus Panel (Uncapped, Non-Averaged) */}
          <div className="rounded-2xl border-2 border-[#F4C4D0] bg-gradient-to-br from-[#FFF9FB] to-[#FFFDF4] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h4 className="text-base font-extrabold text-[#6E2638] flex flex-wrap items-center gap-2">
                  <span>🌟</span>
                  <span>
                    {lang === 'th'
                      ? 'เมนูให้ดาวพิเศษจากพี่เลี้ยง (Manual Mentor Bonus — รายบุคคล)'
                      : 'Manual Mentor Bonus Stars (Individual)'}
                  </span>
                </h4>
                <p className="text-xs text-[#7D4B58] mt-0.5">
                  {lang === 'th'
                    ? `ดาวพิเศษส่วนนี้ไม่ติดเพดาน ${formatStarCount(config.roundFullStarsCap)} ดวง และไม่ถูกนำไปหารเฉลี่ย แต่จะบวกเพิ่มเข้ายอดรวมของน้องและบันทึกประวัติแยกชัดเจนทันทีค่ะ`
                    : `Uncapped and never averaged — added directly to the selected kid’s total stars and bonus history log.`}
                </p>
              </div>
              <span className="rounded-xl border border-[#F3B7C0] bg-[#FFEFF3] px-3 py-1 text-[11px] font-extrabold text-[#8B1D36]">
                ไม่ติดเพดาน · บวกเข้ายอดรวมโดยตรง
              </span>
            </div>

            <form
              onSubmit={handleGrantMentorBonus}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              {/* Kid selector */}
              <div className="md:col-span-4 space-y-1">
                <label className="text-xs font-bold text-[#3D322C] block">
                  👧👦 {lang === 'th' ? 'เลือกชื่อน้อง' : 'Select Kid'}
                </label>
                <select
                  value={bonusKidId}
                  onChange={(e) => setBonusKidId(e.target.value)}
                  className="w-full rounded-xl border border-[#F0C2CE] bg-white px-3 py-2 text-xs sm:text-sm font-bold text-[#3D322C]"
                >
                  {kids.map((k) => {
                    const bd = getKidStarBreakdown(k, config);
                    return (
                      <option key={k.id} value={k.id}>
                        {k.emoji} {k.nickname} (กลุ่ม {k.group}) — รวม {formatStarCount(bd.totalStars)} ⭐
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Amount selector */}
              <div className="md:col-span-3 space-y-1">
                <label className="text-xs font-bold text-[#3D322C] block">
                  ⭐ {lang === 'th' ? 'จำนวนดาวพิเศษที่ให้เพิ่ม' : 'Bonus Stars'}
                </label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setBonusAmountInput(String(n))}
                      className={`rounded-lg border px-2 py-2 text-xs font-extrabold cursor-pointer ${
                        Number(bonusAmountInput) === n
                          ? 'border-[#3D322C] bg-[#3D322C] text-white'
                          : 'border-[#F0D568] bg-[#FFF5BA] text-[#5A4208]'
                      }`}
                    >
                      +{n}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0.5}
                    max={500}
                    step="0.5"
                    value={bonusAmountInput}
                    onChange={(e) => setBonusAmountInput(e.target.value)}
                    className="w-16 rounded-xl border border-[#F0C2CE] bg-white px-2 py-2 text-center text-xs font-extrabold tabular-nums"
                  />
                </div>
              </div>

              {/* Reason input */}
              <div className="md:col-span-3 space-y-1">
                <label className="text-xs font-bold text-[#3D322C] block">
                  📝 {lang === 'th' ? 'หมายเหตุความดีสั้นๆ' : 'Goodness Note'}
                </label>
                <input
                  type="text"
                  value={bonusNoteInput}
                  onChange={(e) => setBonusNoteInput(e.target.value)}
                  placeholder={lang === 'th' ? 'เช่น ช่วยจัดโต๊ะ / อาสาล้างจาน / น่ารักมาก' : 'Short note...'}
                  className="w-full rounded-xl border border-[#F0C2CE] bg-white px-3 py-2 text-xs sm:text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full min-h-[40px] rounded-xl bg-[#8B1D36] hover:bg-[#6E1429] text-white px-3 py-2 text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  🌟 {lang === 'th' ? 'ให้ดาวพิเศษ' : 'Grant Bonus'}
                </button>
              </div>
            </form>

            {selectedBonusKid && selectedBonusBreakdown && (
              <div className="rounded-xl border border-[#F4E0E5] bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#3D322C]">
                  {selectedBonusKid.emoji} {selectedBonusKid.nickname}:{' '}
                  <span className="text-[#8B1D36] font-extrabold">
                    รวม {formatStarCount(selectedBonusBreakdown.totalStars)} ดวง
                  </span>{' '}
                  (หน้าที่หลัก {formatStarCount(selectedBonusBreakdown.primaryTaskStarsTotal)} ดวง + ดาวพิเศษจากพี่เลี้ยง{' '}
                  {formatStarCount(selectedBonusBreakdown.mentorBonusTotal)} ดวง)
                </span>
                <span className="text-[11px] text-[#7B695F]">
                  มอบโดย: {actorName}
                </span>
              </div>
            )}

            {/* Recent Mentor Bonuses Feed */}
            {recentMentorLogs.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold text-[#6E2638]">
                  📜 {lang === 'th' ? 'ประวัติการมอบดาวพิเศษจากพี่เลี้ยงล่าสุด' : 'Recent Mentor Bonus Log'}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                  {recentMentorLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-[#F3DCE2] bg-white px-3 py-2 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#3D322C] truncate">
                          {log.kidEmoji} {log.kidNickname} · {log.note}
                        </div>
                        <div className="text-[10px] text-[#7B695F] tabular-nums">
                          โดย {log.mentorName} ·{' '}
                          {new Date(log.timestamp).toLocaleString(lang === 'th' ? 'th-TH' : 'en-US')}
                        </div>
                      </div>
                      <span className="rounded-lg bg-[#FFF5BA] border border-[#F0D568] px-2 py-0.5 font-extrabold text-[#5A4208] tabular-nums shrink-0">
                        +{formatStarCount(log.amount)} ⭐
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
