import {
  AppSettings,
  CommandAuthMode,
  CommandDaySchedule,
  CommandDayScope,
  CommandPenaltyPresetId,
  CustomQuickCommand,
  Language,
  LoginCommandType,
  Member,
  SecretPoll,
} from '../types/barnhem';
import { applyMorningStreakOnTime } from './houseChores';
import { applyDailySchoolDeduction, getEconomyConfig, isKidAwayOnDate } from './piggyBank';
import { getDateKey, getMinutesOfDay, getTomorrowDateKey, isPublicHoliday } from './timeRules';

export interface KioskPenaltyAlert {
  kidNickname: string;
  kidEmoji?: string;
  headline: string;
  reasonLine: string;
  penaltyText: string;
  clockNote?: string;
}

export interface KioskResult {
  success: boolean;
  bannerTitle: string;
  bannerSubtitle: string;
  starsDelta: number;
  emoji: string;
  updatedKid?: Member;
  fineThb?: number;
  fineReason?: string;
  penaltyAlert?: KioskPenaltyAlert;
}

export function playKioskChime(success: boolean): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    const now = ctx.currentTime;
    if (success) {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else {
      osc.frequency.setValueAtTime(320, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.21);
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export function evaluateExpressKioskScan(
  kid: Member,
  now: Date,
  lang: Language,
  settings?: Partial<AppSettings>,
  isSickToday = false
): KioskResult {
  const mins = getMinutesOfDay(now);
  const eco = getEconomyConfig(settings);
  const earlyBonus = eco.early15MinBonusStars;

  const appendStarTx = (prev: Member, amount: number, reason: string, patch: Partial<Member>): Member => ({
    ...prev,
    ...patch,
    stars: Math.max(0, prev.stars + amount),
    starHistory: [
      {
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now.toISOString(),
        reason,
        amount,
      },
      ...prev.starHistory,
    ].slice(0, 60),
  });

  // 1) 05:00 – 06:45 น. -> ด่านกินข้าวเช้า (ก่อน 06:40 รับ +5 ⭐, มาก่อน 15 นาที <= 06:25 รับเพิ่มเบี้ยขยัน)
  if (mins >= 5 * 60 && mins <= 6 * 60 + 45) {
    if (kid.daily.breakfastChecked) {
      return {
        success: true,
        emoji: '🍚',
        starsDelta: 0,
        bannerTitle: lang === 'th' ? `น้อง${kid.nickname} ผ่านด่านกินข้าวเช้าแล้ว` : `${kid.nickname} already checked breakfast`,
        bannerSubtitle: lang === 'th' ? 'พร้อมสแกนคนถัดไปได้เลย' : 'Ready for next person',
      };
    }
    const onTime = mins < 6 * 60 + 40;
    const isEarly15 = onTime && mins <= 6 * 60 + 25 && earlyBonus > 0;
    const streakUpdate = onTime ? applyMorningStreakOnTime(kid, now) : null;
    const stars = (onTime ? 5 : 0) + (isEarly15 ? earlyBonus : 0) + (streakUpdate?.milestoneBonusStars ?? 0);
    const updated = appendStarTx(
      kid,
      stars,
      onTime
        ? `⚡ Kiosk: กินข้าวเช้าก่อน 06:40 น.${isEarly15 ? ` · มาก่อน 15 นาที (+${earlyBonus} ⭐ เบี้ยขยัน)` : ''}${streakUpdate?.streakTextTh ? ` (${streakUpdate.streakTextTh})` : ''}`
        : '⚡ Kiosk: กินข้าวเช้า (06:40-06:45 น.)',
      {
        avatar: { ...kid.avatar, outfitMode: 'uniform' },
        streak: streakUpdate ? streakUpdate.nextStreak : kid.streak,
        daily: { ...kid.daily, breakfastChecked: true },
      }
    );
    return {
      success: true,
      emoji: isEarly15 ? '🍚🌟' : '🍚',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} เช็คอินสำเร็จ ${stars > 0 ? `+${stars} ⭐` : '(0 ⭐)'}`
          : `${kid.nickname} Breakfast OK ${stars > 0 ? `+${stars} ⭐` : ''}`,
      bannerSubtitle:
        lang === 'th'
          ? `${isEarly15 ? `โบนัสมาก่อน 15 นาที +${earlyBonus} ⭐! · ` : ''}${streakUpdate?.streakTextTh ?? 'ผ่านด่านกินข้าวเช้าอัตโนมัติ (ใส่ชุดนักเรียนแล้ว)'}`
          : 'Auto Breakfast Check-in (School Uniform on)',
      updatedKid: updated,
    };
  }

  // 2) 06:46 – 08:00 น. -> ด่านขึ้นรถตู้ / กะเช้า (ไม่เกิน 07:01 รับ +10 ⭐, เพดานสายวันไปโรงเรียนถึง 08:00 น.)
  if (mins >= 6 * 60 + 46 && mins <= 8 * 60) {
    if (kid.daily.vanOrMorningChecked) {
      return {
        success: true,
        emoji: '🚐',
        starsDelta: 0,
        bannerTitle: lang === 'th' ? `น้อง${kid.nickname} ผ่านด่านขึ้นรถตู้แล้ว` : `${kid.nickname} already boarded van`,
        bannerSubtitle: lang === 'th' ? 'พร้อมสแกนคนถัดไปได้เลย' : 'Ready for next person',
      };
    }
    const onTime = mins <= 7 * 60 + 1;
    const isEarly15 = onTime && mins <= 6 * 60 + 46 && earlyBonus > 0;
    const streakUpdate = onTime ? applyMorningStreakOnTime(kid, now) : null;
    const stars = (onTime ? 10 : 0) + (isEarly15 ? earlyBonus : 0) + (streakUpdate?.milestoneBonusStars ?? 0);
    const schoolDeduct = applyDailySchoolDeduction(kid, now, settings, false, isSickToday);
    const updated = appendStarTx(
      kid,
      stars,
      onTime
        ? `⚡ Kiosk: ขึ้นรถตู้ทันเวลา (ไม่เกิน 07:01 น.)${isEarly15 ? ` · มาก่อน 15 นาที (+${earlyBonus} ⭐ เบี้ยขยัน)` : ''}${streakUpdate?.streakTextTh ? ` (${streakUpdate.streakTextTh})` : ''}`
        : '⚡ Kiosk: ขึ้นรถตู้สาย (หลัง 07:01 น.)',
      {
        avatar: { ...kid.avatar, outfitMode: 'uniform' },
        streak: streakUpdate ? streakUpdate.nextStreak : kid.streak,
        allowance: schoolDeduct.allowance,
        daily: { ...kid.daily, vanOrMorningChecked: true },
      }
    );
    return {
      success: true,
      emoji: '🚐',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} เช็คอินสำเร็จ ${stars > 0 ? `+${stars} ⭐` : '(0 ⭐)'}`
          : `${kid.nickname} School Van OK ${stars > 0 ? `+${stars} ⭐` : ''}`,
      bannerSubtitle:
        lang === 'th'
          ? `${schoolDeduct.deducted ? `กระปุกหมู -${schoolDeduct.amount} ฿ · ` : ''}${isEarly15 ? `มาก่อน 15 นาที +${earlyBonus} ⭐ · ` : ''}${
              streakUpdate?.streakTextTh ??
              (onTime ? 'ผ่านด่านขึ้นรถตู้อัตโนมัติ!' : 'ผ่านด่านขึ้นรถตู้ (เลย 07:01 น.)')
            }`
          : 'Auto School Van Check-in!',
      updatedKid: updated,
    };
  }

  // 3) 16:00 – 16:40 น. -> เช็คอินกลับบ้าน + เริ่มจับเวลา Speedy Ninja 20 นาที อัตโนมัติ
  if (mins >= 16 * 60 && mins <= 16 * 60 + 40) {
    if (kid.daily.returnedHomeChecked) {
      return {
        success: true,
        emoji: '🥷',
        starsDelta: 0,
        bannerTitle: lang === 'th' ? `น้อง${kid.nickname} เช็คอินกลับบ้านแล้ว` : `${kid.nickname} already checked home`,
        bannerSubtitle: lang === 'th' ? 'Speedy Ninja กำลังทำงาน' : 'Speedy Ninja active',
      };
    }
    const stars = kid.group === 3 ? 20 : kid.group === 2 ? 5 : 0;
    const updated = appendStarTx(
      kid,
      stars,
      '⚡ Kiosk: เช็คอินกลับบ้าน + Speedy Ninja 20 นาที',
      {
        avatar: { ...kid.avatar, outfitMode: 'lounge' },
        daily: {
          ...kid.daily,
          returnedHomeChecked: true,
          speedyNinjaStartMs: now.getTime(),
        },
      }
    );
    return {
      success: true,
      emoji: '🥷',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} เช็คอินกลับบ้านสำเร็จ! ${stars > 0 ? `+${stars} ⭐` : ''}`
          : `${kid.nickname} Home Check-in OK!`,
      bannerSubtitle:
        lang === 'th'
          ? 'เริ่มจับเวลา Speedy Ninja 20 นาที อัตโนมัติ (เปลี่ยนเป็นชุดอยู่บ้านแล้ว)'
          : 'Speedy Ninja 20-min timer started!',
      updatedKid: updated,
    };
  }

  // 4) 16:41 – 17:30 น. -> ด่านเรียนเสริม (ไม่เกิน 16:50 น. รับ +10 ⭐, ก่อน 15 นาที <= 16:35 น.)
  if (mins >= 16 * 60 + 41 && mins <= 17 * 60 + 30) {
    if (kid.daily.extraStudyChecked) {
      return {
        success: true,
        emoji: '📚',
        starsDelta: 0,
        bannerTitle: lang === 'th' ? `น้อง${kid.nickname} ผ่านด่านเรียนเสริมแล้ว` : `${kid.nickname} study already checked`,
        bannerSubtitle: lang === 'th' ? 'พร้อมสแกนคนถัดไปได้เลย' : 'Ready for next person',
      };
    }
    const onTime = mins <= 16 * 60 + 50;
    const stars = onTime ? 10 : 0;
    const updated = appendStarTx(
      kid,
      stars,
      onTime ? '⚡ Kiosk: ด่านเรียนเสริม (ไม่เกิน 16:50 น.)' : '⚡ Kiosk: ด่านเรียนเสริม (หลัง 16:50 น.)',
      {
        daily: { ...kid.daily, extraStudyChecked: true },
      }
    );
    return {
      success: true,
      emoji: '📚',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} เช็คอินสำเร็จ ${stars > 0 ? `+${stars} ⭐` : '(0 ⭐)'}`
          : `${kid.nickname} Extra Study OK ${stars > 0 ? `+${stars} ⭐` : ''}`,
      bannerSubtitle: lang === 'th' ? 'ผ่านด่านเรียนเสริมอัตโนมัติ!' : 'Auto Extra Study Check-in!',
      updatedKid: updated,
    };
  }

  // 5) 17:31 – 19:30 น. -> งานบ้าน & ตากชุดนักเรียน (ก่อน 18:15 +10 ⭐, ก่อน 15 นาที <= 18:00 รับเพิ่ม)
  if (mins >= 17 * 60 + 31 && mins <= 19 * 60 + 30) {
    if (kid.daily.choresChecked) {
      return {
        success: true,
        emoji: '🧹',
        starsDelta: 0,
        bannerTitle: lang === 'th' ? `น้อง${kid.nickname} ผ่านด่านงานบ้านแล้ว` : `${kid.nickname} chores already checked`,
        bannerSubtitle: lang === 'th' ? 'พร้อมสแกนคนถัดไปได้เลย' : 'Ready for next person',
      };
    }
    const isEarly15 = mins <= 18 * 60 && earlyBonus > 0;
    const stars = (mins < 18 * 60 + 15 ? 10 : mins <= 18 * 60 + 50 ? 3 : 0) + (isEarly15 ? earlyBonus : 0);
    const updated = appendStarTx(
      kid,
      stars,
      `⚡ Kiosk: งานบ้าน & ตากชุดนักเรียน${isEarly15 ? ` · เสร็จก่อน 15 นาที (+${earlyBonus} ⭐)` : ''} (+${stars} ⭐)`,
      {
        daily: { ...kid.daily, choresChecked: true },
      }
    );
    return {
      success: true,
      emoji: '🧹',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} เช็คอินสำเร็จ ${stars > 0 ? `+${stars} ⭐` : '(0 ⭐)'}`
          : `${kid.nickname} Chores OK ${stars > 0 ? `+${stars} ⭐` : ''}`,
      bannerSubtitle:
        lang === 'th'
          ? isEarly15
            ? `เยี่ยมมาก! เสร็จก่อน 18:00 น. รับเบี้ยขยัน +${earlyBonus} ⭐ เพิ่มด้วย`
            : 'ผ่านด่านงานบ้าน & ตากชุดนักเรียนอัตโนมัติ!'
          : 'Auto Chores & Uniform Check-in!',
      updatedKid: updated,
    };
  }

  // Out of Express Kiosk time windows
  return {
    success: false,
    emoji: '⏰',
    starsDelta: 0,
    bannerTitle:
      lang === 'th'
        ? `สแกนพบน้อง${kid.nickname} (นอกช่วงเวลา Kiosk ด่วน)`
        : `Scanned ${kid.nickname} (Outside Express Window)`,
    bannerSubtitle:
      lang === 'th'
        ? 'ช่วงด่วน: 05:00-08:00 และ 16:00-19:30 น. (หากต้องการดูดาว ให้สแกนเข้าหน้าปกติ)'
        : 'Express windows: 05:00-08:00 & 16:00-19:30. Switch to Personal mode to open hub.',
  };
}

/**
 * 1-Tap Morning "ไปโรงเรียน" (Go to School) check-in without barcode scanner.
 * Completes the kid's morning school departure check-in in a single tap.
 */
export function evaluateOneTapGoToSchool(
  kid: Member,
  now: Date,
  lang: Language,
  settings?: Partial<AppSettings>,
  isSickToday = false,
  polls?: SecretPoll[]
): KioskResult {
  if (!canKidUseCommand('morning_school', kid, settings, now)) {
    const denied = getCommandDenialReason('morning_school', kid, lang, settings);
    return {
      success: false,
      emoji: '🚫',
      starsDelta: 0,
      bannerTitle: denied.title,
      bannerSubtitle: denied.subtitle,
    };
  }
  if (kid.daily.vanOrMorningChecked) {
    return {
      success: true,
      emoji: '✅',
      starsDelta: 0,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} กดไปโรงเรียนวันนี้แล้ว`
          : `${kid.nickname} already checked Go to School`,
      bannerSubtitle:
        lang === 'th'
          ? 'เช็คชื่อเรียบร้อยแล้วค่ะ กดชื่อคนถัดไปต่อได้เลย'
          : 'Already checked in today — next student can tap their name.',
    };
  }

  const todayKey = getDateKey(now);
  const mins = getMinutesOfDay(now);
  const day = now.getDay();
  const eco = getEconomyConfig(settings);
  const earlyBonus = eco.early15MinBonusStars;
  const isHolidayToday = isPublicHoliday(now, Boolean(settings?.isPublicHolidayToday));
  const isAwayToday = isKidAwayOnDate(kid, todayKey, settings);

  const appendStarTx = (prev: Member, amount: number, reason: string, patch: Partial<Member>): Member => ({
    ...prev,
    ...patch,
    stars: Math.max(0, prev.stars + amount),
    starHistory: [
      {
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now.toISOString(),
        reason,
        amount,
      },
      ...prev.starHistory,
    ].slice(0, 60),
  });

  // Weekend / Public Holiday Late Wake-Up Penalty Helper:
  // Option 1 ('weekend_late_no_phone_no_711'): Older/Senior -> No phone 18:30–22:45; Younger -> No 7-Eleven today
  // Option 2 ('weekend_late_no_freeday_no_711'): Older/Senior -> Deduct 1 Free Day; Younger -> No 7-Eleven today
  const weekendPreset = getEffectiveWeekendLatePenaltyPreset(settings);

  // Saturday Morning Check-in (After Friday Free Day):
  // Opens 08:15–08:35 (+10 ⭐), 08:36 (1-min grace, 0 ⭐), >= 08:37 (> 08:36) -> Penalty per kid's poll vote
  if (day === 6) {
    if (mins < 8 * 60 + 15) {
      return {
        success: false,
        emoji: '⏰',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? 'ยังไม่ถึงเวลาเปิดเช็คอินเช้าวันเสาร์ (เปิด 08:15 น.)'
            : 'Saturday Check-In Opens at 08:15',
        bannerSubtitle:
          lang === 'th'
            ? `วันเสาร์ระบบเปิด 08:15–08:35 น. (อนุโลมได้ไม่เกิน 1 นาที / ถึง 08:36 น.) น้องๆ กดชื่อตัวเองได้เลยค่ะ (ขณะนี้ ${minsToHHMM(mins)} น.)`
            : `Saturday wake-up check-in opens 08:15–08:35 (1-min grace until 08:36). Currently ${minsToHHMM(mins)}.`,
      };
    }

    if (mins <= 8 * 60 + 35) {
      const updated = appendStarTx(
        kid,
        10,
        '☀️ เช็คอินเช้าวันเสาร์ตรงเวลา (08:15–08:35 น. +10 ⭐)',
        {
          daily: {
            ...kid.daily,
            morningDressedConfirmed: true,
            vanOrMorningChecked: true,
          },
        }
      );
      return {
        success: true,
        emoji: '☀️✨',
        starsDelta: 10,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} เช็คอินเช้าวันเสาร์สำเร็จ! +10 ⭐`
            : `${kid.nickname} Saturday Check-In On Time! +10 ⭐`,
        bannerSubtitle:
          lang === 'th'
            ? 'ตื่นเช็คอินช่วง 08:15–08:35 น. เรียบร้อยค่ะ'
            : 'Checked in during 08:15–08:35!',
        updatedKid: updated,
      };
    }

    if (mins <= 8 * 60 + 36) {
      const updated = appendStarTx(
        kid,
        0,
        '⚠️ เช็คอินเช้าวันเสาร์ช่วงอนุโลม (08:36 น. · ไม่เกิน 1 นาที · 0 ⭐)',
        {
          daily: {
            ...kid.daily,
            morningDressedConfirmed: true,
            vanOrMorningChecked: true,
          },
        }
      );
      return {
        success: true,
        emoji: '⚠️⏰',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} เช็คอินเช้าวันเสาร์ (08:36 น. · ช่วงอนุโลม)`
            : `${kid.nickname} Saturday Grace Window (08:36)`,
        bannerSubtitle:
          lang === 'th'
            ? 'อนุโลมได้ไม่เกิน 1 นาที (ถึง 08:36 น. · ยังไม่ลงโทษ) รีบตื่นให้ทันช่วง 08:15–08:35 น. นะคะ'
            : 'Within 1-min grace (until 08:36, no penalty). Aim for 08:15–08:35 next time!',
        updatedKid: updated,
      };
    }

    if (isSickToday || isAwayToday) {
      const updated = appendStarTx(
        kid,
        0,
        `☀️ เช็คอินเช้าวันเสาร์ (${minsToHHMM(mins)} น. · ยกเว้นโทษป่วย/ลาพัก)`,
        {
          daily: {
            ...kid.daily,
            morningDressedConfirmed: true,
            vanOrMorningChecked: true,
          },
        }
      );
      return {
        success: true,
        emoji: '💚',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} เช็คอินเช้าวันเสาร์แล้ว (ยกเว้นโทษ)`
            : `${kid.nickname} Saturday Check-In (Waived)`,
        bannerSubtitle:
          lang === 'th'
            ? 'แจ้งป่วย/ลาพักไว้ ระบบยกเว้นบทลงโทษให้ค่ะ'
            : 'Waived due to sick report / leave.',
        updatedKid: updated,
      };
    }

    const satResolution = resolveSaturdayLatePenaltyFromPolls(kid, polls, settings);
    const appliedPenalty = applyWeekendHolidayLatePenaltyToMember(
      kid,
      now,
      lang,
      `ตื่นสายเช้าวันเสาร์ (${minsToHHMM(mins)} น. · เกิน 08:36 น. · ${satResolution.reasonTagTh})`,
      satResolution.preset
    );
    const updated = {
      ...appliedPenalty.updatedKid,
      daily: {
        ...appliedPenalty.updatedKid.daily,
        morningDressedConfirmed: true,
        vanOrMorningChecked: true,
      },
    };
    const penaltyDetailText =
      lang === 'th'
        ? `${appliedPenalty.penaltyText} (${satResolution.reasonTagTh})`
        : `${appliedPenalty.penaltyText} (${satResolution.reasonTagEn})`;
    return {
      success: true,
      emoji: kid.group === 1 ? '🏪⚖️' : '📵⚖️',
      starsDelta: 0,
      fineReason: penaltyDetailText,
      penaltyAlert: {
        kidNickname: kid.nickname,
        kidEmoji: kid.emoji,
        headline:
          lang === 'th'
            ? 'เกินเวลาเช็คอินเช้าวันเสาร์ (เกิน 08:36 น.)!'
            : 'Past Saturday Morning Cutoff (> 08:36)!',
        reasonLine:
          lang === 'th'
            ? `เช็คอินเวลา ${minsToHHMM(mins)} น. (เปิด 08:15–08:35 น. อนุโลมถึง 08:36 น.)`
            : `Checked in at ${minsToHHMM(mins)} (opens 08:15–08:35, grace to 08:36)`,
        penaltyText: penaltyDetailText,
        clockNote:
          lang === 'th'
            ? `บันทึกเวลา ${minsToHHMM(mins)} น.`
            : `Recorded at ${minsToHHMM(mins)}`,
      },
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ตื่นสายวันเสาร์ — ${appliedPenalty.shortTag}`
          : `${kid.nickname} Saturday Late — ${appliedPenalty.shortTag}`,
      bannerSubtitle: penaltyDetailText,
      updatedKid: updated,
    };
  }

  // Sunday Morning Check-in: <= 08:15 (+15 ⭐), 08:16–08:25 (10-min grace Warn 0 ⭐), > 08:25 (Holiday/Weekend Late Penalty + -5 ⭐)
  if (day === 0 && !isHolidayToday) {
    if (mins <= 8 * 60 + 15) {
      const updated = appendStarTx(kid, 15, '☀️ เช็คอินเช้าวันอาทิตย์ตรงเวลา (+15 ⭐)', {
        daily: {
          ...kid.daily,
          morningDressedConfirmed: true,
          vanOrMorningChecked: true,
        },
      });
      return {
        success: true,
        emoji: '☀️⭐',
        starsDelta: 15,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} เช็คอินเช้าวันอาทิตย์สำเร็จ! +15 ⭐`
            : `${kid.nickname} Sunday Check-In On Time! +15 ⭐`,
        bannerSubtitle:
          lang === 'th'
            ? 'วันอาทิตย์ เช็คอินไม่เกิน 08:15 น. ไม่หักค่าไปโรงเรียน 70 ฿ เรียบร้อยค่ะ'
            : 'Sunday — checked in by 08:15 with no school deduction.',
        updatedKid: updated,
      };
    }

    if (mins <= 8 * 60 + 25) {
      const updated = appendStarTx(kid, 0, '⚠️ เช็คอินเช้าวันอาทิตย์ช่วงอนุโลม (08:16–08:25 น. · 0 ⭐)', {
        daily: {
          ...kid.daily,
          morningDressedConfirmed: true,
          vanOrMorningChecked: true,
        },
      });
      return {
        success: true,
        emoji: '⚠️⏰',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} เช็คอินเช้าวันอาทิตย์ (${minsToHHMM(mins)} น. · ช่วงอนุโลม)`
            : `${kid.nickname} Sunday Grace Window (08:16–08:25)`,
        bannerSubtitle:
          lang === 'th'
            ? 'อนุโลมไม่เกิน 10 นาที (ถึง 08:25 น.) เนื่องจากพี่เกดเดินปลุกและไขกุญแจ รีบทำเวลาลุกมาเช็คอินด้วยนะคะ'
            : "Within 10-min grace (until 08:25 as P'Ked wakes kids & unlocks). Hurry to check in on time!",
        updatedKid: updated,
      };
    }

    if (isSickToday || isAwayToday) {
      const updated = appendStarTx(
        kid,
        0,
        `☀️ เช็คอินเช้าวันอาทิตย์ (${minsToHHMM(mins)} น. · ยกเว้นโทษป่วย/ลาพัก)`,
        {
          daily: {
            ...kid.daily,
            morningDressedConfirmed: true,
            vanOrMorningChecked: true,
          },
        }
      );
      return {
        success: true,
        emoji: '💚',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} เช็คอินเช้าวันอาทิตย์แล้ว (ยกเว้นโทษ)`
            : `${kid.nickname} Sunday Check-In (Waived)`,
        bannerSubtitle:
          lang === 'th'
            ? 'แจ้งป่วย/ลาพักไว้ ระบบยกเว้นบทลงโทษให้ค่ะ'
            : 'Waived due to sick report / leave.',
        updatedKid: updated,
      };
    }

    const appliedPenalty = applyWeekendHolidayLatePenaltyToMember(
      kid,
      now,
      lang,
      `ตื่นสายเช้าวันอาทิตย์ (${minsToHHMM(mins)} น. · เกิน 08:25 น.)`,
      weekendPreset,
      -5
    );
    const updated = {
      ...appliedPenalty.updatedKid,
      daily: {
        ...appliedPenalty.updatedKid.daily,
        morningDressedConfirmed: true,
        vanOrMorningChecked: true,
      },
    };
    return {
      success: true,
      emoji: kid.group === 1 ? '🏪⚖️' : '📵⚖️',
      starsDelta: -5,
      fineReason: appliedPenalty.penaltyText,
      penaltyAlert: {
        kidNickname: kid.nickname,
        kidEmoji: kid.emoji,
        headline:
          lang === 'th'
            ? 'ตื่นสายวันอาทิตย์ (เกิน 08:25 น.)!'
            : 'Past Sunday Morning Grace Window (> 08:25)!',
        reasonLine:
          lang === 'th'
            ? `เช็คอินเวลา ${minsToHHMM(mins)} น. (กำหนด ≤ 08:15 น. · อนุโลมถึง 08:25 น.)`
            : `Checked in at ${minsToHHMM(mins)} (by 08:15, grace until 08:25)`,
        penaltyText: `${appliedPenalty.penaltyText} (และลด -5 ⭐)`,
        clockNote:
          lang === 'th'
            ? `บันทึกเวลา ${minsToHHMM(mins)} น.`
            : `Recorded at ${minsToHHMM(mins)}`,
      },
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ตื่นสายวันอาทิตย์ — ${appliedPenalty.shortTag} (-5 ⭐)`
          : `${kid.nickname} Sunday Late — ${appliedPenalty.shortTag} (-5 ⭐)`,
      bannerSubtitle: appliedPenalty.penaltyText,
      updatedKid: updated,
    };
  }

  // Public Holiday / School Break Morning Check-in: <= 08:15 (+10 ⭐), 08:16–08:25 (10-min grace 0 ⭐), > 08:25 (Late Penalty)
  if (isHolidayToday) {
    if (mins <= 8 * 60 + 15) {
      const updated = appendStarTx(kid, 10, '🎉 เช็คอินกะเช้าวันหยุดตรงเวลา (ไม่เกิน 08:15 น. +10 ⭐)', {
        daily: {
          ...kid.daily,
          morningDressedConfirmed: true,
          vanOrMorningChecked: true,
        },
      });
      return {
        success: true,
        emoji: '🎉✨',
        starsDelta: 10,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} เช็คอินเช้าวันหยุดสำเร็จ! +10 ⭐`
            : `${kid.nickname} Holiday Check-In On Time! +10 ⭐`,
        bannerSubtitle:
          lang === 'th'
            ? 'วันหยุดนักขัตฤกษ์/ปิดเทอม ไม่หักค่าไปโรงเรียน 70 ฿ และเช็คอินไม่เกิน 08:15 น. เรียบร้อยค่ะ'
            : 'Public holiday — checked in by 08:15 with no school deduction!',
        updatedKid: updated,
      };
    }

    if (mins <= 8 * 60 + 25) {
      const updated = appendStarTx(
        kid,
        0,
        '⚠️ เช็คอินกะเช้าวันหยุดช่วงอนุโลม (08:16–08:25 น. · 0 ⭐)',
        {
          daily: {
            ...kid.daily,
            morningDressedConfirmed: true,
            vanOrMorningChecked: true,
          },
        }
      );
      return {
        success: true,
        emoji: '⚠️⏰',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} เช็คอินเช้าวันหยุด (${minsToHHMM(mins)} น. · ช่วงอนุโลม)`
            : `${kid.nickname} Holiday Grace Window (08:16–08:25)`,
        bannerSubtitle:
          lang === 'th'
            ? 'อนุโลมได้ไม่เกิน 10 นาที (ถึง 08:25 น.) เนื่องจากพี่เกดเดินปลุกและไขกุญแจ เด็กๆ ต้องรีบทำเวลาลุกมาเช็คอินนะคะ'
            : "Within 10-min grace (until 08:25 as P'Ked wakes kids & unlocks). Hurry to check in!",
        updatedKid: updated,
      };
    }

    if (isSickToday || isAwayToday) {
      const updated = appendStarTx(
        kid,
        0,
        `🎉 เช็คอินเช้าวันหยุด (${minsToHHMM(mins)} น. · ยกเว้นโทษป่วย/ลาพัก)`,
        {
          daily: {
            ...kid.daily,
            morningDressedConfirmed: true,
            vanOrMorningChecked: true,
          },
        }
      );
      return {
        success: true,
        emoji: '💚',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} เช็คอินเช้าวันหยุดแล้ว (ยกเว้นโทษ)`
            : `${kid.nickname} Holiday Check-In (Waived)`,
        bannerSubtitle:
          lang === 'th'
            ? 'แจ้งป่วย/ลาพักไว้ ระบบยกเว้นบทลงโทษให้ค่ะ'
            : 'Waived due to sick report / leave.',
        updatedKid: updated,
      };
    }

    const appliedPenalty = applyWeekendHolidayLatePenaltyToMember(
      kid,
      now,
      lang,
      `ตื่นสายวันนักขัตฤกษ์/วันหยุด (${minsToHHMM(mins)} น. · เกิน 08:25 น.)`,
      weekendPreset
    );
    const updated = {
      ...appliedPenalty.updatedKid,
      daily: {
        ...appliedPenalty.updatedKid.daily,
        morningDressedConfirmed: true,
        vanOrMorningChecked: true,
      },
    };
    return {
      success: true,
      emoji: kid.group === 1 ? '🏪⚖️' : '📵⚖️',
      starsDelta: 0,
      fineReason: appliedPenalty.penaltyText,
      penaltyAlert: {
        kidNickname: kid.nickname,
        kidEmoji: kid.emoji,
        headline:
          lang === 'th'
            ? 'ตื่นสายวันหยุด (เกิน 08:25 น.)!'
            : 'Past Holiday Morning Grace Window (> 08:25)!',
        reasonLine:
          lang === 'th'
            ? `เช็คอินเวลา ${minsToHHMM(mins)} น. (กำหนด ≤ 08:15 น. · อนุโลมถึง 08:25 น.)`
            : `Checked in at ${minsToHHMM(mins)} (by 08:15, grace until 08:25)`,
        penaltyText: appliedPenalty.penaltyText,
        clockNote:
          lang === 'th'
            ? `บันทึกเวลา ${minsToHHMM(mins)} น.`
            : `Recorded at ${minsToHHMM(mins)}`,
      },
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ตื่นสายวันหยุด — ${appliedPenalty.shortTag}`
          : `${kid.nickname} Holiday Late — ${appliedPenalty.shortTag}`,
      bannerSubtitle: appliedPenalty.penaltyText,
      updatedKid: updated,
    };
  }

  const schoolCfg =
    getEffectiveHomeQuickActions(settings, true).find((a) => a.id === 'morning_school') ??
    HOME_QUICK_ACTIONS.find((a) => a.id === 'morning_school')!;
  const hasConfiguredMorningSchool = Boolean(settings?.timedCommandSchedule?.morning_school);

  // Group 1 legacy fallback (when morning_school schedule is completely unconfigured)
  if (!hasConfiguredMorningSchool && kid.group === 1) {
    const onTime = mins <= 7 * 60 + 1;
    const isEarly15 = onTime && mins <= 6 * 60 + 46 && earlyBonus > 0;
    const streakUpdate = onTime ? applyMorningStreakOnTime(kid, now) : null;
    const stars = (onTime ? 10 : 0) + (isEarly15 ? earlyBonus : 0) + (streakUpdate?.milestoneBonusStars ?? 0);
    const schoolDeduct = applyDailySchoolDeduction(kid, now, settings, false, isSickToday);
    const updated = appendStarTx(
      kid,
      stars,
      onTime
        ? `🚌 ปุ่มด่วน "ไปโรงเรียน": ขึ้นรถตู้ตรงเวลา (≤07:01 น.)${isEarly15 ? ` · มาก่อน 15 นาที (+${earlyBonus} ⭐)` : ''}${streakUpdate?.streakTextTh ? ` · ${streakUpdate.streakTextTh}` : ''}`
        : '🚌 ปุ่มด่วน "ไปโรงเรียน": ขึ้นรถตู้หลัง 07:01 น.',
      {
        avatar: { ...kid.avatar, outfitMode: 'uniform' },
        streak: streakUpdate ? streakUpdate.nextStreak : kid.streak,
        allowance: schoolDeduct.allowance,
        daily: {
          ...kid.daily,
          morningDressedConfirmed: true,
          vanOrMorningChecked: true,
        },
      }
    );
    return {
      success: true,
      emoji: onTime ? '🚌🌟' : '🚐⏰',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ไปโรงเรียนแล้ว! ${stars > 0 ? `+${stars} ⭐` : '(หลัง 07:01 น.)'}`
          : `${kid.nickname} Going to School! ${stars > 0 ? `+${stars} ⭐` : ''}`,
      bannerSubtitle:
        lang === 'th'
          ? `${schoolDeduct.deducted ? `กระปุกหมู -${schoolDeduct.amount} ฿ · ` : isAwayToday || isSickToday ? 'ยกเว้นหักค่าไปโรงเรียน · ' : ''}${
              isEarly15 ? `เบี้ยขยันมาก่อนเวลา +${earlyBonus} ⭐ · ` : ''
            }${streakUpdate?.streakTextTh ?? 'เปลี่ยนเป็นชุดนักเรียนและเช็คชื่อขึ้นรถตู้เรียบร้อย!'}`
          : 'School uniform & van check-in recorded!',
      updatedKid: updated,
    };
  }

  // Group 3 legacy fallback (when morning_school schedule is completely unconfigured)
  if (!hasConfiguredMorningSchool && kid.group === 3) {
    const isEarly15 = mins <= 7 * 60 + 15 && earlyBonus > 0;
    const stars = 10 + (isEarly15 ? earlyBonus : 0);
    const schoolDeduct = applyDailySchoolDeduction(kid, now, settings, false, isSickToday);
    const updated = appendStarTx(
      kid,
      stars,
      `🚌 ปุ่มด่วน "ไปโรงเรียน/ฝึกงาน" (พี่ใหญ่ +${stars} ⭐)${isEarly15 ? ` · เช้าก่อนเวลา 15 นาที (+${earlyBonus} ⭐)` : ''}`,
      {
        avatar: { ...kid.avatar, outfitMode: 'uniform' },
        allowance: schoolDeduct.allowance,
        daily: {
          ...kid.daily,
          morningDressedConfirmed: true,
          vanOrMorningChecked: true,
        },
      }
    );
    return {
      success: true,
      emoji: '🎓✨',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ไปโรงเรียน/ฝึกงานแล้ว! +${stars} ⭐`
          : `${kid.nickname} Going to College/Internship! +${stars} ⭐`,
      bannerSubtitle:
        lang === 'th'
          ? `${schoolDeduct.deducted ? `กระปุกหมู -${schoolDeduct.amount} ฿ · ` : ''}บันทึกเช็คชื่อกะเช้าเรียบร้อยค่ะ`
          : 'Morning check-in recorded!',
      updatedKid: updated,
    };
  }

  // Configured Go-To-School evaluation (Group 1 + โบว์: <= deadlineMins +10⭐, past deadline per_minute_fine_thb)
  const deadlineMins = schoolCfg.deadlineMins ?? 7 * 60 + 1;
  const rewardStars = Math.max(0, Math.round(schoolCfg.rewardStars ?? 10));
  const schoolDeduct = applyDailySchoolDeduction(kid, now, settings, false, isSickToday);
  if (mins <= deadlineMins) {
    const isEarly15 = mins <= deadlineMins - 15 && earlyBonus > 0;
    const streakUpdate = applyMorningStreakOnTime(kid, now);
    const stars = rewardStars + (isEarly15 ? earlyBonus : 0) + streakUpdate.milestoneBonusStars;
    const deadlineLabel = minsToHHMM(deadlineMins);
    const updated = appendStarTx(
      kid,
      stars,
      `🚌 ปุ่มด่วน "${schoolCfg.titleTh}": ตรงเวลา (≤${deadlineLabel} น.)${isEarly15 ? ` · มาก่อน 15 นาที (+${earlyBonus} ⭐)` : ''}${streakUpdate.streakTextTh ? ` · ${streakUpdate.streakTextTh}` : ''}`,
      {
        avatar: { ...kid.avatar, outfitMode: 'uniform' },
        streak: streakUpdate.nextStreak,
        allowance: schoolDeduct.allowance,
        daily: {
          ...kid.daily,
          morningDressedConfirmed: true,
          vanOrMorningChecked: true,
        },
      }
    );
    return {
      success: true,
      emoji: '🚌✨',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ${schoolCfg.titleTh}แล้ว! +${stars} ⭐`
          : `${kid.nickname} Going to School! +${stars} ⭐`,
      bannerSubtitle:
        lang === 'th'
          ? `${schoolDeduct.deducted ? `กระปุกหมู -${schoolDeduct.amount} ฿ · ` : ''}${
              isEarly15 ? `เบี้ยขยัน +${earlyBonus} ⭐ · ` : ''
            }${streakUpdate.streakTextTh ?? 'ตรงเวลา เช็คชื่อเรียบร้อยค่ะ'}`
          : 'School check-in on time!',
      updatedKid: updated,
    };
  }

  const SCHOOL_LATE_CEILING = Math.max(deadlineMins + 15, 8 * 60);
  const cappedMins = Math.min(mins, SCHOOL_LATE_CEILING);
  const minsLate = Math.max(1, cappedMins - deadlineMins);
  const pastCeiling = mins > SCHOOL_LATE_CEILING;
  const preset = schoolCfg.penaltyPreset ?? 'per_minute_fine_thb';
  const maxFineMatch = (schoolCfg.penaltyNote ?? '').match(/สูงสุด\s*(\d+)|max\s*(\d+)/i);
  const maxPerMinFine = maxFineMatch
    ? Math.max(5, Number(maxFineMatch[1] || maxFineMatch[2]) || 20)
    : 20;
  const fine =
    isSickToday || isAwayToday
      ? 0
      : preset === 'fixed_fine_thb'
      ? 20
      : preset === 'per_minute_fine_thb'
      ? Math.min(minsLate * 5, maxPerMinFine)
      : 0;
  const fineReason = `ไปโรงเรียนสาย ${minsLate} นาที${pastCeiling ? ` (เพดานสาย ${minsToHHMM(SCHOOL_LATE_CEILING)} น.)` : ''}`;
  const penaltyPatch =
    isSickToday || isAwayToday
      ? {
          avatar: { ...kid.avatar, outfitMode: 'uniform' as const },
          allowance: schoolDeduct.allowance,
          daily: {
            ...kid.daily,
            morningDressedConfirmed: true,
            vanOrMorningChecked: true,
          },
        }
      : fine > 0
      ? {
          avatar: { ...kid.avatar, outfitMode: 'uniform' as const },
          allowance: schoolDeduct.allowance,
          penalty: {
            ...kid.penalty,
            lateFineThb: kid.penalty.lateFineThb + fine,
          },
          daily: {
            ...kid.daily,
            morningDressedConfirmed: true,
            vanOrMorningChecked: true,
          },
        }
      : {
          avatar: { ...kid.avatar, outfitMode: 'uniform' as const },
          allowance: schoolDeduct.allowance,
          daily: {
            ...kid.daily,
            morningDressedConfirmed: true,
            vanOrMorningChecked: true,
          },
        };
  const updated = appendStarTx(
    kid,
    0,
    isSickToday || isAwayToday
      ? `🚌 ปุ่มด่วน "${schoolCfg.titleTh}" (${fineReason} · ยกเว้นค่าปรับเพราะ${isSickToday ? 'ป่วย' : 'ลาพัก'})`
      : fine > 0
      ? `🚌 ปุ่มด่วน "${schoolCfg.titleTh}" (${fineReason} · หักกระปุกหมู ${fine} ฿ → เข้ากระปุกทองคำ)`
      : `🚌 ปุ่มด่วน "${schoolCfg.titleTh}" (${fineReason} · ${schoolCfg.penaltyNote || 'เกินเส้นตาย'})`,
    penaltyPatch
  );
  return {
    success: true,
    emoji: fine > 0 ? '🚌⏰' : '💚🚌',
    starsDelta: 0,
    fineThb: fine,
    fineReason,
    penaltyAlert:
      fine > 0
        ? {
            kidNickname: kid.nickname,
            kidEmoji: kid.emoji,
            headline:
              lang === 'th'
                ? 'เลยกำหนดเวลาไปโรงเรียนแล้ว!'
                : 'Past School Departure Deadline!',
            reasonLine:
              lang === 'th'
                ? `เลยกำหนด ${minsToHHMM(deadlineMins)} น. มาแล้ว ${minsLate} นาที`
                : `${minsLate} min past ${minsToHHMM(deadlineMins)} deadline`,
            penaltyText:
              lang === 'th'
                ? `บันทึกค่าปรับ ${fine} บาท เข้ากระปุกทองคำ`
                : `Fine recorded: ${fine} THB`,
            clockNote:
              lang === 'th'
                ? `บันทึกเวลา ${minsToHHMM(mins)} น.`
                : `Recorded at ${minsToHHMM(mins)}`,
          }
        : undefined,
    bannerTitle:
      lang === 'th'
        ? fine > 0
          ? `น้อง${kid.nickname} ไปโรงเรียนแล้ว (สาย ${minsLate} นาที · -${fine} ฿)`
          : `น้อง${kid.nickname} ไปโรงเรียนแล้ว (ยกเว้นค่าปรับ)`
        : `${kid.nickname} Checked Go to School`,
    bannerSubtitle:
      lang === 'th'
        ? `${schoolDeduct.deducted ? `กระปุกหมู -${schoolDeduct.amount} ฿ · ` : ''}${
            fine > 0
              ? `เกิน ${minsToHHMM(deadlineMins)} น. บันทึกค่าปรับ ${fine} ฿ เข้ากระปุกทองคำแล้ว`
              : 'เดินทางปลอดภัยนะคะ'
          }`
        : 'School check-in saved!',
    updatedKid: updated,
  };
}

export type HomeQuickActionId =
  | 'morning_phone_pickup'
  | 'morning_breakfast'
  | 'morning_school'
  | 'afternoon_home'
  | 'evening_uniform_phone'
  | 'evening_computer_homework'
  | 'evening_unlock_cartoon'
  | 'night_homework_permission'
  | 'night_return_phone'
  | 'daily_penalty';

export interface PenaltyPresetOption {
  id: CommandPenaltyPresetId;
  emoji: string;
  labelTh: string;
  labelEn: string;
  defaultNoteTh: string;
  defaultNoteEn: string;
}

export const PENALTY_PRESET_OPTIONS: PenaltyPresetOption[] = [
  {
    id: 'weekend_late_no_phone_no_711',
    emoji: '📵🏪',
    labelTh: 'ตื่นสายวันหยุด: งดใช้มือถือ 18:30–22:45 น. (เด็กเล็กงดสั่งเซเว่น)',
    labelEn: 'Holiday Late: No Phone 18:30–22:45 (Younger: No 7-Eleven)',
    defaultNoteTh: 'งดใช้โทรศัพท์ตั้งแต่เวลา 18:30–22:45 น. · เด็กเล็กงดสั่งเซเว่น',
    defaultNoteEn: 'No phone 18:30–22:45 · Younger kids no 7-Eleven',
  },
  {
    id: 'weekend_late_no_freeday_no_711',
    emoji: '🗓️🏪',
    labelTh: 'ตื่นสายวันหยุด: งดฟรีเดย์ 1 วัน (เด็กเล็กงดสั่งเซเว่น)',
    labelEn: 'Holiday Late: No Free Day 1 Day (Younger: No 7-Eleven)',
    defaultNoteTh: 'งดฟรีเดย์ 1 วัน · เด็กเล็กงดสั่งเซเว่น',
    defaultNoteEn: 'No Free Day for 1 day · Younger kids no 7-Eleven',
  },
  {
    id: 'deduct_free_day',
    emoji: '🗓️',
    labelTh: 'หักสิทธิ์ Free Day วันเสาร์',
    labelEn: 'Deduct Saturday Free Day Privilege',
    defaultNoteTh: 'หัก Free Day 1 วัน',
    defaultNoteEn: 'Deduct 1 Free Day',
  },
  {
    id: 'deduct_stars',
    emoji: '⭐',
    labelTh: 'หักดาวสะสม',
    labelEn: 'Deduct Saved Stars',
    defaultNoteTh: 'หักดาวสะสม 5 ดวง',
    defaultNoteEn: 'Deduct 5 Stars',
  },
  {
    id: 'fixed_fine_thb',
    emoji: '🧾',
    labelTh: 'ปรับเงินคงที่',
    labelEn: 'Fixed Fine (THB)',
    defaultNoteTh: 'ปรับเงินคงที่ 20 บาท',
    defaultNoteEn: 'Fixed 20 THB Fine',
  },
  {
    id: 'per_minute_fine_thb',
    emoji: '💸',
    labelTh: 'ปรับเงินรายนาที (สูงสุด 50 บาท)',
    labelEn: 'Per-Minute Fine (Max 50 THB)',
    defaultNoteTh: 'ปรับนาทีละ 5 บาท (สูงสุด 50 บ.)',
    defaultNoteEn: '5 THB/min (Max 50 THB)',
  },
  {
    id: 'no_phone_today_1830',
    emoji: '📵',
    labelTh: 'งดใช้มือถือวันนี้ถึง 18:30 น.',
    labelEn: 'No Phone Today Until 18:30',
    defaultNoteTh: 'งดใช้มือถือวันนี้ถึง 18:30 น.',
    defaultNoteEn: 'No phone today until 18:30',
  },
  {
    id: 'no_phone_tomorrow',
    emoji: '📵',
    labelTh: 'งดใช้มือถือวันพรุ่งนี้ 1 วัน',
    labelEn: 'No Phone Tomorrow (1 Day)',
    defaultNoteTh: 'งดใช้มือถือวันพรุ่งนี้ 1 วัน',
    defaultNoteEn: 'No phone tomorrow for 1 day',
  },
  {
    id: 'special_duty',
    emoji: '🧹',
    labelTh: 'บันทึกบทลงโทษ / เวรพิเศษ',
    labelEn: 'Record Penalty / Special Duty',
    defaultNoteTh: 'บันทึกบทลงโทษ / เวรพิเศษ',
    defaultNoteEn: 'Penalty / Special Duty',
  },
  {
    id: 'lock_after_deadline',
    emoji: '🔒',
    labelTh: 'ล็อกปุ่มทันทีเมื่อเกินเส้นตาย (ห้ามกด)',
    labelEn: 'Lock Button Immediately After Deadline',
    defaultNoteTh: 'ล็อกปุ่มทันทีเมื่อเลยเส้นตาย',
    defaultNoteEn: 'Locked immediately past deadline',
  },
  {
    id: 'no_fine_zero_stars',
    emoji: '⭐',
    labelTh: 'ไม่มีค่าปรับ (ไม่ได้ดาวเมื่อเลยเส้นตาย)',
    labelEn: 'No Fine (0 Stars After Deadline)',
    defaultNoteTh: 'ไม่ได้ดาวเมื่อเลยเส้นตาย',
    defaultNoteEn: 'No stars awarded past deadline',
  },
];

export function getPenaltyPresetMeta(presetId?: string): PenaltyPresetOption | null {
  if (!presetId) return null;
  return PENALTY_PRESET_OPTIONS.find((p) => p.id === presetId) ?? null;
}

export function getPenaltySummaryText(
  presetId: string | undefined,
  penaltyNote: string | undefined,
  lang: Language
): string {
  const cleanNote = (penaltyNote ?? '').trim();
  if (cleanNote) return cleanNote;
  const meta = getPenaltyPresetMeta(presetId);
  if (meta) return lang === 'th' ? meta.defaultNoteTh : meta.defaultNoteEn;
  if (presetId && presetId.trim()) return presetId.trim();
  return lang === 'th' ? 'ไม่ได้ดาวเมื่อเลยเส้นตาย' : 'No stars past deadline';
}

export type WeekendLatePenaltyPresetId =
  | 'weekend_late_no_phone_no_711'
  | 'weekend_late_no_freeday_no_711';

export function getEffectiveWeekendLatePenaltyPreset(
  settings?: Partial<AppSettings>
): WeekendLatePenaltyPresetId {
  return settings?.weekendLatePenaltyPreset === 'weekend_late_no_freeday_no_711'
    ? 'weekend_late_no_freeday_no_711'
    : 'weekend_late_no_phone_no_711';
}

export interface SaturdayPollPenaltyResolution {
  preset: WeekendLatePenaltyPresetId;
  source: 'kid_vote' | 'poll_winner' | 'settings_default';
  votedOptionLabel?: string;
  reasonTagTh: string;
  reasonTagEn: string;
}

export function isSaturdayLatePenaltyPollQuestion(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (q.includes('เลือกวันฟรีเดย์') || q.includes('ตั้งนาฬิกาปลุก')) {
    return false;
  }
  return (
    q.includes('ตื่นสาย') ||
    (q.includes('บทลงโทษ') && (q.includes('เสาร์') || q.includes('วันหยุด')))
  );
}

export function isOtherSuggestionPollOptionLabel(label: string): boolean {
  const norm = label.toLowerCase().trim();
  if (!norm) return false;
  return (
    norm.includes('อื่นๆ') ||
    norm.includes('อื่น ๆ') ||
    norm.includes('รอห้น้อง') ||
    norm.includes('รอน้อง') ||
    norm.includes('เสนอ') ||
    norm === 'other'
  );
}

const LEGACY_OPEN_POLL_AUTO_CLOSE_CUTOFF_MS = Date.parse('2026-11-29T16:10:00.000Z');

export function sanitizeSaturdayLatePenaltyPoll(poll: SecretPoll): {
  poll: SecretPoll;
  changed: boolean;
} {
  const createdMs = Date.parse(poll.createdAt || '');
  const shouldAutoCloseLegacy =
    !poll.closed &&
    !poll.reopenedAfterAutoClose &&
    (poll.id === 'poll_urgent_freeday_sunday_rules_v1' ||
      !Number.isFinite(createdMs) ||
      createdMs < LEGACY_OPEN_POLL_AUTO_CLOSE_CUTOFF_MS);

  if (!isSaturdayLatePenaltyPollQuestion(poll.question)) {
    if (shouldAutoCloseLegacy) {
      return {
        changed: true,
        poll: {
          ...poll,
          closed: true,
        },
      };
    }
    return { poll, changed: false };
  }

  const nonOtherOptions = poll.options.filter(
    (opt) => !isOtherSuggestionPollOptionLabel(opt.label)
  );
  const nextOptions =
    nonOtherOptions.length >= 2 ? nonOtherOptions.slice(0, 2) : poll.options.slice(0, 2);

  const optionsChanged =
    nextOptions.length !== poll.options.length ||
    !nextOptions.every((opt, idx) => opt.id === poll.options[idx]?.id);

  const shouldAutoClose = shouldAutoCloseLegacy;

  if (!optionsChanged && !shouldAutoClose) {
    return { poll, changed: false };
  }

  const keptOptionIds = new Set(nextOptions.map((o) => o.id));
  const nextKidChoices: Record<string, string> = {};
  const removedVoteKidIds = new Set<string>();

  if (poll.kidChoices) {
    for (const [kidId, optId] of Object.entries(poll.kidChoices)) {
      if (keptOptionIds.has(optId)) {
        nextKidChoices[kidId] = optId;
      } else {
        removedVoteKidIds.add(kidId);
      }
    }
  }

  const nextVotedKidIds =
    removedVoteKidIds.size > 0
      ? poll.votedKidIds.filter((id) => !removedVoteKidIds.has(id))
      : poll.votedKidIds;

  return {
    changed: true,
    poll: {
      ...poll,
      options: nextOptions,
      votedKidIds: nextVotedKidIds,
      ...(poll.kidChoices !== undefined ? { kidChoices: nextKidChoices } : {}),
      ...(shouldAutoClose ? { closed: true } : {}),
    },
  };
}

export function sanitizeSecretPolls(polls: SecretPoll[]): SecretPoll[] {
  let anyChanged = false;
  const next = polls.map((p) => {
    const res = sanitizeSaturdayLatePenaltyPoll(p);
    if (res.changed) anyChanged = true;
    return res.poll;
  });
  return anyChanged ? next : polls;
}

export function classifySaturdayPollOption(label: string): WeekendLatePenaltyPresetId | null {
  const norm = label.toLowerCase().trim();
  if (norm.includes('ฟรีเดย์') || norm.includes('free day') || norm.includes('freeday')) {
    return 'weekend_late_no_freeday_no_711';
  }
  if (
    norm.includes('18:30') ||
    norm.includes('22:45') ||
    norm.includes('โทรศัพท์') ||
    norm.includes('มือถือ') ||
    norm.includes('phone')
  ) {
    return 'weekend_late_no_phone_no_711';
  }
  return null;
}

export function findSaturdayLatePenaltyPoll(polls?: SecretPoll[]): SecretPoll | null {
  if (!Array.isArray(polls) || polls.length === 0) return null;
  const sorted = [...polls]
    .filter((p) => p.id !== 'poll_urgent_freeday_sunday_rules_v1' && !p.question.includes('เลือกวันฟรีเดย์'))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return (
    sorted.find(
      (p) => p.question.includes('ตื่นสาย') && p.question.includes('เสาร์')
    ) ??
    sorted.find((p) => p.question.includes('ตื่นสาย')) ??
    sorted.find(
      (p) => p.question.includes('บทลงโทษ') && p.question.includes('เสาร์')
    ) ??
    null
  );
}

export function resolveSaturdayLatePenaltyFromPolls(
  kid: Member,
  polls?: SecretPoll[],
  settings?: Partial<AppSettings>
): SaturdayPollPenaltyResolution {
  const defaultPreset = getEffectiveWeekendLatePenaltyPreset(settings);
  const poll = findSaturdayLatePenaltyPoll(polls);
  if (poll) {
    // Winner option (fallback if kid hasn't voted yet)
    const concreteRanked = poll.options
      .map((opt) => ({ opt, preset: classifySaturdayPollOption(opt.label) }))
      .filter(
        (entry): entry is { opt: SecretPoll['options'][number]; preset: WeekendLatePenaltyPresetId } =>
          entry.preset !== null && entry.opt.votes > 0
      )
      .sort((a, b) => b.opt.votes - a.opt.votes);
    const winningConcrete = concreteRanked[0] ?? null;

    const kidOptionId = poll.kidChoices?.[kid.id];
    if (kidOptionId) {
      const chosenOpt = poll.options.find((o) => o.id === kidOptionId);
      if (chosenOpt) {
        const mappedPreset = classifySaturdayPollOption(chosenOpt.label);
        if (mappedPreset) {
          return {
            preset: mappedPreset,
            source: 'kid_vote',
            votedOptionLabel: chosenOpt.label,
            reasonTagTh: `ตามที่น้องโหวตไว้: "${chosenOpt.label}"`,
            reasonTagEn: `Per your vote: "${chosenOpt.label}"`,
          };
        }
      }
    }

    if (winningConcrete) {
      return {
        preset: winningConcrete.preset,
        source: 'poll_winner',
        votedOptionLabel: winningConcrete.opt.label,
        reasonTagTh: `ตามผลโหวตบทลงโทษวันเสาร์: "${winningConcrete.opt.label}"`,
        reasonTagEn: `Per Saturday poll result: "${winningConcrete.opt.label}"`,
      };
    }
  }

  return {
    preset: defaultPreset,
    source: 'settings_default',
    reasonTagTh: 'ตามกติกาบทลงโทษตื่นสายวันเสาร์',
    reasonTagEn: 'Per Saturday late wake-up penalty rule',
  };
}

export function applyWeekendHolidayLatePenaltyToMember(
  kid: Member,
  now: Date,
  lang: Language,
  reasonLabel: string,
  preset: WeekendLatePenaltyPresetId = 'weekend_late_no_phone_no_711',
  starsDelta = 0
): {
  updatedKid: Member;
  penaltyText: string;
  shortTag: string;
} {
  const todayKey = getDateKey(now);
  const isYounger = kid.group === 1;
  let penaltyPatch = { ...kid.penalty };
  let penaltyText = '';
  let shortTag = '';

  if (isYounger) {
    penaltyPatch = {
      ...penaltyPatch,
      noSevenElevenDate: todayKey,
    };
    penaltyText =
      lang === 'th'
        ? 'เด็กเล็กงดสั่งเซเว่นวันนี้ (ตื่นสายวันหยุด)'
        : 'No 7-Eleven orders today (holiday late wake-up)';
    shortTag = lang === 'th' ? 'งดสั่งเซเว่นวันนี้' : 'No 7-Eleven Today';
  } else if (preset === 'weekend_late_no_freeday_no_711') {
    penaltyPatch = {
      ...penaltyPatch,
      fridayFreeDayDeductedCount: (penaltyPatch.fridayFreeDayDeductedCount ?? 0) + 1,
    };
    penaltyText =
      lang === 'th'
        ? 'งดฟรีเดย์ 1 วัน (ตื่นสายวันหยุด)'
        : 'Deducted 1 Free Day (holiday late wake-up)';
    shortTag = lang === 'th' ? 'งดฟรีเดย์ 1 วัน' : 'No Free Day 1 Day';
  } else {
    penaltyPatch = {
      ...penaltyPatch,
      noEveningPhone1830To2245Date: todayKey,
    };
    penaltyText =
      lang === 'th'
        ? 'งดใช้โทรศัพท์ตั้งแต่เวลา 18:30–22:45 น. วันนี้ (ตื่นสายวันหยุด)'
        : 'No phone from 18:30–22:45 today (holiday late wake-up)';
    shortTag = lang === 'th' ? 'งดมือถือ 18:30–22:45 น.' : 'No Phone 18:30–22:45';
  }

  const updatedKid: Member = {
    ...kid,
    stars: Math.max(0, kid.stars + starsDelta),
    penalty: penaltyPatch,
    starHistory: [
      {
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now.toISOString(),
        reason: `⚖️ ${reasonLabel} → ${penaltyText}${starsDelta !== 0 ? ` (${starsDelta > 0 ? `+${starsDelta}` : starsDelta} ⭐)` : ''}`,
        amount: starsDelta,
      },
      ...(kid.starHistory ?? []),
    ].slice(0, 60),
  };

  return { updatedKid, penaltyText, shortTag };
}

export interface HomeQuickActionConfig {
  id: HomeQuickActionId;
  emoji: string;
  startMins: number;
  endMins: number;
  earlyGraceMins: number;
  deadlineMins: number;
  rewardStars: number;
  penaltyPreset: string;
  penaltyNote: string;
  commandType: LoginCommandType;
  defaultAuthMode: CommandAuthMode;
  daySchedule?: CommandDaySchedule;
  enabled: boolean;
  hidden: boolean;
  windowLabelTh: string;
  windowLabelEn: string;
  titleTh: string;
  titleEn: string;
  descriptionTh: string;
  descriptionEn: string;
  tapLabelTh: string;
  tapLabelEn: string;
  doneLabelTh: string;
  doneLabelEn: string;
}

export const HOME_QUICK_ACTIONS: HomeQuickActionConfig[] = [
  {
    id: 'morning_phone_pickup',
    emoji: '📱',
    startMins: 6 * 60,
    endMins: 7 * 60,
    earlyGraceMins: 5,
    deadlineMins: 7 * 60,
    rewardStars: 5,
    penaltyPreset: 'lock_after_deadline',
    penaltyNote: 'ล็อกปุ่มทันทีเมื่อเลยเส้นตาย',
    commandType: 'routine',
    defaultAuthMode: 'self_tap',
    enabled: true,
    hidden: false,
    windowLabelTh: '06:00–07:00 น.',
    windowLabelEn: '06:00–07:00',
    titleTh: 'มาขอรับมือถือ',
    titleEn: 'Morning Phone Pickup',
    descriptionTh: 'เช็คอินรับมือถือช่วงเช้าก่อนไปโรงเรียน / ฝึกงาน',
    descriptionEn: 'Morning phone pickup check-in before school or internship.',
    tapLabelTh: '📱 มาขอรับมือถือ',
    tapLabelEn: '📱 Get Phone',
    doneLabelTh: '✅ รับมือถือแล้ว',
    doneLabelEn: '✅ Phone Collected',
  },
  {
    id: 'morning_breakfast',
    emoji: '🍚',
    startMins: 6 * 60 + 10,
    endMins: 7 * 60 + 30,
    earlyGraceMins: 10,
    deadlineMins: 6 * 60 + 40,
    rewardStars: 5,
    penaltyPreset: 'no_fine_zero_stars',
    penaltyNote: 'ไม่ได้ดาวเมื่อเลยเส้นตาย',
    commandType: 'routine',
    defaultAuthMode: 'staff_pin',
    enabled: true,
    hidden: false,
    windowLabelTh: '06:10–07:30 น.',
    windowLabelEn: '06:10–07:30',
    titleTh: 'กินข้าวเช้า',
    titleEn: 'Breakfast',
    descriptionTh: 'เช็คอินทานข้าวเช้าน้องกลุ่ม 1 (ก่อน 06:40 น. รับ +5 ⭐)',
    descriptionEn: 'Breakfast check-in (before 06:40 earns +5 ⭐).',
    tapLabelTh: '🍚 กินข้าวเช้า',
    tapLabelEn: '🍚 Breakfast',
    doneLabelTh: '✅ กินข้าวแล้ว',
    doneLabelEn: '✅ Ate Breakfast',
  },
  {
    id: 'morning_school',
    emoji: '🚌',
    startMins: 6 * 60 + 50,
    endMins: 7 * 60 + 30,
    earlyGraceMins: 0,
    deadlineMins: 7 * 60 + 1,
    rewardStars: 10,
    penaltyPreset: 'per_minute_fine_thb',
    penaltyNote: 'ปรับนาทีละ 5 บาท (สูงสุด 20 บ.)',
    commandType: 'routine',
    defaultAuthMode: 'self_tap',
    enabled: true,
    hidden: false,
    windowLabelTh: '06:50–07:30 น.',
    windowLabelEn: '06:50–07:30',
    titleTh: 'ไปโรงเรียนเด็กเล็ก',
    titleEn: 'Go to School (Younger)',
    descriptionTh: 'เช็คอินขึ้นรถตู้ / โรงเรียนวัดเมืองใหม่และพี่โบ',
    descriptionEn: "School van check-in / Wat Mueang Mai School & P'Bow",
    tapLabelTh: '🚌 ไปโรงเรียนเด็กเล็ก',
    tapLabelEn: '🚌 Go to School (Younger)',
    doneLabelTh: '✅ ไปแล้ว',
    doneLabelEn: '✅ Checked',
  },
  {
    id: 'afternoon_home',
    emoji: '🏡',
    startMins: 15 * 60,
    endMins: 17 * 60,
    earlyGraceMins: 15,
    deadlineMins: 17 * 60,
    rewardStars: 5,
    penaltyPreset: 'no_fine_zero_stars',
    penaltyNote: 'ไม่ได้ดาวเมื่อเลยเส้นตาย',
    commandType: 'routine',
    defaultAuthMode: 'self_tap',
    enabled: true,
    hidden: false,
    windowLabelTh: '15:00–17:00 น.',
    windowLabelEn: '15:00–17:00',
    titleTh: 'กลับบ้านแล้ว',
    titleEn: 'Returned Home',
    descriptionTh: 'เช็คอินกลับถึงบ้านเรียบร้อย เก็บมือถือและเปลี่ยนชุด',
    descriptionEn: 'Check in arriving home, storing phone and changing clothes.',
    tapLabelTh: '🏡 กลับบ้านแล้ว',
    tapLabelEn: '🏡 Home Now',
    doneLabelTh: '✅ กลับบ้านแล้ว',
    doneLabelEn: '✅ Back Home',
  },
  {
    id: 'evening_uniform_phone',
    emoji: '👕',
    startMins: 18 * 60,
    endMins: 20 * 60 + 30,
    earlyGraceMins: 10,
    deadlineMins: 19 * 60 + 30,
    rewardStars: 10,
    penaltyPreset: 'no_fine_zero_stars',
    penaltyNote: 'ไม่ได้ดาวเมื่อเลยเส้นตาย',
    commandType: 'routine',
    defaultAuthMode: 'self_tap',
    enabled: true,
    hidden: false,
    windowLabelTh: '18:00–20:30 น.',
    windowLabelEn: '18:00–20:30',
    titleTh: 'ตรวจชุด & รับมือถือ',
    titleEn: 'Uniform & Get Phone',
    descriptionTh: 'ซัก-รีด-ตรวจชุดนักเรียน & อาบน้ำเรียบร้อย รับมือถือรอบเย็น',
    descriptionEn: 'Uniform checked & showered, collect evening phone.',
    tapLabelTh: '👕 ตรวจชุด & รับมือถือ',
    tapLabelEn: '👕 Uniform & Phone',
    doneLabelTh: '✅ รับมือถือแล้ว',
    doneLabelEn: '✅ Phone Collected',
  },
  {
    id: 'evening_computer_homework',
    emoji: '💻',
    startMins: 18 * 60 + 30,
    endMins: 20 * 60,
    earlyGraceMins: 0,
    deadlineMins: 20 * 60,
    rewardStars: 10,
    penaltyPreset: 'lock_after_deadline',
    penaltyNote: 'ล็อกปุ่มทันทีเมื่อเลยเวลา 20:00 น.',
    commandType: 'routine',
    defaultAuthMode: 'kid_pin',
    enabled: true,
    hidden: false,
    windowLabelTh: '18:30–20:00 น.',
    windowLabelEn: '18:30–20:00',
    titleTh: 'ขออนุญาตใช้คอมทำการบ้าน',
    titleEn: 'Computer for Homework',
    descriptionTh: 'เฉพาะรุ่นเด็กโต (มัธยม) · ต้องซักผ้า ตากผ้า รีดผ้า อาบน้ำ และตรวจชุดครบ 5 ข้อ (รับ +10 ⭐ · ใส่ PIN เอง)',
    descriptionEn: 'Older kids only (Group 2) · Requires washing, hang dry, ironing, shower & uniform check (+10 ⭐, Kid PIN).',
    tapLabelTh: '💻 ขออนุญาตใช้คอมทำการบ้าน',
    tapLabelEn: '💻 Computer Homework',
    doneLabelTh: '✅ อนุญาตใช้คอมแล้ว',
    doneLabelEn: '✅ Computer Approved',
  },
  {
    id: 'evening_unlock_cartoon',
    emoji: '📺',
    startMins: 20 * 60,
    endMins: 20 * 60 + 40,
    earlyGraceMins: 5,
    deadlineMins: 20 * 60 + 40,
    rewardStars: 10,
    penaltyPreset: 'lock_after_deadline',
    penaltyNote: 'ล็อกปุ่มทันทีเมื่อเลยเส้นตาย',
    commandType: 'routine',
    defaultAuthMode: 'self_tap',
    enabled: true,
    hidden: false,
    windowLabelTh: '20:00–20:40 น.',
    windowLabelEn: '20:00–20:40',
    titleTh: 'ปลดล็อคดูการ์ตูน',
    titleEn: 'Unlock Cartoons',
    descriptionTh: 'ผ่านด่านทบทวนภาษา 20:00 น. รับสิทธิ์ดูการ์ตูน 20:00–20:40 น.',
    descriptionEn: 'Pass language review at 20:00 to unlock cartoon time 20:00–20:40.',
    tapLabelTh: '📺 ปลดล็อคการ์ตูน',
    tapLabelEn: '📺 Unlock Cartoons',
    doneLabelTh: '✅ ดูการ์ตูนแล้ว',
    doneLabelEn: '✅ Unlocked',
  },
  {
    id: 'night_homework_permission',
    emoji: '📝',
    startMins: 20 * 60 + 30,
    endMins: 20 * 60 + 45,
    earlyGraceMins: 5,
    deadlineMins: 20 * 60 + 45,
    rewardStars: 5,
    penaltyPreset: 'lock_after_deadline',
    penaltyNote: 'ล็อกปุ่มทันทีเมื่อเลยเส้นตาย',
    commandType: 'routine',
    defaultAuthMode: 'kid_pin',
    enabled: true,
    hidden: false,
    windowLabelTh: '20:30–20:45 น.',
    windowLabelEn: '20:30–20:45',
    titleTh: 'ขออนุญาตทำการบ้าน',
    titleEn: 'Homework Permission',
    descriptionTh: 'ลงทะเบียนใช้อุปกรณ์ทำการบ้านต่อหลัง 21:00 น. (ถึง 22:45 น.)',
    descriptionEn: 'Register device permission for homework past 21:00 (until 22:45).',
    tapLabelTh: '📝 ขออนุญาตทำการบ้าน',
    tapLabelEn: '📝 Homework Permission',
    doneLabelTh: '✅ ขออนุญาตแล้ว',
    doneLabelEn: '✅ Permitted',
  },
  {
    id: 'night_return_phone',
    emoji: '🌙',
    startMins: 20 * 60 + 46,
    endMins: 23 * 60,
    earlyGraceMins: 5,
    deadlineMins: 21 * 60,
    rewardStars: 5,
    penaltyPreset: 'deduct_free_day',
    penaltyNote: 'หัก Free Day 1 วัน',
    commandType: 'routine',
    defaultAuthMode: 'kid_pin',
    enabled: true,
    hidden: false,
    windowLabelTh: '20:46–23:00 น. (คำนวณเส้นตายอัตโนมัติ)',
    windowLabelEn: '20:46–23:00 (Auto Deadline)',
    titleTh: 'คืนมือถือ',
    titleEn: 'Return Phone',
    descriptionTh: 'ส่งคืนมือถือเข้าตู้พี่เลี้ยง (ระบบคำนวณเวลาอัตโนมัติ: ไม่ขอทำการบ้านคืนถึง 21:00 น. / ขอทำการบ้านแล้วคืนถึง 22:45 น.)',
    descriptionEn: 'Return mobile phone to cabinet (auto-calculates 21:00 if no homework registered vs 22:45 if registered).',
    tapLabelTh: '🌙 คืนมือถือ',
    tapLabelEn: '🌙 Return Phone',
    doneLabelTh: '✅ คืนมือถือแล้ว',
    doneLabelEn: '✅ Phone Returned',
  },
  {
    id: 'daily_penalty',
    emoji: '⚖️',
    startMins: 0,
    endMins: 23 * 60 + 59,
    earlyGraceMins: 0,
    deadlineMins: 23 * 60 + 59,
    rewardStars: 0,
    penaltyPreset: 'deduct_free_day',
    penaltyNote: 'หัก Free Day 1 วัน',
    commandType: 'penalty',
    defaultAuthMode: 'staff_pin',
    enabled: true,
    hidden: false,
    windowLabelTh: '00:00–23:59 น.',
    windowLabelEn: '00:00–23:59',
    titleTh: 'บทลงโทษ',
    titleEn: 'Daily Penalty',
    descriptionTh: 'บันทึกบทลงโทษประจำวัน (พี่เลี้ยงใส่ PIN ยืนยันเพื่อบันทึกโทษทันที)',
    descriptionEn: 'Record daily penalty immediately (Staff PIN confirmation).',
    tapLabelTh: '⚖️ บันทึกบทลงโทษ',
    tapLabelEn: '⚖️ Record Penalty',
    doneLabelTh: '⚖️ บันทึกแล้ว',
    doneLabelEn: '⚖️ Recorded',
  },
];

export const DEFAULT_HOMEWORK_CURFEW_MINS = 21 * 60; // 21:00 น. (3 ทุ่ม)

export function minsToHHMM(totalMins: number): string {
  const safe = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = String(Math.floor(safe / 60)).padStart(2, '0');
  const m = String(safe % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function getEffectiveHomeworkCurfewMins(settings?: Partial<AppSettings>): number {
  const raw = settings?.homeworkCurfewMins;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw < 1440) {
    return Math.round(raw);
  }
  return DEFAULT_HOMEWORK_CURFEW_MINS;
}

export function formatThaiCurfewClock(totalMins: number): string {
  const safe = Math.round(totalMins);
  const hhmm = minsToHHMM(safe);
  return safe === 21 * 60 ? `${hhmm} น. (3 ทุ่ม)` : `${hhmm} น.`;
}

export function compareLoginCommandsByTime(
  a: {
    startMins?: number;
    endMins?: number;
    deadlineMins?: number;
    alwaysOpen?: boolean;
    commandType?: LoginCommandType;
    kind?: CustomQuickCommand['kind'];
  },
  b: {
    startMins?: number;
    endMins?: number;
    deadlineMins?: number;
    alwaysOpen?: boolean;
    commandType?: LoginCommandType;
    kind?: CustomQuickCommand['kind'];
  }
): number {
  const aStart = typeof a.startMins === 'number' ? a.startMins : 0;
  const aEnd = typeof a.endMins === 'number' ? a.endMins : 23 * 60 + 59;
  const bStart = typeof b.startMins === 'number' ? b.startMins : 0;
  const bEnd = typeof b.endMins === 'number' ? b.endMins : 23 * 60 + 59;

  const aAllDay = Boolean(a.alwaysOpen) || (aStart === 0 && aEnd >= 23 * 60 + 59);
  const bAllDay = Boolean(b.alwaysOpen) || (bStart === 0 && bEnd >= 23 * 60 + 59);

  if (aAllDay !== bAllDay) {
    return aAllDay ? 1 : -1;
  }
  if (!aAllDay) {
    if (aStart !== bStart) return aStart - bStart;
    if (aEnd !== bEnd) return aEnd - bEnd;
    const aDeadline = typeof a.deadlineMins === 'number' ? a.deadlineMins : aEnd;
    const bDeadline = typeof b.deadlineMins === 'number' ? b.deadlineMins : bEnd;
    if (aDeadline !== bDeadline) return aDeadline - bDeadline;
  }
  const aIsPenalty = a.commandType === 'penalty' || a.kind === 'penalty';
  const bIsPenalty = b.commandType === 'penalty' || b.kind === 'penalty';
  if (aIsPenalty !== bIsPenalty) {
    return aIsPenalty ? 1 : -1;
  }
  return 0;
}

export function getDefaultCoreCommandDaySchedule(
  actionId: HomeQuickActionId
): CommandDaySchedule {
  switch (actionId) {
    case 'morning_phone_pickup':
    case 'morning_breakfast':
      return { scope: 'school_days' };
    case 'evening_computer_homework':
      return {
        scope: 'custom_days',
        daysOfWeek: [0, 1, 2, 3, 4],
        includePublicHoliday: true,
      };
    case 'evening_unlock_cartoon':
      return {
        scope: 'custom_days',
        daysOfWeek: [1, 2, 3, 4],
        includePublicHoliday: false,
      };
    case 'night_homework_permission':
    case 'night_return_phone':
      return {
        scope: 'custom_days',
        daysOfWeek: [0, 1, 2, 3, 4, 5],
        includePublicHoliday: true,
      };
    case 'daily_penalty':
    case 'morning_school':
    case 'afternoon_home':
    case 'evening_uniform_phone':
    default:
      return { scope: 'all_days' };
  }
}

export function normalizeCommandDaySchedule(
  raw?: CommandDaySchedule | null,
  fallback: CommandDaySchedule = { scope: 'all_days' }
): CommandDaySchedule {
  const scope: CommandDayScope =
    raw?.scope === 'school_days' ||
    raw?.scope === 'friday_freeday' ||
    raw?.scope === 'weekends_holidays' ||
    raw?.scope === 'custom_days' ||
    raw?.scope === 'all_days'
      ? raw.scope
      : fallback.scope;
  if (scope !== 'custom_days') {
    return { scope };
  }
  const cleanDays = Array.isArray(raw?.daysOfWeek)
    ? Array.from(
        new Set(
          raw.daysOfWeek
            .map((d) => Number(d))
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        )
      ).sort((a, b) => a - b)
    : Array.isArray(fallback.daysOfWeek)
    ? [...fallback.daysOfWeek]
    : [1, 2, 3, 4, 5];
  return {
    scope: 'custom_days',
    daysOfWeek: cleanDays,
    includePublicHoliday:
      raw?.includePublicHoliday !== undefined
        ? Boolean(raw.includePublicHoliday)
        : Boolean(fallback.includePublicHoliday),
  };
}

export function doesDayScheduleMatchDate(
  schedule: CommandDaySchedule | undefined,
  now: Date,
  isPublicHolidayToday = false
): boolean {
  if (!schedule || schedule.scope === 'all_days') return true;
  const day = now.getDay();
  const isHol = isPublicHoliday(now, isPublicHolidayToday);
  const isWeekend = day === 0 || day === 6;

  switch (schedule.scope) {
    case 'school_days':
      return day >= 1 && day <= 5 && !isHol;
    case 'friday_freeday':
      return day === 6;
    case 'weekends_holidays':
      return isWeekend || isHol;
    case 'custom_days': {
      const days = Array.isArray(schedule.daysOfWeek) ? schedule.daysOfWeek : [];
      if (isHol) {
        if (schedule.includePublicHoliday) return true;
        return isWeekend && days.includes(day);
      }
      return days.includes(day);
    }
    default:
      return true;
  }
}

export function doesDayScheduleAppearInZone(
  schedule: CommandDaySchedule,
  zone: 'school' | 'friday' | 'holiday'
): boolean {
  if (schedule.scope === 'all_days') return true;
  if (zone === 'school') {
    if (schedule.scope === 'school_days') return true;
    if (schedule.scope === 'custom_days') {
      const days = schedule.daysOfWeek ?? [];
      return days.some((d) => d >= 1 && d <= 5);
    }
    return false;
  }
  if (zone === 'friday') {
    if (schedule.scope === 'friday_freeday' || schedule.scope === 'weekends_holidays') return true;
    if (schedule.scope === 'custom_days') {
      return (schedule.daysOfWeek ?? []).includes(6);
    }
    return false;
  }
  // holiday
  if (schedule.scope === 'weekends_holidays') return true;
  if (schedule.scope === 'custom_days') {
    const days = schedule.daysOfWeek ?? [];
    return Boolean(schedule.includePublicHoliday) || days.includes(0) || days.includes(6);
  }
  return false;
}

export function getPrimaryCommandZone(
  schedule: CommandDaySchedule
): 'school' | 'friday' | 'holiday' | 'everyday' {
  if (schedule.scope === 'school_days') return 'school';
  if (schedule.scope === 'friday_freeday') return 'friday';
  if (schedule.scope === 'weekends_holidays') return 'holiday';
  if (schedule.scope === 'all_days') return 'everyday';
  const days = schedule.daysOfWeek ?? [];
  const hasSchoolDays = days.some((d) => d >= 1 && d <= 5);
  const hasHoliday = Boolean(schedule.includePublicHoliday) || days.includes(0) || days.includes(6);
  if (hasSchoolDays && hasHoliday) return 'everyday';
  if (days.length === 1 && days[0] === 6 && !hasHoliday) return 'friday';
  if (hasHoliday && !hasSchoolDays) return 'holiday';
  return 'school';
}

const SHORT_THAI_DAY_MAP: Record<number, string> = {
  1: 'จ',
  2: 'อ',
  3: 'พ',
  4: 'พฤ',
  5: 'ศ',
  6: 'ส',
  0: 'อา',
};

const SHORT_EN_DAY_MAP: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  0: 'Sun',
};

export function formatCommandDayScheduleBadge(
  schedule: CommandDaySchedule | undefined,
  lang: Language
): { icon: string; label: string; toneClass: string } {
  const norm = normalizeCommandDaySchedule(schedule);
  if (norm.scope === 'all_days') {
    return {
      icon: '🌐',
      label: lang === 'th' ? 'ใช้ทุกวัน' : 'Every Day',
      toneClass: 'bg-[#F3EFFA] border-[#D5C6F0] text-[#4C2F82]',
    };
  }
  if (norm.scope === 'school_days') {
    return {
      icon: '🏫',
      label: lang === 'th' ? 'วันไปโรงเรียน (จ–ศ)' : 'School Days (Mon–Fri)',
      toneClass: 'bg-[#E8F4FC] border-[#BBDDF2] text-[#1F4E78]',
    };
  }
  if (norm.scope === 'friday_freeday') {
    return {
      icon: '🎈',
      label: lang === 'th' ? 'วันเสาร์ Free Day' : 'Saturday Free Day',
      toneClass: 'bg-[#FFF0F6] border-[#F4C2D7] text-[#8E1B4C]',
    };
  }
  if (norm.scope === 'weekends_holidays') {
    return {
      icon: '☀️',
      label: lang === 'th' ? 'วันหยุด (ส–อา / นักขัตฤกษ์)' : 'Weekends & Holidays',
      toneClass: 'bg-[#FFF6DF] border-[#EED08B] text-[#7A5411]',
    };
  }
  const ordered = [1, 2, 3, 4, 5, 6, 0].filter((d) => (norm.daysOfWeek ?? []).includes(d));
  const dayNames = ordered
    .map((d) => (lang === 'th' ? SHORT_THAI_DAY_MAP[d] : SHORT_EN_DAY_MAP[d]))
    .join(', ');
  const holSuffix = norm.includePublicHoliday
    ? lang === 'th'
      ? ' + นักขัตฤกษ์'
      : ' + Holiday'
    : '';
  const primary = getPrimaryCommandZone(norm);
  const toneClass =
    primary === 'holiday'
      ? 'bg-[#FFF6DF] border-[#EED08B] text-[#7A5411]'
      : primary === 'friday'
      ? 'bg-[#FFF0F6] border-[#F4C2D7] text-[#8E1B4C]'
      : primary === 'school'
      ? 'bg-[#E8F4FC] border-[#BBDDF2] text-[#1F4E78]'
      : 'bg-[#F3EFFA] border-[#D5C6F0] text-[#4C2F82]';
  return {
    icon: '📅',
    label: dayNames ? `${dayNames}${holSuffix}` : lang === 'th' ? 'ยังไม่เลือกวัน' : 'No days',
    toneClass,
  };
}

export function getEffectiveHomeQuickActions(
  settings?: Partial<AppSettings>,
  includeHidden = false,
  now?: Date
): HomeQuickActionConfig[] {
  const overrides = settings?.timedCommandSchedule;
  const curfewHHMM = minsToHHMM(getEffectiveHomeworkCurfewMins(settings));
  const day = now?.getDay();
  const isHolidayToday = now ? isPublicHoliday(now, Boolean(settings?.isPublicHolidayToday)) : false;
  const isSaturdayFreeDay = day === 6 && !includeHidden;
  const isSaturdayMorning = day === 6 && !includeHidden;
  const isSundayMorning = day === 0 && !isHolidayToday && !includeHidden;
  const isWeekendDay = isSaturdayMorning || isSundayMorning;
  const isWeekendOrHolidayMorning =
    isSaturdayMorning || isSundayMorning || (isHolidayToday && !includeHidden);
  const weekendPreset = getEffectiveWeekendLatePenaltyPreset(settings);
  const weekendPenaltyShortTh =
    weekendPreset === 'weekend_late_no_freeday_no_711'
      ? 'งดฟรีเดย์ 1 วัน (เด็กเล็กงดสั่งเซเว่น)'
      : 'งดใช้โทรศัพท์ 18:30–22:45 น. (เด็กเล็กงดสั่งเซเว่น)';
  const weekendPenaltyShortEn =
    weekendPreset === 'weekend_late_no_freeday_no_711'
      ? 'No Free Day 1 day (Younger: No 7-Eleven)'
      : 'No phone 18:30–22:45 (Younger: No 7-Eleven)';

  const saturdayFreeDayHiddenIds = new Set<HomeQuickActionId>([
    'morning_phone_pickup',
    'morning_breakfast',
    'evening_unlock_cartoon',
    'night_homework_permission',
    'night_return_phone',
  ]);
  const sundayHiddenIds = new Set<HomeQuickActionId>([
    'morning_phone_pickup',
    'morning_breakfast',
    'evening_unlock_cartoon',
  ]);

  const baseList = HOME_QUICK_ACTIONS.filter((a) => {
    if (includeHidden || !now) return true;
    const ovSchedule = overrides?.[a.id]?.daySchedule;
    if (ovSchedule) {
      return doesDayScheduleMatchDate(ovSchedule, now, isHolidayToday);
    }
    if (isSaturdayFreeDay && saturdayFreeDayHiddenIds.has(a.id)) return false;
    if (isSundayMorning && sundayHiddenIds.has(a.id)) return false;
    if (
      isHolidayToday &&
      (a.id === 'morning_phone_pickup' || a.id === 'morning_breakfast')
    ) {
      return false;
    }
    return true;
  });

  const mapped = baseList.map((action) => {
    const ov = overrides?.[action.id];
    const effectiveDaySchedule = normalizeCommandDaySchedule(
      ov?.daySchedule,
      getDefaultCoreCommandDaySchedule(action.id)
    );
    let startMins =
      ov &&
      typeof ov.startMins === 'number' &&
      Number.isFinite(ov.startMins) &&
      ov.startMins >= 0 &&
      ov.startMins < 1440
        ? Math.round(ov.startMins)
        : action.startMins;
    let endMins =
      ov &&
      typeof ov.endMins === 'number' &&
      Number.isFinite(ov.endMins) &&
      ov.endMins >= 0 &&
      ov.endMins < 1440
        ? Math.round(ov.endMins)
        : action.endMins;
    let earlyGraceMins =
      ov &&
      typeof ov.earlyGraceMins === 'number' &&
      Number.isFinite(ov.earlyGraceMins) &&
      ov.earlyGraceMins >= 0 &&
      ov.earlyGraceMins <= 120
        ? Math.round(ov.earlyGraceMins)
        : action.earlyGraceMins;
    let deadlineMins =
      ov &&
      typeof ov.deadlineMins === 'number' &&
      Number.isFinite(ov.deadlineMins) &&
      ov.deadlineMins >= 0 &&
      ov.deadlineMins < 1440
        ? Math.round(ov.deadlineMins)
        : action.id === 'night_return_phone' && typeof settings?.homeworkCurfewMins === 'number'
        ? getEffectiveHomeworkCurfewMins(settings)
        : action.deadlineMins;
    let rewardStars =
      ov && typeof ov.rewardStars === 'number' && Number.isFinite(ov.rewardStars)
        ? Math.max(0, Math.min(50, Math.round(ov.rewardStars)))
        : action.rewardStars;
    let emoji = ov?.emoji?.trim() || action.emoji;
    let titleTh = ov?.titleTh?.trim() || action.titleTh;
    let titleEn = ov?.titleEn?.trim() || action.titleEn;
    let descriptionTh = ov?.descriptionTh !== undefined ? ov.descriptionTh : action.descriptionTh;
    let descriptionEn = ov?.descriptionEn !== undefined ? ov.descriptionEn : action.descriptionEn;
    let penaltyPreset = ov?.penaltyPreset !== undefined ? ov.penaltyPreset : action.penaltyPreset;
    const penaltyNote = ov?.penaltyNote !== undefined ? ov.penaltyNote : action.penaltyNote;
    const commandType: LoginCommandType = ov?.commandType ?? action.commandType;
    let enabled = ov?.enabled !== undefined ? Boolean(ov.enabled) : action.enabled;
    let hidden = ov?.hidden !== undefined ? Boolean(ov.hidden) : action.hidden;

    // Legacy Weekend/Free Day automatic labels & schedules apply ONLY when the Creator has not
    // explicitly configured a custom daySchedule or titleTh for that core button.
    const hasExplicitUserConfig = Boolean(ov && (ov.daySchedule || ov.titleTh));

    if (!hasExplicitUserConfig && isSaturdayFreeDay && action.id === 'afternoon_home') {
      startMins = 13 * 60 + 45;
      endMins = 14 * 60;
      deadlineMins = 14 * 60;
      earlyGraceMins = 0;
      penaltyPreset = 'no_fine_zero_stars';
      titleTh = 'เก็บมือถือบ่ายวันหยุด (เสาร์ Free Day)';
      titleEn = 'Holiday Phone Storage (Saturday Free Day)';
      descriptionTh =
        'วันเสาร์ Free Day · เก็บมือถือ 13:45–14:00 น. (วันนี้สั่งเซเว่นได้นะคะ) · รับมือถือเย็น 18:15–20:00 น.';
      descriptionEn =
        'Saturday Free Day · Store mobile phone 13:45–14:00 (7-Eleven orders available today!) · Evening pickup 18:15–20:00.';
    } else if (!hasExplicitUserConfig && isSaturdayFreeDay && action.id === 'evening_uniform_phone') {
      emoji = '📱';
      startMins = 18 * 60 + 15;
      endMins = 20 * 60;
      deadlineMins = 20 * 60;
      earlyGraceMins = 0;
      penaltyPreset = 'no_fine_zero_stars';
      titleTh = 'ทำภารกิจเสร็จ/รับมือถือ (เสาร์ Free Day)';
      titleEn = 'Pick Up Mobile Phone (Saturday Free Day)';
      descriptionTh =
        'วันเสาร์ Free Day · มารับโทรศัพท์มือถือ 18:15–20:00 น. · คืนวันเสาร์ไม่ต้องเก็บมือถือค่ะ (เช้าวันอาทิตย์เด็กโตตื่นเช็คอิน 08:15–08:31 น. / เด็กเล็ก 08:35–08:40 น.)';
      descriptionEn =
        'Saturday Free Day · Pick up phone 18:15–20:00 · Keep phone tonight (Sunday wake-up check-in: Older 08:15–08:31 / Younger 08:35–08:40).';
    } else if (!hasExplicitUserConfig && isWeekendOrHolidayMorning && action.id === 'morning_school') {
      emoji = isHolidayToday && !isSaturdayMorning && !isSundayMorning ? '🎉' : '☀️';
      enabled = true;
      hidden = false;
      penaltyPreset = 'no_fine_zero_stars';
      if (isSaturdayMorning) {
        startMins = 8 * 60 + 15;
        endMins = 12 * 60;
        deadlineMins = 8 * 60 + 36;
        earlyGraceMins = 0;
        rewardStars = 10;
        titleTh = 'เช็คอินตื่นเช้าวันเสาร์ (กดชื่อตัวเองได้เลย)';
        titleEn = 'Saturday Morning Check-In (Direct Tap)';
        descriptionTh =
          'เปิด 08:15–08:35 น. (อนุโลมได้ไม่เกิน 1 นาที / ถึง 08:36 น.) · กดชื่อตัวเองได้เลย ไม่ต้องใส่รหัส · ห้ามกดแทนเพื่อน · เกิน 08:36 น. บทลงโทษตามที่ตัวเองโหวต';
        descriptionEn =
          'Opens 08:15–08:35 (1-min grace to 08:36) · Direct self-tap without PIN · Never tap for friends · Past 08:36 applies your voted penalty.';
      } else if (isSundayMorning) {
        startMins = 6 * 60 + 30;
        endMins = 12 * 60;
        deadlineMins = 8 * 60 + 25;
        earlyGraceMins = 0;
        rewardStars = 15;
        titleTh = 'เช็คอินเช้าวันอาทิตย์ (กดชื่อตัวเองได้เลย)';
        titleEn = 'Sunday Morning Check-In (Direct Tap)';
        descriptionTh = `ไม่เกิน 08:15 น. (+15 ⭐ · อนุโลมได้ไม่เกิน 10 นาที / ถึง 08:25 น.) · กดชื่อตัวเองได้เลย ไม่ต้องใส่รหัส · เกิน 08:25 น.: ${weekendPenaltyShortTh}`;
        descriptionEn = `By 08:15 (+15 ⭐ · 10-min grace to 08:25) · Direct self-tap without PIN · Past 08:25: ${weekendPenaltyShortEn}`;
      } else {
        startMins = 6 * 60 + 30;
        endMins = 12 * 60;
        deadlineMins = 8 * 60 + 25;
        earlyGraceMins = 0;
        rewardStars = 10;
        titleTh = 'เช็คอินเช้าวันหยุด (กดชื่อตัวเองได้เลย)';
        titleEn = 'Holiday Morning Check-In (Direct Tap)';
        descriptionTh = `ไม่เกิน 08:15 น. (+10 ⭐ · อนุโลมได้ไม่เกิน 10 นาที / ถึง 08:25 น.) · กดชื่อตัวเองได้เลย ไม่ต้องใส่รหัส · เกิน 08:25 น.: ${weekendPenaltyShortTh}`;
        descriptionEn = `By 08:15 (+10 ⭐ · 10-min grace to 08:25) · Direct self-tap without PIN · Past 08:25: ${weekendPenaltyShortEn}`;
      }
    } else if (!hasExplicitUserConfig && isWeekendDay && action.id === 'afternoon_home') {
      enabled = true;
      hidden = false;
      penaltyPreset = 'no_fine_zero_stars';
      startMins = 12 * 60;
      endMins = 18 * 60;
      deadlineMins = 14 * 60;
      earlyGraceMins = 0;
      titleTh = 'กลับบ้าน & เก็บมือถือ (เสาร์-อาทิตย์)';
      titleEn = 'Return Home & Store Phone (Weekend)';
      descriptionTh =
        'วันหยุดเสาร์-อาทิตย์ · เช็คอินกลับบ้าน เก็บมือถือ และฝึกนิสัยตรงเวลา (รุ่นโตควรถึงก่อน 14:00 น.)';
      descriptionEn =
        'Weekend schedule · Check in arriving home and store phone (Group 2 recommended by 14:00).';
    } else if (!hasExplicitUserConfig && isSaturdayMorning && action.id === 'evening_uniform_phone') {
      emoji = '📱';
      enabled = true;
      hidden = false;
      penaltyPreset = 'no_fine_zero_stars';
      startMins = 18 * 60;
      endMins = 20 * 60 + 30;
      deadlineMins = 19 * 60 + 30;
      earlyGraceMins = 10;
      titleTh = 'อาบน้ำ-งานบ้าน & รับมือถือรอบเย็น';
      titleEn = 'Chores & Evening Phone';
      descriptionTh = 'วันเสาร์ · อาบน้ำ ทำงานบ้าน และรับมือถือรอบเย็น (18:00–20:30 น.)';
      descriptionEn = 'Saturday · Shower, chores and collect evening phone (18:00–20:30).';
    } else if (!hasExplicitUserConfig && isWeekendDay) {
      enabled = true;
      hidden = false;
    }

    const sStr = minsToHHMM(startMins);
    const eStr = minsToHHMM(endMins);
    const isReturn = action.id === 'night_return_phone';
    const dStr = minsToHHMM(deadlineMins);
    return {
      ...action,
      emoji,
      titleTh,
      titleEn,
      descriptionTh,
      descriptionEn,
      startMins,
      endMins,
      earlyGraceMins,
      deadlineMins,
      rewardStars,
      penaltyPreset,
      penaltyNote,
      commandType,
      daySchedule: effectiveDaySchedule,
      enabled,
      hidden,
      tapLabelTh: `${emoji} ${titleTh}`,
      tapLabelEn: `${emoji} ${titleEn}`,
      windowLabelTh: isReturn
        ? `${sStr}–${eStr} น. (Curfew ${ov?.deadlineMins !== undefined ? dStr : curfewHHMM})`
        : isWeekendOrHolidayMorning && action.id === 'morning_school'
        ? isSaturdayMorning
          ? `08:15–08:35 น. (อนุโลมถึง 08:36 น. · สายรับเช็คถึง ${eStr} น.)`
          : `${sStr}–${eStr} น. (≤ 08:15 น. · อนุโลมถึง 08:25 น.)`
        : `${sStr}–${eStr} น.`,
      windowLabelEn: isReturn
        ? `${sStr}–${eStr} (${ov?.deadlineMins !== undefined ? dStr : curfewHHMM} Curfew)`
        : isWeekendOrHolidayMorning && action.id === 'morning_school'
        ? isSaturdayMorning
          ? `08:15–08:35 (Grace to 08:36 · Late until ${eStr})`
          : `${sStr}–${eStr} (≤ 08:15 · Grace to 08:25)`
        : `${sStr}–${eStr}`,
    };
  });
  const list = includeHidden ? mapped : mapped.filter((a) => !a.hidden);
  return [...list].sort(compareLoginCommandsByTime);
}

export function getEffectiveHomeworkPermissionWindow(settings?: Partial<AppSettings>): {
  startMins: number;
  endMins: number;
  labelTh: string;
  labelEn: string;
} {
  const found =
    getEffectiveHomeQuickActions(settings, true).find((a) => a.id === 'night_homework_permission') ??
    HOME_QUICK_ACTIONS.find((a) => a.id === 'night_homework_permission')!;
  return {
    startMins: found.startMins,
    endMins: found.endMins,
    labelTh: found.windowLabelTh,
    labelEn: found.windowLabelEn,
  };
}

export function getEffectiveMorningPhoneWindow(settings?: Partial<AppSettings>): {
  startMins: number;
  endMins: number;
  labelTh: string;
  labelEn: string;
} {
  const found =
    getEffectiveHomeQuickActions(settings, true).find((a) => a.id === 'morning_phone_pickup') ??
    HOME_QUICK_ACTIONS.find((a) => a.id === 'morning_phone_pickup')!;
  return {
    startMins: found.startMins,
    endMins: found.endMins,
    labelTh: found.windowLabelTh,
    labelEn: found.windowLabelEn,
  };
}

export function isActionWithinTimeWindow(
  startMins: number,
  endMins: number,
  earlyGraceMins: number,
  deadlineMins: number | undefined,
  penaltyPreset: string | undefined,
  now: Date
): boolean {
  const mins = getMinutesOfDay(now);
  const grace = Math.max(0, Math.min(120, Math.round(earlyGraceMins || 0)));
  const effectiveStart =
    startMins === 0 && endMins >= 23 * 60 + 59
      ? 0
      : ((startMins - grace) % 1440 + 1440) % 1440;
  let effectiveEnd = endMins;
  if (
    penaltyPreset === 'lock_after_deadline' &&
    typeof deadlineMins === 'number' &&
    Number.isFinite(deadlineMins)
  ) {
    if (startMins <= endMins && deadlineMins >= startMins && deadlineMins <= endMins) {
      effectiveEnd = deadlineMins;
    }
  }
  if (effectiveStart <= effectiveEnd) {
    return mins >= effectiveStart && mins <= effectiveEnd;
  }
  return mins >= effectiveStart || mins <= effectiveEnd;
}

export function isActionPastCloseTime(
  startMins: number,
  endMins: number,
  earlyGraceMins: number,
  deadlineMins: number | undefined,
  penaltyPreset: string | undefined,
  now: Date
): boolean {
  if (
    isActionWithinTimeWindow(
      startMins,
      endMins,
      earlyGraceMins,
      deadlineMins,
      penaltyPreset,
      now
    )
  ) {
    return false;
  }
  const mins = getMinutesOfDay(now);
  let effectiveEnd = endMins;
  if (
    penaltyPreset === 'lock_after_deadline' &&
    typeof deadlineMins === 'number' &&
    Number.isFinite(deadlineMins)
  ) {
    if (startMins <= endMins && deadlineMins >= startMins && deadlineMins <= endMins) {
      effectiveEnd = deadlineMins;
    }
  }
  if (startMins <= endMins) {
    return mins > effectiveEnd;
  }
  return false;
}

export function isHomeActionOpenAt(
  actionId: HomeQuickActionId,
  now: Date,
  settings?: Partial<AppSettings>
): boolean {
  const cfg = getEffectiveHomeQuickActions(settings, false, now).find((a) => a.id === actionId);
  if (!cfg || !cfg.enabled || cfg.hidden) return false;
  if (actionId === 'night_return_phone') {
    const autoRule = getAutoReturnPhoneRuleConfig(settings);
    if (autoRule.enabled) {
      const minClose = Math.min(
        23 * 60 + 59,
        Math.max(autoRule.noHomeworkDeadlineMins, autoRule.homeworkExtendedDeadlineMins) + 15
      );
      const effectiveEnd = Math.max(cfg.endMins, minClose);
      return isActionWithinTimeWindow(
        cfg.startMins,
        effectiveEnd,
        cfg.earlyGraceMins,
        cfg.deadlineMins,
        'no_fine_zero_stars',
        now
      );
    }
  }
  return isActionWithinTimeWindow(
    cfg.startMins,
    cfg.endMins,
    cfg.earlyGraceMins,
    cfg.deadlineMins,
    cfg.penaltyPreset,
    now
  );
}

export function isHomeActionExpiredAt(
  actionId: HomeQuickActionId,
  now: Date,
  settings?: Partial<AppSettings>
): boolean {
  const cfg = getEffectiveHomeQuickActions(settings, false, now).find((a) => a.id === actionId);
  if (!cfg || !cfg.enabled || cfg.hidden) return true;
  if (actionId === 'night_return_phone') {
    const autoRule = getAutoReturnPhoneRuleConfig(settings);
    if (autoRule.enabled) {
      const minClose = Math.min(
        23 * 60 + 59,
        Math.max(autoRule.noHomeworkDeadlineMins, autoRule.homeworkExtendedDeadlineMins) + 15
      );
      const effectiveEnd = Math.max(cfg.endMins, minClose);
      return isActionPastCloseTime(
        cfg.startMins,
        effectiveEnd,
        cfg.earlyGraceMins,
        cfg.deadlineMins,
        'no_fine_zero_stars',
        now
      );
    }
  }
  return isActionPastCloseTime(
    cfg.startMins,
    cfg.endMins,
    cfg.earlyGraceMins,
    cfg.deadlineMins,
    cfg.penaltyPreset,
    now
  );
}

export interface ComputerHomeworkPrereqItem {
  key: 'wash' | 'dry' | 'iron' | 'shower' | 'uniform';
  labelTh: string;
  labelEn: string;
  done: boolean;
}

export interface ComputerHomeworkPrereqStatus {
  ready: boolean;
  items: ComputerHomeworkPrereqItem[];
  missingLabelsTh: string[];
  missingLabelsEn: string[];
}

export function getComputerHomeworkPrereqStatus(kid: Member): ComputerHomeworkPrereqStatus {
  const allDoneByPhone = Boolean(kid.daily.eveningPhoneUnlocked);
  const items: ComputerHomeworkPrereqItem[] = [
    {
      key: 'wash',
      labelTh: 'ซักผ้า',
      labelEn: 'Wash clothes',
      done: Boolean(kid.daily.eveningChecklist?.[0] || allDoneByPhone),
    },
    {
      key: 'dry',
      labelTh: 'ตากผ้า',
      labelEn: 'Hang laundry',
      done: Boolean(kid.daily.choresChecked || allDoneByPhone),
    },
    {
      key: 'iron',
      labelTh: 'รีดผ้า',
      labelEn: 'Iron clothes',
      done: Boolean(kid.daily.eveningChecklist?.[1] || allDoneByPhone),
    },
    {
      key: 'shower',
      labelTh: 'อาบน้ำ',
      labelEn: 'Take a shower',
      done: Boolean(kid.daily.eveningChecklist?.[3] || allDoneByPhone),
    },
    {
      key: 'uniform',
      labelTh: 'ตรวจชุด',
      labelEn: 'Check uniform',
      done: Boolean(kid.daily.eveningChecklist?.[2] || allDoneByPhone),
    },
  ];
  const missing = items.filter((i) => !i.done);
  return {
    ready: missing.length === 0,
    items,
    missingLabelsTh: missing.map((m) => m.labelTh),
    missingLabelsEn: missing.map((m) => m.labelEn),
  };
}

export function isHomeActionDoneForKid(actionId: HomeQuickActionId, kid: Member): boolean {
  switch (actionId) {
    case 'morning_phone_pickup':
      return Boolean(kid.daily.morningPhonePickupChecked);
    case 'morning_breakfast':
      return Boolean(kid.daily.breakfastChecked);
    case 'morning_school':
      return Boolean(kid.daily.vanOrMorningChecked);
    case 'afternoon_home':
      return Boolean(kid.daily.returnedHomeChecked);
    case 'evening_uniform_phone':
      return Boolean(kid.daily.eveningPhoneUnlocked);
    case 'evening_computer_homework':
      return Boolean(kid.daily.computerHomeworkChecked);
    case 'evening_unlock_cartoon':
      return Boolean(kid.daily.bossStageUnlocked);
    case 'night_homework_permission':
      return Boolean(kid.daily.homeworkRegisteredSubject);
    case 'night_return_phone':
      return Boolean(kid.daily.phoneReturnedChecked);
    case 'daily_penalty':
      return false;
  }
}

export function doesKidHavePhone(
  kidId: string,
  settings?: Partial<AppSettings>
): boolean {
  const withoutList = settings?.kidsWithoutPhoneIds;
  if (!Array.isArray(withoutList) || withoutList.length === 0) return true;
  return !withoutList.includes(kidId);
}

export interface KidLoginPermissionStatus {
  allowed: boolean;
  reason: 'has_phone' | 'manual_allow' | 'blocked';
  hasPhone: boolean;
  manuallyAllowed: boolean;
  phoneLoginEnabled: boolean;
}

export function getKidLoginPermission(
  kidId: string,
  settings?: Partial<AppSettings>
): KidLoginPermissionStatus {
  const phoneLoginEnabled = settings?.allowPhoneKidsLogin !== false;
  const hasPhone = doesKidHavePhone(kidId, settings);
  const manuallyAllowed = Array.isArray(settings?.allowedKidLoginIds)
    ? settings.allowedKidLoginIds.includes(kidId)
    : false;

  if (manuallyAllowed) {
    return {
      allowed: true,
      reason: 'manual_allow',
      hasPhone,
      manuallyAllowed,
      phoneLoginEnabled,
    };
  }
  if (phoneLoginEnabled && hasPhone) {
    return {
      allowed: true,
      reason: 'has_phone',
      hasPhone,
      manuallyAllowed,
      phoneLoginEnabled,
    };
  }
  return {
    allowed: false,
    reason: 'blocked',
    hasPhone,
    manuallyAllowed,
    phoneLoginEnabled,
  };
}

export function canKidLoginFromHome(
  kid: Member,
  settings?: Partial<AppSettings>
): boolean {
  if (kid.role !== 'kid') return false;
  return getKidLoginPermission(kid.id, settings).allowed;
}

export function canKidUseCommand(
  commandId: string,
  kid: Member,
  settings?: Partial<AppSettings>,
  now?: Date
): boolean {
  if (commandId === 'evening_computer_homework' && kid.group !== 2) {
    return false;
  }
  const isWeekendOrHolidayNow =
    now !== undefined &&
    (now.getDay() === 6 ||
      now.getDay() === 0 ||
      isPublicHoliday(now, Boolean(settings?.isPublicHolidayToday)));
  // On weekends & holidays, wake-up check-in opens cleanly for EVERY child without weekday PIN/group restrictions
  if (isWeekendOrHolidayNow && commandId === 'morning_school') {
    return true;
  }
  const isWeekendDayNow = now !== undefined && (now.getDay() === 6 || now.getDay() === 0);
  if (isWeekendDayNow && commandId === 'afternoon_home') {
    return true;
  }
  const rule = settings?.commandPermissions?.[commandId];
  if (!rule) return true;
  const hasPhone = doesKidHavePhone(kid.id, settings);
  if (rule.phoneFilter === 'has_phone' && !hasPhone) return false;
  if (rule.phoneFilter === 'no_phone' && hasPhone) return false;
  if (rule.restrictToKidIds) {
    const allowed = Array.isArray(rule.allowedKidIds) ? rule.allowedKidIds : [];
    return allowed.includes(kid.id);
  }
  return true;
}

export interface AutoReturnPhoneRuleConfig {
  enabled: boolean;
  targetMode: 'match_homework_permission' | 'all_eligible' | 'custom_kids';
  targetKidIds: string[];
  noHomeworkDeadlineMins: number;
  noHomeworkPenaltyPreset: string;
  noHomeworkPenaltyNote: string;
  homeworkExtendedDeadlineMins: number;
  homeworkExtendedPenaltyPreset: string;
  homeworkExtendedPenaltyNote: string;
}

export function getAutoReturnPhoneRuleConfig(
  settings?: Partial<AppSettings>
): AutoReturnPhoneRuleConfig {
  const slot = settings?.timedCommandSchedule?.night_return_phone;
  const noHomeworkDeadlineMins =
    slot &&
    typeof slot.noHomeworkDeadlineMins === 'number' &&
    Number.isFinite(slot.noHomeworkDeadlineMins) &&
    slot.noHomeworkDeadlineMins >= 0 &&
    slot.noHomeworkDeadlineMins < 1440
      ? Math.round(slot.noHomeworkDeadlineMins)
      : DEFAULT_HOMEWORK_CURFEW_MINS;
  const homeworkExtendedDeadlineMins =
    slot &&
    typeof slot.homeworkExtendedDeadlineMins === 'number' &&
    Number.isFinite(slot.homeworkExtendedDeadlineMins) &&
    slot.homeworkExtendedDeadlineMins >= 0 &&
    slot.homeworkExtendedDeadlineMins < 1440
      ? Math.round(slot.homeworkExtendedDeadlineMins)
      : 22 * 60 + 45;
  const noHomeworkPenaltyPreset =
    slot?.noHomeworkPenaltyPreset?.trim() || 'deduct_free_day';
  const noHomeworkPenaltyNote =
    slot?.noHomeworkPenaltyNote !== undefined
      ? slot.noHomeworkPenaltyNote
      : `เลย ${minsToHHMM(noHomeworkDeadlineMins)} น. (ไม่ได้ขอทำการบ้าน) หัก Free Day 1 วัน`;
  const fallbackSlotPenalty =
    slot?.penaltyPreset && slot.penaltyPreset !== 'lock_after_deadline'
      ? slot.penaltyPreset.trim()
      : '';
  const homeworkExtendedPenaltyPreset =
    slot?.homeworkExtendedPenaltyPreset?.trim() || fallbackSlotPenalty || 'deduct_free_day';
  const homeworkExtendedPenaltyNote =
    slot?.homeworkExtendedPenaltyNote !== undefined
      ? slot.homeworkExtendedPenaltyNote
      : `เลย ${minsToHHMM(homeworkExtendedDeadlineMins)} น. (ขอทำการบ้าน) หัก Free Day 1 วัน`;
  const targetMode =
    slot?.noHomeworkTargetMode === 'all_eligible' ||
    slot?.noHomeworkTargetMode === 'custom_kids'
      ? slot.noHomeworkTargetMode
      : 'match_homework_permission';
  return {
    enabled: slot?.autoNoHomeworkRuleEnabled !== false,
    targetMode,
    targetKidIds: Array.isArray(slot?.noHomeworkTargetKidIds)
      ? slot.noHomeworkTargetKidIds
      : [],
    noHomeworkDeadlineMins,
    noHomeworkPenaltyPreset,
    noHomeworkPenaltyNote,
    homeworkExtendedDeadlineMins,
    homeworkExtendedPenaltyPreset,
    homeworkExtendedPenaltyNote,
  };
}

export function isKidInAutoNoHomework21Rule(
  kid: Member,
  settings?: Partial<AppSettings>
): boolean {
  const rule = getAutoReturnPhoneRuleConfig(settings);
  if (!rule.enabled) return false;
  if (rule.targetMode === 'custom_kids') {
    return rule.targetKidIds.includes(kid.id);
  }
  if (rule.targetMode === 'all_eligible') {
    return canKidUseCommand('night_return_phone', kid, settings);
  }
  return canKidUseCommand('night_homework_permission', kid, settings);
}

export interface KidReturnPhoneScheduleEval {
  caseKind: 'homework_registered' | 'no_homework_21_rule' | 'standard_curfew';
  hasRegisteredHomework: boolean;
  isAutoNoHwTarget: boolean;
  deadlineMins: number;
  deadlineTh: string;
  deadlineEn: string;
  penaltyPreset: string;
  penaltyNote: string;
  isPastDeadline: boolean;
  statusBadgeTh: string;
  statusBadgeEn: string;
}

export function evaluateKidReturnPhoneSchedule(
  kid: Member,
  now: Date,
  settings?: Partial<AppSettings>,
  lang: Language = 'th'
): KidReturnPhoneScheduleEval {
  const mins = getMinutesOfDay(now);
  const slot = settings?.timedCommandSchedule?.night_return_phone;
  const cfg = getEffectiveHomeQuickActions(settings, true).find(
    (a) => a.id === 'night_return_phone'
  )!;
  const rule = getAutoReturnPhoneRuleConfig(settings);
  const hasRegisteredHomework = Boolean(kid.daily.homeworkRegisteredSubject);
  const isAutoNoHwTarget = isKidInAutoNoHomework21Rule(kid, settings);

  let caseKind: KidReturnPhoneScheduleEval['caseKind'] = 'standard_curfew';
  let deadlineMins: number;
  let penaltyPreset =
    cfg.penaltyPreset && cfg.penaltyPreset !== 'lock_after_deadline'
      ? cfg.penaltyPreset
      : 'deduct_free_day';
  let penaltyNote = cfg.penaltyNote || 'หัก Free Day 1 วัน';

  if (rule.enabled) {
    if (hasRegisteredHomework) {
      caseKind = 'homework_registered';
      deadlineMins = rule.homeworkExtendedDeadlineMins;
      penaltyPreset = rule.homeworkExtendedPenaltyPreset;
      penaltyNote = rule.homeworkExtendedPenaltyNote;
    } else if (isAutoNoHwTarget) {
      caseKind = 'no_homework_21_rule';
      deadlineMins = rule.noHomeworkDeadlineMins;
      penaltyPreset = rule.noHomeworkPenaltyPreset;
      penaltyNote = rule.noHomeworkPenaltyNote;
    } else {
      caseKind = 'standard_curfew';
      deadlineMins =
        typeof slot?.deadlineMins === 'number'
          ? slot.deadlineMins
          : kid.group === 3
          ? 22 * 60 + 45
          : getEffectiveHomeworkCurfewMins(settings);
      if (kid.group === 3 && !slot?.penaltyPreset) {
        penaltyPreset = 'no_phone_tomorrow';
        penaltyNote = getPenaltySummaryText('no_phone_tomorrow', undefined, lang);
      }
    }
  } else {
    deadlineMins = hasRegisteredHomework
      ? rule.homeworkExtendedDeadlineMins
      : typeof slot?.deadlineMins === 'number'
      ? slot.deadlineMins
      : kid.group === 3
      ? 22 * 60 + 45
      : getEffectiveHomeworkCurfewMins(settings);
    if (hasRegisteredHomework) {
      caseKind = 'homework_registered';
      penaltyPreset = rule.homeworkExtendedPenaltyPreset;
      penaltyNote = rule.homeworkExtendedPenaltyNote;
    } else if (kid.group === 3 && !slot?.penaltyPreset) {
      penaltyPreset = 'no_phone_tomorrow';
      penaltyNote = getPenaltySummaryText('no_phone_tomorrow', undefined, lang);
    }
  }

  const deadlineTh = formatThaiCurfewClock(deadlineMins);
  const deadlineEn = minsToHHMM(deadlineMins);
  const isPastDeadline = mins > deadlineMins;

  let statusBadgeTh = '';
  let statusBadgeEn = '';
  if (caseKind === 'homework_registered') {
    statusBadgeTh = isPastDeadline
      ? `🚨 ขอทำการบ้าน · เลย ${deadlineEn} น. (ลงโทษทันที)`
      : `📝 ขอทำการบ้าน · คืนก่อน ${deadlineEn} น.`;
    statusBadgeEn = isPastDeadline
      ? `🚨 HW Past ${deadlineEn} (Penalty)`
      : `📝 HW By ${deadlineEn}`;
  } else if (caseKind === 'no_homework_21_rule') {
    statusBadgeTh = isPastDeadline
      ? `🚨 ไม่ได้ขอทำการบ้าน · เลย ${deadlineEn} น. (ลงโทษทันที)`
      : `⏰ ไม่ได้ขอทำการบ้าน · คืนก่อน ${deadlineEn} น.`;
    statusBadgeEn = isPastDeadline
      ? `🚨 No HW · Past ${deadlineEn} (Penalty)`
      : `⏰ No HW · Before ${deadlineEn}`;
  } else {
    statusBadgeTh = isPastDeadline
      ? `⚠️ เกิน ${deadlineEn} น.`
      : `🌙 คืนก่อน ${deadlineEn} น.`;
    statusBadgeEn = isPastDeadline ? `⚠️ Past ${deadlineEn}` : `🌙 By ${deadlineEn}`;
  }

  return {
    caseKind,
    hasRegisteredHomework,
    isAutoNoHwTarget,
    deadlineMins,
    deadlineTh,
    deadlineEn,
    penaltyPreset,
    penaltyNote,
    isPastDeadline,
    statusBadgeTh,
    statusBadgeEn,
  };
}

export function getCommandDenialReason(
  commandId: string,
  kid: Member,
  lang: Language,
  settings?: Partial<AppSettings>
): { title: string; subtitle: string; badgeTh: string; badgeEn: string } {
  if (commandId === 'evening_computer_homework' && kid.group !== 2) {
    return {
      badgeTh: '🌟 เฉพาะเด็กโต',
      badgeEn: '🌟 Older Kids Only',
      title:
        lang === 'th'
          ? `ปุ่มขอใช้คอมทำการบ้านเปิดเฉพาะรุ่นเด็กโตค่ะ`
          : `Computer Homework is for Older Kids Only`,
      subtitle:
        lang === 'th'
          ? `น้อง${kid.nickname} อยู่ใน${kid.group === 1 ? 'รุ่นเด็กเล็ก' : 'รุ่นพี่ใหญ่'} จึงไม่สามารถใช้ปุ่มนี้ได้ค่ะ (เฉพาะเด็กโตกลุ่ม 2)`
          : `${kid.nickname} is not in the Older Kids group (Group 2 only).`,
    };
  }
  const rule = settings?.commandPermissions?.[commandId];
  const hasPhone = doesKidHavePhone(kid.id, settings);
  if (rule?.phoneFilter === 'has_phone' && !hasPhone) {
    return {
      badgeTh: '📵 ไม่มีมือถือ',
      badgeEn: '📵 No Phone',
      title:
        lang === 'th'
          ? `น้อง${kid.nickname} ไม่มีมือถือ (ไม่ใช้ปุ่มนี้)`
          : `${kid.nickname} has no phone`,
      subtitle:
        lang === 'th'
          ? 'ปุ่มนี้เปิดเฉพาะเด็กที่มีมือถือค่ะ สามารถปรับรายชื่อได้ที่เมนู 👥 สิทธิ์ & มือถือ'
          : 'This command is enabled for kids with mobile phones only.',
    };
  }
  if (rule?.phoneFilter === 'no_phone' && hasPhone) {
    return {
      badgeTh: '📱 มีมือถือ',
      badgeEn: '📱 Has Phone',
      title:
        lang === 'th'
          ? `น้อง${kid.nickname} มีมือถือ (ปุ่มนี้สำหรับคนไม่มีมือถือ)`
          : `${kid.nickname} has a phone`,
      subtitle:
        lang === 'th'
          ? 'ปุ่มนี้กำหนดไว้เฉพาะเด็กที่ไม่มีมือถือค่ะ'
          : 'This command is set for kids without phones only.',
    };
  }
  return {
    badgeTh: '🚫 ไม่มีสิทธิ์',
    badgeEn: '🚫 Not Eligible',
    title:
      lang === 'th'
        ? `น้อง${kid.nickname} ยังไม่ได้เปิดสิทธิ์กดปุ่มนี้`
        : `${kid.nickname} is not enabled for this button`,
    subtitle:
      lang === 'th'
        ? 'สามารถติ๊กเพิ่มชื่อน้องได้ที่เมนู 👥 สิทธิ์ & มือถือ ค่ะ'
        : 'Enable this child in the Permissions & Phones editor.',
  };
}

export function getCommandAuthMode(
  commandId: string,
  settings?: Partial<AppSettings>,
  now?: Date
): CommandAuthMode {
  // On weekends and public holidays, morning wake-up check-in opens for direct self-tap by kids without PIN
  if (
    now &&
    commandId === 'morning_school' &&
    (now.getDay() === 6 ||
      now.getDay() === 0 ||
      isPublicHoliday(now, Boolean(settings?.isPublicHolidayToday)))
  ) {
    return 'self_tap';
  }
  const mode = settings?.commandPermissions?.[commandId]?.authMode;
  if (mode === 'kid_pin' || mode === 'self_tap' || mode === 'staff_pin') {
    return mode;
  }
  const coreDefault = HOME_QUICK_ACTIONS.find((a) => a.id === commandId)?.defaultAuthMode;
  if (coreDefault) return coreDefault;
  return 'staff_pin';
}

export function getCommandAuthModeMeta(
  mode: CommandAuthMode,
  lang: Language
): { icon: string; shortLabel: string; detailLabel: string } {
  if (mode === 'kid_pin') {
    return {
      icon: '🔑',
      shortLabel: lang === 'th' ? 'น้องใส่ PIN เอง' : 'Kid PIN',
      detailLabel:
        lang === 'th'
          ? 'น้องกดเปิดปุ่มเองได้เลย ไม่ต้องรอพี่เลี้ยง · ใส่ PIN 4 หลักของตัวเอง'
          : 'Kids open directly · 4-digit kid PIN required',
    };
  }
  if (mode === 'self_tap') {
    return {
      icon: '👆',
      shortLabel: lang === 'th' ? 'กดชื่อได้เลย' : 'Direct Tap',
      detailLabel:
        lang === 'th'
          ? 'น้องกดชื่อตัวเองได้เลย ไม่ต้องรอพี่เลี้ยงและไม่ต้องใส่รหัส'
          : 'Kids tap their own name directly without a PIN',
    };
  }
  return {
    icon: '🔐',
    shortLabel: lang === 'th' ? 'พี่เลี้ยงใส่ PIN' : 'Staff PIN',
    detailLabel:
      lang === 'th'
        ? 'ต้องให้พี่เลี้ยงใส่รหัส PIN ก่อนจึงแสดงรายชื่อน้อง'
        : 'Staff PIN required before showing kids list',
  };
}

export function getCommandPermissionSummary(
  commandId: string,
  kids: Member[],
  lang: Language,
  settings?: Partial<AppSettings>,
  now?: Date
): { restricted: boolean; eligibleCount: number; badge: string; authMode: CommandAuthMode } {
  const rule = settings?.commandPermissions?.[commandId];
  const authMode = getCommandAuthMode(commandId, settings, now);
  const isWeekendOrHolidayNow =
    now !== undefined &&
    (now.getDay() === 6 ||
      now.getDay() === 0 ||
      isPublicHoliday(now, Boolean(settings?.isPublicHolidayToday)));
  const isWeekendDayNow = now !== undefined && (now.getDay() === 6 || now.getDay() === 0);
  if (
    (isWeekendOrHolidayNow && commandId === 'morning_school') ||
    (isWeekendDayNow && commandId === 'afternoon_home')
  ) {
    return {
      restricted: false,
      eligibleCount: kids.length,
      badge: lang === 'th' ? 'ทุกคน' : 'All',
      authMode,
    };
  }
  const eligibleCount = kids.filter((k) => canKidUseCommand(commandId, k, settings, now)).length;
  if (!rule || ((rule.phoneFilter ?? 'all') === 'all' && !rule.restrictToKidIds)) {
    if (commandId === 'evening_computer_homework') {
      return {
        restricted: true,
        eligibleCount,
        badge:
          lang === 'th'
            ? `🌟 เฉพาะเด็กโต (${eligibleCount}/${kids.length})`
            : `🌟 Older Kids Only (${eligibleCount}/${kids.length})`,
        authMode,
      };
    }
    return {
      restricted: false,
      eligibleCount: kids.length,
      badge: lang === 'th' ? 'ทุกคน' : 'All',
      authMode,
    };
  }
  if (rule.phoneFilter === 'has_phone' && !rule.restrictToKidIds) {
    return {
      restricted: true,
      eligibleCount,
      badge:
        lang === 'th'
          ? `📱 เฉพาะมีมือถือ (${eligibleCount}/${kids.length})`
          : `📱 Phone Only (${eligibleCount}/${kids.length})`,
      authMode,
    };
  }
  if (rule.phoneFilter === 'no_phone' && !rule.restrictToKidIds) {
    return {
      restricted: true,
      eligibleCount,
      badge:
        lang === 'th'
          ? `📵 เฉพาะไม่มีมือถือ (${eligibleCount}/${kids.length})`
          : `📵 No Phone (${eligibleCount}/${kids.length})`,
      authMode,
    };
  }
  return {
    restricted: true,
    eligibleCount,
    badge:
      lang === 'th'
        ? `🎯 เลือกรายชื่อ (${eligibleCount}/${kids.length})`
        : `🎯 Custom (${eligibleCount}/${kids.length})`,
    authMode,
  };
}

export function evaluateOneTapHomeAction(
  actionId: HomeQuickActionId,
  kid: Member,
  now: Date,
  lang: Language,
  settings?: Partial<AppSettings>,
  isSickToday = false,
  detailOverride?: string,
  polls?: SecretPoll[]
): KioskResult {
  const cfg =
    getEffectiveHomeQuickActions(settings, false, now).find((a) => a.id === actionId) ??
    getEffectiveHomeQuickActions(settings, true).find((a) => a.id === actionId)!;
  if (!isHomeActionOpenAt(actionId, now, settings)) {
    return {
      success: false,
      emoji: '🔒',
      starsDelta: 0,
      bannerTitle:
        lang === 'th'
          ? `ปุ่ม "${cfg.titleTh}" ปิดให้บริการในเวลานี้`
          : `"${cfg.titleEn}" is Locked`,
      bannerSubtitle:
        lang === 'th'
          ? `เปิดให้กดเฉพาะช่วงเวลา ${cfg.windowLabelTh} เท่านั้นค่ะ`
          : `Only open during ${cfg.windowLabelEn}.`,
    };
  }

  if (!canKidUseCommand(actionId, kid, settings, now)) {
    const denied = getCommandDenialReason(actionId, kid, lang, settings);
    return {
      success: false,
      emoji: '🚫',
      starsDelta: 0,
      bannerTitle: denied.title,
      bannerSubtitle: denied.subtitle,
    };
  }

  if (actionId === 'morning_school') {
    return evaluateOneTapGoToSchool(kid, now, lang, settings, isSickToday, polls);
  }

  const mins = getMinutesOfDay(now);
  const todayKey = getDateKey(now);
  const eco = getEconomyConfig(settings);
  const earlyBonus = eco.early15MinBonusStars;
  const isAwayToday = isKidAwayOnDate(kid, todayKey, settings);

  const appendStarTx = (prev: Member, amount: number, reason: string, patch: Partial<Member>): Member => ({
    ...prev,
    ...patch,
    stars: Math.max(0, prev.stars + amount),
    starHistory: [
      {
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now.toISOString(),
        reason,
        amount,
      },
      ...prev.starHistory,
    ].slice(0, 60),
  });

  if (cfg.commandType === 'penalty' || actionId === 'daily_penalty') {
    const preset = cfg.penaltyPreset || 'deduct_free_day';
    const noteLabel = getPenaltySummaryText(preset, cfg.penaltyNote, lang);
    const tomorrow = getTomorrowDateKey(now);
    let penaltyPatch = { ...kid.penalty };
    const configuredDeductStars = Math.max(0, Math.round(Number(cfg.rewardStars ?? 0)));
    let starsDelta = configuredDeductStars > 0 ? -configuredDeductStars : 0;
    let fineThb = 0;

    if (preset === 'deduct_free_day') {
      penaltyPatch = {
        ...penaltyPatch,
        fridayFreeDayDeductedCount: penaltyPatch.fridayFreeDayDeductedCount + 1,
      };
    } else if (preset === 'weekend_late_no_phone_no_711') {
      if (kid.group === 1) {
        penaltyPatch = { ...penaltyPatch, noSevenElevenDate: todayKey };
      } else {
        penaltyPatch = { ...penaltyPatch, noEveningPhone1830To2245Date: todayKey };
      }
    } else if (preset === 'weekend_late_no_freeday_no_711') {
      if (kid.group === 1) {
        penaltyPatch = { ...penaltyPatch, noSevenElevenDate: todayKey };
      } else {
        penaltyPatch = {
          ...penaltyPatch,
          fridayFreeDayDeductedCount: penaltyPatch.fridayFreeDayDeductedCount + 1,
        };
      }
    } else if (preset === 'deduct_stars') {
      starsDelta = -(configuredDeductStars > 0 ? configuredDeductStars : 5);
    } else if (preset === 'fixed_fine_thb') {
      fineThb = 20;
      penaltyPatch = { ...penaltyPatch, lateFineThb: penaltyPatch.lateFineThb + fineThb };
    } else if (preset === 'per_minute_fine_thb') {
      fineThb = 25;
      penaltyPatch = { ...penaltyPatch, lateFineThb: penaltyPatch.lateFineThb + fineThb };
    } else if (preset === 'no_phone_today_1830') {
      penaltyPatch = { ...penaltyPatch, phoneConfiscatedUntil1830Date: todayKey };
    } else if (preset === 'no_phone_tomorrow') {
      penaltyPatch = { ...penaltyPatch, noEveningPhoneTomorrowDate: tomorrow };
    }

    const updated = appendStarTx(
      kid,
      starsDelta,
      `${cfg.emoji} ${cfg.titleTh}: ${noteLabel}${detailOverride?.trim() ? ` (${detailOverride.trim()})` : ''}`,
      { penalty: penaltyPatch }
    );
    return {
      success: true,
      emoji: cfg.emoji || '⚖️',
      starsDelta,
      fineThb: fineThb > 0 ? fineThb : undefined,
      fineReason: noteLabel,
      penaltyAlert: {
        kidNickname: kid.nickname,
        kidEmoji: kid.emoji,
        headline:
          lang === 'th' ? `บันทึกบทลงโทษ: ${cfg.titleTh}` : `Penalty Recorded: ${cfg.titleEn}`,
        reasonLine:
          detailOverride?.trim() ||
          (lang === 'th' ? 'พี่เลี้ยงบันทึกบทลงโทษประจำวันให้เรียบร้อยแล้วค่ะ' : 'Penalty recorded by staff.'),
        penaltyText: noteLabel,
        clockNote:
          lang === 'th'
            ? `บันทึกเวลา ${minsToHHMM(mins)} น.`
            : `Recorded at ${minsToHHMM(mins)}`,
      },
      bannerTitle:
        lang === 'th'
          ? `บันทึกบทลงโทษ น้อง${kid.nickname} แล้ว`
          : `Penalty Recorded for ${kid.nickname}`,
      bannerSubtitle: `${noteLabel}${detailOverride?.trim() ? ` · ${detailOverride.trim()}` : ''}`,
      updatedKid: updated,
    };
  }

  if (actionId === 'morning_phone_pickup') {
    if (kid.daily.morningPhonePickupChecked) {
      return {
        success: true,
        emoji: '✅',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} มาขอรับมือถือเช้านี้แล้ว`
            : `${kid.nickname} Phone Already Collected`,
        bannerSubtitle:
          lang === 'th'
            ? 'บันทึกการขอรับมือถือรอบเช้าเรียบร้อยแล้วค่ะ'
            : 'Already collected phone this morning.',
      };
    }

    if (!kid.penalty.phonePrivilegeActive) {
      return {
        success: false,
        emoji: '📵',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ถูกระงับสิทธิ์ใช้มือถือชั่วคราว`
            : `${kid.nickname} Phone Privilege Suspended`,
        bannerSubtitle:
          lang === 'th'
            ? 'หากต้องการเปิดสิทธิ์คืน ให้พี่เลี้ยงกด "เคลียร์โทษ" ในหน้าพี่เลี้ยงก่อนนะคะ'
            : 'Ask staff to clear penalties in Staff View first.',
      };
    }

    if (kid.penalty.noEveningPhoneTomorrowDate === todayKey) {
      return {
        success: false,
        emoji: '📵',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ติดโทษงดใช้มือถือวันนี้`
            : `${kid.nickname} Phone Suspended Today`,
        bannerSubtitle:
          lang === 'th'
            ? 'ติดโทษคืนมือถือเกินเวลาเมื่อคืน วันนี้จึงงดรับมือถือ 1 วันค่ะ'
            : 'Phone use is suspended today due to late return.',
      };
    }

    if (kid.penalty.phoneConfiscatedUntil1830Date === todayKey && mins < 18 * 60 + 30) {
      return {
        success: false,
        emoji: '⏳📵',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ติดโทษยึดมือถือถึง 18:30 น.`
            : `${kid.nickname} Phone Held Until 18:30`,
        bannerSubtitle:
          lang === 'th'
            ? 'ไม่สามารถรับมือถือรอบเช้าได้ รอรับหลัง 18:30 น. นะคะ'
            : 'Phone is held until 18:30 today.',
      };
    }

    const pickupStars = Math.max(0, Math.round(cfg.rewardStars ?? 5));
    const updated = appendStarTx(
      kid,
      pickupStars,
      `📱 ปุ่มด่วน "${cfg.titleTh}" (${cfg.windowLabelTh})${pickupStars > 0 ? ` +${pickupStars} ⭐` : ''}`,
      {
        daily: { ...kid.daily, morningPhonePickupChecked: true },
      }
    );
    return {
      success: true,
      emoji: '📱✨',
      starsDelta: pickupStars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ${cfg.titleTh}เรียบร้อยแล้ว!${pickupStars > 0 ? ` +${pickupStars} ⭐` : ''}`
          : `${kid.nickname} Morning Phone Pickup Confirmed!${pickupStars > 0 ? ` +${pickupStars} ⭐` : ''}`,
      bannerSubtitle:
        lang === 'th'
          ? `บันทึกขอรับมือถือรอบเช้า (${cfg.windowLabelTh}) เรียบร้อยค่ะ`
          : `Morning phone pickup (${cfg.windowLabelEn}) recorded.`,
      updatedKid: updated,
    };
  }

  if (actionId === 'morning_breakfast') {
    if (kid.daily.breakfastChecked) {
      return {
        success: true,
        emoji: '✅',
        starsDelta: 0,
        bannerTitle: lang === 'th' ? `น้อง${kid.nickname} เช็คกินข้าวเช้าแล้ว` : `${kid.nickname} Breakfast OK`,
        bannerSubtitle: lang === 'th' ? 'เช็คชื่อมื้อเช้าเรียบร้อยแล้วค่ะ' : 'Already checked breakfast today.',
      };
    }
    const onTime = mins <= (cfg.deadlineMins ?? 6 * 60 + 40);
    const streakUpdate = onTime ? applyMorningStreakOnTime(kid, now) : null;
    const baseStars = Math.max(0, Math.round(cfg.rewardStars ?? 5));
    const stars = (onTime ? baseStars : 0) + (streakUpdate?.milestoneBonusStars ?? 0);
    const updated = appendStarTx(
      kid,
      stars,
      onTime
        ? `🍚 ปุ่มด่วน "${cfg.titleTh}" (≤${minsToHHMM(cfg.deadlineMins)} น. +${stars} ⭐)`
        : `🍚 ปุ่มด่วน "${cfg.titleTh}" (หลัง ${minsToHHMM(cfg.deadlineMins)} น.)`,
      {
        avatar: { ...kid.avatar, outfitMode: 'uniform' },
        streak: streakUpdate ? streakUpdate.nextStreak : kid.streak,
        daily: { ...kid.daily, breakfastChecked: true },
      }
    );
    return {
      success: true,
      emoji: '🍚✨',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} กินข้าวเช้าแล้ว! ${stars > 0 ? `+${stars} ⭐` : ''}`
          : `${kid.nickname} Ate Breakfast! ${stars > 0 ? `+${stars} ⭐` : ''}`,
      bannerSubtitle:
        lang === 'th'
          ? streakUpdate?.streakTextTh ?? 'บันทึกมื้อเช้าและเปลี่ยนชุดนักเรียนเรียบร้อยค่ะ'
          : 'Breakfast recorded & uniform equipped.',
      updatedKid: updated,
    };
  }

  if (actionId === 'afternoon_home') {
    if (kid.daily.returnedHomeChecked) {
      return {
        success: true,
        emoji: '✅',
        starsDelta: 0,
        bannerTitle: lang === 'th' ? `น้อง${kid.nickname} เช็คกลับบ้านวันนี้แล้ว` : `${kid.nickname} Already Home`,
        bannerSubtitle: lang === 'th' ? 'เช็คอินกลับบ้านเรียบร้อยแล้วค่ะ' : 'Already checked return home.',
      };
    }
    const onTimeHome = mins <= (cfg.deadlineMins ?? 17 * 60);
    const baseHomeStars = Math.max(0, Math.round(cfg.rewardStars ?? 5));
    const hasCustomStars = settings?.timedCommandSchedule?.[actionId]?.rewardStars !== undefined;
    const stars = !onTimeHome
      ? 0
      : hasCustomStars
      ? baseHomeStars
      : kid.group === 3
      ? Math.max(20, baseHomeStars)
      : baseHomeStars;
    const isEarly15 = stars > 0 && mins <= 15 * 60 + 45 && earlyBonus > 0 ? 0 : 0;
    const totalStars = stars + isEarly15;
    const updated = appendStarTx(
      kid,
      totalStars,
      `🏡 ปุ่มด่วน "${cfg.titleTh}"${totalStars > 0 ? ` (+${totalStars} ⭐)` : ' (เริ่ม Speedy Ninja 20 นาที)'}`,
      {
        avatar: { ...kid.avatar, outfitMode: 'lounge' },
        daily: {
          ...kid.daily,
          returnedHomeChecked: true,
          ...(kid.group === 1 ? { speedyNinjaStartMs: now.getTime() } : {}),
        },
      }
    );
    const isSaturdayFreeDay = now.getDay() === 6;
    return {
      success: true,
      emoji: isSaturdayFreeDay ? '🎈📱' : kid.group === 1 ? '🥷🏡' : '🏡✨',
      starsDelta: totalStars,
      bannerTitle: isSaturdayFreeDay
        ? lang === 'th'
          ? `น้อง${kid.nickname} กลับบ้านและเก็บโทรศัพท์มือถือเรียบร้อย! ${totalStars > 0 ? `+${totalStars} ⭐` : ''}`
          : `${kid.nickname} Home & Phone Stored! ${totalStars > 0 ? `+${totalStars} ⭐` : ''}`
        : lang === 'th'
        ? `น้อง${kid.nickname} กลับบ้านแล้ว! ${totalStars > 0 ? `+${totalStars} ⭐` : ''}`
        : `${kid.nickname} Back Home! ${totalStars > 0 ? `+${totalStars} ⭐` : ''}`,
      bannerSubtitle: isSaturdayFreeDay
        ? lang === 'th'
          ? '🎈 วันเสาร์ Free Day: วันนี้สามารถสั่งเซเว่นได้นะคะ! และมารับมือถือได้เวลา 18:15–20:00 น.'
          : '🎈 Saturday Free Day: 7-Eleven orders are available today! Pick up phone 18:15–20:00.'
        : lang === 'th'
        ? kid.group === 1
          ? 'เปลี่ยนเป็นชุดอยู่บ้านและเริ่มภารกิจ Speedy Ninja 20 นาที!'
          : 'เปลี่ยนเป็นชุดอยู่บ้านเรียบร้อย เตรียมซักชุดนักเรียนตามคิวได้เลยค่ะ'
        : 'Returned home & changed into lounge wear.',
      updatedKid: updated,
    };
  }

  if (actionId === 'evening_uniform_phone') {
    if (kid.daily.eveningPhoneUnlocked) {
      return {
        success: true,
        emoji: '✅',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ตรวจชุด & รับมือถือวันนี้แล้ว`
            : `${kid.nickname} Already Checked Uniform & Phone`,
        bannerSubtitle: lang === 'th' ? 'เรียบร้อยแล้วค่ะ' : 'Already completed today.',
      };
    }

    if (kid.penalty.noEveningPhone1830To2245Date === todayKey) {
      const updated = {
        ...kid,
        daily: {
          ...kid.daily,
          eveningChecklist: [
            kid.daily.eveningChecklist[0],
            kid.daily.eveningChecklist[1],
            true,
            kid.daily.eveningChecklist[3],
          ] as [boolean, boolean, boolean, boolean],
        },
      };
      return {
        success: false,
        emoji: '📵',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ตรวจชุดแล้ว (งดใช้มือถือ 18:30–22:45 น.)`
            : `${kid.nickname} Uniform Checked (No Phone 18:30–22:45)`,
        bannerSubtitle:
          lang === 'th'
            ? 'ติดโทษตื่นสายวันหยุด: งดใช้โทรศัพท์ตั้งแต่เวลา 18:30–22:45 น. วันนี้ค่ะ'
            : 'Holiday late wake-up penalty: no phone use 18:30–22:45 today.',
        updatedKid: updated,
      };
    }

    if (kid.penalty.noEveningPhoneTomorrowDate === todayKey) {
      const updated = {
        ...kid,
        daily: {
          ...kid.daily,
          eveningChecklist: [
            kid.daily.eveningChecklist[0],
            kid.daily.eveningChecklist[1],
            true,
            kid.daily.eveningChecklist[3],
          ] as [boolean, boolean, boolean, boolean],
        },
      };
      return {
        success: false,
        emoji: '📵',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ตรวจชุดแล้ว (แต่งดรับมือถือวันนี้)`
            : `${kid.nickname} Uniform Checked (Phone Suspended Today)`,
        bannerSubtitle:
          lang === 'th'
            ? 'ติดโทษคืนมือถือเกินเวลาเมื่อคืน วันนี้งดรับมือถือรอบเย็น 1 วันค่ะ'
            : 'Suspended from evening phone today due to late return.',
        updatedKid: updated,
      };
    }

    if (kid.penalty.phoneConfiscatedUntil1830Date === todayKey && mins < 18 * 60 + 30) {
      const updated = {
        ...kid,
        daily: {
          ...kid.daily,
          eveningChecklist: [
            kid.daily.eveningChecklist[0],
            kid.daily.eveningChecklist[1],
            true,
            kid.daily.eveningChecklist[3],
          ] as [boolean, boolean, boolean, boolean],
        },
      };
      return {
        success: false,
        emoji: '⏳📵',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ตรวจชุดแล้ว (มือถือรับได้หลัง 18:30 น.)`
            : `${kid.nickname} Uniform Checked (Phone Held Until 18:30)`,
        bannerSubtitle:
          lang === 'th'
            ? 'ติดโทษยึดมือถือถึง 18:30 น. หลัง 18:30 น. ค่อยกดรับอีกครั้งนะคะ'
            : 'Phone is held until 18:30 today.',
        updatedKid: updated,
      };
    }

    const onTimeUniform = mins <= (cfg.deadlineMins ?? 19 * 60 + 30);
    const stars = onTimeUniform ? Math.max(0, Math.round(cfg.rewardStars ?? 10)) : 0;
    const updated = appendStarTx(
      kid,
      stars,
      `👕 ปุ่มด่วน "${cfg.titleTh}"${stars > 0 ? ` (+${stars} ⭐)` : ' (หลังเส้นตาย 0 ⭐)'}`,
      {
        daily: {
          ...kid.daily,
          choresChecked: true,
          eveningChecklist: [true, true, true, true],
          eveningPhoneUnlocked: true,
        },
      }
    );
    const isSaturdayFreeDay = now.getDay() === 6;
    return {
      success: true,
      emoji: isSaturdayFreeDay ? '🎈📱✨' : '👔📱✨',
      starsDelta: stars,
      bannerTitle: isSaturdayFreeDay
        ? lang === 'th'
          ? `น้อง${kid.nickname} มารับโทรศัพท์มือถือสำเร็จ!${stars > 0 ? ` +${stars} ⭐` : ''}`
          : `${kid.nickname} Picked Up Phone!${stars > 0 ? ` +${stars} ⭐` : ''}`
        : lang === 'th'
        ? `น้อง${kid.nickname} ตรวจชุด & รับมือถือสำเร็จ! +${stars} ⭐`
        : `${kid.nickname} Uniform OK & Phone Released! +${stars} ⭐`,
      bannerSubtitle: isSaturdayFreeDay
        ? lang === 'th'
          ? 'คืนวันเสาร์ Free Day ไม่ต้องเก็บมือถือค่ะ · วันอาทิตย์เปิดตื่นเด็กโต 08:15–08:31 น. / เด็กเล็ก 08:35–08:40 น. กดชื่อตัวเองได้เลย ห้ามกดแทนเพื่อน\nทุกคนที่มีโทรศัพท์จะต้องตั้งนาฬิกาปลุกด้วยตนเองเพื่อตื่นมาเช็คอินด้วยนะเด็กๆ'
          : 'Saturday Free Day: Keep your phone tonight · Sunday check-in: Older 08:15–08:31 / Younger 08:35–08:40 — tap your own name without PIN, never tap for a friend.\nEveryone with a phone must set an alarm ahead of time to walk over and check in!'
        : lang === 'th'
        ? 'ตรวจชุดนักเรียนเรียบร้อย และบันทึกขอรับโทรศัพท์มือถือรอบค่ำแล้วค่ะ'
        : 'Uniform checked and evening phone released!',
      updatedKid: updated,
    };
  }

  if (actionId === 'evening_computer_homework') {
    if (kid.group !== 2) {
      return {
        success: false,
        emoji: '🌟',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `ปุ่มขอใช้คอมทำการบ้านเปิดเฉพาะรุ่นเด็กโตค่ะ`
            : `Computer Homework is for Older Kids Only`,
        bannerSubtitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ไม่ได้อยู่ในรุ่นเด็กโต (กลุ่ม 2) จึงไม่สามารถกดคำสั่งนี้ได้ค่ะ`
            : `${kid.nickname} is not in Group 2 (Older Kids).`,
      };
    }

    if (kid.daily.computerHomeworkChecked) {
      return {
        success: true,
        emoji: '✅',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ขออนุญาตใช้คอมทำการบ้านวันนี้แล้ว`
            : `${kid.nickname} Computer Homework Already Approved`,
        bannerSubtitle:
          lang === 'th' ? 'บันทึกสิทธิ์ใช้คอมทำการบ้านเรียบร้อยแล้วค่ะ' : 'Already approved today.',
      };
    }

    const prereq = getComputerHomeworkPrereqStatus(kid);
    if (!prereq.ready) {
      return {
        success: false,
        emoji: '🧺⏳',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ยังทำเงื่อนไขก่อนใช้คอมไม่ครบค่ะ`
            : `${kid.nickname}: Checklist Incomplete`,
        bannerSubtitle:
          lang === 'th'
            ? `ยังขาด: ${prereq.missingLabelsTh.join(' · ')} (ต้องซักผ้า/ตากผ้า/รีดผ้า/อาบน้ำ/ตรวจชุด ให้เรียบร้อยก่อนนะคะ)`
            : `Missing: ${prereq.missingLabelsEn.join(', ')} (wash, hang dry, iron, shower & uniform check required).`,
      };
    }

    const onTimeComputer = mins <= (cfg.deadlineMins ?? 20 * 60);
    const stars = onTimeComputer ? Math.max(0, Math.round(cfg.rewardStars ?? 10)) : 0;
    const updated = appendStarTx(
      kid,
      stars,
      `💻 ปุ่มด่วน "${cfg.titleTh}" (ซัก/ตาก/รีด/อาบน้ำ/ตรวจชุดครบ${stars > 0 ? ` +${stars} ⭐` : ''})`,
      {
        daily: {
          ...kid.daily,
          computerHomeworkChecked: true,
          computerHomeworkAt: now.toISOString(),
        },
      }
    );
    return {
      success: true,
      emoji: '💻✨',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ขออนุญาตใช้คอมทำการบ้านสำเร็จ!${stars > 0 ? ` +${stars} ⭐` : ''}`
          : `${kid.nickname} Computer for Homework Approved!${stars > 0 ? ` +${stars} ⭐` : ''}`,
      bannerSubtitle:
        lang === 'th'
          ? 'ซักผ้า ตากผ้า รีดผ้า อาบน้ำ และตรวจชุดเรียบร้อย อนุญาตใช้คอมทำการบ้านได้ค่ะ'
          : 'All 5 requirements completed — approved to use computer for homework!',
      updatedKid: updated,
    };
  }

  if (actionId === 'evening_unlock_cartoon') {
    if (kid.daily.bossStageUnlocked) {
      return {
        success: true,
        emoji: '✅',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ปลดล็อคดูการ์ตูนวันนี้แล้ว`
            : `${kid.nickname} Cartoons Already Unlocked`,
        bannerSubtitle:
          lang === 'th'
            ? 'ดูการ์ตูนได้ถึง 20:40 น. แล้วดื่มน้ำก่อนเข้านอน 21:00 น. นะคะ'
            : 'Watch until 20:40, drink water, and bedtime at 21:00.',
      };
    }

    if (!kid.penalty.cartoonPrivilegeActive) {
      return {
        success: false,
        emoji: '🚫📺',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ถูกระงับสิทธิ์ดูการ์ตูนชั่วคราว`
            : `${kid.nickname} Cartoon Privilege Suspended`,
        bannerSubtitle:
          lang === 'th'
            ? 'หากต้องการเปิดสิทธิ์คืน ให้พี่เลี้ยงกด "เคลียร์โทษ" ในหน้าพี่เลี้ยงก่อนนะคะ'
            : 'Ask staff to clear penalties in Staff View first.',
      };
    }

    const onTimeCartoon = mins <= (cfg.deadlineMins ?? 20 * 60 + 40);
    const stars = onTimeCartoon ? Math.max(0, Math.round(cfg.rewardStars ?? 10)) : 0;
    const updated = appendStarTx(
      kid,
      stars,
      `📺 ปุ่มด่วน "${cfg.titleTh}" (ด่านบอส 20:00 น.${stars > 0 ? ` +${stars} ⭐` : ''})`,
      {
        daily: {
          ...kid.daily,
          bossStageUnlocked: true,
        },
      }
    );
    return {
      success: true,
      emoji: '📺🎉',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ปลดล็อคดูการ์ตูนสำเร็จ! +${stars} ⭐`
          : `${kid.nickname} Cartoons Unlocked! +${stars} ⭐`,
      bannerSubtitle:
        lang === 'th'
          ? 'ดูการ์ตูนได้ถึง 20:40 น. แล้วอย่าลืมดื่มน้ำและเข้านอน 21:00 น. นะคะ'
          : 'Watch until 20:40, drink water, and bedtime at 21:00!',
      updatedKid: updated,
    };
  }

  if (actionId === 'night_homework_permission') {
    const autoRule = getAutoReturnPhoneRuleConfig(settings);
    const curfewMins = autoRule.homeworkExtendedDeadlineMins;
    const curfewTh = formatThaiCurfewClock(curfewMins);
    const curfewEn = minsToHHMM(curfewMins);
    const hwLateSummary = getPenaltySummaryText(
      autoRule.homeworkExtendedPenaltyPreset,
      autoRule.homeworkExtendedPenaltyNote,
      lang
    );
    if (kid.daily.homeworkRegisteredSubject && !detailOverride?.trim()) {
      return {
        success: true,
        emoji: '✅',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ขออนุญาตทำการบ้านวันนี้แล้ว`
            : `${kid.nickname} Homework Already Permitted`,
        bannerSubtitle:
          lang === 'th'
            ? `บันทึกขออนุญาตไว้เรียบร้อยแล้วค่ะ (ใช้เพิ่มได้ถึง ${curfewTh} · เกินเวลาลงโทษทันที: ${hwLateSummary})`
            : `Already registered today (until ${curfewEn}).`,
      };
    }
    const cleanChoice = (detailOverride ?? '').trim().slice(0, 100) || 'ทำการบ้าน';
    const updated = appendStarTx(
      kid,
      0,
      `📝 ปุ่มด่วนหน้าแรก "ขออนุญาตทำการบ้าน": ${cleanChoice}`,
      {
        daily: {
          ...kid.daily,
          homeworkRegisteredSubject: cleanChoice,
        },
      }
    );
    return {
      success: true,
      emoji: '📝✨',
      starsDelta: 0,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ขออนุญาต "${cleanChoice}" สำเร็จ!`
          : `${kid.nickname}: "${cleanChoice}" Approved!`,
      bannerSubtitle:
        lang === 'th'
          ? `ใช้เพิ่มได้จนถึงเวลา ${curfewTh} · หากคืนหลัง ${curfewTh} จะถูกลงโทษทันที (${hwLateSummary})`
          : `Extended until ${curfewEn} (returning past ${curfewEn} triggers penalty: ${hwLateSummary}).`,
      updatedKid: updated,
    };
  }

  // 'night_return_phone' (single smart button with automatic per-kid deadline calculation)
  if (kid.daily.phoneReturnedChecked) {
    return {
      success: true,
      emoji: '✅',
      starsDelta: 0,
      bannerTitle: lang === 'th' ? `น้อง${kid.nickname} คืนมือถือวันนี้แล้ว` : `${kid.nickname} Phone Returned`,
      bannerSubtitle: lang === 'th' ? 'คืนเข้าตู้พี่เลี้ยงเรียบร้อยแล้วค่ะ ฝันดีนะ' : 'Already returned today.',
    };
  }

  const returnEval = evaluateKidReturnPhoneSchedule(kid, now, settings, lang);
  const {
    caseKind,
    deadlineMins,
    deadlineTh: curfewTh,
    deadlineEn: curfewEn,
    penaltyPreset: preset,
    penaltyNote: rawPenaltyNote,
  } = returnEval;
  const onTime = mins <= deadlineMins;

  if (onTime) {
    const stars = Math.max(0, Math.round(cfg.rewardStars ?? 5));
    const onTimeDetail =
      caseKind === 'homework_registered'
        ? 'ขออนุญาตทำการบ้าน · คืนตรงเวลา'
        : caseKind === 'no_homework_21_rule'
        ? 'ไม่ได้ขอทำการบ้าน · คืนทันก่อน ' + curfewEn + ' น.'
        : 'คืนตรงเวลา';
    const updated = appendStarTx(
      kid,
      stars,
      `${cfg.emoji} ปุ่มด่วน "${cfg.titleTh}" (${onTimeDetail} ≤${curfewEn} น. +${stars} ⭐)`,
      {
        daily: { ...kid.daily, phoneReturnedChecked: true },
      }
    );
    return {
      success: true,
      emoji: '🌙📱💚',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} คืนมือถือเรียบร้อย! +${stars} ⭐`
          : `${kid.nickname} Phone Returned! +${stars} ⭐`,
      bannerSubtitle:
        lang === 'th'
          ? caseKind === 'homework_registered'
            ? `ขอทำการบ้านไว้ · ส่งคืนทันภายใน ${curfewTh} ฝันดีนะคะ!`
            : caseKind === 'no_homework_21_rule'
            ? `ไม่ได้ขอทำการบ้าน · คืนทันก่อน ${curfewTh} ฝันดีนะคะ!`
            : `ส่งคืนมือถือเข้าตู้พี่เลี้ยงตรงเวลาภายใน ${curfewTh} ฝันดีนะคะ!`
          : `Returned phone on time (before ${curfewEn}). Good night!`,
      updatedKid: updated,
    };
  }

  const tomorrow = getTomorrowDateKey(now);
  const penaltySummary = getPenaltySummaryText(preset, rawPenaltyNote, lang);
  let latePenaltyPatch = { ...kid.penalty };
  let lateStarsDelta = 0;
  let lateFineThb = 0;

  if (!isSickToday && !isAwayToday) {
    if (preset === 'deduct_free_day') {
      latePenaltyPatch = {
        ...latePenaltyPatch,
        fridayFreeDayDeductedCount: latePenaltyPatch.fridayFreeDayDeductedCount + 1,
      };
    } else if (preset === 'weekend_late_no_phone_no_711') {
      if (kid.group === 1) {
        latePenaltyPatch = { ...latePenaltyPatch, noSevenElevenDate: todayKey };
      } else {
        latePenaltyPatch = { ...latePenaltyPatch, noEveningPhone1830To2245Date: todayKey };
      }
    } else if (preset === 'weekend_late_no_freeday_no_711') {
      if (kid.group === 1) {
        latePenaltyPatch = { ...latePenaltyPatch, noSevenElevenDate: todayKey };
      } else {
        latePenaltyPatch = {
          ...latePenaltyPatch,
          fridayFreeDayDeductedCount: latePenaltyPatch.fridayFreeDayDeductedCount + 1,
        };
      }
    } else if (preset === 'deduct_stars') {
      lateStarsDelta = -5;
    } else if (preset === 'fixed_fine_thb') {
      lateFineThb = 20;
      latePenaltyPatch = { ...latePenaltyPatch, lateFineThb: latePenaltyPatch.lateFineThb + lateFineThb };
    } else if (preset === 'per_minute_fine_thb') {
      const lateMins = Math.max(1, mins - deadlineMins);
      const capMatch = penaltySummary.match(/สูงสุด\s*(\d+)|max\s*(\d+)/i);
      const maxCap = capMatch ? Math.max(5, Number(capMatch[1] || capMatch[2]) || 50) : 50;
      lateFineThb = Math.min(maxCap, lateMins * 5);
      latePenaltyPatch = { ...latePenaltyPatch, lateFineThb: latePenaltyPatch.lateFineThb + lateFineThb };
    } else if (preset === 'no_phone_today_1830') {
      latePenaltyPatch = { ...latePenaltyPatch, phoneConfiscatedUntil1830Date: todayKey };
    } else if (preset === 'no_phone_tomorrow') {
      latePenaltyPatch = { ...latePenaltyPatch, noEveningPhoneTomorrowDate: tomorrow };
    }
  }

  const lateReasonText =
    isSickToday || isAwayToday
      ? 'ยกเว้นโทษป่วย/ลาพัก'
      : caseKind === 'homework_registered'
      ? `ขอทำการบ้านไว้ & คืนเกิน ${curfewEn} น. (${penaltySummary})`
      : caseKind === 'no_homework_21_rule'
      ? `ไม่ได้ขอทำการบ้าน & คืนเกิน ${curfewEn} น. (${penaltySummary})`
      : `เกิน ${curfewEn} น. (${penaltySummary})`;

  const updated = appendStarTx(
    kid,
    lateStarsDelta,
    `${cfg.emoji} ${cfg.titleTh}: ${lateReasonText}`,
    {
      penalty: latePenaltyPatch,
      daily: { ...kid.daily, phoneReturnedChecked: true },
    }
  );
  const minsLateReturn = Math.max(1, mins - deadlineMins);
  const latePenaltyAlert: KioskPenaltyAlert | undefined =
    isSickToday || isAwayToday
      ? undefined
      : {
          kidNickname: kid.nickname,
          kidEmoji: kid.emoji,
          headline:
            lang === 'th'
              ? 'เลยกำหนดเวลาคืนมือถือแล้ว!'
              : 'Past Phone Return Deadline!',
          reasonLine:
            lang === 'th'
              ? caseKind === 'homework_registered'
                ? `ขออนุญาตทำการบ้านไว้ → กำหนดคืนไม่เกิน ${curfewEn} น. (เกินเวลามา ${minsLateReturn} นาที)`
                : caseKind === 'no_homework_21_rule'
                ? `ไม่ได้กดขออนุญาตทำการบ้านก่อนเวลา → เล่นได้ถึง ${curfewEn} น. (เกินเวลามา ${minsLateReturn} นาที)`
                : `กำหนดคืนมือถือไม่เกิน ${curfewEn} น. (เกินเวลามา ${minsLateReturn} นาที)`
              : caseKind === 'homework_registered'
              ? `Homework extended until ${curfewEn} (${minsLateReturn} min overdue)`
              : caseKind === 'no_homework_21_rule'
              ? `No homework permission registered — limit ${curfewEn} (${minsLateReturn} min overdue)`
              : `Return phone deadline ${curfewEn} (${minsLateReturn} min overdue)`,
          penaltyText: penaltySummary,
          clockNote:
            lang === 'th'
              ? `กดคืนมือถือเวลา ${minsToHHMM(mins)} น.`
              : `Returned at ${minsToHHMM(mins)}`,
        };

  return {
    success: true,
    emoji: isSickToday || isAwayToday ? '💚📱' : '⚖️📵',
    starsDelta: lateStarsDelta,
    fineThb: lateFineThb > 0 ? lateFineThb : undefined,
    fineReason: isSickToday || isAwayToday ? undefined : lateReasonText,
    penaltyAlert: latePenaltyAlert,
    bannerTitle:
      isSickToday || isAwayToday
        ? lang === 'th'
          ? `น้อง${kid.nickname} คืนมือถือแล้ว (ยกเว้นโทษป่วย/ลาพัก)`
          : `${kid.nickname} Phone Returned (Waived)`
        : caseKind === 'no_homework_21_rule' || caseKind === 'homework_registered'
        ? lang === 'th'
          ? `น้อง${kid.nickname} คืนมือถือหลัง ${curfewTh} (ลงโทษทันที)`
          : `${kid.nickname} Returned Past ${curfewEn} (Penalized)`
        : lang === 'th'
        ? `น้อง${kid.nickname} คืนมือถือเกิน ${curfewTh}`
        : `${kid.nickname} Returned Past ${curfewEn}`,
    bannerSubtitle:
      isSickToday || isAwayToday
        ? lang === 'th'
          ? `บันทึกคืนมือถือเรียบร้อย (วันหยุด/ป่วยไม่หักสิทธิ์, พรุ่งนี้ ${tomorrow})`
          : 'Recorded without penalty.'
        : caseKind === 'homework_registered'
        ? lang === 'th'
          ? `ขออนุญาตทำการบ้านถึง ${curfewTh} → คืนเกินเวลา บันทึกคืนมือถือและลงโทษทันที (${penaltySummary})`
          : `Homework extended to ${curfewEn} → returned late and penalized (${penaltySummary}).`
        : caseKind === 'no_homework_21_rule'
        ? lang === 'th'
          ? `ไม่ได้กดขอทำการบ้านตามเวลา → เกิน ${curfewTh} บันทึกคืนมือถือและลงโทษทันที (${penaltySummary})`
          : `No homework registered → past ${curfewEn}, returned and penalized (${penaltySummary}).`
        : lang === 'th'
        ? `บันทึกคืนมือถือแล้ว · เลย ${curfewTh} (${penaltySummary})`
        : `Phone return recorded · Past ${curfewEn} (${penaltySummary})`,
    updatedKid: updated,
  };
}

export const DEFAULT_EXTRA_QUICK_COMMANDS: CustomQuickCommand[] = [];

export function getEffectiveCustomQuickCommands(
  settings?: Partial<AppSettings>
): CustomQuickCommand[] {
  if (Array.isArray(settings?.customQuickCommands)) {
    return [...settings.customQuickCommands].sort(compareLoginCommandsByTime);
  }
  return DEFAULT_EXTRA_QUICK_COMMANDS;
}

export function isCustomCommandActiveOnDate(
  cmd: CustomQuickCommand,
  now: Date,
  settings?: Partial<AppSettings>
): boolean {
  if (cmd.enabled === false) return false;
  return doesDayScheduleMatchDate(
    cmd.daySchedule,
    now,
    Boolean(settings?.isPublicHolidayToday)
  );
}

export function isCustomCommandOpenAt(
  cmd: CustomQuickCommand,
  now: Date,
  settings?: Partial<AppSettings>
): boolean {
  if (!isCustomCommandActiveOnDate(cmd, now, settings)) return false;
  if (cmd.alwaysOpen) return true;
  if (typeof cmd.startMins !== 'number' || typeof cmd.endMins !== 'number') return true;
  return isActionWithinTimeWindow(
    cmd.startMins,
    cmd.endMins,
    cmd.earlyGraceMins ?? 0,
    cmd.deadlineMins,
    cmd.penaltyPreset,
    now
  );
}

export function isCustomCommandExpiredAt(
  cmd: CustomQuickCommand,
  now: Date,
  settings?: Partial<AppSettings>
): boolean {
  if (!isCustomCommandActiveOnDate(cmd, now, settings)) return true;
  if (cmd.alwaysOpen) return false;
  if (typeof cmd.startMins !== 'number' || typeof cmd.endMins !== 'number') return false;
  return isActionPastCloseTime(
    cmd.startMins,
    cmd.endMins,
    cmd.earlyGraceMins ?? 0,
    cmd.deadlineMins,
    cmd.penaltyPreset,
    now
  );
}

function fmtMinsClock(totalMins: number): string {
  const safe = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = String(Math.floor(safe / 60)).padStart(2, '0');
  const m = String(safe % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatCustomCommandWindow(cmd: CustomQuickCommand, lang: Language): string {
  if (cmd.alwaysOpen) {
    return lang === 'th' ? 'เปิดกดได้ตลอดเวลา (ตอนรีบ/ด่วน)' : 'Open Anytime (Quick Mode)';
  }
  const s = fmtMinsClock(cmd.startMins ?? 0);
  const e = fmtMinsClock(cmd.endMins ?? 23 * 60 + 59);
  return lang === 'th' ? `${s}–${e} น.` : `${s}–${e}`;
}

export function isCustomCommandDoneForKid(
  cmd: CustomQuickCommand,
  kid: Member,
  now: Date
): boolean {
  if (cmd.kind === 'penalty') {
    return false;
  }
  if (cmd.kind === 'homework_permission') {
    return Boolean(kid.daily.homeworkRegisteredSubject);
  }
  const todayKey = getDateKey(now);
  const marker = `[cmd:${cmd.id}]`;
  return (kid.starHistory ?? []).some(
    (tx) => tx.timestamp.slice(0, 10) === todayKey && tx.reason.includes(marker)
  );
}

export function evaluateOneTapCustomCommand(
  cmd: CustomQuickCommand,
  kid: Member,
  now: Date,
  lang: Language,
  subjectOrNoteOverride?: string,
  settings?: Partial<AppSettings>
): KioskResult {
  if (!isCustomCommandOpenAt(cmd, now, settings)) {
    return {
      success: false,
      emoji: '🔒',
      starsDelta: 0,
      bannerTitle:
        lang === 'th'
          ? `คำสั่ง "${cmd.titleTh}" ล็อกอยู่นอกเวลา`
          : `"${cmd.titleEn}" is Locked`,
      bannerSubtitle:
        lang === 'th'
          ? `เปิดให้กดช่วงเวลา ${formatCustomCommandWindow(cmd, lang)} ค่ะ`
          : `Open during ${formatCustomCommandWindow(cmd, lang)}.`,
    };
  }

  if (!canKidUseCommand(cmd.id, kid, settings, now)) {
    const denied = getCommandDenialReason(cmd.id, kid, lang, settings);
    return {
      success: false,
      emoji: '🚫',
      starsDelta: 0,
      bannerTitle: denied.title,
      bannerSubtitle: denied.subtitle,
    };
  }

  const noteText = (subjectOrNoteOverride ?? cmd.defaultNote ?? '').trim().slice(0, 100);
  const stars = Math.max(0, Math.min(50, Math.round(Number(cmd.starsDelta ?? 0))));

  if (cmd.kind === 'penalty') {
    const preset = cmd.penaltyPreset || 'deduct_free_day';
    const noteLabel = getPenaltySummaryText(preset, cmd.penaltyNote, lang);
    const todayKey = getDateKey(now);
    const tomorrow = getTomorrowDateKey(now);
    let penaltyPatch = { ...kid.penalty };
    let penaltyStarsDelta = stars > 0 ? -stars : 0;
    let fineThb = 0;
    if (preset === 'deduct_free_day') {
      penaltyPatch = {
        ...penaltyPatch,
        fridayFreeDayDeductedCount: penaltyPatch.fridayFreeDayDeductedCount + 1,
      };
    } else if (preset === 'weekend_late_no_phone_no_711') {
      if (kid.group === 1) {
        penaltyPatch = { ...penaltyPatch, noSevenElevenDate: todayKey };
      } else {
        penaltyPatch = { ...penaltyPatch, noEveningPhone1830To2245Date: todayKey };
      }
    } else if (preset === 'weekend_late_no_freeday_no_711') {
      if (kid.group === 1) {
        penaltyPatch = { ...penaltyPatch, noSevenElevenDate: todayKey };
      } else {
        penaltyPatch = {
          ...penaltyPatch,
          fridayFreeDayDeductedCount: penaltyPatch.fridayFreeDayDeductedCount + 1,
        };
      }
    } else if (preset === 'deduct_stars') {
      penaltyStarsDelta = -(stars > 0 ? stars : 5);
    } else if (preset === 'fixed_fine_thb') {
      fineThb = 20;
      penaltyPatch = { ...penaltyPatch, lateFineThb: penaltyPatch.lateFineThb + fineThb };
    } else if (preset === 'per_minute_fine_thb') {
      fineThb = 25;
      penaltyPatch = { ...penaltyPatch, lateFineThb: penaltyPatch.lateFineThb + fineThb };
    } else if (preset === 'no_phone_today_1830') {
      penaltyPatch = { ...penaltyPatch, phoneConfiscatedUntil1830Date: todayKey };
    } else if (preset === 'no_phone_tomorrow') {
      penaltyPatch = { ...penaltyPatch, noEveningPhoneTomorrowDate: tomorrow };
    }
    const updated: Member = {
      ...kid,
      stars: Math.max(0, kid.stars + penaltyStarsDelta),
      penalty: penaltyPatch,
      starHistory: [
        {
          id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          timestamp: now.toISOString(),
          reason: `${cmd.emoji} บทลงโทษ "${cmd.titleTh}": ${noteLabel}${noteText ? ` (${noteText})` : ''} [cmd:${cmd.id}]`,
          amount: penaltyStarsDelta,
        },
        ...(kid.starHistory ?? []),
      ].slice(0, 60),
    };
    return {
      success: true,
      emoji: cmd.emoji || '⚖️',
      starsDelta: penaltyStarsDelta,
      fineThb: fineThb > 0 ? fineThb : undefined,
      fineReason: noteLabel,
      penaltyAlert: {
        kidNickname: kid.nickname,
        kidEmoji: kid.emoji,
        headline:
          lang === 'th' ? `บันทึกบทลงโทษ: ${cmd.titleTh}` : `Penalty Recorded: ${cmd.titleEn}`,
        reasonLine:
          noteText ||
          (lang === 'th' ? 'บันทึกบทลงโทษทันทีตามคำสั่งที่กำหนดค่ะ' : 'Penalty recorded immediately.'),
        penaltyText: noteLabel,
        clockNote:
          lang === 'th'
            ? `บันทึกเวลา ${minsToHHMM(getMinutesOfDay(now))} น.`
            : `Recorded at ${minsToHHMM(getMinutesOfDay(now))}`,
      },
      bannerTitle:
        lang === 'th'
          ? `บันทึกบทลงโทษ "${cmd.titleTh}" · น้อง${kid.nickname}`
          : `Penalty "${cmd.titleEn}" · ${kid.nickname}`,
      bannerSubtitle: `${noteLabel}${noteText ? ` · ${noteText}` : ''}`,
      updatedKid: updated,
    };
  }

  if (cmd.kind === 'homework_permission') {
    const subjectLabel = noteText || 'ทำการบ้าน';
    if (kid.daily.homeworkRegisteredSubject && !subjectOrNoteOverride?.trim()) {
      return {
        success: true,
        emoji: '✅',
        starsDelta: 0,
        bannerTitle:
          lang === 'th'
            ? `น้อง${kid.nickname} ขออนุญาตไว้แล้ว (${kid.daily.homeworkRegisteredSubject})`
            : `${kid.nickname} Already Registered Homework`,
        bannerSubtitle:
          lang === 'th'
            ? 'ใช้เพิ่มได้อีก 15 นาที ถึง 21:00 น. (3 ทุ่ม) · หากเกิน 21:00 น. ถือว่ายินยอมงดใช้โทรศัพท์วัน Free Day 1 วันค่ะ'
            : 'Extension active until 21:00 (past 21:00 forfeits 1 Free Day phone privilege).',
      };
    }

    const updated: Member = {
      ...kid,
      stars: Math.max(0, kid.stars + stars),
      daily: {
        ...kid.daily,
        homeworkRegisteredSubject: subjectLabel,
      },
      starHistory: [
        {
          id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          timestamp: now.toISOString(),
          reason: `${cmd.emoji} คีย์ลัด "${cmd.titleTh}": ${subjectLabel}${
            stars > 0 ? ` (+${stars} ⭐)` : ''
          } [cmd:${cmd.id}]`,
          amount: stars,
        },
        ...(kid.starHistory ?? []),
      ].slice(0, 60),
    };

    return {
      success: true,
      emoji: cmd.emoji || '📝',
      starsDelta: stars,
      bannerTitle:
        lang === 'th'
          ? `น้อง${kid.nickname} ${cmd.titleTh}สำเร็จ! (${subjectLabel})${
              stars > 0 ? ` +${stars} ⭐` : ''
            }`
          : `${kid.nickname}: ${cmd.titleEn} (${subjectLabel})`,
      bannerSubtitle:
        lang === 'th'
          ? 'ใช้เพิ่มได้อีก 15 นาที ถึงเวลา 21:00 น. (3 ทุ่ม) · หากเกิน 21:00 น. ยังไม่นำมือถือมาเก็บ ถือว่ายินยอมงดใช้โทรศัพท์วัน Free Day 1 วัน'
          : 'Extended +15 min until 21:00 (past 21:00 forfeits 1 Free Day phone privilege).',
      updatedKid: updated,
    };
  }

  const mins = getMinutesOfDay(now);
  const pastDeadline =
    typeof cmd.deadlineMins === 'number' &&
    Number.isFinite(cmd.deadlineMins) &&
    mins > cmd.deadlineMins;
  const effectiveStars = pastDeadline ? 0 : stars;

  const isSchoolOlderCustom = cmd.id === 'cmd_school_older';
  const isReturnPhoneCustom = cmd.id === 'cmd_return_phone_internship';
  const isEveningPhoneCustom = cmd.id === 'cmd_holiday_evening_phone_pickup';
  const isStorePhoneCustom =
    cmd.id === 'cmd_holiday_afternoon_store_phone' ||
    (cmd.titleTh ?? '').includes('เก็บมือถือบ่ายวันหยุด');

  let customFineThb = 0;
  let nextAllowance = kid.allowance;
  let nextPenalty = kid.penalty;
  let nextAvatar = kid.avatar;
  let nextDaily = kid.daily;

  if (isSchoolOlderCustom) {
    const schoolDeduct = applyDailySchoolDeduction(kid, now, settings, false, false);
    nextAllowance = schoolDeduct.allowance;
    nextAvatar = { ...kid.avatar, outfitMode: 'uniform' };
    nextDaily = {
      ...kid.daily,
      morningDressedConfirmed: true,
      vanOrMorningChecked: true,
    };
    if (pastDeadline && !isKidAwayOnDate(kid, getDateKey(now), settings)) {
      const ceiling = Math.max((cmd.deadlineMins ?? 7 * 60 + 21) + 15, 8 * 60);
      const minsLate = Math.max(1, Math.min(mins, ceiling) - (cmd.deadlineMins ?? 7 * 60 + 21));
      const maxFine = /สูงสุด\s*20|max\s*20/i.test(cmd.penaltyNote ?? '') ? 20 : 50;
      customFineThb = Math.min(minsLate * 5, maxFine);
      nextPenalty = {
        ...kid.penalty,
        lateFineThb: kid.penalty.lateFineThb + customFineThb,
      };
    }
  } else if (isReturnPhoneCustom) {
    nextDaily = { ...kid.daily, phoneReturnedChecked: true };
    if (pastDeadline && !isKidAwayOnDate(kid, getDateKey(now), settings)) {
      nextPenalty = {
        ...kid.penalty,
        fridayFreeDayDeductedCount: kid.penalty.fridayFreeDayDeductedCount + 1,
      };
    }
  } else if (isEveningPhoneCustom) {
    nextDaily = { ...kid.daily, eveningPhoneUnlocked: true };
  } else if (isStorePhoneCustom) {
    nextDaily = { ...kid.daily, returnedHomeChecked: true };
  }

  const updated: Member = {
    ...kid,
    avatar: nextAvatar,
    allowance: nextAllowance,
    penalty: nextPenalty,
    daily: nextDaily,
    stars: Math.max(0, kid.stars + effectiveStars),
    starHistory: [
      {
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        timestamp: now.toISOString(),
        reason: `${cmd.emoji} คำสั่ง "${cmd.titleTh}"${noteText ? `: ${noteText}` : ''}${
          effectiveStars > 0
            ? ` (+${effectiveStars} ⭐)`
            : customFineThb > 0
            ? ` (สายปรับ ${customFineThb} ฿)`
            : pastDeadline
            ? ' (เลยเส้นตาย 0 ⭐)'
            : ''
        } [cmd:${cmd.id}]`,
        amount: effectiveStars,
      },
      ...(kid.starHistory ?? []),
    ].slice(0, 60),
  };

  const customPenaltySummary =
    pastDeadline && cmd.penaltyPreset && cmd.penaltyPreset !== 'lock_after_deadline'
      ? customFineThb > 0
        ? `บันทึกค่าปรับ ${customFineThb} บาท เข้ากระปุกทองคำ`
        : getPenaltySummaryText(cmd.penaltyPreset, cmd.penaltyNote, lang)
      : '';

  return {
    success: true,
    emoji: cmd.emoji || '⚡',
    starsDelta: effectiveStars,
    fineThb: customFineThb > 0 ? customFineThb : undefined,
    fineReason: customFineThb > 0 ? `ไปโรงเรียนสาย (${cmd.titleTh})` : undefined,
    penaltyAlert:
      pastDeadline && customPenaltySummary
        ? {
            kidNickname: kid.nickname,
            kidEmoji: kid.emoji,
            headline:
              lang === 'th'
                ? `เลยกำหนดเวลา "${cmd.titleTh}" แล้ว!`
                : `Past "${cmd.titleEn}" Deadline!`,
            reasonLine:
              lang === 'th'
                ? `กำหนดไม่เกิน ${minsToHHMM(cmd.deadlineMins!)} น. (เกินเวลามา ${Math.max(1, mins - cmd.deadlineMins!)} นาที)`
                : `${Math.max(1, mins - cmd.deadlineMins!)} min past ${minsToHHMM(cmd.deadlineMins!)} deadline`,
            penaltyText: customPenaltySummary,
            clockNote:
              lang === 'th'
                ? `บันทึกเวลา ${minsToHHMM(mins)} น.`
                : `Recorded at ${minsToHHMM(mins)}`,
          }
        : undefined,
    bannerTitle:
      lang === 'th'
        ? `น้อง${kid.nickname}: ${cmd.titleTh} เรียบร้อย!${
            effectiveStars > 0
              ? ` +${effectiveStars} ⭐`
              : customFineThb > 0
              ? ` (-${customFineThb} ฿)`
              : ''
          }`
        : `${kid.nickname}: ${cmd.titleEn} Recorded!${effectiveStars > 0 ? ` +${effectiveStars} ⭐` : ''}`,
    bannerSubtitle:
      noteText ||
      (pastDeadline && customPenaltySummary
        ? customPenaltySummary
        : lang === 'th'
        ? 'บันทึกลงประวัติคีย์ลัดประจำวันเรียบร้อยแล้วค่ะ'
        : 'Recorded via custom quick command.'),
    updatedKid: updated,
  };
}


