import {
  AppSettings,
  CommandAccessRule,
  CustomQuickCommand,
  Member,
  TimedScheduleSlot,
} from '../types/barnhem';

function resolveKidIds(
  kids: Member[],
  nicknames: string[],
  fallbackIds: string[],
  aliases?: Record<string, string[]>
): string[] {
  const result: string[] = [];
  nicknames.forEach((nick, idx) => {
    const clean = nick.trim().toLowerCase();
    const candidates = [clean, ...(aliases?.[nick] ?? []).map((a) => a.trim().toLowerCase())];
    const byNick = kids.find((k) => candidates.includes(k.nickname.trim().toLowerCase()));
    if (byNick) {
      if (!result.includes(byNick.id)) result.push(byNick.id);
      return;
    }
    const fb = fallbackIds[idx];
    if (fb) {
      const byId = kids.find((k) => k.id === fb);
      if (byId && !result.includes(byId.id)) result.push(byId.id);
      else if (kids.length === 0 && !result.includes(fb)) result.push(fb);
    }
  });
  return result;
}

export function buildBarnhemDesignedCommandsPreset(
  kids: Member[],
  currentSettings?: Partial<AppSettings>
): Pick<
  AppSettings,
  | 'timedCommandSchedule'
  | 'customQuickCommands'
  | 'commandPermissions'
  | 'customPenaltyPresets'
