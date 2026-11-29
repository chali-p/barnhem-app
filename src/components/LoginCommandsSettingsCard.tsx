import React, { useMemo, useState } from 'react';
import {
  AppSettings,
  CommandAccessRule,
  CommandAuthMode,
  CommandDaySchedule,
  CommandDayScope,
  CustomQuickCommand,
  Language,
  LoginCommandType,
  Member,
  ModalAlertPayload,
  TimedScheduleSlot,
} from '../types/barnhem';
import {
  canKidUseCommand,
  compareLoginCommandsByTime,
  DEFAULT_HOMEWORK_CURFEW_MINS,
  doesDayScheduleAppearInZone,
  formatCommandDayScheduleBadge,
  getAutoReturnPhoneRuleConfig,
  getCommandAuthMode,
  getCommandAuthModeMeta,
  getDefaultCoreCommandDaySchedule,
  getEffectiveCustomQuickCommands,
  getEffectiveHomeQuickActions,
  getPenaltyPresetMeta,
  getPenaltySummaryText,
  getPrimaryCommandZone,
  HOME_QUICK_ACTIONS,
  HomeQuickActionId,
  minsToHHMM,
  normalizeCommandDaySchedule,
  PENALTY_PRESET_OPTIONS,
} from '../utils/expressKiosk';
import { formatHHMMAs12Hour, TimeAmPmInput } from './TimeAmPmInput';
import {
  buildSettingsPatchFromImport,
  exportLoginCommandsToExcel,
  formatImportDayBadge,
  ParsedExcelImportResult,
  parseLoginCommandsFromWorkbook,
} from '../utils/loginCommandsExcel';
import { buildBarnhemDesignedCommandsPreset } from '../utils/loginCommandsPreset';

interface LoginCommandsSettingsCardProps {
  members: Member[];
  settings: AppSettings;
  lang: Language;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
  onClose?: () => void;
  initialCreateType?: LoginCommandType | null;
  directModalOnly?: boolean;
  canImport?: boolean;
  canDelete?: boolean;
}

interface UnifiedLoginCommandItem {
  id: string;
  isCore: boolean;
  emoji: string;
  titleTh: string;
  titleEn: string;
  descriptionTh: string;
  descriptionEn: string;
  startMins: number;
  endMins: number;
  earlyGraceMins: number;
  deadlineMins: number;
  rewardStars: number;
  penaltyPreset: string;
  penaltyNote: string;
  commandType: LoginCommandType;
  authMode: CommandAuthMode;
  daySchedule: CommandDaySchedule;
  enabled: boolean;
  eligibleKidIds: string[];
  customKind?: CustomQuickCommand['kind'];
  alwaysOpen?: boolean;
  defaultNote?: string;
}

type CommandZoneFilter = 'all' | 'school' | 'friday' | 'holiday';

const DAY_PICKER_BUTTONS: Array<{ day: number; th: string; en: string }> = [
  { day: 1, th: 'จ', en: 'Mon' },
  { day: 2, th: 'อ', en: 'Tue' },
  { day: 3, th: 'พ', en: 'Wed' },
  { day: 4, th: 'พฤ', en: 'Thu' },
  { day: 5, th: 'ศ', en: 'Fri' },
  { day: 6, th: 'ส', en: 'Sat' },
  { day: 0, th: 'อา', en: 'Sun' },
];

interface EditorDraftState {
  mode: 'edit' | 'create';
  isCore: boolean;
  targetId?: string;
  customKind: CustomQuickCommand['kind'];
  commandType: LoginCommandType;
  emoji: string;
  titleTh: string;
  descriptionTh: string;
  daySchedule: CommandDaySchedule;
  startHHMM: string;
  earlyGraceMins: number;
  deadlineHHMM: string;
  endHHMM: string;
  authMode: CommandAuthMode;
  rewardStars: number;
  penaltyPreset: string;
  penaltyNote: string;
  allowedKidIds: string[];
  enabled: boolean;
  alwaysOpen: boolean;
  defaultNote: string;
}

interface AutoReturnRuleDraftState {
  enabled: boolean;
  targetMode: 'match_homework_permission' | 'all_eligible' | 'custom_kids';
  targetKidIds: string[];
  noHomeworkDeadlineHHMM: string;
  noHomeworkPenaltyPreset: string;
  noHomeworkPenaltyNote: string;
  homeworkExtendedDeadlineHHMM: string;
  homeworkExtendedPenaltyPreset: string;
  homeworkExtendedPenaltyNote: string;
}

const QUICK_EMOJI_CHOICES = [
  '📱',
  '🍚',
  '🚌',
  '🏡',
  '👕',
  '📺',
  '📝',
  '🌙',
  '⚖️',
  '📚',
  '🧹',
  '🚿',
  '⚡',
  '🔔',
  '📵',
  '⏰',
];

function parseHHMMToMins(hhmm: string, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return fallback;
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return h * 60 + min;
}

function getInitialEligibleKidIds(
  commandId: string,
  kids: Member[],
  settings: Partial<AppSettings>
): string[] {
  const rule = settings.commandPermissions?.[commandId];
  const withoutSet = new Set(settings.kidsWithoutPhoneIds ?? []);
  if (!rule) return kids.map((k) => k.id);
  if (rule.restrictToKidIds && Array.isArray(rule.allowedKidIds)) {
    const allowedSet = new Set(rule.allowedKidIds);
    return kids.filter((k) => allowedSet.has(k.id)).map((k) => k.id);
  }
  if (rule.phoneFilter === 'has_phone') {
    return kids.filter((k) => !withoutSet.has(k.id)).map((k) => k.id);
  }
  if (rule.phoneFilter === 'no_phone') {
    return kids.filter((k) => withoutSet.has(k.id)).map((k) => k.id);
  }
  return kids.map((k) => k.id);
}

function createDefaultDraft(
  initialType: LoginCommandType,
  kids: Member[],
  initialDayScope: CommandDayScope = 'all_days'
): EditorDraftState {
  const isPenalty = initialType === 'penalty';
  const isHoliday = initialDayScope === 'weekends_holidays';
  const isFriday = initialDayScope === 'friday_freeday';
  const defaultSchedule: CommandDaySchedule =
    initialDayScope === 'custom_days'
      ? { scope: 'custom_days', daysOfWeek: [1, 2, 3, 4, 5], includePublicHoliday: false }
      : { scope: initialDayScope };

  return {
    mode: 'create',
    isCore: false,
    customKind: isPenalty ? 'penalty' : 'custom_checkin',
    commandType: initialType,
    emoji: isPenalty ? '⚖️' : isHoliday ? '☀️' : isFriday ? '🎈' : '⚡',
    titleTh: '',
    descriptionTh: isPenalty
      ? 'บันทึกบทลงโทษทันทีเมื่อกดยืนยัน'
      : isHoliday
      ? 'คำสั่งเช็คชื่อเฉพาะวันหยุด (เสาร์–อาทิตย์ / นักขัตฤกษ์)'
      : isFriday
      ? 'คำสั่งเช็คชื่อเฉพาะวันเสาร์ Free Day'
      : '',
    daySchedule: defaultSchedule,
    startHHMM: isPenalty ? '00:00' : isHoliday ? '08:15' : '08:00',
    earlyGraceMins: isPenalty ? 0 : 5,
    deadlineHHMM: isPenalty ? '23:59' : isHoliday ? '08:35' : '08:30',
    endHHMM: isPenalty ? '23:59' : isHoliday ? '09:00' : '09:00',
    authMode: isPenalty ? 'staff_pin' : 'self_tap',
    rewardStars: isPenalty ? 0 : 5,
    penaltyPreset: isPenalty ? 'deduct_free_day' : 'no_fine_zero_stars',
    penaltyNote: isPenalty ? 'หัก Free Day 1 วัน' : 'ไม่ได้ดาวเมื่อเลยเส้นตาย',
    allowedKidIds: kids.map((k) => k.id),
    enabled: true,
    alwaysOpen: false,
    defaultNote: '',
  };
}

