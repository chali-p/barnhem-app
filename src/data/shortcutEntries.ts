import { AppMode } from '../types/barnhem';

export type ShortcutTargetMode =
  | Extract<
      AppMode,
      | 'activity_log'
      | 'star_summary'
      | 'duty_roster'
      | 'secret_vote'
      | 'supply_request'
      | 'lost_found'
      | 'house_rules_guide'
      | 'staff_system_guide'
      | 'evening_homework_duty'
    >
  | 'timestamp_camera';

export interface ShortcutPinEntry {
  pin: string;
  emoji: string;
  titleTh: string;
  titleEn: string;
  summaryTh: string;
  summaryEn: string;
  audience: 'kids' | 'guides_records';
  targetMode: ShortcutTargetMode | null;
  rowCls: string;
  badgeCls: string;
  btnCls: string;
}

export const SHORTCUT_ENTRIES: ShortcutPinEntry[] = [
  {
    pin: '0001',
    emoji: '📋',
    titleTh: 'ประวัติบันทึกการทำรายการของเด็ก',
    titleEn: 'Kid Activity History',
    summaryTh: 'ดูประวัติการเช็คชื่อ รับดาว หักดาว ย้อนหลัง',
    summaryEn: 'Check-in & star history logs',
    audience: 'guides_records',
    targetMode: 'activity_log',
    rowCls: 'border-[#BFDBFE] bg-[#F8FAFF]',
    badgeCls: 'bg-[#2563EB] text-white',
    btnCls: 'bg-[#DBEAFE] hover:bg-[#BFDBFE] border-[#93C5FD] text-[#1E3A8A]',
  },
  {
    pin: '0002',
    emoji: '⭐',
    titleTh: 'เช็คยอดดาวของเด็กๆ ทั้งหมด',
    titleEn: 'All Kids Star Balances',
    summaryTh: 'ดูยอดดาวสะสมทุกคนแยกตามรุ่น + ส่ง LINE',
    summaryEn: 'Star balances by group + LINE export',
    audience: 'kids',
    targetMode: 'star_summary',
    rowCls: 'border-[#FDE68A] bg-[#FFFDF5]',
    badgeCls: 'bg-[#D97706] text-white',
    btnCls: 'bg-[#FEF3C7] hover:bg-[#FDE68A] border-[#F59E0B] text-[#78350F]',
  },
  {
    pin: '0003',
    emoji: '📅',
    titleTh: 'เช็คตารางเวรเด็กทั้งหมด',
    titleEn: 'All Kids Duty Roster',
    summaryTh: 'เวรรายวัน · วันหยุด 14 โซน · ครัว · ทิ้งขยะ พ./อา.',
    summaryEn: 'Daily chores, 14 zones, kitchen & Wed/Sun trash',
    audience: 'kids',
    targetMode: 'duty_roster',
    rowCls: 'border-[#A7F3D0] bg-[#F4FCF9]',
    badgeCls: 'bg-[#059669] text-white',
    btnCls: 'bg-[#D1FAE5] hover:bg-[#A7F3D0] border-[#34D399] text-[#064E3B]',
  },
  {
    pin: '0004',
    emoji: '🗳️',
    titleTh: 'โหวตลับ',
    titleEn: 'Secret Polls',
    summaryTh: 'ลงคะแนนโหวตกิจกรรมของบ้านแบบลับ (ใช้ PIN น้อง)',
    summaryEn: 'Confidential polls with kid PIN',
    audience: 'kids',
    targetMode: 'secret_vote',
    rowCls: 'border-[#DDD6FE] bg-[#FAF8FF]',
    badgeCls: 'bg-[#7C3AED] text-white',
    btnCls: 'bg-[#EDE9FE] hover:bg-[#DDD6FE] border-[#A78BFA] text-[#4C1D95]',
  },
  {
    pin: '0005',
    emoji: '📦',
    titleTh: 'ขอเบิกของใช้ & แฟ้มส่งใบเสร็จ',
    titleEn: 'Supplies & Receipt Folder',
    summaryTh: 'ส่งคำขอเบิกของใช้ + แฟ้มเหลืองส่งรูปใบเสร็จแบบย่อขนาดไฟล์อัตโนมัติ',
    summaryEn: 'Request supplies & upload compressed receipts',
    audience: 'kids',
    targetMode: 'supply_request',
    rowCls: 'border-[#FED7AA] bg-[#FFF9F5]',
    badgeCls: 'bg-[#EA580C] text-white',
    btnCls: 'bg-[#FFEDD5] hover:bg-[#FED7AA] border-[#FB923C] text-[#7C2D12]',
  },
  {
    pin: '0006',
    emoji: '🔎',
    titleTh: 'แจ้งของหาย / แจ้งพบเจอของเก็บได้',
    titleEn: 'Lost & Found Board',
    summaryTh: 'โพสต์แจ้งของหาย ของเก็บได้ และยืนยันรับคืน',
    summaryEn: 'Report lost/found items & claim',
    audience: 'kids',
    targetMode: 'lost_found',
    rowCls: 'border-[#FBCFE8] bg-[#FFF7FA]',
    badgeCls: 'bg-[#DB2777] text-white',
    btnCls: 'bg-[#FCE7F3] hover:bg-[#FBCFE8] border-[#F472B6] text-[#831843]',
  },
  {
    pin: '0007',
    emoji: '📜',
    titleTh: 'ข้อตกลงและขั้นตอนการกดระบบประจำวัน',
    titleEn: 'House Rules & Check-In Guide',
    summaryTh: 'กติกาน้องแยกสีตามรุ่น ช่วงเช้า–เย็น–ค่ำ + ขอใช้คอม',
    summaryEn: 'Color-coded kid rules by shift & PC homework',
    audience: 'guides_records',
    targetMode: 'house_rules_guide',
    rowCls: 'border-[#C4B5FD] bg-[#F8F6FF]',
    badgeCls: 'bg-[#6D28D9] text-white',
    btnCls: 'bg-[#EDE9FE] hover:bg-[#DDD6FE] border-[#A78BFA] text-[#4C1D95]',
  },
  {
    pin: '0008',
    emoji: '🤳',
    titleTh: 'ระบบเซลฟี่เช็คอิน (เฉพาะคนมีมือถือ)',
    titleEn: 'Selfie Check-In Camera (Phone Owners)',
    summaryTh: 'เฉพาะน้องที่มีมือถือ · ส่งภาพไฟล์บีบอัด (เปิดเมื่อผู้สร้างกดสั่งเปิด 0008)',
    summaryEn: 'Phone-owning members · Compressed images (Requires Creator unlock)',
    audience: 'guides_records',
    targetMode: 'timestamp_camera',
    rowCls: 'border-[#BEDBF0] bg-[#F2F8FD]',
    badgeCls: 'bg-[#1D4D73] text-white',
    btnCls: 'bg-[#E4F1FB] hover:bg-[#CFE6F8] border-[#9BC6EA] text-[#163B59]',
  },
  {
    pin: '0009',
    emoji: '📋',
    titleTh: 'ตารางสรุปการทำงานของพี่เลี้ยงและระบบ',
    titleEn: 'Staff & System Summary Table',
    summaryTh: 'คนเข้าเช้า · ไนท์วอชเตรียมเก็บมือถือ · วิธีน้องกดระบบ',
    summaryEn: 'Morning Shift, Night Watch & phone prep table',
    audience: 'guides_records',
    targetMode: 'staff_system_guide',
    rowCls: 'border-[#BAE6FD] bg-[#F4FAFF]',
    badgeCls: 'bg-[#0284C7] text-white',
    btnCls: 'bg-[#E0F2FE] hover:bg-[#BAE6FD] border-[#38BDF8] text-[#0C4A6E]',
  },
  {
    pin: '9999',
    emoji: '👕',
    titleTh: 'ตารางเวรตรวจชุดนักเรียน & ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน',
    titleEn: 'Uniform Check & iPad / Homework Roster',
    summaryTh:
      'ตรวจชุด 18:30–20:20 (อา–พฤ) · ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน จ–ศ 20:45–22:45 · อา. พี่กุ๊ก 18:15–21:00 · ส. รับมือถือ 18:15–20:00',
    summaryEn:
      "Uniform 18:30–20:20 (Sun–Thu) · iPad & Homework Mon–Fri 20:45–22:45 · Sun P'Kuk 18:15–21:00 · Sat phone pickup 18:15–20:00",
    audience: 'guides_records',
    targetMode: 'evening_homework_duty',
    rowCls: 'border-[#E6D7C8] bg-[#FFFDF9]',
    badgeCls: 'bg-[#2E2520] text-[#FFF8E6]',
    btnCls: 'bg-[#FAF4EC] hover:bg-[#EFE4D6] border-[#D8C7B4] text-[#2E2520]',
  },
];
