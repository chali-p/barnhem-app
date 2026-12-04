import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Language } from '../types/barnhem';
import { formatDigitalClock } from '../utils/timeRules';

interface EveningHomeworkDutyViewProps {
  orgName?: string;
  now: Date;
  lang: Language;
  onBackHome: () => void;
}

interface EveningDutyDayRow {
  dayIndex: number; // 0 = Sun ... 6 = Sat
  dayTh: string;
  dayEn: string;
  staffTh: string;
  staffEn: string;
  uniformStatus: 'check' | 'skip' | 'freeday';
  homeworkStatus: 'duty' | 'freeday';
  homeworkTimeTh?: string;
  homeworkTimeEn?: string;
  specialNoteTh?: string;
  specialNoteEn?: string;
  isSundayIpad?: boolean;
}

const EVENING_DUTY_WEEKLY_ROWS: EveningDutyDayRow[] = [
  {
    dayIndex: 0,
    dayTh: 'วันอาทิตย์',
    dayEn: 'Sunday',
    staffTh: 'พี่กุ๊ก',
    staffEn: "P'Kuk",
    uniformStatus: 'check',
    homeworkStatus: 'duty',
    homeworkTimeTh: '18:15–21:00 น.',
    homeworkTimeEn: '18:15–21:00',
    isSundayIpad: true,
  },
  {
    dayIndex: 1,
    dayTh: 'วันจันทร์',
    dayEn: 'Monday',
    staffTh: 'พี่เอก',
    staffEn: "P'Ek",
    uniformStatus: 'check',
    homeworkStatus: 'duty',
    homeworkTimeTh: '20:45–22:45 น.',
    homeworkTimeEn: '20:45–22:45',
  },
  {
    dayIndex: 2,
    dayTh: 'วันอังคาร',
    dayEn: 'Tuesday',
    staffTh: 'พี่เกด',
    staffEn: "P'Kade",
    uniformStatus: 'check',
    homeworkStatus: 'duty',
    homeworkTimeTh: '20:45–22:45 น.',
    homeworkTimeEn: '20:45–22:45',
  },
  {
    dayIndex: 3,
    dayTh: 'วันพุธ',
    dayEn: 'Wednesday',
    staffTh: 'พี่กิ๊ก',
    staffEn: "P'Kik",
    uniformStatus: 'check',
    homeworkStatus: 'duty',
    homeworkTimeTh: '20:45–22:45 น.',
    homeworkTimeEn: '20:45–22:45',
  },
  {
    dayIndex: 4,
    dayTh: 'วันพฤหัสบดี',
    dayEn: 'Thursday',
    staffTh: 'พี่กุ๊ก',
    staffEn: "P'Kuk",
    uniformStatus: 'check',
    homeworkStatus: 'duty',
    homeworkTimeTh: '20:45–22:45 น.',
    homeworkTimeEn: '20:45–22:45',
  },
  {
    dayIndex: 5,
    dayTh: 'วันศุกร์',
    dayEn: 'Friday',
    staffTh: 'พี่เอก',
    staffEn: "P'Ek",
    uniformStatus: 'skip',
    homeworkStatus: 'duty',
    homeworkTimeTh: '20:45–22:45 น.',
    homeworkTimeEn: '20:45–22:45',
    specialNoteTh: 'งดตรวจชุดนักเรียน',
    specialNoteEn: 'No uniform check on Friday',
  },
  {
    dayIndex: 6,
    dayTh: 'วันเสาร์',
    dayEn: 'Saturday',
    staffTh: 'Freeday',
    staffEn: 'Freeday',
    uniformStatus: 'freeday',
    homeworkStatus: 'freeday',
    specialNoteTh: 'ว่าง / ไม่มีเวร',
    specialNoteEn: 'Free Day / No duty',
  },
];

function getUniformCellLabel(row: EveningDutyDayRow, lang: Language): string {
  if (row.uniformStatus === 'check') {
    return lang === 'th' ? 'ตรวจชุดนักเรียน 18:30–20:20 น.' : 'Uniform Check 18:30–20:20';
  }
  if (row.uniformStatus === 'skip') {
    return lang === 'th' ? 'งดตรวจชุดนักเรียน' : 'No Uniform Check';
  }
  return lang === 'th' ? 'Freeday (ว่าง / ไม่มีเวร)' : 'Freeday (No Duty)';
}

function getHomeworkCellLabel(row: EveningDutyDayRow, lang: Language): string {
  if (row.homeworkStatus === 'duty') {
    return lang === 'th'
      ? `ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน ${row.homeworkTimeTh ?? ''}`.trim()
      : `iPad & Homework Supervision ${row.homeworkTimeEn ?? ''}`.trim();
  }
  return lang === 'th' ? 'Freeday (ว่าง / ไม่มีเวร)' : 'Freeday (No Duty)';
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCanvasPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  centerY: number,
  text: string,
  opts: {
    fill: string;
    stroke: string;
    textColor: string;
    font: string;
    padX?: number;
    height?: number;
    radius?: number;
  }
) {
  const padX = opts.padX ?? 18;
  const height = opts.height ?? 44;
  const radius = opts.radius ?? 14;
  ctx.font = opts.font;
  const textWidth = ctx.measureText(text).width;
  const width = Math.ceil(textWidth + padX * 2);
  const topY = centerY - height / 2;

  drawRoundedRectPath(ctx, x, topY, width, height, radius);
  ctx.fillStyle = opts.fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = opts.stroke;
  ctx.stroke();

  ctx.fillStyle = opts.textColor;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + padX, centerY + 1);
  return width;
}