> {
  const allKidIds = kids.map((k) => k.id);

  const youngerSchoolKids = resolveKidIds(
    kids,
    ['เก้า', 'บาส', 'ลีโอ', 'เพชร', 'หยก'],
    ['j1', 'j2', 'j3', 'j4', 'j5']
  );
  const youngerPlusBow = resolveKidIds(
    kids,
    ['หยก', 'เพชร', 'ลีโอ', 'บาส', 'เก้า', 'โบว์'],
    ['j5', 'j4', 'j3', 'j2', 'j1', 's2'],
    { โบว์: ['โบ'] }
  );
  const olderSchoolKids = resolveKidIds(
    kids,
    ['กวาง', 'แบงค์', 'ใบเตย', 'ยิ้ม', 'ฟ้า', 'แตงโม', 'แน็ก', 'ฟา'],
    ['s3', 's4', 's5', 's6', 's7', 's8', 's9', 's10']
  );
  const olderSatKids = resolveKidIds(
    kids,
    ['กวาง', 'แบงค์', 'ใบเตย', 'ยิ้ม', 'ฟ้า', 'แตงโม'],
    ['s3', 's4', 's5', 's6', 's7', 's8']
  );
  const nackFahKids = resolveKidIds(kids, ['แน็ก', 'ฟา'], ['s9', 's10']);
  const homeAndEveningKids = resolveKidIds(
    kids,
    ['กวาง', 'แบงค์', 'ใบเตย', 'ยิ้ม', 'ฟ้า', 'แตงโม', 'แน็ก', 'ฟา', 'โบว์'],
    ['s3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's2']
  );
  const homeworkAndPhoneKids = resolveKidIds(
    kids,
    ['กวาง', 'แบงค์', 'ใบเตย', 'ยิ้ม', 'ฟ้า', 'แตงโม', 'โบว์'],
    ['s3', 's4', 's5', 's6', 's7', 's8', 's2']
  );
  const suaKids = resolveKidIds(kids, ['เสือ'], ['s1']);

  const customPenaltyPresets = Array.from(
    new Set([
      ...(Array.isArray(currentSettings?.customPenaltyPresets)
        ? currentSettings.customPenaltyPresets
        : []),
      'งดใช้มือถือ 18:15-22:45 วันเสาร์ 1 วัน',
      'งดสั่งเซเว่น',
      'หักสิทธิ์ Free Day วันเสาร์ 1 วัน',
    ])
  ).slice(0, 30);

  const timedCommandSchedule: Record<string, TimedScheduleSlot> = {
    // ซ่อนปุ่ม morning_phone_pickup เดิมเพื่อให้เห็นเฉพาะ 15 ปุ่มที่ออกแบบไว้
    morning_phone_pickup: {
      startMins: 6 * 60,
      endMins: 7 * 60,
      earlyGraceMins: 5,
      deadlineMins: 7 * 60,
      rewardStars: 5,
      penaltyPreset: 'lock_after_deadline',
      penaltyNote: 'ล็อกปุ่มทันทีเมื่อเลยเส้นตาย',
      commandType: 'routine',
      daySchedule: { scope: 'school_days' },
      enabled: false,
      hidden: true,
    },
    // 1. กินข้าวเช้า
    morning_breakfast: {
      emoji: '🍚',
      titleTh: 'กินข้าวเช้า',
      titleEn: 'Breakfast',
      descriptionTh: 'เช็คอินทานข้าวเช้า (ก่อน 06:40 น. รับ +10 ⭐)',
      descriptionEn: 'Breakfast check-in (before 06:40 earns +10 ⭐).',
      startMins: 6 * 60 + 30,
      deadlineMins: 6 * 60 + 40,
      endMins: 7 * 60,
      earlyGraceMins: 0,
      rewardStars: 10,
      penaltyPreset: 'no_fine_zero_stars',
      penaltyNote: 'ไม่มีค่าปรับ (ไม่ได้ดาว)',
      commandType: 'routine',
      daySchedule: { scope: 'school_days' },
      enabled: true,
      hidden: false,
    },
    // 2. ไปโรงเรียนเด็กเล็ก
    morning_school: {
      emoji: '🚌',
      titleTh: 'ไปโรงเรียนเด็กเล็ก',
      titleEn: 'Go to School (Younger)',
      descriptionTh: 'เช็คอินขึ้นรถตู้ / โรงเรียนวัดเมืองใหม่และพี่โบ',
      descriptionEn: "School van check-in / Wat Mueang Mai School & P'Bow",
      startMins: 6 * 60 + 50,
      deadlineMins: 7 * 60 + 1,
      endMins: 7 * 60 + 30,
      earlyGraceMins: 0,
      rewardStars: 10,
      penaltyPreset: 'per_minute_fine_thb',
      penaltyNote: 'ปรับนาทีละ 5 บาท (สูงสุด 20 บ.)',
      commandType: 'routine',
      daySchedule: { scope: 'school_days' },
      enabled: true,
      hidden: false,
    },
    // 7. กลับบ้านแล้ว
    afternoon_home: {
      emoji: '🏡',
      titleTh: 'กลับบ้านแล้ว',
      titleEn: 'Returned Home',
      descriptionTh: 'เช็คอินกลับถึงบ้านเรียบร้อย เก็บมือถือและเปลี่ยนชุด',
      descriptionEn: 'Check in arriving home, storing phone and changing clothes.',
      startMins: 15 * 60,
      deadlineMins: 18 * 60,
      endMins: 18 * 60,
      earlyGraceMins: 0,
      rewardStars: 10,
      penaltyPreset: 'no_fine_zero_stars',
      penaltyNote: 'ไม่มีค่าปรับ (ไม่ได้ดาว)',
      commandType: 'routine',
      daySchedule: { scope: 'school_days' },
      enabled: true,
      hidden: false,
    },
    // 8. ตรวจชุด & รับมือถือ
    evening_uniform_phone: {
      emoji: '👕',
      titleTh: 'ตรวจชุด & รับมือถือ',
      titleEn: 'Uniform & Get Phone',
      descriptionTh: 'ซัก-รีด-ตรวจชุดนักเรียน & อาบน้ำเรียบร้อย รับมือถือรอบเย็น',
      descriptionEn: 'Uniform checked & showered, collect evening phone.',
      startMins: 18 * 60,
      deadlineMins: 19 * 60 + 30,
      endMins: 20 * 60 + 30,
      earlyGraceMins: 0,
      rewardStars: 10,
      penaltyPreset: 'no_fine_zero_stars',
      penaltyNote: 'ไม่มีค่าปรับ (ไม่ได้ดาว)',
      commandType: 'routine',
      daySchedule: {
        scope: 'custom_days',
        daysOfWeek: [0, 1, 2, 3, 4],
        includePublicHoliday: false,
      },
      enabled: true,
      hidden: false,
    },
    // 10. ขออนุญาตใช้คอม
    evening_computer_homework: {
      emoji: '💻',
      titleTh: 'ขออนุญาตใช้คอม',
      titleEn: 'Computer Permission',
      descriptionTh: 'เฉพาะรุ่นเด็กโต (มัธยม) ต้องซัก-ตาก-รีดผ้า อาบน้ำ และตรวจชุดครบ',
      descriptionEn: 'Older kids only · Requires washing, drying, ironing, shower & uniform check.',
      startMins: 18 * 60 + 30,
      deadlineMins: 20 * 60,
      endMins: 20 * 60,
      earlyGraceMins: 0,
      rewardStars: 10,
      penaltyPreset: 'lock_after_deadline',
      penaltyNote: 'ล็อกปุ่มทันที (ห้ามกด)',
      commandType: 'routine',
      daySchedule: { scope: 'all_days' },
      enabled: true,
      hidden: false,
    },
    // 11. ปลดล็อคดูการ์ตูน
    evening_unlock_cartoon: {
      emoji: '📺',
      titleTh: 'ปลดล็อคดูการ์ตูน',
      titleEn: 'Unlock Cartoon',
      descriptionTh: 'ผ่านด่านทบทวนภาษา 20:00 น. รับสิทธิ์ดูการ์ตูน 20:00–20:40 น.',
      descriptionEn: 'Complete language review at 20:00 to watch cartoons 20:00–20:40.',
      startMins: 20 * 60,
      deadlineMins: 20 * 60 + 40,
      endMins: 20 * 60 + 40,
      earlyGraceMins: 0,
      rewardStars: 10,
      penaltyPreset: 'lock_after_deadline',
      penaltyNote: 'ล็อกปุ่มทันที (ห้ามกด)',
      commandType: 'routine',
      daySchedule: {
        scope: 'custom_days',
        daysOfWeek: [1, 2, 3, 4],
        includePublicHoliday: false,
      },
      enabled: true,
      hidden: false,
    },
    // 12. ขออนุญาตทำการบ้าน (จ, อ, พ, พฤ, ศ, อา, นักขัตฤกษ์ — เว้นวันเสาร์ Free Day)
    night_homework_permission: {
      emoji: '📝',
      titleTh: 'ขออนุญาตทำการบ้าน',
      titleEn: 'Homework Permission',
      descriptionTh: 'ลงทะเบียนใช้อุปกรณ์ทำการบ้านต่อหลัง 21:00 น. (ถึง 22:45 น.)',
      descriptionEn: 'Register to continue homework after 21:00 (until 22:45).',
      startMins: 20 * 60 + 30,
      deadlineMins: 20 * 60 + 45,
      endMins: 20 * 60 + 45,
      earlyGraceMins: 0,
      rewardStars: 10,
      penaltyPreset: 'lock_after_deadline',
      penaltyNote: 'ล็อกปุ่มทันทีเมื่อเกินเส้นตาย (ห้ามกด)',
      commandType: 'routine',
      daySchedule: {
        scope: 'custom_days',
        daysOfWeek: [0, 1, 2, 3, 4, 5],
        includePublicHoliday: true,
      },
      enabled: true,
      hidden: false,
    },
    // 13. คืนมือถือหลังทำการบ้าน (จ, อ, พ, พฤ, ศ, อา, นักขัตฤกษ์ — เว้นวันเสาร์ Free Day)
    night_return_phone: {
      emoji: '🌙',
      titleTh: 'คืนมือถือหลังทำการบ้าน',
      titleEn: 'Return Phone After Homework',
      descriptionTh:
        'ส่งคืนมือถือเข้าตู้พี่เลี้ยง (ระบบคำนวณเวลาอัตโนมัติ: ไม่ขอทำการบ้านคืนถึง 21:00 น. / ขอทำการบ้านแล้วคืนถึง 22:45 น.)',
      descriptionEn:
        'Auto deadline: 21:00 without homework permission, 22:45 with homework permission.',
      startMins: 20 * 60 + 46,
      deadlineMins: 21 * 60,
      endMins: 23 * 60,
      earlyGraceMins: 0,
      rewardStars: 10,
      penaltyPreset: 'deduct_free_day',
      penaltyNote: 'หักสิทธิ์ Free Day วันเสาร์ 1 วัน',
      commandType: 'routine',
      daySchedule: {
        scope: 'custom_days',
        daysOfWeek: [0, 1, 2, 3, 4, 5],
        includePublicHoliday: true,
      },
      enabled: true,
      hidden: false,
      autoNoHomeworkRuleEnabled: true,
      noHomeworkTargetMode: 'match_homework_permission',
      noHomeworkTargetKidIds: homeworkAndPhoneKids,
      noHomeworkDeadlineMins: 21 * 60,
      noHomeworkPenaltyPreset: 'deduct_free_day',
      noHomeworkPenaltyNote: 'หักสิทธิ์ Free Day วันเสาร์ 1 วัน',
      homeworkExtendedDeadlineMins: 22 * 60 + 45,
      homeworkExtendedPenaltyPreset: 'deduct_free_day',
      homeworkExtendedPenaltyNote: 'หักสิทธิ์ Free Day วันเสาร์ 1 วัน',
    },
    // 15. บทลงโทษ (เปิดทุกวัน จ–อา + นักขัตฤกษ์)
    daily_penalty: {
      emoji: '⚖️',
      titleTh: 'บทลงโทษ',
      titleEn: 'Daily Penalty',
      descriptionTh: 'บันทึกบทลงโทษประจำวัน (พี่เลี้ยงใส่ PIN ยืนยันเพื่อบันทึกโทษทันที)',
      descriptionEn: 'Staff PIN confirmation to record immediate penalty (-30 ⭐ & deduct 1 Saturday Free Day).',
      startMins: 0,
      deadlineMins: 23 * 60 + 59,
      endMins: 23 * 60 + 59,
      earlyGraceMins: 0,
      rewardStars: 30,
      penaltyPreset: 'deduct_free_day',
      penaltyNote: 'หักสิทธิ์ Free Day วันเสาร์ 1 วัน (หัก 30 ดาว)',
      commandType: 'penalty',
      daySchedule: { scope: 'all_days' },
      enabled: true,
      hidden: false,
    },
  };

  const customQuickCommands: CustomQuickCommand[] = [
    // 3. ไปโรงเรียนเด็กโต
    {
      id: 'cmd_school_older',
      emoji: '🚌🚌',
      titleTh: 'ไปโรงเรียนเด็กโต',
      titleEn: 'Go to School (Older)',
      descriptionTh: 'เช็คอินขึ้นรถตู้ / โรงเรียนเมืองถลาง (+10 ⭐)',
      descriptionEn: 'School departure check-in for older kids (+10 ⭐).',
      kind: 'custom_checkin',
      alwaysOpen: false,
      startMins: 7 * 60,
      deadlineMins: 7 * 60 + 21,
      endMins: 7 * 60 + 30,
      earlyGraceMins: 0,
      starsDelta: 10,
      penaltyPreset: 'per_minute_fine_thb',
      penaltyNote: 'ปรับนาทีละ 5 บาท (สูงสุด 50 บ.)',
      daySchedule: { scope: 'school_days' },
      enabled: true,
    },
    // 4. เช็คอินตื่นวันอาทิตย์เด็กโต (หลังคืนวันเสาร์ Free Day)
    {
      id: 'cmd_sat_wake_older',
      emoji: '⏰',
      titleTh: 'เช็คอินตื่นวันอาทิตย์เด็กโต',
      titleEn: 'Sunday Wake-Up (Older)',
      descriptionTh: 'เด็กโตจะต้องตั้งนาฬิกาปลุกด้วยตนเองเพื่อตื่นมาเช็คอิน',
      descriptionEn: 'Older kids must set an alarm themselves to wake up and check in (+20 ⭐).',
      kind: 'custom_checkin',
      alwaysOpen: false,
      startMins: 8 * 60 + 15,
      deadlineMins: 8 * 60 + 31,
      endMins: 8 * 60 + 31,
      earlyGraceMins: 0,
      starsDelta: 20,
      penaltyPreset: 'งดใช้มือถือ 18:15-22:45 วันเสาร์ 1 วัน',
      penaltyNote: 'งดใช้มือถือ 18:15-22:45 วันเสาร์ 1 วัน',
      daySchedule: {
        scope: 'custom_days',
        daysOfWeek: [0],
        includePublicHoliday: false,
      },
      enabled: true,
    },
    // 5. อรุณสวัสวันอาทิตย์เด็กเล็ก (หลังคืนวันเสาร์ Free Day)
    {
      id: 'cmd_sat_wake_younger',
      emoji: '☀️',
      titleTh: 'อรุณสวัสวันอาทิตย์เด็กเล็ก',
      titleEn: 'Sunday Good Morning (Younger)',
      descriptionTh: 'เด็กโตเมื่อได้ยินเสียงพี่เลี้ยงปลุกต้องมาเช็คอินเช้า',
      descriptionEn: 'Younger kids check in promptly when woken up by staff (+20 ⭐).',
      kind: 'custom_checkin',
      alwaysOpen: false,
      startMins: 8 * 60 + 35,
      deadlineMins: 8 * 60 + 40,
      endMins: 8 * 60 + 40,
      earlyGraceMins: 0,
      starsDelta: 20,
      penaltyPreset: 'งดสั่งเซเว่น',
      penaltyNote: 'งดสั่งเซเว่น',
      daySchedule: {
        scope: 'custom_days',
        daysOfWeek: [0],
        includePublicHoliday: false,
      },
      enabled: true,
    },
    // 6. เก็บมือถือบ่ายวันหยุด
    {
      id: 'cmd_holiday_afternoon_store_phone',
      emoji: '📱',
      titleTh: 'เก็บมือถือบ่ายวันหยุด',
      titleEn: 'Holiday Afternoon Phone Storage',
      descriptionTh: 'สำหรับผู้ที่ใช้โทรศัพท์มือถือจะต้องนำมือถือมาเก็บ',
      descriptionEn: 'For phone users to store mobile phones.',
      kind: 'custom_checkin',
      alwaysOpen: false,
      startMins: 13 * 60 + 45,
      deadlineMins: 14 * 60,
      endMins: 14 * 60,
      earlyGraceMins: 0,
      starsDelta: 10,
      penaltyPreset: 'งดใช้มือถือ 18:15-22:45 วันเสาร์ 1 วัน',
      penaltyNote: 'งดใช้มือถือ 18:15-22:45 วันเสาร์ 1 วัน',
      daySchedule: { scope: 'weekends_holidays' },
      enabled: true,
    },
    // 9. ทำภารกิจเสร็จ/รับมือถือ (รับมือถือตอนเย็นวันหยุด)
    {
      id: 'cmd_holiday_evening_phone_pickup',
      emoji: '🎯',
      titleTh: 'ทำภารกิจเสร็จ/รับมือถือ (รับมือถือตอนเย็นวันหยุด)',
      titleEn: 'Tasks Complete / Holiday Evening Phone',
      descriptionTh: 'รับมือถือตอนเย็นวันหยุด',
      descriptionEn: 'Completed tasks and pick up phone on Friday–Sunday evenings.',
      kind: 'custom_checkin',
      alwaysOpen: false,
      startMins: 18 * 60 + 15,
      deadlineMins: 20 * 60,
      endMins: 20 * 60,
      earlyGraceMins: 0,
      starsDelta: 10,
      penaltyPreset: 'no_fine_zero_stars',
      penaltyNote: 'ไม่มีค่าปรับ (ไม่ได้ดาว)',
      daySchedule: {
        scope: 'custom_days',
        daysOfWeek: [5, 6, 0],
        includePublicHoliday: false,
      },
      enabled: true,
    },
    // 14. คืนมือถือหลังจากฝึกงาน
    {
      id: 'cmd_return_phone_internship',
      emoji: '🌙',
      titleTh: 'คืนมือถือหลังจากฝึกงาน',
      titleEn: 'Return Phone After Internship',
      descriptionTh: 'คืนมือถือถึง 22:45',
      descriptionEn: 'Return phone check-in after internship (deadline 22:45).',
      kind: 'custom_checkin',
      alwaysOpen: false,
      startMins: 22 * 60,
      deadlineMins: 22 * 60 + 45,
      endMins: 23 * 60,
      earlyGraceMins: 0,
      starsDelta: 10,
      penaltyPreset: 'หักสิทธิ์ Free Day วันเสาร์ 1 วัน',
      penaltyNote: 'หักสิทธิ์ Free Day วันเสาร์ 1 วัน',
      daySchedule: {
        scope: 'custom_days',
        daysOfWeek: [0, 1, 2, 3, 4, 5],
        includePublicHoliday: true,
      },
      enabled: true,
    },
  ];

  const commandPermissions: Record<string, CommandAccessRule> = {
    morning_breakfast: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: youngerSchoolKids,
      authMode: 'self_tap',
    },
    morning_school: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: youngerPlusBow,
      authMode: 'self_tap',
    },
    cmd_school_older: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: olderSchoolKids,
      authMode: 'self_tap',
    },
    cmd_sat_wake_older: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: olderSatKids,
      authMode: 'self_tap',
    },
    cmd_sat_wake_younger: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: nackFahKids,
      authMode: 'self_tap',
    },
    cmd_holiday_afternoon_store_phone: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: homeAndEveningKids,
      authMode: 'self_tap',
    },
    afternoon_home: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: homeAndEveningKids,
      authMode: 'self_tap',
    },
    evening_uniform_phone: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: homeAndEveningKids,
      authMode: 'self_tap',
    },
    cmd_holiday_evening_phone_pickup: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: homeAndEveningKids,
      authMode: 'kid_pin',
    },
    evening_computer_homework: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: nackFahKids,
      authMode: 'kid_pin',
    },
    evening_unlock_cartoon: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: youngerSchoolKids,
      authMode: 'kid_pin',
    },
    night_homework_permission: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: homeworkAndPhoneKids,
      authMode: 'kid_pin',
    },
    night_return_phone: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: homeworkAndPhoneKids,
      authMode: 'kid_pin',
    },
    cmd_return_phone_internship: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds: suaKids,
      authMode: 'kid_pin',
    },
    daily_penalty: {
      phoneFilter: 'all',
      restrictToKidIds: false,
      allowedKidIds: allKidIds,
      authMode: 'staff_pin',
    },
  };

  return {
    timedCommandSchedule,
    customQuickCommands,
    commandPermissions,
    customPenaltyPresets,
  };
}