export const LoginCommandsSettingsCard: React.FC<LoginCommandsSettingsCardProps> = ({
  members,
  settings,
  lang,
  onUpdateSettings,
  onShowAlert,
  onClose,
  initialCreateType = null,
  directModalOnly = false,
  canImport = false,
  canDelete = false,
}) => {
  const kids = useMemo(() => members.filter((m) => m.role === 'kid'), [members]);

  const effectiveCoreActions = useMemo(
    () => getEffectiveHomeQuickActions(settings, false),
    [settings]
  );
  const customCommands = useMemo(
    () => getEffectiveCustomQuickCommands(settings),
    [settings]
  );
  const customPenaltyPresets = useMemo(
    () =>
      Array.isArray(settings.customPenaltyPresets)
        ? settings.customPenaltyPresets.filter((x) => typeof x === 'string' && x.trim().length > 0)
        : [],
    [settings.customPenaltyPresets]
  );

  const unifiedCommands = useMemo<UnifiedLoginCommandItem[]>(() => {
    const coreItems: UnifiedLoginCommandItem[] = effectiveCoreActions.map((act) => ({
      id: act.id,
      isCore: true,
      emoji: act.emoji,
      titleTh: act.titleTh,
      titleEn: act.titleEn,
      descriptionTh: act.descriptionTh,
      descriptionEn: act.descriptionEn,
      startMins: act.startMins,
      endMins: act.endMins,
      earlyGraceMins: act.earlyGraceMins,
      deadlineMins: act.deadlineMins,
      rewardStars: act.rewardStars,
      penaltyPreset: act.penaltyPreset,
      penaltyNote: act.penaltyNote,
      commandType: act.commandType,
      authMode: getCommandAuthMode(act.id, settings),
      daySchedule: normalizeCommandDaySchedule(
        act.daySchedule,
        getDefaultCoreCommandDaySchedule(act.id)
      ),
      enabled: act.enabled,
      eligibleKidIds: getInitialEligibleKidIds(act.id, kids, settings),
    }));

    const customItems: UnifiedLoginCommandItem[] = customCommands.map((cmd) => ({
      id: cmd.id,
      isCore: false,
      emoji: cmd.emoji,
      titleTh: cmd.titleTh,
      titleEn: cmd.titleEn,
      descriptionTh:
        cmd.descriptionTh ||
        cmd.defaultNote ||
        (cmd.kind === 'penalty'
          ? 'บันทึกบทลงโทษเพิ่มเติม (ยืนยันแล้วบันทึกผลทันที)'
          : 'คำสั่งเช็คชื่อเพิ่มเติมหน้าแรก'),
      descriptionEn: cmd.descriptionEn || cmd.defaultNote || 'Custom login command.',
      startMins: cmd.alwaysOpen ? 0 : cmd.startMins ?? 0,
      endMins: cmd.alwaysOpen ? 23 * 60 + 59 : cmd.endMins ?? 23 * 60 + 59,
      earlyGraceMins: cmd.earlyGraceMins ?? 0,
      deadlineMins:
        cmd.deadlineMins ?? (cmd.alwaysOpen ? 23 * 60 + 59 : cmd.endMins ?? 23 * 60 + 59),
      rewardStars: cmd.starsDelta ?? 0,
      penaltyPreset:
        cmd.penaltyPreset ?? (cmd.kind === 'penalty' ? 'deduct_free_day' : 'no_fine_zero_stars'),
      penaltyNote:
        cmd.penaltyNote ??
        (cmd.kind === 'penalty' ? 'หัก Free Day 1 วัน' : 'ไม่ได้ดาวเมื่อเลยเส้นตาย'),
      commandType: cmd.kind === 'penalty' ? 'penalty' : 'routine',
      authMode: getCommandAuthMode(cmd.id, settings),
      daySchedule: normalizeCommandDaySchedule(cmd.daySchedule, { scope: 'all_days' }),
      enabled: cmd.enabled !== false,
      eligibleKidIds: getInitialEligibleKidIds(cmd.id, kids, settings),
      customKind: cmd.kind,
      alwaysOpen: cmd.alwaysOpen,
      defaultNote: cmd.defaultNote,
    }));

    return [...coreItems, ...customItems].sort(compareLoginCommandsByTime);
  }, [effectiveCoreActions, customCommands, kids, settings]);

  const [activeZoneTab, setActiveZoneTab] = useState<CommandZoneFilter>('all');
  const [draft, setDraft] = useState<EditorDraftState | null>(() =>
    initialCreateType ? createDefaultDraft(initialCreateType, members.filter((m) => m.role === 'kid')) : null
  );
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [addingPenaltyText, setAddingPenaltyText] = useState(false);
  const [newPenaltyTextInput, setNewPenaltyTextInput] = useState('');
  const [autoReturnDraft, setAutoReturnDraft] = useState<AutoReturnRuleDraftState | null>(null);
  const [addingAutoPenaltyTarget, setAddingAutoPenaltyTarget] = useState<'no_hw' | 'hw_ext' | null>(
    null
  );
  const [newAutoPenaltyTextInput, setNewAutoPenaltyTextInput] = useState('');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importParsed, setImportParsed] = useState<ParsedExcelImportResult | null>(null);
  const [replaceCustomCommands, setReplaceCustomCommands] = useState(false);

  const handleExportExcel = () => {
    try {
      const filename = exportLoginCommandsToExcel(unifiedCommands, kids, settings, new Date());
      onShowAlert({
        icon: '📊',
        title: lang === 'th' ? 'ส่งออกไฟล์ Excel เรียบร้อย!' : 'Excel Exported!',
        message:
          lang === 'th'
            ? `ดาวน์โหลดไฟล์ ${filename} (${unifiedCommands.length} ปุ่ม + คู่มือและรายชื่อน้อง) แล้วค่ะ สามารถแก้ไขใน Excel แล้วนำกลับมาอัปเดตทีเดียวได้เลย`
            : `Downloaded ${filename} (${unifiedCommands.length} commands + kid roster guide).`,
        tone: 'mint',
      });
    } catch {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'ส่งออก Excel ไม่สำเร็จ' : 'Excel Export Failed',
        message:
          lang === 'th'
            ? 'เกิดข้อผิดพลาดขณะสร้างไฟล์ Excel กรุณาลองใหม่อีกครั้งค่ะ'
            : 'Could not generate Excel file. Please try again.',
        tone: 'pink',
      });
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportFileName(file.name);
    const buffer = await file.arrayBuffer();
    const parsed = parseLoginCommandsFromWorkbook(buffer, kids, settings, lang);
    setImportParsed(parsed);
  };

  const handleConfirmBulkImport = () => {
    if (!importParsed || importParsed.rows.length === 0 || importParsed.errors.length > 0) {
      return;
    }
    const patch = buildSettingsPatchFromImport(
      importParsed,
      settings,
      kids,
      replaceCustomCommands
    );
    onUpdateSettings(patch);
    const importedCount = importParsed.rows.length;
    setImportModalOpen(false);
    setImportParsed(null);
    setImportFileName('');
    onShowAlert({
      icon: '✅',
      title:
        lang === 'th'
          ? `นำเข้าปุ่มคำสั่ง ${importedCount} รายการสำเร็จ!`
          : `Imported ${importedCount} Commands!`,
      message:
        lang === 'th'
          ? `อัปเดตปุ่มมาตรฐาน ${importParsed.coreCount} ปุ่ม · ปุ่มสร้างเอง/บทลงโทษ ${
              importParsed.customUpdateCount + importParsed.customNewCount
            } ปุ่มเข้าสู่ระบบเรียบร้อยแล้วค่ะ`
          : `Updated ${importParsed.coreCount} standard and ${
              importParsed.customUpdateCount + importParsed.customNewCount
            } custom buttons.`,
      tone: 'mint',
    });
  };

  // Preview maps so admin sees actual Saturday/Friday auto-adjusted schedule hints inside Holiday/Friday zone tabs
  const saturdayPreviewMap = useMemo(() => {
    const sampleSat = new Date(2026, 10, 28, 8, 20, 0); // Saturday
    const list = getEffectiveHomeQuickActions(settings, false, sampleSat);
    return new Map(list.map((a) => [a.id, a]));
  }, [settings]);

  const sundayPreviewMap = useMemo(() => {
    const sampleSun = new Date(2026, 10, 29, 8, 10, 0); // Sunday
    const list = getEffectiveHomeQuickActions(
      { ...settings, isPublicHolidayToday: false },
      false,
      sampleSun
    );
    return new Map(list.map((a) => [a.id, a]));
  }, [settings]);

  const fridayPreviewMap = useMemo(() => {
    const sampleSatFreeDay = new Date(2026, 10, 28, 16, 0, 0); // Saturday Free Day
    const list = getEffectiveHomeQuickActions(
      { ...settings, isPublicHolidayToday: false },
      false,
      sampleSatFreeDay
    );
    return new Map(list.map((a) => [a.id, a]));
  }, [settings]);

  const zoneGrouped = useMemo(() => {
    const school: UnifiedLoginCommandItem[] = [];
    const friday: UnifiedLoginCommandItem[] = [];
    const holiday: UnifiedLoginCommandItem[] = [];
    const everyday: UnifiedLoginCommandItem[] = [];
    for (const item of unifiedCommands) {
      const z = getPrimaryCommandZone(item.daySchedule);
      if (z === 'school') school.push(item);
      else if (z === 'friday') friday.push(item);
      else if (z === 'holiday') holiday.push(item);
      else everyday.push(item);
    }
    return { school, friday, holiday, everyday };
  }, [unifiedCommands]);

  const zoneCounts = useMemo(
    () => ({
      all: unifiedCommands.length,
      school: unifiedCommands.filter((i) => doesDayScheduleAppearInZone(i.daySchedule, 'school')).length,
      friday: unifiedCommands.filter((i) => doesDayScheduleAppearInZone(i.daySchedule, 'friday')).length,
      holiday: unifiedCommands.filter((i) => doesDayScheduleAppearInZone(i.daySchedule, 'holiday')).length,
    }),
    [unifiedCommands]
  );

  const autoReturnRule = useMemo(
    () => getAutoReturnPhoneRuleConfig(settings),
    [settings]
  );

  const openAutoReturnRuleModal = () => {
    const hwKidsDefault = kids
      .filter((k) => canKidUseCommand('night_homework_permission', k, settings))
      .map((k) => k.id);
    setAddingAutoPenaltyTarget(null);
    setNewAutoPenaltyTextInput('');
    setAutoReturnDraft({
      enabled: autoReturnRule.enabled,
      targetMode: autoReturnRule.targetMode,
      targetKidIds:
        autoReturnRule.targetKidIds.length > 0
          ? autoReturnRule.targetKidIds
          : hwKidsDefault,
      noHomeworkDeadlineHHMM: minsToHHMM(autoReturnRule.noHomeworkDeadlineMins),
      noHomeworkPenaltyPreset: autoReturnRule.noHomeworkPenaltyPreset,
      noHomeworkPenaltyNote: autoReturnRule.noHomeworkPenaltyNote,
      homeworkExtendedDeadlineHHMM: minsToHHMM(
        autoReturnRule.homeworkExtendedDeadlineMins
      ),
      homeworkExtendedPenaltyPreset: autoReturnRule.homeworkExtendedPenaltyPreset,
      homeworkExtendedPenaltyNote: autoReturnRule.homeworkExtendedPenaltyNote,
    });
  };

  const handleAddAutoCustomPenaltyPreset = () => {
    const clean = newAutoPenaltyTextInput.trim().slice(0, 120);
    if (!clean || !addingAutoPenaltyTarget) return;
    const nextPresets = Array.from(new Set([...customPenaltyPresets, clean])).slice(0, 30);
    onUpdateSettings({ customPenaltyPresets: nextPresets });
    setAutoReturnDraft((prev) => {
      if (!prev) return prev;
      if (addingAutoPenaltyTarget === 'hw_ext') {
        return {
          ...prev,
          homeworkExtendedPenaltyPreset: clean,
          homeworkExtendedPenaltyNote: clean,
        };
      }
      return {
        ...prev,
        noHomeworkPenaltyPreset: clean,
        noHomeworkPenaltyNote: clean,
      };
    });
    setNewAutoPenaltyTextInput('');
    setAddingAutoPenaltyTarget(null);
  };

  const handleSaveAutoReturnRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!autoReturnDraft) return;
    const returnCore =
      effectiveCoreActions.find((a) => a.id === 'night_return_phone') ??
      HOME_QUICK_ACTIONS.find((a) => a.id === 'night_return_phone')!;
    const existingSchedule = { ...(settings.timedCommandSchedule ?? {}) };
    const prevSlot = existingSchedule.night_return_phone;
    const noHwMins = parseHHMMToMins(autoReturnDraft.noHomeworkDeadlineHHMM, 21 * 60);
    const hwExtMins = parseHHMMToMins(
      autoReturnDraft.homeworkExtendedDeadlineHHMM,
      22 * 60 + 45
    );
    const baseEndMins = prevSlot?.endMins ?? returnCore.endMins;
    const minNeededEnd = Math.min(23 * 60 + 59, Math.max(noHwMins, hwExtMins) + 15);
    const safeEndMins = autoReturnDraft.enabled ? Math.max(baseEndMins, minNeededEnd) : baseEndMins;
    existingSchedule.night_return_phone = {
      ...(prevSlot ?? {}),
      startMins: prevSlot?.startMins ?? returnCore.startMins,
      endMins: safeEndMins,
      earlyGraceMins: prevSlot?.earlyGraceMins ?? returnCore.earlyGraceMins,
      deadlineMins: prevSlot?.deadlineMins ?? returnCore.deadlineMins,
      emoji: prevSlot?.emoji ?? returnCore.emoji,
      titleTh: prevSlot?.titleTh ?? returnCore.titleTh,
      titleEn: prevSlot?.titleEn ?? returnCore.titleEn,
      descriptionTh: prevSlot?.descriptionTh ?? returnCore.descriptionTh,
      descriptionEn: prevSlot?.descriptionEn ?? returnCore.descriptionEn,
      rewardStars: prevSlot?.rewardStars ?? returnCore.rewardStars,
      penaltyPreset: prevSlot?.penaltyPreset ?? returnCore.penaltyPreset,
      penaltyNote: prevSlot?.penaltyNote ?? returnCore.penaltyNote,
      commandType: prevSlot?.commandType ?? returnCore.commandType,
      enabled: prevSlot?.enabled ?? returnCore.enabled,
      hidden: prevSlot?.hidden ?? false,
      autoNoHomeworkRuleEnabled: autoReturnDraft.enabled,
      noHomeworkTargetMode: autoReturnDraft.targetMode,
      noHomeworkTargetKidIds: autoReturnDraft.targetKidIds,
      noHomeworkDeadlineMins: noHwMins,
      noHomeworkPenaltyPreset: autoReturnDraft.noHomeworkPenaltyPreset,
      noHomeworkPenaltyNote: autoReturnDraft.noHomeworkPenaltyNote.trim().slice(0, 120),
      homeworkExtendedDeadlineMins: hwExtMins,
      homeworkExtendedPenaltyPreset: autoReturnDraft.homeworkExtendedPenaltyPreset,
      homeworkExtendedPenaltyNote: autoReturnDraft.homeworkExtendedPenaltyNote.trim().slice(0, 120),
    };
    onUpdateSettings({
      timedCommandSchedule: existingSchedule,
    });
    setAutoReturnDraft(null);
  };

  const closeDraftModal = () => {
    setDraft(null);
    setShowEmojiPicker(false);
    if (directModalOnly && onClose) {
      onClose();
    }
  };

  const openCreateModal = (
    initialType: LoginCommandType,
    initialDayScope?: CommandDayScope
  ) => {
    setAddingPenaltyText(false);
    setNewPenaltyTextInput('');
    setShowEmojiPicker(false);
    const scopeFromTab: CommandDayScope =
      initialDayScope ??
      (activeZoneTab === 'school'
        ? 'school_days'
        : activeZoneTab === 'friday'
        ? 'friday_freeday'
        : activeZoneTab === 'holiday'
        ? 'weekends_holidays'
        : 'all_days');
    setDraft(createDefaultDraft(initialType, kids, scopeFromTab));
  };

  const openEditModal = (item: UnifiedLoginCommandItem) => {
    setAddingPenaltyText(false);
    setNewPenaltyTextInput('');
    setShowEmojiPicker(false);
    setDraft({
      mode: 'edit',
      isCore: item.isCore,
      targetId: item.id,
      customKind:
        item.customKind ?? (item.commandType === 'penalty' ? 'penalty' : 'custom_checkin'),
      commandType: item.commandType,
      emoji: item.emoji,
      titleTh: item.titleTh,
      descriptionTh: item.descriptionTh,
      daySchedule: normalizeCommandDaySchedule(item.daySchedule, { scope: 'all_days' }),
      startHHMM: minsToHHMM(item.startMins),
      earlyGraceMins: item.earlyGraceMins,
      deadlineHHMM: minsToHHMM(item.deadlineMins),
      endHHMM: minsToHHMM(item.endMins),
      authMode: item.authMode,
      rewardStars: item.rewardStars,
      penaltyPreset: item.penaltyPreset,
      penaltyNote: item.penaltyNote,
      allowedKidIds: item.eligibleKidIds,
      enabled: item.enabled,
      alwaysOpen: Boolean(item.alwaysOpen),
      defaultNote: item.defaultNote ?? '',
    });
  };

  const handleToggleItemEnabled = (item: UnifiedLoginCommandItem, nextEnabled: boolean) => {
    if (item.isCore) {
      const existingSchedule = { ...(settings.timedCommandSchedule ?? {}) };
      const prevSlot = existingSchedule[item.id];
      existingSchedule[item.id] = {
        ...(prevSlot ?? {}),
        startMins: prevSlot?.startMins ?? item.startMins,
        endMins: prevSlot?.endMins ?? item.endMins,
        earlyGraceMins: prevSlot?.earlyGraceMins ?? item.earlyGraceMins,
        deadlineMins: prevSlot?.deadlineMins ?? item.deadlineMins,
        emoji: prevSlot?.emoji ?? item.emoji,
        titleTh: prevSlot?.titleTh ?? item.titleTh,
        titleEn: prevSlot?.titleEn ?? item.titleEn,
        descriptionTh: prevSlot?.descriptionTh ?? item.descriptionTh,
        descriptionEn: prevSlot?.descriptionEn ?? item.descriptionEn,
        rewardStars: prevSlot?.rewardStars ?? item.rewardStars,
        penaltyPreset: prevSlot?.penaltyPreset ?? item.penaltyPreset,
        penaltyNote: prevSlot?.penaltyNote ?? item.penaltyNote,
        commandType: prevSlot?.commandType ?? item.commandType,
        daySchedule: prevSlot?.daySchedule ?? item.daySchedule,
        hidden: prevSlot?.hidden ?? false,
        enabled: nextEnabled,
      };
      onUpdateSettings({ timedCommandSchedule: existingSchedule });
      return;
    }

    const nextCustoms = customCommands.map((c) =>
      c.id === item.id ? { ...c, enabled: nextEnabled } : c
    );
    onUpdateSettings({ customQuickCommands: nextCustoms });
  };

  const handleDeleteItem = (item: UnifiedLoginCommandItem) => {
    onShowAlert({
      icon: '🗑️',
      title:
        lang === 'th'
          ? `ยืนยันลบปุ่ม "${item.titleTh}"?`
          : `Delete "${item.titleEn}"?`,
      message: item.isCore
        ? lang === 'th'
          ? `ปุ่มนี้จะถูกซ่อนออกจากหน้าล็อคอิน สามารถกด "รีเซ็ตปุ่มมาตรฐาน (${HOME_QUICK_ACTIONS.length} ปุ่ม)" เพื่อกู้คืนได้ทุกเมื่อค่ะ`
          : 'This button will be hidden from the login screen. Use Reset Standard Buttons to restore anytime.'
        : lang === 'th'
        ? 'ปุ่มคำสั่งที่เพิ่มเองนี้จะถูกลบออกจากหน้าล็อคอินค่ะ'
        : 'This custom command button will be deleted.',
      tone: 'pink',
      confirmLabel: lang === 'th' ? 'ลบปุ่มนี้' : 'Delete',
      onConfirm: () => {
        if (item.isCore) {
          const existingSchedule = { ...(settings.timedCommandSchedule ?? {}) };
          const prevSlot = existingSchedule[item.id];
          existingSchedule[item.id] = {
            ...(prevSlot ?? {}),
            startMins: prevSlot?.startMins ?? item.startMins,
            endMins: prevSlot?.endMins ?? item.endMins,
            enabled: false,
            hidden: true,
          };
          onUpdateSettings({ timedCommandSchedule: existingSchedule });
          return;
        }
        const nextCustoms = customCommands.filter((c) => c.id !== item.id);
        const nextPerms = { ...(settings.commandPermissions ?? {}) };
        delete nextPerms[item.id];
        onUpdateSettings({
          customQuickCommands: nextCustoms,
          commandPermissions: nextPerms,
        });
      },
    });
  };

  const handleResetWeekendCommands = () => {
    onShowAlert({
      icon: '🧹',
      title:
        lang === 'th'
          ? 'ล้างคำสั่งวันหยุด เสาร์–อาทิตย์ใหม่?'
          : 'Reset Weekend Commands?',
      message:
        lang === 'th'
          ? 'ล้างค่าทับซ้อนและสิทธิ์เฉพาะกิจของคำสั่งวันหยุด เสาร์–อาทิตย์ (เช็คอินตื่นเช้า · กลับบ้าน & เก็บมือถือ · รับมือถือรอบเย็น) พร้อมลบคำสั่งสร้างเองที่เกี่ยวกับเสาร์–อาทิตย์ เพื่อให้ขึ้นรายชื่อน้องทุกคนกดเช็คอินได้ตามปกติ โดยไม่กระทบวันจันทร์–ศุกร์ค่ะ'
          : 'Clears stale overrides & kid restrictions for Saturday/Sunday check-ins and removes weekend-only custom shortcuts while keeping weekday commands intact.',
      tone: 'mint',
      confirmLabel: lang === 'th' ? '🧹 ยืนยันล้างคำสั่งเสาร์–อาทิตย์' : '🧹 Reset Weekend',
      onConfirm: () => {
        const weekendCoreIds: HomeQuickActionId[] = [
          'morning_school',
          'afternoon_home',
          'evening_uniform_phone',
          'evening_computer_homework',
        ];
        const nextSchedule: Record<string, TimedScheduleSlot> = {
          ...(settings.timedCommandSchedule ?? {}),
        };
        const nextPerms: Record<string, CommandAccessRule> = {
          ...(settings.commandPermissions ?? {}),
        };
        for (const id of weekendCoreIds) {
          delete nextSchedule[id];
          delete nextPerms[id];
        }
        const isWeekendCustom = (c: CustomQuickCommand) => {
          const text = `${c.titleTh} ${c.titleEn} ${c.descriptionTh ?? ''}`.toLowerCase();
          return (
            text.includes('เสาร์') ||
            text.includes('อาทิตย์') ||
            text.includes('วันหยุด') ||
            text.includes('saturday') ||
            text.includes('sunday') ||
            text.includes('weekend')
          );
        };
        const nextCustoms = customCommands.filter((c) => {
          if (isWeekendCustom(c)) {
            delete nextPerms[c.id];
            return false;
          }
          return true;
        });
        onUpdateSettings({
          timedCommandSchedule: nextSchedule,
          commandPermissions: nextPerms,
          customQuickCommands: nextCustoms,
        });
        onShowAlert({
          icon: '✨',
          title:
            lang === 'th'
              ? 'ล้างคำสั่งเสาร์–อาทิตย์เรียบร้อย!'
              : 'Weekend Commands Reset!',
          message:
            lang === 'th'
              ? 'คำสั่งเช็คอินวันเสาร์และวันอาทิตย์เปิดรายชื่อน้องทุกคนสำหรับกดเช็คอินเรียบร้อยแล้วค่ะ (วันจันทร์–ศุกร์ยังคงเดิม)'
              : 'Saturday and Sunday commands are reset with all kids visible for check-in (weekdays untouched).',
          tone: 'mint',
        });
      },
    });
  };

  const applyDesigned15PresetNow = () => {
    const presetPatch = buildBarnhemDesignedCommandsPreset(kids, settings);
    onUpdateSettings({
      ...presetPatch,
      homeworkCurfewMins: DEFAULT_HOMEWORK_CURFEW_MINS,
    });
    onShowAlert({
      icon: '✨',
      title:
        lang === 'th'
          ? 'อัปเดตปุ่มคำสั่ง 15 รายการสำเร็จ!'
          : '15 Designed Commands Applied!',
      message:
        lang === 'th'
          ? 'ระบบอัปเดตทั้ง 15 ปุ่ม (เวลาเปิด-ปิด, เส้นตาย, วันใช้งาน, ดาว, บทลงโทษ และรายชื่อน้อง) เข้าสู่ระบบเรียบร้อยแล้วค่ะ สามารถกดส่งออก Excel เพื่อเก็บไฟล์ล่าสุดได้ทันทีเลย'
          : 'All 15 designed commands are now live! You can export the updated Excel workbook right away.',
      tone: 'mint',
      confirmLabel: lang === 'th' ? '📊 ส่งออก Excel (.xlsx) ตอนนี้เลย' : '📊 Export Excel Now',
      onConfirm: () => {
        try {
          const freshSettings: Partial<AppSettings> = {
            ...settings,
            ...presetPatch,
            homeworkCurfewMins: DEFAULT_HOMEWORK_CURFEW_MINS,
          };
          const coreActions = getEffectiveHomeQuickActions(freshSettings, false).map((act) => ({
            id: act.id,
            isCore: true,
            emoji: act.emoji,
            titleTh: act.titleTh,
            titleEn: act.titleEn,
            descriptionTh: act.descriptionTh,
            descriptionEn: act.descriptionEn,
            startMins: act.startMins,
            endMins: act.endMins,
            earlyGraceMins: act.earlyGraceMins,
            deadlineMins: act.deadlineMins,
            rewardStars: act.rewardStars,
            penaltyPreset: act.penaltyPreset,
            penaltyNote: act.penaltyNote,
            commandType: act.commandType,
            authMode: getCommandAuthMode(act.id, freshSettings),
            daySchedule: normalizeCommandDaySchedule(
              act.daySchedule,
              getDefaultCoreCommandDaySchedule(act.id)
            ),
            enabled: act.enabled,
            eligibleKidIds: getInitialEligibleKidIds(act.id, kids, freshSettings),
          }));
          const customItems = (presetPatch.customQuickCommands ?? []).map((cmd) => ({
            id: cmd.id,
            isCore: false,
            emoji: cmd.emoji,
            titleTh: cmd.titleTh,
            titleEn: cmd.titleEn,
            descriptionTh: cmd.descriptionTh || '',
            descriptionEn: cmd.descriptionEn || '',
            startMins: cmd.startMins ?? 0,
            endMins: cmd.endMins ?? 23 * 60 + 59,
            earlyGraceMins: cmd.earlyGraceMins ?? 0,
            deadlineMins: cmd.deadlineMins ?? cmd.endMins ?? 23 * 60 + 59,
            rewardStars: cmd.starsDelta ?? 0,
            penaltyPreset: cmd.penaltyPreset ?? 'no_fine_zero_stars',
            penaltyNote: cmd.penaltyNote ?? '',
            commandType: (cmd.kind === 'penalty' ? 'penalty' : 'routine') as LoginCommandType,
            authMode: getCommandAuthMode(cmd.id, freshSettings),
            daySchedule: normalizeCommandDaySchedule(cmd.daySchedule, { scope: 'all_days' }),
            enabled: cmd.enabled !== false,
            eligibleKidIds: getInitialEligibleKidIds(cmd.id, kids, freshSettings),
            customKind: cmd.kind,
          }));
          const combined = [...coreActions, ...customItems].sort(compareLoginCommandsByTime);
          exportLoginCommandsToExcel(combined, kids, freshSettings, new Date());
        } catch {
          // ignore export error inside secondary button
        }
      },
    });
  };

  const handleApplyDesigned15Preset = () => {
    onShowAlert({
      icon: '✨',
      title:
        lang === 'th'
          ? 'อัปเดตข้อมูลเป็นชุดคำสั่งที่ออกแบบ (15 ปุ่ม)?'
          : 'Load Designed 15-Command Preset?',
      message:
        lang === 'th'
          ? 'ระบบจะบันทึกข้อมูลทั้ง 15 ปุ่มที่ออกแบบไว้ (กินข้าวเช้า, ไปโรงเรียนเด็กเล็ก/เด็กโต, ตื่นเสาร์เด็กโต/เล็ก, เก็บมือถือบ่ายวันหยุด, กลับบ้าน, ตรวจชุด, รับมือถือวันหยุด, ใช้คอม, ดูการ์ตูน, ขอทำการบ้าน, คืนมือถือหลังทำการบ้าน/ฝึกงาน และบทลงโทษ) พร้อมรายชื่อน้องและวันใช้งานที่ถูกต้องเข้าสู่ระบบทันทีค่ะ'
          : 'Applies all 15 designed commands with their schedules, star rules, penalties, and kid rosters.',
      tone: 'mint',
      confirmLabel: lang === 'th' ? '✨ ยืนยันอัปเดต 15 ปุ่มทันที' : '✨ Apply 15 Commands',
      onConfirm: applyDesigned15PresetNow,
    });
  };

  const handleResetStandardButtons = () => {
    onShowAlert({
      icon: '🔄',
      title:
        lang === 'th'
          ? 'รีเซ็ตกลับเป็นชุดคำสั่งมาตรฐาน (15 ปุ่ม)?'
          : 'Reset to Standard Designed Buttons (15)?',
      message:
        lang === 'th'
          ? 'คืนค่าชื่อปุ่ม เวลาเปิด-ปิด เส้นตาย ดาวรางวัล บทลงโทษ วันใช้งาน และสิทธิ์น้องทั้ง 15 ปุ่มกลับเป็นค่ามาตรฐานที่ออกแบบไว้ค่ะ'
          : 'Restore all 15 designed buttons to default schedules, rewards, penalties, and permissions.',
      tone: 'lavender',
      confirmLabel:
        lang === 'th'
          ? '🔄 ยืนยันรีเซ็ต (15 ปุ่ม)'
          : 'Reset 15 Buttons',
      onConfirm: () => {
        const presetPatch = buildBarnhemDesignedCommandsPreset(kids, settings);
        onUpdateSettings({
          ...presetPatch,
          homeworkCurfewMins: DEFAULT_HOMEWORK_CURFEW_MINS,
        });
      },
    });
  };

  const handleAddCustomPenaltyPreset = () => {
    const clean = newPenaltyTextInput.trim().slice(0, 120);
    if (!clean) return;
    const nextPresets = Array.from(new Set([...customPenaltyPresets, clean])).slice(0, 30);
    onUpdateSettings({ customPenaltyPresets: nextPresets });
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            penaltyPreset: clean,
            penaltyNote: clean,
          }
        : prev
    );
    setNewPenaltyTextInput('');
    setAddingPenaltyText(false);
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;

    const cleanTitle = draft.titleTh.trim().slice(0, 60);
    if (!cleanTitle) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'กรุณาระบุชื่อปุ่มคำสั่ง' : 'Button Title Required',
        message:
          lang === 'th'
            ? 'กรุณาพิมพ์ชื่อปุ่มคำสั่งก่อนบันทึกค่ะ'
            : 'Please enter a button name before saving.',
        tone: 'yellow',
      });
      return;
    }

    const startMins = parseHHMMToMins(draft.startHHMM, 6 * 60);
    const endMins = parseHHMMToMins(draft.endHHMM, 23 * 60 + 59);
    const deadlineMins = parseHHMMToMins(draft.deadlineHHMM, endMins);
    const earlyGraceMins = Math.max(0, Math.min(120, Math.round(Number(draft.earlyGraceMins) || 0)));
    const rewardStars = Math.max(0, Math.min(50, Math.round(Number(draft.rewardStars) || 0)));
    const cleanEmoji = draft.emoji.trim() || (draft.commandType === 'penalty' ? '⚖️' : '⚡');
    const cleanDesc = draft.descriptionTh.trim().slice(0, 140);
    const cleanPenaltyNote = draft.penaltyNote.trim().slice(0, 120);

    const allKidIds = kids.map((k) => k.id);
    const selectedSet = new Set(draft.allowedKidIds);
    const isAllKidsSelected =
      allKidIds.length > 0 && allKidIds.every((id) => selectedSet.has(id));

    const nextPermRule: CommandAccessRule = {
      phoneFilter: 'all',
      restrictToKidIds: !isAllKidsSelected,
      allowedKidIds: isAllKidsSelected ? allKidIds : draft.allowedKidIds,
      authMode: draft.authMode,
    };

    const normalizedDaySchedule = normalizeCommandDaySchedule(draft.daySchedule, {
      scope: 'all_days',
    });
    if (
      normalizedDaySchedule.scope === 'custom_days' &&
      (!normalizedDaySchedule.daysOfWeek || normalizedDaySchedule.daysOfWeek.length === 0) &&
      !normalizedDaySchedule.includePublicHoliday
    ) {
      onShowAlert({
        icon: '📅',
        title: lang === 'th' ? 'กรุณาเลือกอย่างน้อย 1 วัน' : 'Select at Least 1 Day',
        message:
          lang === 'th'
            ? 'คุณเลือกโหมด "เลือกรายวันเอง" กรุณาติ๊กเลือกอย่างน้อย 1 วัน (หรือเลือกวันหยุดนักขัตฤกษ์) ก่อนบันทึกค่ะ'
            : 'Please pick at least 1 day or public holiday before saving.',
        tone: 'yellow',
      });
      return;
    }

    if (draft.mode === 'edit' && draft.isCore && draft.targetId) {
      const actionId = draft.targetId as HomeQuickActionId;
      const prevSlot = settings.timedCommandSchedule?.[actionId];
      const nextSchedule: Record<string, TimedScheduleSlot> = {
        ...(settings.timedCommandSchedule ?? {}),
        [actionId]: {
          ...(prevSlot ?? {}),
          startMins,
          endMins,
          earlyGraceMins,
          deadlineMins,
          emoji: cleanEmoji,
          titleTh: cleanTitle,
          titleEn: cleanTitle,
          descriptionTh: cleanDesc,
          descriptionEn: cleanDesc,
          rewardStars,
          penaltyPreset: draft.penaltyPreset,
          penaltyNote: cleanPenaltyNote,
          commandType: draft.commandType,
          daySchedule: normalizedDaySchedule,
          enabled: draft.enabled,
          hidden: false,
        },
      };
      const nextPerms: Record<string, CommandAccessRule> = {
        ...(settings.commandPermissions ?? {}),
        [actionId]: nextPermRule,
      };
      onUpdateSettings({
        timedCommandSchedule: nextSchedule,
        commandPermissions: nextPerms,
      });
      closeDraftModal();
      return;
    }

    if (draft.mode === 'create' && customCommands.length >= 20) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'เพิ่มคีย์ลัดครบ 20 ปุ่มแล้ว' : 'Custom Limit Reached (20)',
        message:
          lang === 'th'
            ? 'กรุณาลบปุ่มคำสั่งเดิมที่ไม่ใช้แล้วก่อนเพิ่มปุ่มใหม่ค่ะ'
            : 'Please delete an unused custom command before adding more.',
        tone: 'yellow',
      });
      return;
    }

    const cmdId =
      draft.mode === 'edit' && draft.targetId
        ? draft.targetId
        : `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

    const builtCustom: CustomQuickCommand = {
      id: cmdId,
      emoji: cleanEmoji,
      titleTh: cleanTitle,
      titleEn: cleanTitle,
      descriptionTh: cleanDesc,
      descriptionEn: cleanDesc,
      kind:
        draft.commandType === 'penalty'
          ? 'penalty'
          : draft.customKind === 'homework_permission'
          ? 'homework_permission'
          : 'custom_checkin',
      alwaysOpen: false,
      startMins,
      endMins,
      earlyGraceMins,
      deadlineMins,
      starsDelta: rewardStars,
      penaltyPreset: draft.penaltyPreset,
      penaltyNote: cleanPenaltyNote,
      daySchedule: normalizedDaySchedule,
      enabled: draft.enabled,
      defaultNote: draft.defaultNote || cleanDesc,
    };

    const nextCustoms = (
      draft.mode === 'edit'
        ? customCommands.map((c) => (c.id === cmdId ? builtCustom : c))
        : [...customCommands, builtCustom]
    ).sort(compareLoginCommandsByTime);

    const nextPerms: Record<string, CommandAccessRule> = {
      ...(settings.commandPermissions ?? {}),
      [cmdId]: nextPermRule,
    };

    onUpdateSettings({
      customQuickCommands: nextCustoms.slice(0, 20),
      commandPermissions: nextPerms,
    });
    closeDraftModal();
  };

  return (
    <>
      {!directModalOnly && (
        <section className="no-print rounded-[28px] border-2 border-[#C8B7EB] bg-[#FFFDF9] p-4 sm:p-5 pastel-shadow space-y-4">
        {/* Card Header matching Screenshot 3 */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#3D322C] flex items-center gap-2">
              <span aria-hidden="true">🎛️</span>
              <span>
                {lang === 'th'
                  ? `ตั้งค่าปุ่มคำสั่งหน้าล็อคอิน (${unifiedCommands.length} ปุ่ม)`
                  : `Login Command Buttons (${unifiedCommands.length})`}
              </span>
            </h3>
            <p className="text-xs text-[#6E5C52] mt-0.5">
              {lang === 'th'
                ? 'กำหนดชื่อปุ่ม · รายละเอียด · เวลาเปิด-ปิด · กดก่อนเวลา · เส้นตาย · บทลงโทษ · และเลือกรายชื่อน้องที่มีสิทธิ์กด'
                : 'Configure button labels, descriptions, windows, early grace, deadlines, penalties & eligible kids.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canImport && (
              <button
                type="button"
                onClick={handleApplyDesigned15Preset}
                className="rounded-xl border border-[#8FD4C6] bg-[#D9F6EE] hover:bg-[#C3EFE3] px-3 py-2 text-xs font-extrabold text-[#0F4C42] cursor-pointer transition-colors"
              >
                ✨ {lang === 'th' ? 'โหลดชุด 15 ปุ่มล่าสุด' : 'Load 15-Command Preset'}
              </button>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="rounded-xl border border-[#8FD4C6] bg-[#E8FAF6] hover:bg-[#D2F3EB] px-3 py-2 text-xs font-extrabold text-[#114A42] cursor-pointer transition-colors"
            >
              📊 {lang === 'th' ? 'ส่งออก Excel' : 'Export Excel'}
            </button>
            {canImport && (
              <button
                type="button"
                onClick={() => {
                  setImportParsed(null);
                  setImportFileName('');
                  setReplaceCustomCommands(false);
                  setImportModalOpen(true);
                }}
                className="rounded-xl border border-[#BFA8E6] bg-[#F2EBFC] hover:bg-[#E5D9FA] px-3 py-2 text-xs font-extrabold text-[#3E2B63] cursor-pointer transition-colors"
              >
                📥 {lang === 'th' ? 'นำเข้าจาก Excel ทีเดียว' : 'Bulk Import Excel'}
              </button>
            )}
            <button
              type="button"
              onClick={openAutoReturnRuleModal}
              className="rounded-xl border border-[#E7C67D] bg-[#FFF4DF] hover:bg-[#FFE9C2] px-3 py-2 text-xs font-extrabold text-[#6E4905] cursor-pointer transition-colors"
            >
              ⏰ {lang === 'th' ? 'ตั้งค่าคืนมือถือ (21:00)' : 'Auto Phone Curfew (21:00)'}
            </button>
            <button
              type="button"
              onClick={handleResetWeekendCommands}
              className="rounded-xl border border-[#7ED3C0] bg-[#EDFBF7] hover:bg-[#D8F6EE] px-3 py-2 text-xs font-extrabold text-[#114A42] cursor-pointer transition-colors"
            >
              🧹 {lang === 'th' ? 'ล้างคำสั่งเสาร์–อาทิตย์' : 'Reset Weekend'}
            </button>
            <button
              type="button"
              onClick={handleResetStandardButtons}
              className="rounded-xl border border-[#DDD0C0] bg-white hover:bg-[#FAF5EF] px-3 py-2 text-xs font-bold text-[#3D322C] cursor-pointer transition-colors"
            >
              🔄 {lang === 'th' ? `รีเซ็ตปุ่มมาตรฐาน (${HOME_QUICK_ACTIONS.length} ปุ่ม)` : `Reset Standard (${HOME_QUICK_ACTIONS.length})`}
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('penalty')}
              className="rounded-xl border border-[#F3B7C0] bg-[#FFE8EE] hover:bg-[#FFD6E0] px-3.5 py-2 text-xs font-extrabold text-[#7D1D36] cursor-pointer transition-colors"
            >
              + ⚖️ {lang === 'th' ? 'เพิ่มปุ่มบทลงโทษ' : 'Add Penalty Button'}
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('routine')}
              className="rounded-xl border border-[#7ED3C0] bg-[#D9F6EE] hover:bg-[#C3EFE3] px-3.5 py-2 text-xs font-extrabold text-[#0F4C42] cursor-pointer transition-colors"
            >
              + {lang === 'th' ? 'เพิ่มปุ่มคำสั่งใหม่' : 'Add New Command'}
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="h-9 w-9 rounded-full bg-[#FADADD] hover:bg-[#F7C7CD] text-[#3D322C] font-bold cursor-pointer flex items-center justify-center shrink-0"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Zone Switcher Tabs (แยกโซนวันไปโรงเรียน / วันเสาร์ Free Day / วันหยุด) */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#EFE5D9] pb-3">
          {(
            [
              {
                id: 'all' as const,
                icon: '📋',
                labelTh: `ทั้งหมด (แบ่งโซน · ${zoneCounts.all})`,
                labelEn: `All Zones (${zoneCounts.all})`,
                activeCls: 'border-[#3D322C] bg-[#3D322C] text-white',
              },
              {
                id: 'school' as const,
                icon: '🏫',
                labelTh: `วันไปโรงเรียน จ–ศ (${zoneCounts.school})`,
                labelEn: `School Days (${zoneCounts.school})`,
                activeCls: 'border-[#1F4E78] bg-[#E8F4FC] text-[#1F4E78]',
              },
              {
                id: 'friday' as const,
                icon: '🎈',
                labelTh: `วันเสาร์ Free Day (${zoneCounts.friday})`,
                labelEn: `Saturday Free Day (${zoneCounts.friday})`,
                activeCls: 'border-[#8E1B4C] bg-[#FFF0F6] text-[#8E1B4C]',
              },
              {
                id: 'holiday' as const,
                icon: '☀️',
                labelTh: `วันหยุด ส–อา/นักขัตฤกษ์ (${zoneCounts.holiday})`,
                labelEn: `Weekends & Holidays (${zoneCounts.holiday})`,
                activeCls: 'border-[#7A5411] bg-[#FFF6DF] text-[#7A5411]',
              },
            ] as const
          ).map((tab) => {
            const active = activeZoneTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveZoneTab(tab.id)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold cursor-pointer transition-colors ${
                  active
                    ? tab.activeCls
                    : 'border-[#E6DCD2] bg-white hover:bg-[#FAF5EF] text-[#5E4E45]'
                }`}
              >
                {tab.icon} {lang === 'th' ? tab.labelTh : tab.labelEn}
              </button>
            );
          })}
        </div>

        {/* Helper card renderer */}
        {(() => {
          const renderCommandCard = (
            item: UnifiedLoginCommandItem,
            previewMode?: CommandZoneFilter
          ) => {
            const isPenalty = item.commandType === 'penalty';
            const authMeta = getCommandAuthModeMeta(item.authMode, lang);
            const penaltySummary = getPenaltySummaryText(
              item.penaltyPreset,
              item.penaltyNote,
              lang
            );
            const dayBadge = formatCommandDayScheduleBadge(item.daySchedule, lang);
            const satPreview =
              previewMode === 'holiday' && item.isCore
                ? saturdayPreviewMap.get(item.id as HomeQuickActionId)
                : undefined;
            const sunPreview =
              previewMode === 'holiday' && item.isCore
                ? sundayPreviewMap.get(item.id as HomeQuickActionId)
                : undefined;
            const friPreview =
              previewMode === 'friday' && item.isCore
                ? fridayPreviewMap.get(item.id as HomeQuickActionId)
                : undefined;

            const shownEmoji = friPreview?.emoji ?? satPreview?.emoji ?? item.emoji;
            const shownTitleTh = friPreview?.titleTh ?? satPreview?.titleTh ?? item.titleTh;
            const shownTitleEn = friPreview?.titleEn ?? satPreview?.titleEn ?? item.titleEn;
            const shownDescTh =
              friPreview?.descriptionTh ?? satPreview?.descriptionTh ?? item.descriptionTh;
            const shownDescEn =
              friPreview?.descriptionEn ?? satPreview?.descriptionEn ?? item.descriptionEn;
            const shownStart = friPreview?.startMins ?? satPreview?.startMins ?? item.startMins;
            const shownEnd = friPreview?.endMins ?? satPreview?.endMins ?? item.endMins;
            const shownGrace =
              friPreview?.earlyGraceMins ?? satPreview?.earlyGraceMins ?? item.earlyGraceMins;
            const shownDeadline =
              friPreview?.deadlineMins ?? satPreview?.deadlineMins ?? item.deadlineMins;

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-3.5 sm:p-4 space-y-1.5 transition-all ${
                  isPenalty
                    ? 'border-[#F0B8C3] bg-[#FFF8FA]'
                    : 'border-[#E7DACB] bg-white'
                } ${!item.enabled ? 'opacity-65' : ''}`}
              >
                {/* Row 1: Title + Badges + Controls */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="text-base shrink-0">{shownEmoji}</span>
                    <span className="text-sm font-extrabold text-[#3D322C] truncate">
                      {lang === 'th' ? shownTitleTh : shownTitleEn}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold shrink-0 ${dayBadge.toneClass}`}
                    >
                      {dayBadge.icon} {dayBadge.label}
                    </span>
                    {isPenalty && (
                      <span className="rounded-md bg-[#FFE4EC] border border-[#F3B7C0] px-2 py-0.5 text-[10px] font-extrabold text-[#8B1D36] shrink-0">
                        {lang === 'th' ? 'บทลงโทษ' : 'Penalty'}
                      </span>
                    )}
                    <span className="rounded-md bg-[#FFF2C2] border border-[#F0D983] px-2 py-0.5 text-[10px] font-extrabold text-[#6E4F05] shrink-0 tabular-nums">
                      👥 ({item.eligibleKidIds.length}/{kids.length})
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="inline-flex items-center gap-1 text-xs font-extrabold text-[#3D322C] cursor-pointer select-none mr-1">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) => handleToggleItemEnabled(item, e.target.checked)}
                        className="h-4 w-4 accent-[#2F2824] rounded cursor-pointer"
                      />
                      <span>{lang === 'th' ? 'เปิด' : 'On'}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="rounded-lg border border-[#BBDDF2] bg-[#E8F4FC] hover:bg-[#D5ECFA] px-2.5 py-1 text-[11px] font-extrabold text-[#1F4E78] cursor-pointer transition-colors"
                    >
                      ✏️ {lang === 'th' ? 'แก้ไข' : 'Edit'}
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item)}
                        title={lang === 'th' ? 'ลบปุ่มนี้' : 'Delete'}
                        className="rounded-lg border border-[#F3C5CE] bg-[#FFEFF3] hover:bg-[#FADADD] px-2 py-1 text-[11px] font-bold text-[#8B1D36] cursor-pointer transition-colors"
                      >
                        🗑️
                      </button>
                    )}
                  </div>
                </div>

                {/* Row 2: Description */}
                {shownDescTh && (
                  <p className="text-xs text-[#6E5C52] leading-snug whitespace-pre-line">
                    {lang === 'th' ? shownDescTh : shownDescEn}
                  </p>
                )}

                {/* Row 3: Timing details */}
                <div className="text-[11px] text-[#6E5C52] tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
                  <span>
                    ⏰ {minsToHHMM(shownStart)}–{minsToHHMM(shownEnd)}{' '}
                    {lang === 'th' ? 'น.' : ''}
                  </span>
                  <span>·</span>
                  <span>
                    {lang === 'th'
                      ? `กดก่อนเวลา ${shownGrace} น.`
                      : `Early ${shownGrace}m`}
                  </span>
                  <span>·</span>
                  <span className="font-extrabold text-[#9D174D]">
                    {lang === 'th'
                      ? `เส้นตาย ${minsToHHMM(shownDeadline)} น.`
                      : `Deadline ${minsToHHMM(shownDeadline)}`}
                  </span>
                </div>

                {/* Weekend variation preview when viewing Holiday tab */}
                {previewMode === 'holiday' &&
                  item.isCore &&
                  item.id === 'morning_school' &&
                  sunPreview && (
                    <div className="rounded-lg border border-[#EED08B] bg-[#FFFBEB] px-2.5 py-1 text-[10px] font-bold text-[#7A5411]">
                      ☀️{' '}
                      {lang === 'th'
                        ? `วันอาทิตย์/นักขัตฤกษ์: กดเช็คอินไม่เกิน 08:15 น. (อนุโลมถึง ${minsToHHMM(sunPreview.deadlineMins)} น.) · วันเสาร์เปิดตื่น 08:15–08:35 น. (อนุโลม 08:36 น.)`
                        : `Sunday/Holiday: by 08:15 (grace ${minsToHHMM(sunPreview.deadlineMins)}) · Saturday: 08:15–08:35 (grace 08:36)`}
                    </div>
                  )}

                {/* Row 4: Auth mode + Reward + Penalty summary */}
                <div className="text-[11px] text-[#5E4E45] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span className="font-semibold">
                    {authMeta.icon} {authMeta.shortLabel}
                  </span>
                  {item.rewardStars > 0 && (
                    <>
                      <span>·</span>
                      <span
                        className={`font-bold ${
                          isPenalty ? 'text-[#9D174D]' : 'text-[#8B5E00]'
                        }`}
                      >
                        {isPenalty ? `-${item.rewardStars} ⭐` : `+${item.rewardStars} ⭐`}
                      </span>
                    </>
                  )}
                  <span>·</span>
                  <span
                    className={
                      isPenalty
                        ? 'font-bold text-[#9D174D]'
                        : 'text-[#6E5C52]'
                    }
                  >
                    {penaltySummary}
                  </span>
                </div>

                {item.id === 'night_return_phone' && (
                  <div className="mt-1.5 rounded-xl border border-[#E7C67D] bg-[#FFF8EB] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#6E4905]">
                      🤖{' '}
                      {autoReturnRule.enabled
                        ? lang === 'th'
                          ? `อัตโนมัติ: ไม่ขอทำการบ้านคืนถึง ${minsToHHMM(autoReturnRule.noHomeworkDeadlineMins)} น. · ขอทำการบ้านถึง ${minsToHHMM(autoReturnRule.homeworkExtendedDeadlineMins)} น. (คืนเกินเวลาทั้งคู่ลงโทษทันที)`
                          : `Auto: No HW by ${minsToHHMM(autoReturnRule.noHomeworkDeadlineMins)} · HW by ${minsToHHMM(autoReturnRule.homeworkExtendedDeadlineMins)} (both penalized past deadline)`
                        : lang === 'th'
                        ? 'โหมดคำนวณอัตโนมัติปิดอยู่ (ใช้เส้นตายเดียว)'
                        : 'Auto-deadline rule disabled'}
                    </span>
                    <button
                      type="button"
                      onClick={openAutoReturnRuleModal}
                      className="rounded-lg border border-[#DEC07A] bg-white hover:bg-[#FFF0CE] px-2 py-0.5 text-[10px] font-extrabold text-[#6E4905] cursor-pointer shrink-0"
                    >
                      ⚙️ {lang === 'th' ? 'ตั้งค่าเพิ่มเติม' : 'Extra Settings'}
                    </button>
                  </div>
                )}
              </div>
            );
          };

          if (activeZoneTab !== 'all') {
            const zoneFiltered = unifiedCommands.filter((item) =>
              doesDayScheduleAppearInZone(item.daySchedule, activeZoneTab)
            );
            const zoneScopeToCreate: CommandDayScope =
              activeZoneTab === 'school'
                ? 'school_days'
                : activeZoneTab === 'friday'
                ? 'friday_freeday'
                : 'weekends_holidays';
            const bannerMeta =
              activeZoneTab === 'school'
                ? {
                    cls: 'border-[#BBDDF2] bg-[#F2F8FD] text-[#1F4E78]',
                    title:
                      lang === 'th'
                        ? '🏫 โซนวันไปโรงเรียน (จันทร์–ศุกร์)'
                        : '🏫 School Day Zone (Mon–Fri)',
                    desc:
                      lang === 'th'
                        ? 'รวมคำสั่งที่เปิดใช้งานในวันไปโรงเรียน จ–ศ (ทั้งคำสั่งเฉพาะวันเรียน และคำสั่งที่ใช้ทุกวัน)'
                        : 'Commands active on Mon–Fri school days.',
                    addLabel:
                      lang === 'th'
                        ? '+ เพิ่มปุ่มเฉพาะวันไปโรงเรียน (จ–ศ)'
                        : '+ Add School-Day Button',
                  }
                : activeZoneTab === 'friday'
                ? {
                    cls: 'border-[#F4C2D7] bg-[#FFF5FA] text-[#8E1B4C]',
                    title:
                      lang === 'th'
                        ? '🎈 โซนวันเสาร์ Free Day'
                        : '🎈 Saturday Free Day Zone',
                    desc:
                      lang === 'th'
                        ? 'วันเสาร์เก็บมือถือบ่าย 13:45–14:00 น. · รับมือถือ 18:15–20:00 น. (คืนวันเสาร์ไม่ต้องเก็บมือถือ)'
                        : 'Saturday stores phone 13:45–14:00 and picks up 18:15–20:00 (keep phone overnight).',
                    addLabel:
                      lang === 'th'
                        ? '+ เพิ่มปุ่มเฉพาะวันเสาร์ Free Day'
                        : '+ Add Saturday Free Day Button',
                  }
                : {
                    cls: 'border-[#EED08B] bg-[#FFF9EB] text-[#7A5411]',
                    title:
                      lang === 'th'
                        ? '☀️ โซนวันหยุด (เสาร์–อาทิตย์ & วันนักขัตฤกษ์)'
                        : '☀️ Weekend & Holiday Zone',
                    desc:
                      lang === 'th'
                        ? 'วันเสาร์เปิดตื่น 08:15–08:35 น. (อนุโลม 08:36) · วันอาทิตย์/นักขัตฤกษ์ ≤ 08:15 น. (อนุโลม 08:25) · กลับบ้านเสาร์–อาทิตย์ 12:00–18:00 น.'
                        : 'Saturday opens 08:15–08:35 (grace 08:36), Sunday/Holiday by 08:15 (grace 08:25).',
                    addLabel:
                      lang === 'th'
                        ? '+ เพิ่มปุ่มเฉพาะวันหยุด (ส–อา / นักขัตฤกษ์)'
                        : '+ Add Holiday Button',
                  };

            return (
              <div className="space-y-3">
                <div
                  className={`rounded-2xl border p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-2.5 ${bannerMeta.cls}`}
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold">{bannerMeta.title}</div>
                    <div className="text-[11px] opacity-85 mt-0.5">{bannerMeta.desc}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateModal('routine', zoneScopeToCreate)}
                    className="rounded-xl border border-current/25 bg-white hover:bg-white/80 px-3 py-1.5 text-xs font-extrabold cursor-pointer shrink-0"
                  >
                    {bannerMeta.addLabel}
                  </button>
                </div>

                {zoneFiltered.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#DFD2C3] bg-[#FAF6F0] px-4 py-6 text-center text-xs font-semibold text-[#7B695F]">
                    {lang === 'th'
                      ? 'ยังไม่มีคำสั่งในโซนนี้ กดปุ่ม "+ เพิ่มปุ่ม" ด้านบนเพื่อสร้างได้เลยค่ะ'
                      : 'No commands in this zone yet.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {zoneFiltered.map((item) => renderCommandCard(item, activeZoneTab))}
                  </div>
                )}
              </div>
            );
          }

          // 'all' view: Clearly separated Zone Sections
          const sections: Array<{
            key: string;
            scopeToCreate: CommandDayScope;
            titleTh: string;
            titleEn: string;
            subtitleTh: string;
            subtitleEn: string;
            containerCls: string;
            headerCls: string;
            addBtnLabelTh: string;
            addBtnLabelEn: string;
            items: UnifiedLoginCommandItem[];
          }> = [
            {
              key: 'school',
              scopeToCreate: 'school_days',
              titleTh: `🏫 โซนวันไปโรงเรียน จันทร์–ศุกร์ (${zoneGrouped.school.length})`,
              titleEn: `🏫 School Day Zone Mon–Fri (${zoneGrouped.school.length})`,
              subtitleTh: 'คำสั่งที่แสดงเฉพาะวันไปโรงเรียน จ–ศ (ไม่โผล่ไปปนในวันเสาร์–อาทิตย์ / นักขัตฤกษ์)',
              subtitleEn: 'Only visible on Mon–Fri school days.',
              containerCls: 'border-[#BBDDF2] bg-[#F5FAFF]',
              headerCls: 'text-[#1F4E78]',
              addBtnLabelTh: '+ เพิ่มปุ่มวันไปโรงเรียน',
              addBtnLabelEn: '+ Add School Button',
              items: zoneGrouped.school,
            },
            {
              key: 'holiday',
              scopeToCreate: 'weekends_holidays',
              titleTh: `☀️ โซนวันหยุด เสาร์–อาทิตย์ & นักขัตฤกษ์ (${zoneGrouped.holiday.length})`,
              titleEn: `☀️ Weekend & Holiday Zone (${zoneGrouped.holiday.length})`,
              subtitleTh:
                'ปุ่มที่ตั้งไว้เฉพาะวันหยุด · ระบบปรับเช็คอินตื่นเช้าวันเสาร์ 08:15–08:35 น. และวันอาทิตย์/นักขัตฤกษ์ ≤ 08:15 น. อัตโนมัติ',
              subtitleEn: 'Buttons exclusive to weekends & public holidays.',
              containerCls: 'border-[#EED08B] bg-[#FFFAF0]',
              headerCls: 'text-[#7A5411]',
              addBtnLabelTh: '+ เพิ่มปุ่มวันหยุด',
              addBtnLabelEn: '+ Add Holiday Button',
              items: zoneGrouped.holiday,
            },
            {
              key: 'friday',
              scopeToCreate: 'friday_freeday',
              titleTh: `🎈 โซนวันเสาร์ Free Day (${zoneGrouped.friday.length})`,
              titleEn: `🎈 Saturday Free Day Zone (${zoneGrouped.friday.length})`,
              subtitleTh:
                'วันเสาร์เก็บมือถือบ่าย 13:45–14:00 น. · รับมือถือ 18:15–20:00 น. (คืนวันเสาร์ไม่ต้องเก็บมือถือ)',
              subtitleEn: 'Saturday Free Day special buttons & schedule.',
              containerCls: 'border-[#F4C2D7] bg-[#FFF7FB]',
              headerCls: 'text-[#8E1B4C]',
              addBtnLabelTh: '+ เพิ่มปุ่มวันเสาร์ Free Day',
              addBtnLabelEn: '+ Add Saturday Free Day Button',
              items: zoneGrouped.friday,
            },
            {
              key: 'everyday',
              scopeToCreate: 'all_days',
              titleTh: `🌐 โซนคำสั่งที่ใช้ทุกวัน (ทั้งวันไปโรงเรียน & วันหยุด · ${zoneGrouped.everyday.length})`,
              titleEn: `🌐 Everyday Commands (School & Holiday · ${zoneGrouped.everyday.length})`,
              subtitleTh:
                'คำสั่งที่ใช้ร่วมกันทุกวัน (สามารถกด "✏️ แก้ไข" เพื่อเปลี่ยนให้เปิดเฉพาะวันไปโรงเรียน หรือเฉพาะวันหยุดได้ทุกปุ่มค่ะ)',
              subtitleEn: 'Shared commands active across weekdays & weekends.',
              containerCls: 'border-[#D9CCF0] bg-[#FAF7FF]',
              headerCls: 'text-[#4C2F82]',
              addBtnLabelTh: '+ เพิ่มปุ่มที่ใช้ทุกวัน',
              addBtnLabelEn: '+ Add Everyday Button',
              items: zoneGrouped.everyday,
            },
          ];

          return (
            <div className="space-y-4">
              {sections.map((sec) => (
                <div
                  key={sec.key}
                  className={`rounded-2xl border-2 p-3 sm:p-4 space-y-3 ${sec.containerCls}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className={`min-w-0 ${sec.headerCls}`}>
                      <div className="text-sm font-extrabold">
                        {lang === 'th' ? sec.titleTh : sec.titleEn}
                      </div>
                      <p className="text-[11px] opacity-85 mt-0.5">
                        {lang === 'th' ? sec.subtitleTh : sec.subtitleEn}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreateModal('routine', sec.scopeToCreate)}
                      className={`rounded-xl border border-current/25 bg-white hover:bg-white/80 px-3 py-1.5 text-xs font-extrabold cursor-pointer shrink-0 ${sec.headerCls}`}
                    >
                      {lang === 'th' ? sec.addBtnLabelTh : sec.addBtnLabelEn}
                    </button>
                  </div>

                  {sec.items.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-black/15 bg-white/70 px-3 py-3 text-center text-xs font-semibold text-[#7B695F]">
                      {lang === 'th'
                        ? 'ยังไม่มีปุ่มแยกเฉพาะโซนนี้ (สามารถสร้างใหม่หรือแก้ไขปุ่มที่มีอยู่ให้มาอยู่ในโซนนี้ได้ค่ะ)'
                        : 'No dedicated buttons in this zone yet.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {sec.items.map((item) => renderCommandCard(item))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })()}
        </section>
      )}

      {/* Add / Edit Command Button Modal matching Screenshots 1 & 2 */}
      {draft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#3D322C]/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={closeDraftModal}
        >
          <form
            onSubmit={handleSaveDraft}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-[28px] border-2 border-[#E6D5C3] bg-[#FFFDF9] shadow-2xl overflow-hidden"
          >
            {/* Scrollable Form Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* 1. Command Type Toggle */}
              <div className="rounded-2xl border border-[#EADCCB] bg-white p-3.5 space-y-2">
                <div className="text-xs font-extrabold text-[#3D322C]">
                  {lang === 'th' ? 'ประเภทปุ่มคำสั่ง' : 'Command Button Type'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              commandType: 'routine',
                              customKind:
                                prev.customKind === 'homework_permission'
                                  ? 'homework_permission'
                                  : 'custom_checkin',
                              rewardStars: prev.rewardStars || 5,
                            }
                          : prev
                      )
                    }
                    className={`rounded-xl border-2 px-3.5 py-2.5 text-xs font-extrabold text-left flex items-center gap-2 cursor-pointer transition-colors ${
                      draft.commandType === 'routine'
                        ? 'border-[#6ECAB6] bg-[#E3F8F3] text-[#0F4C42]'
                        : 'border-[#EAE0D5] bg-[#FAF7F2] text-[#7B695F] hover:bg-[#F3ECE3]'
                    }`}
                  >
                    <span>✅</span>
                    <span>
                      {lang === 'th'
                        ? 'คำสั่งกิจวัตร (เช็คอิน / รับดาว)'
                        : 'Routine Check-In (+Stars)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              commandType: 'penalty',
                              customKind: 'penalty',
                              rewardStars: 0,
                              authMode: 'staff_pin',
                              penaltyPreset:
                                prev.penaltyPreset === 'lock_after_deadline' ||
                                prev.penaltyPreset === 'no_fine_zero_stars'
                                  ? 'deduct_free_day'
                                  : prev.penaltyPreset,
                              penaltyNote:
                                prev.penaltyPreset === 'lock_after_deadline' ||
                                prev.penaltyPreset === 'no_fine_zero_stars'
                                  ? 'หัก Free Day 1 วัน'
                                  : prev.penaltyNote,
                            }
                          : prev
                      )
                    }
                    className={`rounded-xl border-2 px-3.5 py-2.5 text-xs font-extrabold text-left flex items-center gap-2 cursor-pointer transition-colors ${
                      draft.commandType === 'penalty'
                        ? 'border-[#F0A8B8] bg-[#FFE9EE] text-[#8B1D36]'
                        : 'border-[#EAE0D5] bg-[#FAF7F2] text-[#7B695F] hover:bg-[#F3ECE3]'
                    }`}
                  >
                    <span>⚖️</span>
                    <span>
                      {lang === 'th'
                        ? 'ปุ่มบทลงโทษ (บันทึกโทษทันทีเมื่อกด)'
                        : 'Penalty Button (Record Immediately)'}
                    </span>
                  </button>
                </div>
              </div>

              {/* 2. Emoji + Title + Description */}
              <div className="space-y-3">
                <div className="grid grid-cols-12 gap-3">
                  <div className="col-span-4 sm:col-span-3 space-y-1 relative">
                    <label className="block text-xs font-extrabold text-[#3D322C]">
                      {lang === 'th' ? 'อีโมจิ' : 'Emoji'}
                    </label>
                    <div className="flex items-center rounded-xl border border-[#DFD2C3] bg-white overflow-hidden focus-within:border-[#7CC6B8]">
                      <input
                        type="text"
                        value={draft.emoji}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev ? { ...prev, emoji: e.target.value.slice(0, 6) } : prev
                          )
                        }
                        className="w-full px-2 py-2.5 text-center text-lg bg-transparent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker((v) => !v)}
                        title={lang === 'th' ? 'เลือกอีโมจิด่วน' : 'Pick emoji'}
                        className="px-2 py-2.5 text-[11px] font-bold text-[#7B695F] hover:text-[#3D322C] hover:bg-[#FAF5EF] cursor-pointer shrink-0 border-l border-[#EFE5D9]"
                      >
                        ▾
                      </button>
                    </div>
                    {showEmojiPicker && (
                      <div className="absolute left-0 top-full mt-1.5 z-20 w-56 rounded-2xl border border-[#DFD2C3] bg-white p-2 shadow-xl grid grid-cols-8 gap-1">
                        {QUICK_EMOJI_CHOICES.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              setDraft((prev) => (prev ? { ...prev, emoji: em } : prev));
                              setShowEmojiPicker(false);
                            }}
                            className={`h-6 w-6 rounded-md text-sm flex items-center justify-center cursor-pointer transition-colors ${
                              draft.emoji === em
                                ? 'bg-[#D9F6EE] border border-[#6ECAB6]'
                                : 'hover:bg-[#FAF5EF]'
                            }`}
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="col-span-8 sm:col-span-9 space-y-1">
                    <label className="block text-xs font-extrabold text-[#3D322C]">
                      {lang === 'th' ? 'ชื่อปุ่มคำสั่ง *' : 'Button Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.titleTh}
                      onChange={(e) =>
                        setDraft((prev) => (prev ? { ...prev, titleTh: e.target.value } : prev))
                      }
                      placeholder={lang === 'th' ? 'เช่น มาขอรับมือถือ' : 'e.g., Morning Phone Pickup'}
                      className="w-full rounded-xl border border-[#DFD2C3] bg-white px-3.5 py-2.5 text-sm font-bold text-[#3D322C] focus:outline-none focus:border-[#7CC6B8]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-[#3D322C]">
                    {lang === 'th' ? 'รายละเอียดปุ่ม' : 'Description'}
                  </label>
                  <input
                    type="text"
                    value={draft.descriptionTh}
                    onChange={(e) =>
                      setDraft((prev) => (prev ? { ...prev, descriptionTh: e.target.value } : prev))
                    }
                    placeholder={
                      lang === 'th'
                        ? 'เช่น เช็คอินรับมือถือช่วงเช้าก่อนไปโรงเรียน / ฝึกงาน'
                        : 'Brief description shown on Creator dashboard'
                    }
                    className="w-full rounded-xl border border-[#DFD2C3] bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#3D322C] focus:outline-none focus:border-[#7CC6B8]"
                  />
                </div>
              </div>

              {/* 2.5 Day Schedule Selector (วันไปโรงเรียน / วันหยุด / เลือกรายวัน) */}
              <div className="rounded-2xl border border-[#C8B7EB] bg-[#FBF9FF] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-[#3E2B63]">
                    📅 {lang === 'th' ? 'วันที่เปิดใช้งานคำสั่ง (แบ่งโซนวันอัตโนมัติ)' : 'Active Days / Zone'}
                  </label>
                  <span className="text-[11px] font-bold text-[#5B4782]">
                    {formatCommandDayScheduleBadge(draft.daySchedule, lang).icon}{' '}
                    {formatCommandDayScheduleBadge(draft.daySchedule, lang).label}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        scope: 'all_days' as const,
                        icon: '🌐',
                        th: 'ทุกวัน',
                        en: 'Every Day',
                        activeCls: 'border-[#5B4782] bg-[#EFE9FB] text-[#3E2B63]',
                      },
                      {
                        scope: 'school_days' as const,
                        icon: '🏫',
                        th: 'วันไปโรงเรียน (จ–ศ)',
                        en: 'School Days (Mon–Fri)',
                        activeCls: 'border-[#1F4E78] bg-[#E8F4FC] text-[#1F4E78]',
                      },
                      {
                        scope: 'friday_freeday' as const,
                        icon: '🎈',
                        th: 'วันเสาร์ Free Day',
                        en: 'Saturday Free Day',
                        activeCls: 'border-[#8E1B4C] bg-[#FFF0F6] text-[#8E1B4C]',
                      },
                      {
                        scope: 'weekends_holidays' as const,
                        icon: '☀️',
                        th: 'วันหยุด (ส–อา/นักขัตฯ)',
                        en: 'Weekends & Holidays',
                        activeCls: 'border-[#8B5E00] bg-[#FFF6DF] text-[#7A5411]',
                      },
                      {
                        scope: 'custom_days' as const,
                        icon: '📅',
                        th: 'เลือกรายวันเอง',
                        en: 'Custom Days',
                        activeCls: 'border-[#0F4C42] bg-[#E3F8F3] text-[#0F4C42]',
                      },
                    ] as const
                  ).map((opt) => {
                    const selected = draft.daySchedule.scope === opt.scope;
                    return (
                      <button
                        key={opt.scope}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => {
                            if (!prev) return prev;
                            if (opt.scope === 'custom_days') {
                              return {
                                ...prev,
                                daySchedule: {
                                  scope: 'custom_days',
                                  daysOfWeek:
                                    prev.daySchedule.daysOfWeek && prev.daySchedule.daysOfWeek.length > 0
                                      ? prev.daySchedule.daysOfWeek
                                      : [1, 2, 3, 4, 5],
                                  includePublicHoliday: Boolean(
                                    prev.daySchedule.includePublicHoliday
                                  ),
                                },
                              };
                            }
                            return {
                              ...prev,
                              daySchedule: { scope: opt.scope },
                            };
                          })
                        }
                        className={`rounded-xl border-2 px-2.5 py-2 text-xs font-extrabold text-left flex items-center gap-1.5 cursor-pointer transition-colors ${
                          selected
                            ? opt.activeCls
                            : 'border-[#E6DCD2] bg-white text-[#5E4E45] hover:bg-[#FAF6F0]'
                        }`}
                      >
                        <span>{opt.icon}</span>
                        <span className="truncate">{lang === 'th' ? opt.th : opt.en}</span>
                      </button>
                    );
                  })}
                </div>

                {draft.daySchedule.scope === 'custom_days' && (
                  <div className="rounded-xl border border-[#DFD5F2] bg-white p-2.5 space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {DAY_PICKER_BUTTONS.map((d) => {
                        const checked = (draft.daySchedule.daysOfWeek ?? []).includes(d.day);
                        return (
                          <button
                            key={d.day}
                            type="button"
                            onClick={() =>
                              setDraft((prev) => {
                                if (!prev) return prev;
                                const curr = prev.daySchedule.daysOfWeek ?? [];
                                const exists = curr.includes(d.day);
                                const nextDays = exists
                                  ? curr.filter((x) => x !== d.day)
                                  : [...curr, d.day].sort((a, b) => a - b);
                                return {
                                  ...prev,
                                  daySchedule: {
                                    ...prev.daySchedule,
                                    scope: 'custom_days',
                                    daysOfWeek: nextDays,
                                  },
                                };
                              })
                            }
                            className={`min-w-[40px] rounded-lg border px-2.5 py-1.5 text-xs font-extrabold cursor-pointer transition-colors ${
                              checked
                                ? 'border-[#3E2B63] bg-[#3E2B63] text-white'
                                : 'border-[#DFD2C3] bg-[#FAF6F0] text-[#5E4E45] hover:bg-[#EFE7DC]'
                            }`}
                          >
                            {lang === 'th' ? d.th : d.en}
                          </button>
                        );
                      })}
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[#5B4782] cursor-pointer select-none pt-0.5">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.daySchedule.includePublicHoliday)}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  daySchedule: {
                                    ...prev.daySchedule,
                                    scope: 'custom_days',
                                    includePublicHoliday: e.target.checked,
                                  },
                                }
                              : prev
                          )
                        }
                        className="h-4 w-4 accent-[#3E2B63] rounded cursor-pointer"
                      />
                      <span>
                        🎉{' '}
                        {lang === 'th'
                          ? 'เปิดใช้งานในวันหยุดนักขัตฤกษ์ด้วย'
                          : 'Also active on Public Holidays'}
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* 3. Time Box with AM/PM Picker */}
              <div className="rounded-2xl border border-[#EADCCB] bg-white p-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-extrabold text-[#3D322C]">
                      {lang === 'th' ? 'เวลาเริ่มเปิด (AM / PM)' : 'Open Time (AM / PM)'}
                    </label>
                    <TimeAmPmInput
                      value={draft.startHHMM}
                      lang={lang}
                      onChange={(nextHHMM) =>
                        setDraft((prev) => (prev ? { ...prev, startHHMM: nextHHMM } : prev))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-extrabold text-[#3D322C]">
                      {lang === 'th' ? 'กดก่อนเวลา (นาที)' : 'Early Grace (min)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={draft.earlyGraceMins}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev ? { ...prev, earlyGraceMins: Number(e.target.value) } : prev
                        )
                      }
                      className="w-full rounded-xl border-2 border-[#A8D5EE] bg-white px-3 py-2 text-xs sm:text-sm font-extrabold tabular-nums text-[#3D322C] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-extrabold text-[#9D174D]">
                      {lang === 'th' ? 'เส้นตายห้ามเกินเวลา (AM / PM)' : 'Deadline (AM / PM)'}
                    </label>
                    <TimeAmPmInput
                      value={draft.deadlineHHMM}
                      tone="pink"
                      lang={lang}
                      onChange={(nextHHMM) =>
                        setDraft((prev) => (prev ? { ...prev, deadlineHHMM: nextHHMM } : prev))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-extrabold text-[#3D322C]">
                      {lang === 'th' ? 'เวลาปิดปุ่ม (AM / PM)' : 'Close Time (AM / PM)'}
                    </label>
                    <TimeAmPmInput
                      value={draft.endHHMM}
                      lang={lang}
                      onChange={(nextHHMM) =>
                        setDraft((prev) => (prev ? { ...prev, endHHMM: nextHHMM } : prev))
                      }
                    />
                  </div>
                </div>
              </div>

              {/* 4. Verification Mode & Reward Stars */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7 space-y-1">
                  <label className="block text-xs font-extrabold text-[#3D322C]">
                    {lang === 'th' ? 'รูปแบบการยืนยันปุ่ม' : 'Verification Mode'}
                  </label>
                  <select
                    value={draft.authMode}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, authMode: e.target.value as CommandAuthMode } : prev
                      )
                    }
                    className="w-full rounded-xl border border-[#DFD2C3] bg-white px-3 py-2.5 text-xs sm:text-sm font-bold text-[#3D322C]"
                  >
                    <option value="self_tap">
                      👆 {lang === 'th' ? 'กดชื่อได้เลย (ไม่ต้องใส่ PIN)' : 'Direct Name Tap (No PIN)'}
                    </option>
                    <option value="kid_pin">
                      🔑 {lang === 'th' ? 'น้องใส่ PIN เอง (4 หลัก)' : 'Kid Enters 4-Digit PIN'}
                    </option>
                    <option value="staff_pin">
                      🔐 {lang === 'th' ? 'พี่เลี้ยงใส่ PIN ยืนยัน' : 'Staff PIN Required'}
                    </option>
                  </select>
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="block text-xs font-extrabold text-[#3D322C]">
                    {draft.commandType === 'penalty'
                      ? lang === 'th'
                        ? 'หักดาวเมื่อบันทึกบทลงโทษ (⭐)'
                        : 'Stars Deducted on Penalty (⭐)'
                      : lang === 'th'
                      ? 'ดาวรางวัลเมื่อกดตรงเวลา (⭐)'
                      : 'On-Time Star Reward (⭐)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={draft.rewardStars}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, rewardStars: Number(e.target.value) } : prev
                      )
                    }
                    className="w-full rounded-xl border-2 border-[#E6D16C] bg-white px-3 py-2 text-sm font-extrabold tabular-nums text-[#3D322C]"
                  />
                </div>
              </div>

              {/* 5. Penalty Condition Section (Pink Border Card) */}
              <div className="rounded-2xl border border-[#F0B8C3] bg-[#FFF8FA] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-[#9D174D]">
                    {draft.commandType === 'penalty'
                      ? lang === 'th'
                        ? 'เงื่อนไขบทลงโทษเมื่อกดปุ่มนี้'
                        : 'Penalty Action When Pressed'
                      : lang === 'th'
                      ? 'เงื่อนไขบทลงโทษเมื่อเกินเส้นตาย'
                      : 'Penalty Rule Past Deadline'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingPenaltyText(true);
                      setNewPenaltyTextInput('');
                    }}
                    className="rounded-xl border border-[#DFC7CD] bg-white hover:bg-[#FFF0F4] px-3 py-1.5 text-[11px] font-extrabold text-[#3D322C] cursor-pointer transition-colors"
                  >
                    + {lang === 'th' ? 'เพิ่มข้อความคำสั่งในช่องนี้' : 'Add Custom Option Here'}
                  </button>
                </div>

                <select
                  value={draft.penaltyPreset}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__add_new__') {
                      setAddingPenaltyText(true);
                      setNewPenaltyTextInput('');
                      return;
                    }
                    const presetMeta = getPenaltyPresetMeta(val);
                    const nextNote = presetMeta
                      ? lang === 'th'
                        ? presetMeta.defaultNoteTh
                        : presetMeta.defaultNoteEn
                      : val;
                    setDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            penaltyPreset: val,
                            penaltyNote: nextNote,
                          }
                        : prev
                    );
                  }}
                  className="w-full rounded-xl border-2 border-[#3D322C]/75 bg-white px-3 py-2.5 text-xs sm:text-sm font-bold text-[#3D322C]"
                >
                  {PENALTY_PRESET_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.emoji} {lang === 'th' ? opt.labelTh : opt.labelEn}
                    </option>
                  ))}
                  {customPenaltyPresets.map((customText) => (
                    <option key={`custom-${customText}`} value={customText}>
                      ✨ {customText}
                    </option>
                  ))}
                  <option value="__add_new__">
                    ➕ {lang === 'th' ? 'เพิ่มข้อความคำสั่งใหม่...' : 'Add new command text...'}
                  </option>
                </select>

                {addingPenaltyText && (
                  <div className="rounded-xl border border-[#E7B5C2] bg-white p-2.5 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={newPenaltyTextInput}
                      onChange={(e) => setNewPenaltyTextInput(e.target.value)}
                      placeholder={
                        lang === 'th'
                          ? 'พิมพ์ข้อความบทลงโทษใหม่ เช่น งดดูทีวี 1 วัน...'
                          : 'Enter custom penalty option...'
                      }
                      className="flex-1 min-w-[180px] rounded-lg border border-[#DFD2C3] px-3 py-1.5 text-xs text-[#3D322C] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomPenaltyPreset}
                      className="rounded-lg bg-[#8B1D36] hover:bg-[#6E162A] text-white px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                    >
                      {lang === 'th' ? 'เพิ่มข้อความ' : 'Add'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingPenaltyText(false)}
                      className="rounded-lg border border-[#DDD0C0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#6E5C52] cursor-pointer"
                    >
                      {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
                    </button>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-[11px] font-extrabold text-[#3D322C]">
                    {lang === 'th' ? 'ข้อความอธิบายบทลงโทษ' : 'Penalty Description'}
                  </label>
                  <input
                    type="text"
                    value={draft.penaltyNote}
                    onChange={(e) =>
                      setDraft((prev) => (prev ? { ...prev, penaltyNote: e.target.value } : prev))
                    }
                    placeholder={lang === 'th' ? 'เช่น ล็อกเมื่อเลย 07:00 น.' : 'Penalty summary text'}
                    className="w-full rounded-xl border border-[#E6CFD4] bg-white px-3.5 py-2 text-xs sm:text-sm text-[#3D322C] focus:outline-none"
                  />
                </div>
              </div>

              {draft.targetId === 'night_return_phone' && (
                <div className="rounded-2xl border border-[#E7C67D] bg-[#FFF8EB] p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-extrabold text-[#6E4905]">
                      🤖 {lang === 'th' ? 'กติกาคำนวณอัตโนมัติ (ไม่ได้ขอทำการบ้าน 21:00 น.)' : 'Auto Rule (No Homework 21:00)'}
                    </div>
                    <div className="text-[11px] text-[#7B5D1E]">
                      {autoReturnRule.enabled
                        ? lang === 'th'
                          ? `เปิดอยู่: ไม่ได้ขอทำการบ้านคืนถึง ${minsToHHMM(autoReturnRule.noHomeworkDeadlineMins)} น. · ขอทำการบ้านแล้วคืนถึง ${minsToHHMM(autoReturnRule.homeworkExtendedDeadlineMins)} น.`
                          : `Active: No HW ${minsToHHMM(autoReturnRule.noHomeworkDeadlineMins)} · HW ${minsToHHMM(autoReturnRule.homeworkExtendedDeadlineMins)}`
                        : lang === 'th'
                        ? 'ปิดอยู่'
                        : 'Disabled'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeDraftModal();
                      openAutoReturnRuleModal();
                    }}
                    className="rounded-xl border border-[#D8B25D] bg-white hover:bg-[#FFF1D2] px-3 py-1.5 text-xs font-extrabold text-[#6E4905] cursor-pointer shrink-0"
                  >
                    ⚙️ {lang === 'th' ? 'ตั้งค่าเพิ่มเติม' : 'Configure Auto Rule'}
                  </button>
                </div>
              )}

              {/* 6. Kid Eligibility Picker */}
              <div className="rounded-2xl border border-[#EADCCB] bg-white p-3.5 space-y-2.5">
                <div className="text-xs font-extrabold text-[#3D322C]">
                  👥{' '}
                  {lang === 'th'
                    ? `เลือกรายชื่อน้องที่มีสิทธิ์กดปุ่มนี้ (${draft.allowedKidIds.length}/${kids.length} คน)`
                    : `Select Eligible Kids (${draft.allowedKidIds.length}/${kids.length})`}
                </div>

                {/* Quick Group Selector Buttons */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      label: lang === 'th' ? 'ทั้งหมด' : 'All',
                      onClick: () =>
                        setDraft((prev) =>
                          prev ? { ...prev, allowedKidIds: kids.map((k) => k.id) } : prev
                        ),
                    },
                    {
                      label: lang === 'th' ? 'กลุ่ม 1' : 'Group 1',
                      onClick: () =>
                        setDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                allowedKidIds: kids
                                  .filter((k) => k.group === 1)
                                  .map((k) => k.id),
                              }
                            : prev
                        ),
                    },
                    {
                      label: lang === 'th' ? 'กลุ่ม 2' : 'Group 2',
                      onClick: () =>
                        setDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                allowedKidIds: kids
                                  .filter((k) => k.group === 2)
                                  .map((k) => k.id),
                              }
                            : prev
                        ),
                    },
                    {
                      label: lang === 'th' ? 'กลุ่ม 3' : 'Group 3',
                      onClick: () =>
                        setDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                allowedKidIds: kids
                                  .filter((k) => k.group === 3)
                                  .map((k) => k.id),
                              }
                            : prev
                        ),
                    },
                    {
                      label: lang === 'th' ? 'กลุ่ม 2+3' : 'Group 2+3',
                      onClick: () =>
                        setDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                allowedKidIds: kids
                                  .filter((k) => k.group === 2 || k.group === 3)
                                  .map((k) => k.id),
                              }
                            : prev
                        ),
                    },
                    {
                      label: lang === 'th' ? 'ล้าง' : 'Clear',
                      onClick: () =>
                        setDraft((prev) => (prev ? { ...prev, allowedKidIds: [] } : prev)),
                    },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={btn.onClick}
                      className="rounded-lg border border-[#E2D6C8] bg-[#FAF6F0] hover:bg-[#EFE7DC] px-2.5 py-1 text-[11px] font-bold text-[#4E3F38] cursor-pointer transition-colors"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>

                {/* 3-Column Kid Checkboxes */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-0.5">
                  {kids.map((kid) => {
                    const checked = draft.allowedKidIds.includes(kid.id);
                    return (
                      <button
                        key={kid.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => {
                            if (!prev) return prev;
                            const exists = prev.allowedKidIds.includes(kid.id);
                            return {
                              ...prev,
                              allowedKidIds: exists
                                ? prev.allowedKidIds.filter((id) => id !== kid.id)
                                : [...prev.allowedKidIds, kid.id],
                            };
                          })
                        }
                        className={`rounded-xl border px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#6ECAB6] bg-[#E8FAF6] text-[#0F4C42]'
                            : 'border-[#E6DCD2] bg-white text-[#5E4E45] hover:bg-[#FAF6F0]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-4 w-4 rounded flex items-center justify-center text-[10px] font-extrabold shrink-0 border ${
                              checked
                                ? 'bg-[#2F2824] border-[#2F2824] text-white'
                                : 'bg-white border-[#B9ABA0] text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                          <span className="text-xs font-extrabold truncate">
                            {kid.emoji} {kid.nickname}
                          </span>
                        </span>
                        <span className="text-[10px] font-bold opacity-65 shrink-0">
                          {lang === 'th' ? `ก.${kid.group ?? 1}` : `G${kid.group ?? 1}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Sticky Modal Footer */}
            <div className="border-t border-[#EFE5D9] bg-[#FFFDF9] px-5 py-3.5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={closeDraftModal}
                className="rounded-xl border border-[#DFD2C3] bg-white hover:bg-[#FAF5EF] px-5 py-2.5 text-xs sm:text-sm font-extrabold text-[#4E3F38] cursor-pointer transition-colors"
              >
                {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#3D322C] hover:bg-[#2B221E] text-white px-5 py-2.5 text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
              >
                💾 {lang === 'th' ? 'บันทึกปุ่มคำสั่ง' : 'Save Command'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Extra Settings Modal: Auto Return Phone Curfew (Single Button Auto-Calculation) */}
      {autoReturnDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#3D322C]/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setAutoReturnDraft(null)}
        >
          <form
            onSubmit={handleSaveAutoReturnRule}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-[28px] border-2 border-[#E7C67D] bg-[#FFFDF9] shadow-2xl overflow-hidden"
          >
            <div className="border-b border-[#EFE5D9] bg-[#FFF8EB] px-5 py-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#5E3E04] flex items-center gap-2">
                  <span>⏰</span>
                  <span>
                    {lang === 'th'
                      ? 'ตั้งค่าเพิ่มเติม: คำนวณคืนมือถืออัตโนมัติ (ปุ่มเดียว 🌙 คืนมือถือ)'
                      : 'Extra Settings: Auto Return Phone Curfew'}
                  </span>
                </h3>
                <p className="text-xs text-[#7B5D1E] mt-0.5">
                  {lang === 'th'
                    ? 'ใช้ปุ่ม "🌙 คืนมือถือ" ปุ่มเดียวหน้าล็อคอิน แล้วให้ระบบคำนวณเส้นตายและบทลงโทษอัตโนมัติตามการกดขอทำการบ้านค่ะ'
                    : 'Use one "Return Phone" button and let the system auto-calculate each child’s deadline and penalty.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAutoReturnDraft(null)}
                className="h-9 w-9 rounded-full bg-[#FADADD] hover:bg-[#F7C7CD] text-[#3D322C] font-bold cursor-pointer shrink-0"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Toggle ON/OFF */}
              <label className="rounded-2xl border border-[#EADCCB] bg-white p-3.5 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#3D322C]">
                    🤖 {lang === 'th' ? 'เปิดคำนวณเวลาคืนมือถืออัตโนมัติ' : 'Enable Auto Curfew Calculation'}
                  </div>
                  <div className="text-[11px] text-[#6E5C52] mt-0.5">
                    {lang === 'th'
                      ? 'ถ้ารายชื่อที่กำหนดไม่ได้กด "ขออนุญาตทำการบ้าน" ตามเวลา → เล่นได้ถึง 21:00 น. และถ้าคืนหลัง 21:00 น. จะลงโทษทันที'
                      : 'If target kids did not request homework in time, limit them to 21:00 and penalize immediately past 21:00.'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoReturnDraft.enabled}
                  onChange={(e) =>
                    setAutoReturnDraft((prev) =>
                      prev ? { ...prev, enabled: e.target.checked } : prev
                    )
                  }
                  className="h-5 w-5 accent-[#3D322C] cursor-pointer shrink-0"
                />
              </label>

              {/* Time Settings */}
              <div className="rounded-2xl border border-[#EADCCB] bg-white p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-[#9D174D]">
                    ⏰ {lang === 'th' ? 'ไม่ได้กดขอทำการบ้าน → เล่นได้ถึง (AM / PM)' : 'No Homework Deadline'}
                  </label>
                  <TimeAmPmInput
                    value={autoReturnDraft.noHomeworkDeadlineHHMM}
                    tone="pink"
                    lang={lang}
                    onChange={(nextHHMM) =>
                      setAutoReturnDraft((prev) =>
                        prev ? { ...prev, noHomeworkDeadlineHHMM: nextHHMM } : prev
                      )
                    }
                  />
                  <p className="text-[11px] text-[#6E5C52]">
                    {lang === 'th'
                      ? 'คืนภายในเวลานี้รับดาวตรงเวลา · คืนหลังเวลานี้ลงโทษทันที'
                      : 'On time until this clock; immediate penalty afterwards.'}
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-extrabold text-[#0F4C42]">
                    📝 {lang === 'th' ? 'กดขอทำการบ้านแล้ว → ต่อเวลาคืนได้ถึง (AM / PM)' : 'With Homework Deadline'}
                  </label>
                  <TimeAmPmInput
                    value={autoReturnDraft.homeworkExtendedDeadlineHHMM}
                    tone="mint"
                    lang={lang}
                    onChange={(nextHHMM) =>
                      setAutoReturnDraft((prev) =>
                        prev
                          ? { ...prev, homeworkExtendedDeadlineHHMM: nextHHMM }
                          : prev
                      )
                    }
                  />
                  <p className="text-[11px] text-[#6E5C52]">
                    {lang === 'th'
                      ? 'สำหรับน้องที่กด "ขออนุญาตทำการบ้าน" ตามเวลาแล้ว'
                      : 'Applies when homework permission was registered today.'}
                  </p>
                </div>
              </div>

              {/* Penalty when past 21:00 without homework registration */}
              <div className="rounded-2xl border border-[#F0B8C3] bg-[#FFF8FA] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-[#9D174D]">
                    ⚖️{' '}
                    {lang === 'th'
                      ? `บทลงโทษทันทีเมื่อคืนหลัง ${autoReturnDraft.noHomeworkDeadlineHHMM} น. / ${formatHHMMAs12Hour(autoReturnDraft.noHomeworkDeadlineHHMM)} (กรณีไม่ได้ขอทำการบ้าน)`
                      : `Immediate Penalty Past ${formatHHMMAs12Hour(autoReturnDraft.noHomeworkDeadlineHHMM)} (No Homework)`}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingAutoPenaltyTarget('no_hw');
                      setNewAutoPenaltyTextInput('');
                    }}
                    className="rounded-xl border border-[#DFC7CD] bg-white hover:bg-[#FFF0F4] px-3 py-1 text-[11px] font-extrabold text-[#3D322C] cursor-pointer"
                  >
                    + {lang === 'th' ? 'เพิ่มข้อความคำสั่ง' : 'Add Option'}
                  </button>
                </div>

                <select
                  value={autoReturnDraft.noHomeworkPenaltyPreset}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__add_new__') {
                      setAddingAutoPenaltyTarget('no_hw');
                      setNewAutoPenaltyTextInput('');
                      return;
                    }
                    const presetMeta = getPenaltyPresetMeta(val);
                    const nextNote = presetMeta
                      ? lang === 'th'
                        ? presetMeta.defaultNoteTh
                        : presetMeta.defaultNoteEn
                      : val;
                    setAutoReturnDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            noHomeworkPenaltyPreset: val,
                            noHomeworkPenaltyNote: nextNote,
                          }
                        : prev
                    );
                  }}
                  className="w-full rounded-xl border-2 border-[#3D322C]/75 bg-white px-3 py-2.5 text-xs sm:text-sm font-bold text-[#3D322C]"
                >
                  {PENALTY_PRESET_OPTIONS.filter((opt) => opt.id !== 'lock_after_deadline').map(
                    (opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.emoji} {lang === 'th' ? opt.labelTh : opt.labelEn}
                      </option>
                    )
                  )}
                  {customPenaltyPresets.map((customText) => (
                    <option key={`auto-custom-${customText}`} value={customText}>
                      ✨ {customText}
                    </option>
                  ))}
                  <option value="__add_new__">
                    ➕ {lang === 'th' ? 'เพิ่มข้อความคำสั่งใหม่...' : 'Add new option...'}
                  </option>
                </select>

                {addingAutoPenaltyTarget === 'no_hw' && (
                  <div className="rounded-xl border border-[#E7B5C2] bg-white p-2.5 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={newAutoPenaltyTextInput}
                      onChange={(e) => setNewAutoPenaltyTextInput(e.target.value)}
                      placeholder={
                        lang === 'th'
                          ? 'พิมพ์ข้อความบทลงโทษใหม่...'
                          : 'Enter custom penalty...'
                      }
                      className="flex-1 min-w-[180px] rounded-lg border border-[#DFD2C3] px-3 py-1.5 text-xs text-[#3D322C] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddAutoCustomPenaltyPreset}
                      className="rounded-lg bg-[#8B1D36] hover:bg-[#6E162A] text-white px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                    >
                      {lang === 'th' ? 'เพิ่มข้อความ' : 'Add'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingAutoPenaltyTarget(null)}
                      className="rounded-lg border border-[#DDD0C0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#6E5C52] cursor-pointer"
                    >
                      {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
                    </button>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-[11px] font-extrabold text-[#3D322C]">
                    {lang === 'th' ? 'ข้อความอธิบายบทลงโทษ (กรณีไม่ได้ขอทำการบ้าน)' : 'Penalty Description (No Homework)'}
                  </label>
                  <input
                    type="text"
                    value={autoReturnDraft.noHomeworkPenaltyNote}
                    onChange={(e) =>
                      setAutoReturnDraft((prev) =>
                        prev ? { ...prev, noHomeworkPenaltyNote: e.target.value } : prev
                      )
                    }
                    className="w-full rounded-xl border border-[#E6CFD4] bg-white px-3.5 py-2 text-xs sm:text-sm text-[#3D322C]"
                  />
                </div>
              </div>

              {/* Penalty when past 22:45 WITH homework registration */}
              <div className="rounded-2xl border border-[#A5DFD3] bg-[#F2FCF9] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-[#0F4C42]">
                    ⚖️{' '}
                    {lang === 'th'
                      ? `บทลงโทษทันทีเมื่อคืนหลัง ${autoReturnDraft.homeworkExtendedDeadlineHHMM} น. (กรณีขอทำการบ้านไว้แล้ว)`
                      : `Immediate Penalty Past ${autoReturnDraft.homeworkExtendedDeadlineHHMM} (With Homework)`}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingAutoPenaltyTarget('hw_ext');
                      setNewAutoPenaltyTextInput('');
                    }}
                    className="rounded-xl border border-[#B9E2D9] bg-white hover:bg-[#E4F8F3] px-3 py-1 text-[11px] font-extrabold text-[#0F4C42] cursor-pointer"
                  >
                    + {lang === 'th' ? 'เพิ่มข้อความคำสั่ง' : 'Add Option'}
                  </button>
                </div>

                <select
                  value={autoReturnDraft.homeworkExtendedPenaltyPreset}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__add_new__') {
                      setAddingAutoPenaltyTarget('hw_ext');
                      setNewAutoPenaltyTextInput('');
                      return;
                    }
                    const presetMeta = getPenaltyPresetMeta(val);
                    const nextNote = presetMeta
                      ? lang === 'th'
                        ? presetMeta.defaultNoteTh
                        : presetMeta.defaultNoteEn
                      : val;
                    setAutoReturnDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            homeworkExtendedPenaltyPreset: val,
                            homeworkExtendedPenaltyNote: nextNote,
                          }
                        : prev
                    );
                  }}
                  className="w-full rounded-xl border-2 border-[#0F4C42]/60 bg-white px-3 py-2.5 text-xs sm:text-sm font-bold text-[#3D322C]"
                >
                  {PENALTY_PRESET_OPTIONS.filter((opt) => opt.id !== 'lock_after_deadline').map(
                    (opt) => (
                      <option key={`hw-${opt.id}`} value={opt.id}>
                        {opt.emoji} {lang === 'th' ? opt.labelTh : opt.labelEn}
                      </option>
                    )
                  )}
                  {customPenaltyPresets.map((customText) => (
                    <option key={`auto-hw-custom-${customText}`} value={customText}>
                      ✨ {customText}
                    </option>
                  ))}
                  <option value="__add_new__">
                    ➕ {lang === 'th' ? 'เพิ่มข้อความคำสั่งใหม่...' : 'Add new option...'}
                  </option>
                </select>

                {addingAutoPenaltyTarget === 'hw_ext' && (
                  <div className="rounded-xl border border-[#8FD4C6] bg-white p-2.5 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={newAutoPenaltyTextInput}
                      onChange={(e) => setNewAutoPenaltyTextInput(e.target.value)}
                      placeholder={
                        lang === 'th'
                          ? 'พิมพ์ข้อความบทลงโทษใหม่...'
                          : 'Enter custom penalty...'
                      }
                      className="flex-1 min-w-[180px] rounded-lg border border-[#DFD2C3] px-3 py-1.5 text-xs text-[#3D322C] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddAutoCustomPenaltyPreset}
                      className="rounded-lg bg-[#0F4C42] hover:bg-[#0A3830] text-white px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                    >
                      {lang === 'th' ? 'เพิ่มข้อความ' : 'Add'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingAutoPenaltyTarget(null)}
                      className="rounded-lg border border-[#DDD0C0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#6E5C52] cursor-pointer"
                    >
                      {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
                    </button>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-[11px] font-extrabold text-[#0F4C42]">
                    {lang === 'th' ? 'ข้อความอธิบายบทลงโทษ (กรณีขอทำการบ้านไว้แล้ว)' : 'Penalty Description (With Homework)'}
                  </label>
                  <input
                    type="text"
                    value={autoReturnDraft.homeworkExtendedPenaltyNote}
                    onChange={(e) =>
                      setAutoReturnDraft((prev) =>
                        prev ? { ...prev, homeworkExtendedPenaltyNote: e.target.value } : prev
                      )
                    }
                    className="w-full rounded-xl border border-[#A5DFD3] bg-white px-3.5 py-2 text-xs sm:text-sm text-[#3D322C]"
                  />
                </div>
              </div>

              {/* Target Kids Rule Mode */}
              <div className="rounded-2xl border border-[#EADCCB] bg-white p-4 space-y-3">
                <div className="text-xs font-extrabold text-[#3D322C]">
                  👥{' '}
                  {lang === 'th'
                    ? 'รายชื่อน้องที่เข้ากติกา "ต้องกดขอทำการบ้าน (ถ้าไม่ขอ คืนไม่เกิน 21:00 น.)"'
                    : 'Kids Subject to the Auto 21:00 No-Homework Rule'}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      id: 'match_homework_permission' as const,
                      th: '📝 ตามปุ่มขอทำการบ้าน',
                      en: 'Match HW Permission List',
                    },
                    {
                      id: 'all_eligible' as const,
                      th: '📱 ทุกคนที่กดคืนมือถือ',
                      en: 'All Return-Phone Kids',
                    },
                    {
                      id: 'custom_kids' as const,
                      th: '🎯 เลือกรายชื่อเอง',
                      en: 'Select Specific Kids',
                    },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setAutoReturnDraft((prev) =>
                          prev ? { ...prev, targetMode: m.id } : prev
                        )
                      }
                      className={`rounded-xl border-2 px-3 py-2 text-xs font-extrabold cursor-pointer transition-colors ${
                        autoReturnDraft.targetMode === m.id
                          ? 'border-[#6ECAB6] bg-[#E3F8F3] text-[#0F4C42]'
                          : 'border-[#EAE0D5] bg-[#FAF7F2] text-[#6E5C52] hover:bg-[#F3ECE3]'
                      }`}
                    >
                      {lang === 'th' ? m.th : m.en}
                    </button>
                  ))}
                </div>

                {autoReturnDraft.targetMode === 'custom_kids' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        {
                          label: lang === 'th' ? 'ทั้งหมด' : 'All',
                          ids: kids.map((k) => k.id),
                        },
                        {
                          label: lang === 'th' ? 'กลุ่ม 1' : 'Group 1',
                          ids: kids.filter((k) => k.group === 1).map((k) => k.id),
                        },
                        {
                          label: lang === 'th' ? 'กลุ่ม 2' : 'Group 2',
                          ids: kids.filter((k) => k.group === 2).map((k) => k.id),
                        },
                        {
                          label: lang === 'th' ? 'กลุ่ม 3' : 'Group 3',
                          ids: kids.filter((k) => k.group === 3).map((k) => k.id),
                        },
                        {
                          label: lang === 'th' ? 'กลุ่ม 2+3' : 'Group 2+3',
                          ids: kids
                            .filter((k) => k.group === 2 || k.group === 3)
                            .map((k) => k.id),
                        },
                        {
                          label: lang === 'th' ? 'ล้าง' : 'Clear',
                          ids: [] as string[],
                        },
                      ].map((btn) => (
                        <button
                          key={btn.label}
                          type="button"
                          onClick={() =>
                            setAutoReturnDraft((prev) =>
                              prev ? { ...prev, targetKidIds: btn.ids } : prev
                            )
                          }
                          className="rounded-lg border border-[#E2D6C8] bg-[#FAF6F0] hover:bg-[#EFE7DC] px-2.5 py-1 text-[11px] font-bold text-[#4E3F38] cursor-pointer"
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-0.5">
                      {kids.map((kid) => {
                        const checked = autoReturnDraft.targetKidIds.includes(kid.id);
                        return (
                          <button
                            key={kid.id}
                            type="button"
                            onClick={() =>
                              setAutoReturnDraft((prev) => {
                                if (!prev) return prev;
                                const exists = prev.targetKidIds.includes(kid.id);
                                return {
                                  ...prev,
                                  targetKidIds: exists
                                    ? prev.targetKidIds.filter((id) => id !== kid.id)
                                    : [...prev.targetKidIds, kid.id],
                                };
                              })
                            }
                            className={`rounded-xl border px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              checked
                                ? 'border-[#6ECAB6] bg-[#E8FAF6] text-[#0F4C42]'
                                : 'border-[#E6DCD2] bg-white text-[#5E4E45] hover:bg-[#FAF6F0]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className={`h-4 w-4 rounded flex items-center justify-center text-[10px] font-extrabold shrink-0 border ${
                                  checked
                                    ? 'bg-[#2F2824] border-[#2F2824] text-white'
                                    : 'bg-white border-[#B9ABA0] text-transparent'
                                }`}
                              >
                                ✓
                              </span>
                              <span className="text-xs font-extrabold truncate">
                                {kid.emoji} {kid.nickname}
                              </span>
                            </span>
                            <span className="text-[10px] font-bold opacity-65 shrink-0">
                              {lang === 'th' ? `ก.${kid.group ?? 1}` : `G${kid.group ?? 1}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-[#EFE5D9] bg-[#FFFDF9] px-5 py-3.5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAutoReturnDraft(null)}
                className="rounded-xl border border-[#DFD2C3] bg-white hover:bg-[#FAF5EF] px-5 py-2.5 text-xs sm:text-sm font-extrabold text-[#4E3F38] cursor-pointer"
              >
                {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#3D322C] hover:bg-[#2B221E] text-white px-5 py-2.5 text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                💾 {lang === 'th' ? 'บันทึกตั้งค่าเพิ่มเติม' : 'Save Extra Settings'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Excel Import Modal (Creator Only) */}
      {canImport && importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#3D322C]/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setImportModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-[28px] border-2 border-[#C8B7EB] bg-[#FFFDF9] shadow-2xl overflow-hidden"
          >
            <div className="border-b border-[#EFE5D9] bg-[#F7F2FF] px-5 py-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#3E2B63] flex items-center gap-2">
                  <span>📥</span>
                  <span>
                    {lang === 'th'
                      ? 'นำเข้าข้อมูลปุ่มคำสั่งจาก Excel ทีเดียว (สำหรับผู้สร้าง)'
                      : 'Bulk Import Command Buttons from Excel (Creator)'}
                  </span>
                </h3>
                <p className="text-xs text-[#5E4A80] mt-0.5">
                  {lang === 'th'
                    ? 'รองรับไฟล์ .xlsx, .xls และ .csv ที่ส่งออกจากหน้านี้ แก้ไขชื่อ เวลา โซนวัน และรายชื่อน้องใน Excel แล้วนำเข้าทีเดียวได้เลยค่ะ'
                    : 'Supports .xlsx, .xls, and .csv exported from this panel for one-click bulk updates.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="h-9 w-9 rounded-full bg-[#FADADD] hover:bg-[#F7C7CD] text-[#3D322C] font-bold cursor-pointer shrink-0"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Step 1: Download Template or Pick Excel File */}
              <div className="rounded-2xl border-2 border-dashed border-[#C8B7EB] bg-[#FBF9FF] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[#3E2B63]">
                    {importFileName
                      ? `📄 ไฟล์ที่เลือก: ${importFileName}`
                      : lang === 'th'
                      ? 'เลือกไฟล์ Excel (.xlsx / .csv) เพื่อตรวจสอบตัวอย่างก่อนบันทึก'
                      : 'Choose an Excel (.xlsx / .csv) file to preview before saving'}
                  </div>
                  <div className="text-[11px] text-[#6E5C52]">
                    {lang === 'th'
                      ? 'ระบบจะยังไม่บันทึกทับจนกว่าผู้สร้างจะตรวจสอบตารางตัวอย่างและกด "ยืนยันนำเข้าทั้งหมด"'
                      : 'Nothing is saved until you review the preview table and confirm.'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="rounded-xl border border-[#8FD4C6] bg-[#E8FAF6] hover:bg-[#D2F3EB] px-3 py-2 text-xs font-extrabold text-[#114A42] cursor-pointer"
                  >
                    📊 {lang === 'th' ? 'โหลดไฟล์ปัจจุบัน (.xlsx)' : 'Download Current (.xlsx)'}
                  </button>
                  <label className="rounded-xl bg-[#3E2B63] hover:bg-[#2E1F4B] text-white px-4 py-2 text-xs font-extrabold cursor-pointer transition-colors">
                    📂 {lang === 'th' ? 'เลือกไฟล์ Excel / CSV' : 'Choose Excel / CSV'}
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleImportFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Step 2: Errors / Warnings / Preview */}
              {importParsed && (
                <>
                  {importParsed.errors.length > 0 && (
                    <div className="rounded-2xl border border-[#E58AA0] bg-[#FFE8ED] p-3.5 space-y-1">
                      {importParsed.errors.map((err, idx) => (
                        <div key={idx} className="text-xs font-extrabold text-[#8B1D36]">
                          ❌ {err}
                        </div>
                      ))}
                    </div>
                  )}

                  {importParsed.warnings.length > 0 && (
                    <div className="rounded-2xl border border-[#E8C84A] bg-[#FFF8D8] p-3.5 space-y-1 max-h-32 overflow-y-auto">
                      <div className="text-xs font-extrabold text-[#5A4208]">
                        ⚠️ {lang === 'th' ? 'ข้อสังเกตระหว่างอ่านไฟล์:' : 'Import Warnings:'}
                      </div>
                      {importParsed.warnings.map((w, idx) => (
                        <div key={idx} className="text-[11px] text-[#6E5109]">
                          • {w}
                        </div>
                      ))}
                    </div>
                  )}

                  {importParsed.rows.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                        <span className="rounded-lg bg-[#E8FAF6] border border-[#8FD4C6] text-[#114A42] px-2.5 py-1">
                          📋 ทั้งหมด {importParsed.rows.length} ปุ่ม
                        </span>
                        <span className="rounded-lg bg-[#E8F4FC] border border-[#96C7EB] text-[#1F4E78] px-2.5 py-1">
                          มาตรฐาน {importParsed.coreCount} ปุ่ม
                        </span>
                        <span className="rounded-lg bg-[#FFF6DF] border border-[#E7C67D] text-[#7A5411] px-2.5 py-1">
                          สร้างเองอัปเดต {importParsed.customUpdateCount} · เพิ่มใหม่{' '}
                          {importParsed.customNewCount} ปุ่ม
                        </span>
                      </div>

                      <div className="rounded-2xl border border-[#EADCCB] bg-white overflow-hidden">
                        <div className="max-h-72 overflow-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="bg-[#FAF5EF] text-[#3D322C] sticky top-0 border-b border-[#EADCCB]">
                              <tr>
                                <th className="px-3 py-2 font-extrabold">ปุ่มคำสั่ง</th>
                                <th className="px-3 py-2 font-extrabold">โซนวัน</th>
                                <th className="px-3 py-2 font-extrabold">เวลา / เส้นตาย</th>
                                <th className="px-3 py-2 font-extrabold">วิธียืนยัน</th>
                                <th className="px-3 py-2 font-extrabold">ดาว</th>
                                <th className="px-3 py-2 font-extrabold">สิทธิ์น้อง</th>
                                <th className="px-3 py-2 font-extrabold">สถานะ</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F3ECE3]">
                              {importParsed.rows.map((r) => {
                                const badge = formatImportDayBadge(r.daySchedule, lang);
                                const authMeta = getCommandAuthModeMeta(r.authMode, lang);
                                return (
                                  <tr key={`${r.rowIndex}-${r.id}`} className="hover:bg-[#FFFBF6]">
                                    <td className="px-3 py-2">
                                      <div className="font-extrabold text-[#3D322C]">
                                        {r.emoji} {r.titleTh}
                                      </div>
                                      <div className="text-[10px] text-[#7A685E]">
                                        {r.isCore
                                          ? 'มาตรฐาน'
                                          : r.isNewCustom
                                          ? 'เพิ่มใหม่'
                                          : 'สร้างเอง'}
                                        {r.commandType === 'penalty' ? ' · บทลงโทษ' : ''}
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap font-bold text-[#4E3F38]">
                                      {badge}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap tabular-nums text-[#3D322C]">
                                      <div>
                                        {minsToHHMM(r.startMins)}–{minsToHHMM(r.endMins)} น.
                                      </div>
                                      <div className="text-[10px] text-[#9D174D] font-bold">
                                        เส้นตาย {minsToHHMM(r.deadlineMins)} น.
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-[11px] font-bold">
                                      {authMeta.icon} {authMeta.shortLabel}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap font-extrabold text-[#8B6508] tabular-nums">
                                      {r.commandType === 'penalty' ? '-' : `+${r.rewardStars} ⭐`}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap font-bold text-[#114A42]">
                                      {r.isAllKids
                                        ? `ทุกคน (${kids.length})`
                                        : `${r.allowedKidIds.length}/${kids.length} คน`}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                      <span
                                        className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                                          r.enabled
                                            ? 'bg-[#E6F9F2] text-[#0F4C42]'
                                            : 'bg-[#F5ECE2] text-[#7A685E]'
                                        }`}
                                      >
                                        {r.enabled ? 'เปิด' : 'ปิด'}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <label className="rounded-xl border border-[#EADCCB] bg-[#FAF6F0] px-3.5 py-2.5 flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={replaceCustomCommands}
                          onChange={(e) => setReplaceCustomCommands(e.target.checked)}
                          className="h-4 w-4 accent-[#3E2B63] cursor-pointer"
                        />
                        <span className="text-xs font-bold text-[#3D322C]">
                          🧹{' '}
                          {lang === 'th'
                            ? 'ตั้งค่าปุ่มสร้างเองทั้งหมดให้ตรงกับไฟล์นี้เท่านั้น (ลบปุ่มสร้างเองเดิมที่ไม่อยู่ในไฟล์)'
                            : 'Replace custom commands with this file only (remove unlisted custom buttons)'}
                        </span>
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="border-t border-[#EFE5D9] bg-[#FFFDF9] px-5 py-3.5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-xl border border-[#DFD2C3] bg-white hover:bg-[#FAF5EF] px-5 py-2.5 text-xs sm:text-sm font-extrabold text-[#4E3F38] cursor-pointer"
              >
                {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={
                  !importParsed ||
                  importParsed.rows.length === 0 ||
                  importParsed.errors.length > 0
                }
                onClick={handleConfirmBulkImport}
                className="rounded-xl bg-[#3E2B63] hover:bg-[#2E1F4B] disabled:opacity-45 disabled:cursor-not-allowed text-white px-5 py-2.5 text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
              >
                ✅{' '}
                {lang === 'th'
                  ? `ยืนยันนำเข้าทั้งหมด (${importParsed?.rows.length ?? 0} ปุ่ม)`
                  : `Confirm Bulk Import (${importParsed?.rows.length ?? 0})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