async function renderDutyScheduleToDataUrl(orgName: string, lang: Language): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness failure and proceed with system fonts
    }
  }

  const width = 1920;
  const height = 980;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const fontFamily = 'Kanit, "Noto Sans Thai", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

  // Soft cream background canvas
  ctx.fillStyle = '#FAF4EC';
  ctx.fillRect(0, 0, width, height);

  // Outer card surface
  drawRoundedRectPath(ctx, 28, 28, width - 56, height - 56, 36);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#E6D7C8';
  ctx.stroke();

  // Top Pill Badge (No today pin / no live clock)
  const badgeText =
    lang === 'th' ? '🔑 PIN 9999 · ตารางเวรช่วงค่ำประจำสัปดาห์' : '🔑 PIN 9999 · Weekly Evening Duty Schedule';
  drawCanvasPill(ctx, 64, 88, badgeText, {
    fill: '#FAF4EC',
    stroke: '#DFD2C3',
    textColor: '#2E2520',
    font: `700 20px ${fontFamily}`,
    padX: 18,
    height: 40,
    radius: 12,
  });

  // Main Title
  ctx.font = `800 32px ${fontFamily}`;
  ctx.fillStyle = '#2E2520';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const titleText =
    lang === 'th'
      ? '📅 ตารางผู้รับผิดชอบประจำวัน (7 วัน) — ตรวจชุดนักเรียน & ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน'
      : '📅 7-Day Evening Supervision Roster — Uniform Check & iPad / Homework Supervision';
  ctx.fillText(titleText, 64, 144);

  // Subtitle
  ctx.font = `500 20px ${fontFamily}`;
  ctx.fillStyle = '#6E5C52';
  const subText =
    lang === 'th'
      ? `${orgName} · ตารางเวรมาตรฐานประจำสัปดาห์ (สำหรับพิมพ์และส่งต่อ)`
      : `${orgName} · Standard Weekly Roster (Printable & Shareable)`;
  ctx.fillText(subText, 64, 184);

  // Table Container
  const tableX = 64;
  const tableY = 220;
  const tableW = width - 128; // 1792
  const headerH = 64;
  const rowH = 92;
  const tableH = headerH + rowH * EVENING_DUTY_WEEKLY_ROWS.length; // 64 + 644 = 708

  const colWidths = [180, 172, 420, 696, 324]; // sum = 1792
  const colStarts: number[] = [];
  let accX = tableX;
  for (const w of colWidths) {
    colStarts.push(accX);
    accX += w;
  }

  // Table outer card
  drawRoundedRectPath(ctx, tableX, tableY, tableW, tableH, 22);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E6D7C8';
  ctx.stroke();

  // Clip inside rounded table
  ctx.save();
  drawRoundedRectPath(ctx, tableX, tableY, tableW, tableH, 22);
  ctx.clip();

  // Header fill
  ctx.fillStyle = '#FAF4EC';
  ctx.fillRect(tableX, tableY, tableW, headerH);

  // Header bottom border
  ctx.strokeStyle = '#E6D7C8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tableX, tableY + headerH);
  ctx.lineTo(tableX + tableW, tableY + headerH);
  ctx.stroke();

  const headers =
    lang === 'th'
      ? ['วัน', 'ผู้รับผิดชอบ', 'ตรวจชุดนักเรียน', 'ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน', 'หมายเหตุเพิ่มเติม']
      : ['Day', 'Staff', 'Uniform Check', 'iPad & Homework Supervision', 'Notes'];

  ctx.font = `800 22px ${fontFamily}`;
  ctx.fillStyle = '#2E2520';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  headers.forEach((h, idx) => {
    ctx.fillText(h, colStarts[idx] + 22, tableY + headerH / 2 + 1);
  });

  // Rows (NO Today highlight / pin anywhere!)
  EVENING_DUTY_WEEKLY_ROWS.forEach((row, rIdx) => {
    const ry = tableY + headerH + rIdx * rowH;
    const centerY = ry + rowH / 2;
    const isFreeday = row.dayIndex === 6;

    if (isFreeday) {
      ctx.fillStyle = '#FAF8F6';
      ctx.fillRect(tableX, ry, tableW, rowH);
    }

    if (rIdx > 0) {
      ctx.strokeStyle = '#F0E6DC';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tableX, ry);
      ctx.lineTo(tableX + tableW, ry);
      ctx.stroke();
    }

    // Col 1: Day
    ctx.font = `800 22px ${fontFamily}`;
    ctx.fillStyle = '#2E2520';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(lang === 'th' ? row.dayTh : row.dayEn, colStarts[0] + 22, centerY + 1);

    // Col 2: Staff (NO person emoji!)
    const staffLabel = isFreeday ? 'Freeday' : lang === 'th' ? row.staffTh : row.staffEn;
    drawCanvasPill(ctx, colStarts[1] + 20, centerY, staffLabel, {
      fill: isFreeday ? '#FFFFFF' : '#FAF4EC',
      stroke: isFreeday ? '#DED4CA' : '#DFD2C3',
      textColor: isFreeday ? '#6E5C52' : '#2E2520',
      font: `800 20px ${fontFamily}`,
      padX: 18,
      height: 44,
      radius: 13,
    });

    // Col 3: Uniform check pill
    const uniformText =
      row.uniformStatus === 'check'
        ? `👕 ${getUniformCellLabel(row, lang)}`
        : row.uniformStatus === 'skip'
        ? `⛔ ${getUniformCellLabel(row, lang)}`
        : `🎈 ${getUniformCellLabel(row, lang)}`;
    drawCanvasPill(ctx, colStarts[2] + 18, centerY, uniformText, {
      fill:
        row.uniformStatus === 'check'
          ? '#E8F9F1'
          : row.uniformStatus === 'skip'
          ? '#FFF0F3'
          : '#F5F1EC',
      stroke:
        row.uniformStatus === 'check'
          ? '#A2DCC4'
          : row.uniformStatus === 'skip'
          ? '#F0C6CF'
          : '#E2D8CE',
      textColor:
        row.uniformStatus === 'check'
          ? '#0E4B3E'
          : row.uniformStatus === 'skip'
          ? '#8B253E'
          : '#6E5C52',
      font: `800 19px ${fontFamily}`,
      padX: 16,
      height: 44,
      radius: 13,
    });

    // Col 4: iPad & Homework pill
    const hwText =
      row.homeworkStatus === 'duty'
        ? `${row.isSundayIpad ? '📱' : '📚'} ${getHomeworkCellLabel(row, lang)}`
        : `🎈 ${getHomeworkCellLabel(row, lang)}`;
    drawCanvasPill(ctx, colStarts[3] + 18, centerY, hwText, {
      fill:
        row.homeworkStatus === 'freeday'
          ? '#F5F1EC'
          : row.isSundayIpad
          ? '#FFF4D6'
          : '#F2ECFD',
      stroke:
        row.homeworkStatus === 'freeday'
          ? '#E2D8CE'
          : row.isSundayIpad
          ? '#EAC46A'
          : '#C9B9EE',
      textColor:
        row.homeworkStatus === 'freeday'
          ? '#6E5C52'
          : row.isSundayIpad
          ? '#6B4608'
          : '#432B78',
      font: `800 19px ${fontFamily}`,
      padX: 16,
      height: 44,
      radius: 13,
    });

    // Col 5: Notes
    const noteText = row.specialNoteTh
      ? (lang === 'th' ? row.specialNoteTh : row.specialNoteEn) ?? '—'
      : '—';
    ctx.font = row.specialNoteTh ? `700 20px ${fontFamily}` : `600 20px ${fontFamily}`;
    ctx.fillStyle = row.specialNoteTh ? '#6E5C52' : '#B6A79A';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(noteText, colStarts[4] + 20, centerY + 1);
  });

  ctx.restore();

  // Bottom footer note inside frame
  ctx.font = `600 18px ${fontFamily}`;
  ctx.fillStyle = '#8C7A6F';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`${orgName} · PIN 9999`, 64, height - 38);
  ctx.textAlign = 'right';
  ctx.fillText(
    lang === 'th'
      ? 'ตารางเวรตรวจชุดนักเรียน & ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน'
      : 'Uniform Check & iPad / Homework Supervision Roster',
    width - 64,
    height - 38
  );

  return canvas.toDataURL('image/png');
}