export function migrateHolidayAfternoonPhoneCommand(
  settings: AppSettings,
  members: Member[] = []
): { settings: AppSettings; changed: boolean } {
  if (!Array.isArray(settings.customQuickCommands) || settings.customQuickCommands.length === 0) {
    return { settings, changed: false };
  }

  const kids = members.filter((m) => m.role === 'kid');
  const homeAndEveningKids = resolveKidIds(
    kids,
    ['กวาง', 'แบงค์', 'ใบเตย', 'ยิ้ม', 'ฟ้า', 'แตงโม', 'แน็ก', 'ฟา', 'โบว์'],
    ['s3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's2']
  );

  let changed = false;
  const nextPermissions: Record<string, CommandAccessRule> = {
    ...(settings.commandPermissions ?? {}),
  };

  const nextCustomQuickCommands = settings.customQuickCommands.map((cmd) => {
    const isStorePhone =
      cmd.id === 'cmd_holiday_afternoon_store_phone' ||
      (cmd.titleTh ?? '').includes('เก็บมือถือบ่ายวันหยุด');
    if (!isStorePhone) return cmd;

    const hasOldDefault08to2359 = cmd.startMins === 8 * 60 && cmd.endMins === 23 * 60 + 59;
    const hasOldAlwaysOpen = Boolean(cmd.alwaysOpen);
    const hasOldDraft13to15 =
      cmd.id === 'cmd_holiday_afternoon_store_phone' &&
      cmd.startMins === 13 * 60 &&
      cmd.endMins === 15 * 60;

    if (!hasOldDefault08to2359 && !hasOldAlwaysOpen && !hasOldDraft13to15) {
      return cmd;
    }

    changed = true;
    const existingPerm = nextPermissions[cmd.id];
    const existingAllowed = existingPerm?.allowedKidIds ?? [];
    const hasUnconfiguredPerms =
      !existingPerm ||
      !existingPerm.restrictToKidIds ||
      existingAllowed.length === 0 ||
      existingAllowed.length >= 15;
    if (hasUnconfiguredPerms) {
      nextPermissions[cmd.id] = {
        phoneFilter: 'all',
        restrictToKidIds: true,
        allowedKidIds: homeAndEveningKids,
        authMode: 'self_tap',
      };
    }

    return {
      ...cmd,
      emoji: cmd.emoji && cmd.emoji !== '⚡' ? cmd.emoji : '📱',
      titleTh: cmd.titleTh?.trim() || 'เก็บมือถือบ่ายวันหยุด',
      titleEn: cmd.titleEn?.trim() || 'Holiday Afternoon Phone Storage',
      descriptionTh:
        !cmd.descriptionTh || cmd.descriptionTh.includes('รอระบุเวลา')
          ? 'สำหรับผู้ที่ใช้โทรศัพท์มือถือจะต้องนำมือถือมาเก็บ'
          : cmd.descriptionTh,
      descriptionEn: cmd.descriptionEn || 'For phone users to store mobile phones.',
      alwaysOpen: false,
      startMins: 13 * 60 + 45,
      deadlineMins: 14 * 60,
      endMins: 14 * 60,
      earlyGraceMins: 0,
      starsDelta: typeof cmd.starsDelta === 'number' && cmd.starsDelta > 0 ? cmd.starsDelta : 10,
      penaltyPreset:
        !cmd.penaltyPreset || cmd.penaltyPreset === 'no_fine_zero_stars'
          ? 'งดใช้มือถือ 18:15-22:45 วันเสาร์ 1 วัน'
          : cmd.penaltyPreset,
      penaltyNote:
        !cmd.penaltyNote || cmd.penaltyNote === 'ไม่มีค่าปรับ (ไม่ได้ดาว)'
          ? 'งดใช้มือถือ 18:15-22:45 วันเสาร์ 1 วัน'
          : cmd.penaltyNote,
      daySchedule: cmd.daySchedule ?? { scope: 'weekends_holidays' },
      enabled: true,
    };
  });

  if (!changed) {
    return { settings, changed: false };
  }

  const nextPenaltyPresets = Array.from(
    new Set([
      ...(Array.isArray(settings.customPenaltyPresets) ? settings.customPenaltyPresets : []),
      'งดใช้มือถือ 18:15-22:45 วันเสาร์ 1 วัน',
    ])
  ).slice(0, 30);

  return {
    changed: true,
    settings: {
      ...settings,
      customQuickCommands: nextCustomQuickCommands,
      commandPermissions: nextPermissions,
      customPenaltyPresets: nextPenaltyPresets,
    },
  };
}

function isOldFridaySkipDays(days?: number[]): boolean {
  if (!Array.isArray(days) || days.length !== 6) return false;
  const set = new Set(days);
  return [0, 1, 2, 3, 4, 6].every((d) => set.has(d)) && !set.has(5);
}

function replaceFridayFreeDayText(val?: string): { value: string | undefined; changed: boolean } {
  if (!val) return { value: val, changed: false };
  let next = val
    .replace(/Free Day วันศุกร์/g, 'Free Day วันเสาร์')
    .replace(/ฟรีเดย์วันศุกร์/g, 'ฟรีเดย์วันเสาร์')
    .replace(/Friday Free Day/g, 'Saturday Free Day');
  if (next === val) return { value: val, changed: false };
  return { value: next, changed: true };
}

export function migrateFreeDayFridayToSaturday(
  settings: AppSettings
): { settings: AppSettings; changed: boolean } {
  let changed = false;
  const prevSchedule = settings.timedCommandSchedule ?? {};
  const nextSchedule: Record<string, TimedScheduleSlot> = { ...prevSchedule };

  const saturdaySkipSchedule = {
    scope: 'custom_days' as const,
    daysOfWeek: [0, 1, 2, 3, 4, 5],
    includePublicHoliday: true,
  };

  for (const key of ['night_homework_permission', 'night_return_phone'] as const) {
    const slot = prevSchedule[key];
    if (!slot) continue;
    let slotChanged = false;
    const updated: TimedScheduleSlot = { ...slot };

    if (
      slot.daySchedule?.scope === 'custom_days' &&
      isOldFridaySkipDays(slot.daySchedule.daysOfWeek)
    ) {
      updated.daySchedule = saturdaySkipSchedule;
      slotChanged = true;
    }

    const pn = replaceFridayFreeDayText(slot.penaltyNote);
    if (pn.changed) {
      updated.penaltyNote = pn.value;
      slotChanged = true;
    }
    const nhpn = replaceFridayFreeDayText(slot.noHomeworkPenaltyNote);
    if (nhpn.changed) {
      updated.noHomeworkPenaltyNote = nhpn.value;
      slotChanged = true;
    }
    const hepn = replaceFridayFreeDayText(slot.homeworkExtendedPenaltyNote);
    if (hepn.changed) {
      updated.homeworkExtendedPenaltyNote = hepn.value;
      slotChanged = true;
    }

    if (slotChanged) {
      nextSchedule[key] = updated;
      changed = true;
    }
  }

  const dpSlot = prevSchedule.daily_penalty;
  if (dpSlot) {
    let dpChanged = false;
    const updatedDp: TimedScheduleSlot = { ...dpSlot };
    if (
      dpSlot.daySchedule?.scope === 'custom_days' &&
      isOldFridaySkipDays(dpSlot.daySchedule.daysOfWeek)
    ) {
      updatedDp.daySchedule = { scope: 'all_days' };
      dpChanged = true;
    }
    for (const field of ['descriptionTh', 'descriptionEn', 'penaltyNote'] as const) {
      const res = replaceFridayFreeDayText(dpSlot[field]);
      if (res.changed) {
        updatedDp[field] = res.value;
        dpChanged = true;
      }
    }
    if (dpChanged) {
      nextSchedule.daily_penalty = updatedDp;
      changed = true;
    }
  }

  const prevCustom = Array.isArray(settings.customQuickCommands)
    ? settings.customQuickCommands
    : [];
  const nextCustom = prevCustom.map((cmd) => {
    const isOlderWake =
      cmd.id === 'cmd_sat_wake_older' ||
      (cmd.titleTh ?? '').trim() === 'เช็คอินตื่นวันเสาร์เด็กโต';
    if (isOlderWake) {
      const isOldSatDays =
        cmd.daySchedule?.scope === 'custom_days' &&
        Array.isArray(cmd.daySchedule.daysOfWeek) &&
        cmd.daySchedule.daysOfWeek.length === 1 &&
        cmd.daySchedule.daysOfWeek[0] === 6;
      const isOldSatTitle = (cmd.titleTh ?? '').includes('วันเสาร์');
      if (isOldSatDays || isOldSatTitle) {
        changed = true;
        return {
          ...cmd,
          titleTh: 'เช็คอินตื่นวันอาทิตย์เด็กโต',
          titleEn: 'Sunday Wake-Up (Older)',
          descriptionTh: 'เด็กโตจะต้องตั้งนาฬิกาปลุกด้วยตนเองเพื่อตื่นมาเช็คอิน',
          descriptionEn:
            'Older kids must set an alarm themselves to wake up and check in (+20 ⭐).',
          daySchedule: {
            scope: 'custom_days' as const,
            daysOfWeek: [0],
            includePublicHoliday: false,
          },
        };
      }
    }

    const isYoungerWake =
      cmd.id === 'cmd_sat_wake_younger' ||
      (cmd.titleTh ?? '').trim() === 'อรุณสวัสวันเสาร์เด็กเล็ก';
    if (isYoungerWake) {
      const isOldSatDays =
        cmd.daySchedule?.scope === 'custom_days' &&
        Array.isArray(cmd.daySchedule.daysOfWeek) &&
        cmd.daySchedule.daysOfWeek.length === 1 &&
        cmd.daySchedule.daysOfWeek[0] === 6;
      const isOldSatTitle = (cmd.titleTh ?? '').includes('วันเสาร์');
      if (isOldSatDays || isOldSatTitle) {
        changed = true;
        return {
          ...cmd,
          titleTh: 'อรุณสวัสวันอาทิตย์เด็กเล็ก',
          titleEn: 'Sunday Good Morning (Younger)',
          descriptionTh: 'เด็กโตเมื่อได้ยินเสียงพี่เลี้ยงปลุกต้องมาเช็คอินเช้า',
          descriptionEn: 'Younger kids check in promptly when woken up by staff (+20 ⭐).',
          daySchedule: {
            scope: 'custom_days' as const,
            daysOfWeek: [0],
            includePublicHoliday: false,
          },
        };
      }
    }

    const pp = replaceFridayFreeDayText(cmd.penaltyPreset);
    const pn = replaceFridayFreeDayText(cmd.penaltyNote);
    if (pp.changed || pn.changed) {
      changed = true;
      return {
        ...cmd,
        ...(pp.changed ? { penaltyPreset: pp.value } : {}),
        ...(pn.changed ? { penaltyNote: pn.value } : {}),
      };
    }

    return cmd;
  });

  const prevPresets = Array.isArray(settings.customPenaltyPresets)
    ? settings.customPenaltyPresets
    : [];
  const nextPresets = Array.from(
    new Set(
      prevPresets.map((p) =>
        p.replace(/Free Day วันศุกร์/g, 'Free Day วันเสาร์').slice(0, 120)
      )
    )
  ).slice(0, 30);
  if (
    prevPresets.some((p) => p.includes('Free Day วันศุกร์')) &&
    nextPresets.join('|') !== prevPresets.join('|')
  ) {
    changed = true;
  }

  if (!changed) {
    return { settings, changed: false };
  }

  return {
    changed: true,
    settings: {
      ...settings,
      timedCommandSchedule: nextSchedule,
      customQuickCommands: nextCustom,
      customPenaltyPresets: nextPresets,
    },
  };
}

export function migrateYoungerSchoolWatMueangMaiCommand(
  settings: AppSettings,
  members: Member[] = []
): { settings: AppSettings; changed: boolean } {
  const existingSlot = settings.timedCommandSchedule?.morning_school;
  const existingPerm = settings.commandPermissions?.morning_school;

  const targetDescTh = 'เช็คอินขึ้นรถตู้ / โรงเรียนวัดเมืองใหม่และพี่โบ';
  const targetPenaltyNote = 'ปรับนาทีละ 5 บาท (สูงสุด 20 บ.)';

  const alreadyConfigured =
    Boolean(settings.youngerSchoolWatMueangMaiMigrated) ||
    (Boolean(existingSlot) &&
      !existingSlot?.hidden &&
      existingSlot?.titleTh === 'ไปโรงเรียนเด็กเล็ก' &&
      existingSlot?.descriptionTh === targetDescTh &&
      existingSlot?.startMins === 6 * 60 + 50 &&
      existingSlot?.endMins === 7 * 60 + 30 &&
      existingSlot?.deadlineMins === 7 * 60 + 1 &&
      existingSlot?.penaltyNote === targetPenaltyNote);

  if (alreadyConfigured) {
    if (!settings.youngerSchoolWatMueangMaiMigrated) {
      return {
        changed: true,
        settings: {
          ...settings,
          youngerSchoolWatMueangMaiMigrated: true,
        },
      };
    }
    return { settings, changed: false };
  }

  const kids = members.filter((m) => m.role === 'kid');
  const youngerPlusBow = resolveKidIds(
    kids,
    ['หยก', 'เพชร', 'ลีโอ', 'บาส', 'เก้า', 'โบว์'],
    ['j5', 'j4', 'j3', 'j2', 'j1', 's2'],
    { โบว์: ['โบ'] }
  );

  const nextSchedule: Record<string, TimedScheduleSlot> = {
    ...(settings.timedCommandSchedule ?? {}),
    morning_school: {
      emoji: '🚌',
      titleTh: 'ไปโรงเรียนเด็กเล็ก',
      titleEn: 'Go to School (Younger)',
      descriptionTh: targetDescTh,
      descriptionEn: "School van check-in / Wat Mueang Mai School & P'Bow",
      startMins: 6 * 60 + 50,
      deadlineMins: 7 * 60 + 1,
      endMins: 7 * 60 + 30,
      earlyGraceMins: 0,
      rewardStars: 10,
      penaltyPreset: 'per_minute_fine_thb',
      penaltyNote: targetPenaltyNote,
      commandType: 'routine',
      daySchedule: { scope: 'school_days' },
      enabled: true,
      hidden: false,
    },
  };

  const nextPermissions: Record<string, CommandAccessRule> = {
    ...(settings.commandPermissions ?? {}),
    morning_school: {
      phoneFilter: 'all',
      restrictToKidIds: true,
      allowedKidIds:
        youngerPlusBow.length > 0
          ? youngerPlusBow
          : existingPerm?.allowedKidIds ?? ['j5', 'j4', 'j3', 'j2', 'j1', 's2'],
      authMode: 'self_tap',
    },
  };

  return {
    changed: true,
    settings: {
      ...settings,
      timedCommandSchedule: nextSchedule,
      commandPermissions: nextPermissions,
      youngerSchoolWatMueangMaiMigrated: true,
    },
  };
}