function exportEveningDutyToXlsx(orgName: string, lang: Language) {
  const title =
    lang === 'th'
      ? 'ตารางเวรดูแลนักเรียน — ตรวจชุดนักเรียน & ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน'
      : 'Student Supervision Roster — Uniform Check & iPad / Homework Supervision';
  const subtitle =
    lang === 'th'
      ? `${orgName} (รหัส 9999) · ตารางเวรประจำสัปดาห์`
      : `${orgName} (PIN 9999) · Weekly Roster`;

  const headers =
    lang === 'th'
      ? ['วัน', 'ผู้รับผิดชอบ', 'ตรวจชุดนักเรียน', 'ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน', 'หมายเหตุเพิ่มเติม']
      : ['Day', 'Staff', 'Uniform Check', 'iPad & Homework Supervision', 'Notes'];

  // Clean 7-day rows WITHOUT any Today pin/highlight
  const bodyRows = EVENING_DUTY_WEEKLY_ROWS.map((row) => [
    lang === 'th' ? row.dayTh : row.dayEn,
    row.dayIndex === 6 ? 'Freeday' : lang === 'th' ? row.staffTh : row.staffEn,
    getUniformCellLabel(row, lang),
    getHomeworkCellLabel(row, lang),
    row.specialNoteTh ? (lang === 'th' ? row.specialNoteTh : row.specialNoteEn) ?? '-' : '-',
  ]);

  const ws = XLSX.utils.aoa_to_sheet([[title], [subtitle], [], headers, ...bodyRows]);
  ws['!cols'] = [
    { wch: 18 },
    { wch: 16 },
    { wch: 34 },
    { wch: 48 },
    { wch: 26 },
  ];
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, lang === 'th' ? 'ตารางเวร 9999' : 'Duty_9999');
  XLSX.writeFile(wb, 'barnhem-evening-duty-schedule.xlsx');
}

export const EveningHomeworkDutyView: React.FC<EveningHomeworkDutyViewProps> = ({
  orgName = 'Barnhem Care & Kids',
  now,
  lang,
  onBackHome,
}) => {
  const todayDow = now.getDay();
  const minutesOfDay = now.getHours() * 60 + now.getMinutes();

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<'image' | 'excel'>('image');
  const [previewImageUrl, setPreviewImageUrl] = useState<string>('');
  const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);

  const todayRow = useMemo(
    () => EVENING_DUTY_WEEKLY_ROWS.find((r) => r.dayIndex === todayDow) ?? EVENING_DUTY_WEEKLY_ROWS[0],
    [todayDow]
  );

  const liveActivityStatus = useMemo(() => {
    if (todayRow.dayIndex === 6) {
      return {
        emoji: '🎈',
        labelTh: 'วันนี้วันเสาร์: Freeday (ว่าง / ไม่มีเวรตรวจชุดและดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน)',
        labelEn: 'Today is Saturday: Freeday (No uniform check or iPad & homework duty)',
        toneCls: 'border-[#E6D9CE] bg-[#FAF6F0] text-[#5B4B42]',
      };
    }

    if (todayRow.isSundayIpad && minutesOfDay >= 18 * 60 + 15 && minutesOfDay <= 21 * 60) {
      const inUniform = minutesOfDay >= 18 * 60 + 30 && minutesOfDay <= 20 * 60 + 20;
      return {
        emoji: '📱',
        labelTh: `กำลังเข้าเวรวันอาทิตย์: พี่กุ๊ก (18:15–21:00 น. ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน)${
          inUniform ? ' · และตรวจชุดนักเรียน (18:30–20:20 น.)' : ''
        }`,
        labelEn: `Sunday Duty Active: P'Kuk (18:15–21:00 iPad & Homework Supervision)${
          inUniform ? ' · Uniform Check (18:30–20:20)' : ''
        }`,
        toneCls: 'border-[#E7C675] bg-[#FFF8E4] text-[#6B4709]',
      };
    }

    if (
      todayRow.uniformStatus === 'check' &&
      minutesOfDay >= 18 * 60 + 30 &&
      minutesOfDay <= 20 * 60 + 20
    ) {
      return {
        emoji: '👕',
        labelTh: `กำลังอยู่ในช่วงตรวจชุดนักเรียน (18:30–20:20 น.) · พี่เลี้ยงผู้รับผิดชอบ: ${todayRow.staffTh}`,
        labelEn: `Uniform Check Active (18:30–20:20) · Staff: ${todayRow.staffEn}`,
        toneCls: 'border-[#9ADAC8] bg-[#EBF9F3] text-[#114A42]',
      };
    }

    if (
      !todayRow.isSundayIpad &&
      todayRow.homeworkStatus === 'duty' &&
      minutesOfDay >= 20 * 60 + 45 &&
      minutesOfDay <= 22 * 60 + 45
    ) {
      return {
        emoji: '📱',
        labelTh: `กำลังอยู่ในช่วงดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน (20:45–22:45 น.) · พี่เลี้ยงผู้รับผิดชอบ: ${todayRow.staffTh}`,
        labelEn: `iPad & Homework Supervision Active (20:45–22:45) · Staff: ${todayRow.staffEn}`,
        toneCls: 'border-[#C8B9EC] bg-[#F4F0FC] text-[#432B78]',
      };
    }

    return {
      emoji: '🗓️',
      labelTh: `ผู้รับผิดชอบเวรวันนี้ (${todayRow.dayTh}): ${todayRow.staffTh}${
        todayRow.isSundayIpad
          ? ' (ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน 18:15–21:00 น. · ตรวจชุด 18:30–20:20 น.)'
          : todayRow.uniformStatus === 'skip'
          ? ' (งดตรวจชุด · ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน 20:45–22:45 น.)'
          : ''
      }`,
      labelEn: `Today's Duty (${todayRow.dayEn}): ${todayRow.staffEn}`,
      toneCls: 'border-[#E4D6C8] bg-[#FFF9F0] text-[#3D322C]',
    };
  }, [todayRow, minutesOfDay]);

  const readableToday = now.toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const generatePreview = useCallback(async () => {
    setIsGeneratingPreview(true);
    try {
      const url = await renderDutyScheduleToDataUrl(orgName, lang);
      setPreviewImageUrl(url);
    } finally {
      setIsGeneratingPreview(false);
    }
  }, [orgName, lang]);

  useEffect(() => {
    if (previewOpen) {
      void generatePreview();
    }
  }, [previewOpen, generatePreview]);

  const handleOpenPreview = (initialTab: 'image' | 'excel' = 'image') => {
    setPreviewTab(initialTab);
    setPreviewOpen(true);
  };

  const handleDownloadPng = async () => {
    const dataUrl = previewImageUrl || (await renderDutyScheduleToDataUrl(orgName, lang));
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'barnhem-evening-duty-schedule.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSharePng = async () => {
    const dataUrl = previewImageUrl || (await renderDutyScheduleToDataUrl(orgName, lang));
    if (!dataUrl || typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      await handleDownloadPng();
      return;
    }
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], 'barnhem-evening-duty-schedule.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title:
            lang === 'th'
              ? 'ตารางเวรดูแลนักเรียน (PIN 9999)'
              : 'Student Evening Supervision Roster (PIN 9999)',
        });
        return;
      }
    } catch {
      // Fallback to direct download if user cancels or share fails
    }
    await handleDownloadPng();
  };

  const canUseWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <>
      <div className="no-print max-w-5xl mx-auto space-y-5 pb-8">
        {/* Header Card (Soft Cream, White & Pastel Luxury) */}
        <section className="rounded-[28px] border-2 border-[#E6D7C8] bg-[#FFFDF9] p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2C3] bg-[#FAF4EC] px-3 py-1 text-xs font-extrabold text-[#2E2520]">
                  <span>🔑 PIN 9999</span>
                  <span>·</span>
                  <span>{lang === 'th' ? 'ตารางเวรช่วงค่ำ' : 'Evening Duty Schedule'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6E6DC] bg-[#EEFBF6] px-3 py-1 text-xs font-bold text-[#114A42] tabular-nums">
                  <span>🕒</span>
                  <span>{formatDigitalClock(now)} น.</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#EED28C] bg-[#FFF8E6] px-3 py-1 text-xs font-extrabold text-[#6E490A]">
                  <span>📍</span>
                  <span>{readableToday}</span>
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-extrabold text-[#2E2520] pt-1">
                📋{' '}
                {lang === 'th'
                  ? 'ตารางเวรดูแลนักเรียน — ตรวจชุดนักเรียน & ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน'
                  : 'Student Supervision Roster — Uniform Check & iPad / Homework Supervision'}
              </h1>
              <p className="text-xs sm:text-sm text-[#6E5C52]">
                {orgName} ·{' '}
                {lang === 'th'
                  ? 'สรุปช่วงเวลา หน้าที่หลัก และผู้รับผิดชอบประจำวันทั้ง 7 วัน สำหรับน้องๆ และพี่เลี้ยง'
                  : 'Daily evening schedule for uniform check and iPad & homework supervision.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenPreview('image')}
                className="min-h-[40px] rounded-2xl border border-[#EAC46A] bg-[#FFF4D6] hover:bg-[#FCE8B2] text-[#6B4608] px-3.5 py-2 text-xs sm:text-sm font-extrabold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <span>🖼️</span>
                <span>{lang === 'th' ? 'พรีวิวก่อนพิมพ์ / ส่งออกภาพ' : 'Preview Print / Image'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenPreview('excel')}
                className="min-h-[40px] rounded-2xl border border-[#A2DCC4] bg-[#E8F9F1] hover:bg-[#D5F3E6] text-[#0E4B3E] px-3.5 py-2 text-xs sm:text-sm font-extrabold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <span>📊</span>
                <span>{lang === 'th' ? 'ส่งออก Excel' : 'Export Excel'}</span>
              </button>

              <button
                type="button"
                onClick={onBackHome}
                className="min-h-[40px] rounded-2xl border border-[#DFD2C3] bg-white hover:bg-[#FAF4EC] text-[#2E2520] px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer shrink-0 transition-colors"
              >
                ← {lang === 'th' ? 'กลับหน้าหลัก' : 'Back to Home'}
              </button>
            </div>
          </div>

          {/* Live Duty Strip */}
          <div
            className={`rounded-2xl border-2 px-4 py-3 text-xs sm:text-sm font-extrabold flex items-center gap-2.5 ${liveActivityStatus.toneCls}`}
          >
            <span className="text-lg shrink-0">{liveActivityStatus.emoji}</span>
            <span>{lang === 'th' ? liveActivityStatus.labelTh : liveActivityStatus.labelEn}</span>
          </div>
        </section>

        {/* Daily Roster Table */}
        <section className="rounded-[28px] border-2 border-[#E6D7C8] bg-[#FFFDF9] p-5 sm:p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#2E2520] flex items-center gap-2">
              <span>📅</span>
              <span>
                {lang === 'th'
                  ? 'ตารางผู้รับผิดชอบประจำวัน (7 วัน)'
                  : '7-Day Evening Supervision Roster'}
              </span>
            </h2>
            <p className="text-xs text-[#6E5C52] mt-0.5">
              {lang === 'th'
                ? 'แถวสีครีมทองที่มีป้าย "📍 วันนี้" คือเวรของวันปัจจุบัน'
                : 'The highlighted cream-gold row marks today’s active duty.'}
            </p>
          </div>

          {/* Desktop & Tablet Table */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-[#E6D7C8] bg-white">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAF4EC] border-b-2 border-[#E6D7C8] text-[#2E2520]">
                  <th className="py-3 px-4 font-extrabold whitespace-nowrap">
                    {lang === 'th' ? 'วัน' : 'Day'}
                  </th>
                  <th className="py-3 px-4 font-extrabold whitespace-nowrap">
                    {lang === 'th' ? 'ผู้รับผิดชอบ' : 'Staff'}
                  </th>
                  <th className="py-3 px-4 font-extrabold whitespace-nowrap">
                    {lang === 'th' ? 'ตรวจชุดนักเรียน' : 'Uniform Check'}
                  </th>
                  <th className="py-3 px-4 font-extrabold whitespace-nowrap">
                    {lang === 'th'
                      ? 'ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน'
                      : 'iPad & Homework Supervision'}
                  </th>
                  <th className="py-3 px-4 font-extrabold">
                    {lang === 'th' ? 'หมายเหตุเพิ่มเติม' : 'Notes'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E6DC]">
                {EVENING_DUTY_WEEKLY_ROWS.map((row) => {
                  const isToday = row.dayIndex === todayDow;
                  const isFreeday = row.dayIndex === 6;
                  return (
                    <tr
                      key={row.dayIndex}
                      className={
                        isToday
                          ? 'bg-[#FFF7DC] ring-2 ring-inset ring-[#E6B84C] transition-colors'
                          : isFreeday
                          ? 'bg-[#FAF8F6] text-[#6E5C52]'
                          : 'bg-white hover:bg-[#FCF9F4] transition-colors'
                      }
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-[#2E2520]">
                            {lang === 'th' ? row.dayTh : row.dayEn}
                          </span>
                          {isToday && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#2E2520] px-2 py-0.5 text-[11px] font-extrabold text-[#FFF8E6]">
                              📍 {lang === 'th' ? 'วันนี้' : 'Today'}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isFreeday ? (
                          <span className="inline-flex items-center rounded-xl border border-[#DED4CA] bg-white px-3 py-1 text-xs font-extrabold text-[#6E5C52]">
                            Freeday
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-xl border border-[#DFD2C3] bg-[#FAF4EC] px-3 py-1 text-xs font-extrabold text-[#2E2520]">
                            {lang === 'th' ? row.staffTh : row.staffEn}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {row.uniformStatus === 'check' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#A2DCC4] bg-[#E8F9F1] px-3 py-1 text-xs font-extrabold text-[#0E4B3E] tabular-nums">
                            <span>👕</span>
                            <span>{getUniformCellLabel(row, lang)}</span>
                          </span>
                        ) : row.uniformStatus === 'skip' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#F0C6CF] bg-[#FFF0F3] px-3 py-1 text-xs font-extrabold text-[#8B253E]">
                            <span>⛔</span>
                            <span>{getUniformCellLabel(row, lang)}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D8CE] bg-[#F5F1EC] px-3 py-1 text-xs font-bold text-[#6E5C52]">
                            <span>🎈</span>
                            <span>{getUniformCellLabel(row, lang)}</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {row.homeworkStatus === 'duty' ? (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-extrabold tabular-nums ${
                              row.isSundayIpad
                                ? 'border-[#EAC46A] bg-[#FFF4D6] text-[#6B4608]'
                                : 'border-[#C9B9EE] bg-[#F2ECFD] text-[#432B78]'
                            }`}
                          >
                            <span>{row.isSundayIpad ? '📱' : '📚'}</span>
                            <span>{getHomeworkCellLabel(row, lang)}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D8CE] bg-[#F5F1EC] px-3 py-1 text-xs font-bold text-[#6E5C52]">
                            <span>🎈</span>
                            <span>{getHomeworkCellLabel(row, lang)}</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        {row.specialNoteTh ? (
                          <span className="font-semibold text-[#6E5C52]">
                            {lang === 'th' ? row.specialNoteTh : row.specialNoteEn}
                          </span>
                        ) : (
                          <span className="text-[#B6A79A]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card View */}
          <div className="md:hidden space-y-2.5">
            {EVENING_DUTY_WEEKLY_ROWS.map((row) => {
              const isToday = row.dayIndex === todayDow;
              const isFreeday = row.dayIndex === 6;
              return (
                <div
                  key={row.dayIndex}
                  className={`rounded-2xl border-2 p-3.5 space-y-2 ${
                    isToday
                      ? 'border-[#E6B84C] bg-[#FFF7DC] shadow-xs'
                      : isFreeday
                      ? 'border-[#E6DDD4] bg-[#FAF8F6]'
                      : 'border-[#EAE0D6] bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[#2E2520]">
                        {lang === 'th' ? row.dayTh : row.dayEn}
                      </span>
                      {isToday && (
                        <span className="rounded-lg bg-[#2E2520] px-2 py-0.5 text-[10px] font-extrabold text-[#FFF8E6]">
                          📍 {lang === 'th' ? 'วันนี้' : 'Today'}
                        </span>
                      )}
                    </div>
                    <span className="rounded-xl border border-[#DFD2C3] bg-[#FAF4EC] px-2.5 py-1 text-xs font-extrabold text-[#2E2520]">
                      {isFreeday ? 'Freeday' : lang === 'th' ? row.staffTh : row.staffEn}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {row.uniformStatus === 'check' ? (
                      <span className="inline-flex items-center gap-1 rounded-xl border border-[#A2DCC4] bg-[#E8F9F1] px-2.5 py-1 text-[11px] font-extrabold text-[#0E4B3E] tabular-nums">
                        👕 {getUniformCellLabel(row, lang)}
                      </span>
                    ) : row.uniformStatus === 'skip' ? (
                      <span className="inline-flex items-center gap-1 rounded-xl border border-[#F0C6CF] bg-[#FFF0F3] px-2.5 py-1 text-[11px] font-extrabold text-[#8B253E]">
                        ⛔ {getUniformCellLabel(row, lang)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-xl border border-[#E2D8CE] bg-[#F5F1EC] px-2.5 py-1 text-[11px] font-bold text-[#6E5C52]">
                        🎈 {getUniformCellLabel(row, lang)}
                      </span>
                    )}

                    {row.homeworkStatus === 'duty' && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold tabular-nums ${
                          row.isSundayIpad
                            ? 'border-[#EAC46A] bg-[#FFF4D6] text-[#6B4608]'
                            : 'border-[#C9B9EE] bg-[#F2ECFD] text-[#432B78]'
                        }`}
                      >
                        {row.isSundayIpad ? '📱' : '📚'} {getHomeworkCellLabel(row, lang)}
                      </span>
                    )}
                  </div>

                  {row.specialNoteTh && (
                    <div className="rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-[#6E5C52]">
                      📝 {lang === 'th' ? row.specialNoteTh : row.specialNoteEn}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Print & Export Preview Modal */}
        {previewOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'th' ? 'พรีวิวก่อนพิมพ์และส่งออก' : 'Print and Export Preview'}
          >
            <div className="w-full max-w-5xl max-h-[92vh] rounded-[28px] border-2 border-[#E6D7C8] bg-[#FFFDF9] shadow-2xl flex flex-col overflow-hidden">
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-[#E6D7C8] bg-[#FAF4EC] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#2E2520] flex items-center gap-2">
                    <span>🖨️</span>
                    <span>
                      {lang === 'th'
                        ? 'พรีวิวก่อนพิมพ์ & ส่งออกไฟล์ (ไม่ปักหมุดวันนี้)'
                        : 'Print & Export Preview (No Today Pin)'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#6E5C52] mt-0.5">
                    {lang === 'th'
                      ? 'ตรวจสอบความเรียบร้อยก่อนบันทึกไฟล์ภาพ (.png), ส่งออก Excel (.xlsx) หรือสั่งพิมพ์ A4 แนวนอน'
                      : 'Inspect the layout before saving as PNG, exporting Excel (.xlsx), or printing landscape A4.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="min-h-[36px] min-w-[36px] rounded-xl border border-[#DFD2C3] bg-white hover:bg-[#FAF4EC] text-[#2E2520] px-3 py-1 text-sm font-extrabold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Preview Mode Tabs */}
              <div className="px-5 pt-3 pb-2 bg-white border-b border-[#F0E6DC] flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-2xl border border-[#E6D7C8] bg-[#FAF4EC] p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('image')}
                    className={`rounded-xl px-3.5 py-1.5 text-xs sm:text-sm font-extrabold cursor-pointer transition-colors ${
                      previewTab === 'image'
                        ? 'bg-white text-[#2E2520] shadow-xs border border-[#DFD2C3]'
                        : 'text-[#6E5C52] hover:text-[#2E2520]'
                    }`}
                  >
                    🖼️ {lang === 'th' ? 'พรีวิวไฟล์ภาพ & หน้าพิมพ์' : 'Image & Print Preview'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('excel')}
                    className={`rounded-xl px-3.5 py-1.5 text-xs sm:text-sm font-extrabold cursor-pointer transition-colors ${
                      previewTab === 'excel'
                        ? 'bg-white text-[#0E4B3E] shadow-xs border border-[#A2DCC4]'
                        : 'text-[#6E5C52] hover:text-[#2E2520]'
                    }`}
                  >
                    📊 {lang === 'th' ? 'พรีวิวไฟล์ Excel (.xlsx)' : 'Excel (.xlsx) Preview'}
                  </button>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6E6DC] bg-[#EEFBF6] px-3 py-1 text-[11px] font-bold text-[#114A42]">
                  <span>✓</span>
                  <span>
                    {lang === 'th'
                      ? 'ไม่ปักหมุด "📍 วันนี้" ในไฟล์ส่งออกทุกแบบ'
                      : 'No "Today" pin in exported files'}
                  </span>
                </span>
              </div>

              {/* Preview Scroll Content */}
              <div className="flex-1 overflow-auto p-4 sm:p-5 bg-[#F6EFE6]">
                {previewTab === 'image' ? (
                  <div className="flex flex-col items-center justify-center min-h-[260px]">
                    {isGeneratingPreview && !previewImageUrl ? (
                      <div className="rounded-2xl border border-[#E6D7C8] bg-white px-6 py-8 text-sm font-bold text-[#6E5C52]">
                        ⏳ {lang === 'th' ? 'กำลังสร้างตัวอย่างภาพตารางเวร...' : 'Rendering preview image...'}
                      </div>
                    ) : previewImageUrl ? (
                      <img
                        src={previewImageUrl}
                        alt={
                          lang === 'th'
                            ? 'พรีวิวตารางเวรดูแลนักเรียน (PIN 9999)'
                            : 'Student Supervision Roster Preview'
                        }
                        className="w-full max-w-4xl rounded-2xl border-2 border-[#E6D7C8] shadow-md bg-white"
                      />
                    ) : null}
                  </div>
                ) : (
                  <div className="max-w-4xl mx-auto rounded-2xl border-2 border-[#C8DCD2] bg-white overflow-hidden shadow-sm">
                    <div className="px-4 py-2.5 bg-[#EEF7F2] border-b border-[#C8DCD2] flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#0E4B3E]">
                      <span>📄 barnhem-evening-duty-schedule.xlsx</span>
                      <span>{lang === 'th' ? 'ชีต: ตารางเวร 9999' : 'Sheet: Duty_9999'}</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F3F6F4] border-b border-[#D6E0DA] text-[#4C5C54]">
                            <th className="py-2 px-2.5 border-r border-[#D6E0DA] text-center w-10">#</th>
                            <th className="py-2 px-3 border-r border-[#D6E0DA] font-extrabold">A</th>
                            <th className="py-2 px-3 border-r border-[#D6E0DA] font-extrabold">B</th>
                            <th className="py-2 px-3 border-r border-[#D6E0DA] font-extrabold">C</th>
                            <th className="py-2 px-3 border-r border-[#D6E0DA] font-extrabold">D</th>
                            <th className="py-2 px-3 font-extrabold">E</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5ECE8]">
                          <tr>
                            <td className="py-2 px-2.5 border-r border-[#D6E0DA] bg-[#F3F6F4] text-center font-bold text-[#5C6B63]">1</td>
                            <td colSpan={5} className="py-2 px-3 font-extrabold text-[#2E2520]">
                              {lang === 'th'
                                ? 'ตารางเวรดูแลนักเรียน — ตรวจชุดนักเรียน & ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน'
                                : 'Student Supervision Roster — Uniform Check & iPad / Homework Supervision'}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-2 px-2.5 border-r border-[#D6E0DA] bg-[#F3F6F4] text-center font-bold text-[#5C6B63]">2</td>
                            <td colSpan={5} className="py-2 px-3 font-medium text-[#6E5C52]">
                              {lang === 'th'
                                ? `${orgName} (รหัส 9999) · ตารางเวรประจำสัปดาห์`
                                : `${orgName} (PIN 9999) · Weekly Roster`}
                            </td>
                          </tr>
                          <tr className="bg-[#EBF5EF] font-extrabold text-[#0E4B3E]">
                            <td className="py-2 px-2.5 border-r border-[#D6E0DA] bg-[#F3F6F4] text-center text-[#5C6B63]">4</td>
                            <td className="py-2 px-3 border-r border-[#D6E0DA]">{lang === 'th' ? 'วัน' : 'Day'}</td>
                            <td className="py-2 px-3 border-r border-[#D6E0DA]">{lang === 'th' ? 'ผู้รับผิดชอบ' : 'Staff'}</td>
                            <td className="py-2 px-3 border-r border-[#D6E0DA]">{lang === 'th' ? 'ตรวจชุดนักเรียน' : 'Uniform Check'}</td>
                            <td className="py-2 px-3 border-r border-[#D6E0DA]">
                              {lang === 'th' ? 'ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน' : 'iPad & Homework Supervision'}
                            </td>
                            <td className="py-2 px-3">{lang === 'th' ? 'หมายเหตุเพิ่มเติม' : 'Notes'}</td>
                          </tr>
                          {EVENING_DUTY_WEEKLY_ROWS.map((row, idx) => (
                            <tr key={`xls_${row.dayIndex}`} className="hover:bg-[#FAFDFB]">
                              <td className="py-2 px-2.5 border-r border-[#D6E0DA] bg-[#F3F6F4] text-center font-bold text-[#5C6B63]">
                                {idx + 5}
                              </td>
                              <td className="py-2 px-3 border-r border-[#E5ECE8] font-bold text-[#2E2520] whitespace-nowrap">
                                {lang === 'th' ? row.dayTh : row.dayEn}
                              </td>
                              <td className="py-2 px-3 border-r border-[#E5ECE8] font-bold text-[#2E2520] whitespace-nowrap">
                                {row.dayIndex === 6 ? 'Freeday' : lang === 'th' ? row.staffTh : row.staffEn}
                              </td>
                              <td className="py-2 px-3 border-r border-[#E5ECE8] text-[#2E2520] whitespace-nowrap">
                                {getUniformCellLabel(row, lang)}
                              </td>
                              <td className="py-2 px-3 border-r border-[#E5ECE8] text-[#2E2520] whitespace-nowrap">
                                {getHomeworkCellLabel(row, lang)}
                              </td>
                              <td className="py-2 px-3 text-[#6E5C52] whitespace-nowrap">
                                {row.specialNoteTh
                                  ? (lang === 'th' ? row.specialNoteTh : row.specialNoteEn) ?? '-'
                                  : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer Action Bar */}
              <div className="px-5 py-3.5 border-t border-[#E6D7C8] bg-[#FFFDF9] flex flex-wrap items-center justify-between gap-2.5">
                <span className="text-xs text-[#6E5C52] font-medium">
                  {lang === 'th'
                    ? 'เลือกบันทึกเป็นภาพ (.png), ส่งออก Excel (.xlsx) หรือสั่งพิมพ์ได้เลยค่ะ'
                    : 'Download PNG, export Excel (.xlsx), or print landscape A4.'}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadPng()}
                    className="min-h-[40px] rounded-2xl border border-[#EAC46A] bg-[#FFF4D6] hover:bg-[#FCE8B2] text-[#6B4608] px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <span>🖼️</span>
                    <span>{lang === 'th' ? 'บันทึกเป็นไฟล์ภาพ (.png)' : 'Save Image (.png)'}</span>
                  </button>

                  {canUseWebShare && (
                    <button
                      type="button"
                      onClick={() => void handleSharePng()}
                      className="min-h-[40px] rounded-2xl border border-[#C9B9EE] bg-[#F2ECFD] hover:bg-[#E6DDFB] text-[#432B78] px-3.5 py-2 text-xs sm:text-sm font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <span>📤</span>
                      <span>{lang === 'th' ? 'แชร์ภาพ' : 'Share Image'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => exportEveningDutyToXlsx(orgName, lang)}
                    className="min-h-[40px] rounded-2xl border border-[#A2DCC4] bg-[#E8F9F1] hover:bg-[#D5F3E6] text-[#0E4B3E] px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <span>📊</span>
                    <span>{lang === 'th' ? 'ส่งออก Excel (.xlsx)' : 'Export Excel (.xlsx)'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[40px] rounded-2xl border border-[#2E2520] bg-[#2E2520] hover:bg-[#463932] text-[#FFFDF9] px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <span>🖨️</span>
                    <span>{lang === 'th' ? 'สั่งพิมพ์ / Save PDF' : 'Print / Save PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewOpen(false)}
                    className="min-h-[40px] rounded-2xl border border-[#DFD2C3] bg-white hover:bg-[#FAF4EC] text-[#2E2520] px-4 py-2 text-xs sm:text-sm font-extrabold cursor-pointer"
                  >
                    {lang === 'th' ? 'ปิด' : 'Close'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Dedicated Landscape A4 Print Sheet (Only visible during window.print(), NO Today pin) */}
      <section className="nanny2027-print-only nanny2027-print-landscape p-4 text-[#2E2520]">
        <div className="flex items-start justify-between border-b-2 border-[#E6D7C8] pb-3 mb-4">
          <div>
            <div className="text-xs font-extrabold text-[#6E5C52] mb-1">
              PIN 9999 · {orgName}
            </div>
            <h1 className="text-xl font-extrabold text-[#2E2520]">
              {lang === 'th'
                ? 'ตารางเวรดูแลนักเรียน — ตรวจชุดนักเรียน & ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน'
                : 'Student Supervision Roster — Uniform Check & iPad / Homework Supervision'}
            </h1>
          </div>
          <div className="text-xs font-bold text-[#6E5C52]">
            {lang === 'th' ? 'ตารางผู้รับผิดชอบประจำวัน (7 วัน)' : '7-Day Weekly Roster'}
          </div>
        </div>

        <table className="w-full text-left border-collapse text-xs border border-[#D8C7B8]">
          <thead>
            <tr className="bg-[#FAF4EC] border-b-2 border-[#D8C7B8] text-[#2E2520]">
              <th className="py-2.5 px-3 font-extrabold border-r border-[#E6D7C8]">
                {lang === 'th' ? 'วัน' : 'Day'}
              </th>
              <th className="py-2.5 px-3 font-extrabold border-r border-[#E6D7C8]">
                {lang === 'th' ? 'ผู้รับผิดชอบ' : 'Staff'}
              </th>
              <th className="py-2.5 px-3 font-extrabold border-r border-[#E6D7C8]">
                {lang === 'th' ? 'ตรวจชุดนักเรียน' : 'Uniform Check'}
              </th>
              <th className="py-2.5 px-3 font-extrabold border-r border-[#E6D7C8]">
                {lang === 'th'
                  ? 'ดูแลไอแพดรวมถึงดูแลเด็กทำการบ้าน'
                  : 'iPad & Homework Supervision'}
              </th>
              <th className="py-2.5 px-3 font-extrabold">
                {lang === 'th' ? 'หมายเหตุเพิ่มเติม' : 'Notes'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6D7C8]">
            {EVENING_DUTY_WEEKLY_ROWS.map((row) => {
              const isFreeday = row.dayIndex === 6;
              return (
                <tr key={`prt_${row.dayIndex}`} className={isFreeday ? 'bg-[#FAF8F6]' : 'bg-white'}>
                  <td className="py-2.5 px-3 font-extrabold border-r border-[#E6D7C8] whitespace-nowrap">
                    {lang === 'th' ? row.dayTh : row.dayEn}
                  </td>
                  <td className="py-2.5 px-3 font-extrabold border-r border-[#E6D7C8] whitespace-nowrap">
                    {isFreeday ? 'Freeday' : lang === 'th' ? row.staffTh : row.staffEn}
                  </td>
                  <td className="py-2.5 px-3 font-bold border-r border-[#E6D7C8] whitespace-nowrap">
                    {getUniformCellLabel(row, lang)}
                  </td>
                  <td className="py-2.5 px-3 font-bold border-r border-[#E6D7C8] whitespace-nowrap">
                    {getHomeworkCellLabel(row, lang)}
                  </td>
                  <td className="py-2.5 px-3 text-[#6E5C52] whitespace-nowrap">
                    {row.specialNoteTh
                      ? (lang === 'th' ? row.specialNoteTh : row.specialNoteEn) ?? '—'
                      : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
};
