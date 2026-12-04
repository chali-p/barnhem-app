import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { uploadImageToSupabaseStorage } from '../services/supabaseStorage';
import { Language, Member, ModalAlertPayload, ReturnHomePhoto } from '../types/barnhem';
import {
  formatPinAttemptsHint,
  formatPinLockoutMessage,
  usePinGuard,
} from '../utils/pinGuard';
import {
  copyTextToClipboard,
  GOOGLE_APPS_SCRIPT_TEMPLATE,
  postTimestampPhotoToGoogleSheet,
} from '../utils/syncStorage';
import {
  getBangkokTimeParts,
  getVerifiedEpochNow,
  isWithinNightWatchWindow,
  syncVerifiedServerTime,
  VerifiedServerTimeSync,
} from '../utils/serverTime';
import { formatDigitalClock, formatReadableDate, getDateKey } from '../utils/timeRules';

export interface TimestampActivityOption {
  id: string;
  emoji: string;
  labelTh: string;
  labelEn: string;
}

export const TIMESTAMP_ACTIVITIES: TimestampActivityOption[] = [
  { id: 'selfie_checkin', emoji: '🤳', labelTh: 'เซลฟี่เช็คอิน (ผู้มีมือถือ)', labelEn: 'Mobile Selfie Check-In' },
  { id: 'return_home', emoji: '🏡', labelTh: 'มาถึง / กลับถึงบ้าน', labelEn: 'Arrived Home' },
  { id: 'morning_school', emoji: '🎒', labelTh: 'ไปโรงเรียน', labelEn: 'Going to School' },
  { id: 'uniform_check', emoji: '👕', labelTh: 'ตรวจชุด / เก็บมือถือ', labelEn: 'Uniform & Phone Check' },
  { id: 'general_checkin', emoji: '📌', labelTh: 'เช็คอินทั่วไป', labelEn: 'General Check-In' },
];

export const STAFF_TIMESTAMP_ACTIVITIES: TimestampActivityOption[] = [
  { id: 'staff_clock_in', emoji: '🕒', labelTh: 'เข้าเวร / ลงเวลาเข้างาน', labelEn: 'Staff Clock In' },
  { id: 'staff_clock_out', emoji: '🏡', labelTh: 'เลิกเวร / ลงเวลาออกงาน', labelEn: 'Staff Clock Out' },
  { id: 'staff_duty', emoji: '👩‍🏫', labelTh: 'ปฏิบัติหน้าที่พี่เลี้ยง', labelEn: 'Nanny Duty Check-In' },
  { id: 'staff_night_watch', emoji: '🌙', labelTh: 'ปฏิบัติหน้าที่ไนท์วอช', labelEn: 'Night Watch Check-In' },
  { id: 'staff_care', emoji: '💖', labelTh: 'ดูแลน้องๆ / กิจกรรมบ้าน', labelEn: 'Child Care & Activity' },
];

type SelfieCompressionPreset = 'compact' | 'standard';

export interface StaffTimestampSubject {
  id: string;
  nickname: string;
  emoji?: string;
}

export const CameraLensIcon: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 7h3l2-2h6l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
    <circle cx="12" cy="13" r="4" />
    <circle cx="18" cy="10" r="0.8" fill="currentColor" stroke="none" />
  </svg>
);

interface TimestampCameraModalProps {
  open: boolean;
  kids: Member[];
  kidsWithoutPhoneIds?: string[];
  staffPins: string[];
  now: Date;
  lang: Language;
  orgName: string;
  todayPhotos: ReturnHomePhoto[];
  allPhotos?: ReturnHomePhoto[];
  returnHomeDriveUrl: string;
  syncWebhookUrl?: string;
  staffCreatorUnlocked?: boolean;
  initialTab?: 'camera' | 'gallery';
  initialSelectedKidId?: string;
  allowProfileSubjectOverride?: boolean;
  staffSubject?: StaffTimestampSubject | null;
  staffOnlyMode?: boolean;
  nightWatchMode?: boolean;
  useVerifiedServerTime?: boolean;
  testOverrideDate?: Date | null;
  onSavePhoto: (photo: ReturnHomePhoto) => void;
  onDeletePhoto?: (photoId: string) => void;
  onClose: () => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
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

export const TimestampCameraModal: React.FC<TimestampCameraModalProps> = ({
  open,
  kids,
  kidsWithoutPhoneIds = [],
  staffPins,
  now,
  lang,
  orgName,
  todayPhotos,
  allPhotos = todayPhotos,
  returnHomeDriveUrl,
  syncWebhookUrl,
  staffCreatorUnlocked = false,
  initialTab = 'camera',
  initialSelectedKidId,
  allowProfileSubjectOverride = false,
  staffSubject = null,
  staffOnlyMode = false,
  nightWatchMode = false,
  useVerifiedServerTime = false,
  testOverrideDate = null,
  onSavePhoto,
  onDeletePhoto,
  onClose,
  onShowAlert,
}) => {
  const [activeTab, setActiveTab] = useState<'camera' | 'gallery'>(initialTab);
  const [galleryUnlocked, setGalleryUnlocked] = useState(staffCreatorUnlocked);
  const [galleryPinInput, setGalleryPinInput] = useState('');
  const [galleryFilter, setGalleryFilter] = useState<'today' | 'all'>('today');
  const [showAppsScriptBox, setShowAppsScriptBox] = useState(false);

  const [groupFilter, setGroupFilter] = useState<0 | 1 | 2 | 3>(0);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(initialSelectedKidId ?? '');
  const [captureMode, setCaptureMode] = useState<'staff' | 'kid'>(
    staffSubject ? 'staff' : 'kid'
  );
  const [barnhemFrameEnabled, setBarnhemFrameEnabled] = useState<boolean>(
    Boolean(staffSubject || nightWatchMode)
  );
  const [activityId, setActivityId] = useState<string>(
    nightWatchMode
      ? 'staff_night_watch'
      : staffSubject
      ? 'staff_clock_in'
      : 'selfie_checkin'
  );
  const [customNote, setCustomNote] = useState('');
  const [compressionPreset, setCompressionPreset] = useState<SelfieCompressionPreset>('compact');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('user');
  const [mirrorPreview, setMirrorPreview] = useState(true);
  const [camActive, setCamActive] = useState(false);
  const [camLoading, setCamLoading] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [sendingSheet, setSendingSheet] = useState(false);
  const [sendingImageFile, setSendingImageFile] = useState(false);
  const [savedPhotoSuccess, setSavedPhotoSuccess] = useState<{
    timeLabel: string;
    sentToSheet: boolean;
  } | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<{
    dataUrl: string;
    capturedAtIso: string;
    compressedKb: number;
    originalKb: number;
    preset: SelfieCompressionPreset;
  } | null>(null);
  const [liveTick, setLiveTick] = useState<Date>(() => new Date());
  const [serverSync, setServerSync] = useState<VerifiedServerTimeSync | null>(null);
  const [perfTick, setPerfTick] = useState<number>(() =>
    typeof performance !== 'undefined' ? performance.now() : 0
  );
  const [lightboxPhoto, setLightboxPhoto] = useState<ReturnHomePhoto | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pinGuard = usePinGuard('timestamp_gallery_staff_only');

  const isGalleryAccessible = staffCreatorUnlocked || galleryUnlocked;
  const serverTimeActive = Boolean(nightWatchMode || useVerifiedServerTime);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setGalleryUnlocked(staffCreatorUnlocked);
    setGalleryPinInput('');
    if (staffSubject) {
      setCaptureMode('staff');
      setBarnhemFrameEnabled(true);
      setActivityId(nightWatchMode ? 'staff_night_watch' : 'staff_clock_in');
    } else {
      setCaptureMode('kid');
      setActivityId('selfie_checkin');
    }
    if (initialSelectedKidId) {
      setSelectedSubjectId(initialSelectedKidId);
    }
    setSavedPhotoSuccess(null);
    setLiveTick(new Date());
    setPerfTick(typeof performance !== 'undefined' ? performance.now() : 0);

    let cancelled = false;
    if (serverTimeActive && !testOverrideDate) {
      void syncVerifiedServerTime().then((res) => {
        if (!cancelled) {
          setServerSync(res);
          setPerfTick(typeof performance !== 'undefined' ? performance.now() : 0);
        }
      });
    }

    const id = window.setInterval(() => {
      setLiveTick(new Date());
      setPerfTick(typeof performance !== 'undefined' ? performance.now() : 0);
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [
    open,
    initialTab,
    staffCreatorUnlocked,
    initialSelectedKidId,
    staffSubject,
    nightWatchMode,
    serverTimeActive,
    testOverrideDate,
  ]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamActive(false);
    setCamLoading(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      setCamError(null);
      setCamLoading(true);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamLoading(false);
        setCamError(
          lang === 'th'
            ? 'เบราว์เซอร์นี้ไม่รองรับการเปิดกล้องสด กรุณากดปุ่ม "ถ่ายจากกล้องเครื่อง / เลือกรูป" ด้านล่างได้เลยค่ะ'
            : 'Live webcam is unavailable. Use "Device Camera / Upload" below.'
        );
        return;
      }

      try {
        stopCamera();
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        streamRef.current = stream;
        setCamActive(true);
        setCamLoading(false);
        window.setTimeout(async () => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            try {
              await videoRef.current.play();
            } catch {
              // ignore autoplay errors
            }
          }
        }, 60);
      } catch {
        setCamLoading(false);
        setCamError(
          lang === 'th'
            ? 'ไม่สามารถเข้าถึงกล้องสดได้ กรุณากดปุ่ม "ถ่ายจากกล้องเครื่อง / เลือกรูป" ด้านล่างแทนได้ทันทีค่ะ'
            : 'Camera access blocked or unavailable. Use "Device Camera / Upload" below instead.'
        );
      }
    },
    [lang, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCapturedPreview(null);
      setSavedPhotoSuccess(null);
      setLightboxPhoto(null);
      setGalleryUnlocked(staffCreatorUnlocked);
      return;
    }
    if (activeTab === 'camera' && !capturedPreview) {
      void startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [open, activeTab, capturedPreview, facingMode, staffCreatorUnlocked, startCamera, stopCamera]);

  const withoutPhoneSet = useMemo(
    () => new Set(kidsWithoutPhoneIds),
    [kidsWithoutPhoneIds]
  );

  const phoneEligibleKids = useMemo(
    () =>
      kids.filter(
        (k) =>
          !withoutPhoneSet.has(k.id) ||
          (allowProfileSubjectOverride && initialSelectedKidId === k.id)
      ),
    [kids, withoutPhoneSet, allowProfileSubjectOverride, initialSelectedKidId]
  );

  const excludedNoPhoneKids = useMemo(
    () =>
      kids.filter(
        (k) =>
          withoutPhoneSet.has(k.id) &&
          !(allowProfileSubjectOverride && initialSelectedKidId === k.id)
      ),
    [kids, withoutPhoneSet, allowProfileSubjectOverride, initialSelectedKidId]
  );

  const filteredKids = useMemo(() => {
    return phoneEligibleKids.filter((k) => groupFilter === 0 || k.group === groupFilter);
  }, [phoneEligibleKids, groupFilter]);

  const selectedKid = useMemo(
    () => phoneEligibleKids.find((k) => k.id === selectedSubjectId) ?? null,
    [phoneEligibleKids, selectedSubjectId]
  );

  useEffect(() => {
    if (selectedSubjectId && !phoneEligibleKids.some((k) => k.id === selectedSubjectId)) {
      setSelectedSubjectId('');
    }
  }, [phoneEligibleKids, selectedSubjectId]);

  const effectiveCaptureMode: 'staff' | 'kid' =
    staffSubject && (staffOnlyMode || captureMode === 'staff') ? 'staff' : 'kid';

  const activityOptions = useMemo(
    () => (effectiveCaptureMode === 'staff' ? STAFF_TIMESTAMP_ACTIVITIES : TIMESTAMP_ACTIVITIES),
    [effectiveCaptureMode]
  );

  const selectedActivity = useMemo(
    () => activityOptions.find((a) => a.id === activityId) ?? activityOptions[0],
    [activityOptions, activityId]
  );

  const resolvedPersonName = useMemo(() => {
    if (effectiveCaptureMode === 'staff' && staffSubject) {
      return `${staffSubject.emoji ?? '👩‍🏫'} ${staffSubject.nickname}`;
    }
    if (selectedKid) return `${selectedKid.emoji} น้อง${selectedKid.nickname}`;
    return '';
  }, [effectiveCaptureMode, staffSubject, selectedKid]);

  const effectiveTimestampDate = useMemo(() => {
    if (testOverrideDate) return testOverrideDate;
    if (serverTimeActive) {
      void perfTick;
      return new Date(getVerifiedEpochNow(serverSync));
    }
    return now && Math.abs(now.getTime() - Date.now()) > 120_000 ? now : liveTick;
  }, [testOverrideDate, serverTimeActive, perfTick, serverSync, now, liveTick]);

  const displayTimeMeta = useMemo(() => {
    if (testOverrideDate) {
      return {
        year: testOverrideDate.getFullYear(),
        timeStr: formatDigitalClock(testOverrideDate),
        dateStr: formatReadableDate(testOverrideDate, lang),
        dateKey: getDateKey(testOverrideDate),
        minutesOfDay: testOverrideDate.getHours() * 60 + testOverrideDate.getMinutes(),
        isoUtc: testOverrideDate.toISOString(),
        isVerifiedServer: false,
      };
    }
    if (serverTimeActive) {
      const parts = getBangkokTimeParts(effectiveTimestampDate.getTime(), lang);
      return {
        year: parts.year,
        timeStr: parts.hhmmss,
        dateStr: lang === 'th' ? parts.readableTh : parts.readableEn,
        dateKey: parts.dateKey,
        minutesOfDay: parts.minutesOfDay,
        isoUtc: parts.isoUtc,
        isVerifiedServer: Boolean(serverSync?.verified),
      };
    }
    return {
      year: effectiveTimestampDate.getFullYear(),
      timeStr: formatDigitalClock(effectiveTimestampDate),
      dateStr: formatReadableDate(effectiveTimestampDate, lang),
      dateKey: getDateKey(effectiveTimestampDate),
      minutesOfDay:
        effectiveTimestampDate.getHours() * 60 + effectiveTimestampDate.getMinutes(),
      isoUtc: effectiveTimestampDate.toISOString(),
      isVerifiedServer: false,
    };
  }, [testOverrideDate, serverTimeActive, effectiveTimestampDate, lang, serverSync]);

  const currentYearNum = displayTimeMeta.year;
  const isNightWatchInWindow = isWithinNightWatchWindow(displayTimeMeta.minutesOfDay);

  const burnTimestampOntoCanvas = (
    drawImageFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    srcW: number,
    srcH: number,
    rawFileKb?: number
  ) => {
    const maxDim = compressionPreset === 'compact' ? 640 : 840;
    const safeW = Math.max(1, srcW);
    const safeH = Math.max(1, srcH);
    const scale = Math.min(1, maxDim / Math.max(safeW, safeH));
    const photoW = Math.max(280, Math.round(safeW * scale));
    const photoH = Math.max(210, Math.round(safeH * scale));

    let captureYear: number;
    let timeStr: string;
    let dateStr: string;
    let isoStamp: string;

    if (testOverrideDate) {
      captureYear = testOverrideDate.getFullYear();
      timeStr = formatDigitalClock(testOverrideDate);
      dateStr = testOverrideDate.toLocaleDateString('th-TH', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      isoStamp = testOverrideDate.toISOString();
    } else if (serverTimeActive) {
      const snapParts = getBangkokTimeParts(getVerifiedEpochNow(serverSync), lang);
      captureYear = snapParts.year;
      timeStr = snapParts.hhmmss;
      dateStr = new Date(snapParts.epochMs).toLocaleDateString('th-TH', {
        timeZone: 'Asia/Bangkok',
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      isoStamp = snapParts.isoUtc;
    } else {
      const captureMoment =
        now && Math.abs(now.getTime() - Date.now()) > 120_000 ? now : new Date();
      captureYear = captureMoment.getFullYear();
      timeStr = formatDigitalClock(captureMoment);
      dateStr = captureMoment.toLocaleDateString('th-TH', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      isoStamp = captureMoment.toISOString();
    }

    const actText = `${selectedActivity.emoji} ${
      lang === 'th' ? selectedActivity.labelTh : selectedActivity.labelEn
    }`;
    const subjectText =
      resolvedPersonName ||
      (effectiveCaptureMode === 'staff'
        ? lang === 'th'
          ? '👩‍🏫 พี่เลี้ยง Barnhem Nanny'
          : '👩‍🏫 Barnhem Nanny Staff'
        : lang === 'th'
        ? '📱 ผู้มีมือถือ (เช็คอิน)'
        : '📱 Mobile Selfie Check-In');
    const cleanNote = customNote.trim();
    const subjectIdTag =
      effectiveCaptureMode === 'staff' && staffSubject
        ? staffSubject.id.toUpperCase()
        : selectedKid
        ? selectedKid.id.toUpperCase()
        : 'PHONE_USER';

    const canvas = document.createElement('canvas');

    if (barnhemFrameEnabled) {
      const framePadX = Math.max(18, Math.round(photoW * 0.045));
      const frameTopH = Math.max(48, Math.round(photoH * 0.12));
      const frameBottomH = Math.max(82, Math.round(photoH * 0.225));
      const totalW = photoW + framePadX * 2;
      const totalH = frameTopH + photoH + frameBottomH;

      canvas.width = totalW;
      canvas.height = totalH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Pastel luxury gradient card backdrop (Moonlight Lavender tint in Night Watch mode)
      const bgGrad = ctx.createLinearGradient(0, 0, totalW, totalH);
      if (nightWatchMode) {
        bgGrad.addColorStop(0, '#F7F4FF');
        bgGrad.addColorStop(0.5, '#FFF5FA');
        bgGrad.addColorStop(1, '#EEF2FF');
      } else {
        bgGrad.addColorStop(0, '#FFF9F4');
        bgGrad.addColorStop(0.5, '#FFF0F5');
        bgGrad.addColorStop(1, '#F5EFFD');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, totalW, totalH);

      // Outer pastel border + inner warm gold border
      ctx.strokeStyle = nightWatchMode ? '#C7B8EE' : '#EBC3CF';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, totalW - 8, totalH - 8);

      ctx.strokeStyle = '#E8C987';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(10, 10, totalW - 20, totalH - 20);

      // Corner sparkle ornaments
      ctx.font = 'bold 14px sans-serif';
      ctx.fillStyle = nightWatchMode ? '#7C64B8' : '#C9899D';
      ctx.fillText(nightWatchMode ? '🌙' : '✦', 14, 24);
      ctx.fillText('✦', totalW - 26, 24);
      ctx.fillText('✿', 14, totalH - 14);
      ctx.fillText('✿', totalW - 26, totalH - 14);

      // Top decorative banner title
      const bannerText = nightWatchMode
        ? `🌙  BARNHEM NANNY ${captureYear} · NIGHT WATCH  ✦`
        : `✦  BARNHEM NANNY ${captureYear}  ✦`;
      ctx.font = `bold ${Math.max(13, Math.round(frameTopH * 0.34))}px sans-serif`;
      ctx.fillStyle = nightWatchMode ? '#432B78' : '#8A2945';
      ctx.textAlign = 'center';
      ctx.fillText(bannerText, totalW / 2, Math.round(frameTopH * 0.56));
      ctx.textAlign = 'left';

      // Subtle subtitle below banner
      ctx.font = `bold ${Math.max(9, Math.round(frameTopH * 0.2))}px sans-serif`;
      ctx.fillStyle = nightWatchMode ? '#6B5A96' : '#9E6E7D';
      ctx.textAlign = 'center';
      ctx.fillText(
        nightWatchMode
          ? `${orgName} · VERIFIED SERVER TIME (01:00–03:00)`
          : effectiveCaptureMode === 'staff'
          ? `${orgName} · VERIFIED STAFF TIME STAMP`
          : `${orgName} · VERIFIED TIME STAMP`,
        totalW / 2,
        Math.round(frameTopH * 0.84)
      );
      ctx.textAlign = 'left';

      // Clip & draw photo inside frame
      ctx.save();
      drawRoundedRectPath(ctx, framePadX, frameTopH, photoW, photoH, 14);
      ctx.clip();

      ctx.save();
      ctx.translate(framePadX, frameTopH);
      drawImageFn(ctx, photoW, photoH);
      ctx.restore();

      // Automatic translucent "Barnhem Nanny" watermark pattern across photo
      const wmFontSize = Math.max(18, Math.round(photoW * 0.058));
      const wmSubSize = Math.max(10, Math.round(wmFontSize * 0.42));
      ctx.save();
      ctx.translate(framePadX + photoW / 2, frameTopH + photoH / 2);
      ctx.rotate(-0.28);
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(46, 37, 34, 0.32)';
      ctx.shadowBlur = 4;
      ctx.font = `bold ${wmFontSize}px sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
      ctx.fillText('Barnhem Nanny', 0, 0);
      ctx.font = `bold ${wmSubSize}px sans-serif`;
      ctx.fillStyle = 'rgba(255, 245, 248, 0.28)';
      ctx.fillText(
        nightWatchMode
          ? `🌙 NIGHT WATCH ${captureYear} · ${timeStr} น.`
          : `✦ ${captureYear} · ${timeStr} น. ✦`,
        0,
        Math.round(wmFontSize * 0.9)
      );

      // Subtle repeating side watermarks
      ctx.font = `bold ${Math.max(12, Math.round(wmFontSize * 0.55))}px sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillText('Barnhem Nanny', -Math.round(photoW * 0.28), -Math.round(photoH * 0.26));
      ctx.fillText('Barnhem Nanny', Math.round(photoW * 0.28), Math.round(photoH * 0.28));
      ctx.restore();

      // Subtle top-right time pill inside photo corner
      const cornerTag = `${nightWatchMode ? '🌙' : '🕒'} ${timeStr} น.`;
      ctx.font = 'bold 11px sans-serif';
      const tagW = Math.min(photoW - 20, ctx.measureText(cornerTag).width + 18);
      ctx.fillStyle = nightWatchMode
        ? 'rgba(67, 43, 120, 0.82)'
        : 'rgba(138, 41, 69, 0.78)';
      drawRoundedRectPath(ctx, framePadX + photoW - tagW - 10, frameTopH + 10, tagW, 24, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFDF9';
      ctx.fillText(cornerTag, framePadX + photoW - tagW - 1, frameTopH + 26);

      ctx.restore();

      // Inner photo frame border
      ctx.strokeStyle = '#E8C987';
      ctx.lineWidth = 2;
      drawRoundedRectPath(ctx, framePadX, frameTopH, photoW, photoH, 14);
      ctx.stroke();

      // Bottom pastel timestamp plaque
      const footerY = frameTopH + photoH;
      const plaquePadX = framePadX + 4;
      ctx.fillStyle = '#E8C987';
      ctx.fillRect(framePadX, footerY + 6, photoW, 2);

      const clockFontSize = Math.max(15, Math.round(frameBottomH * 0.26));
      ctx.font = `bold ${clockFontSize}px sans-serif`;
      ctx.fillStyle = '#3D322C';
      ctx.fillText(
        `⏰ ${timeStr} น.  ·  ${dateStr}`,
        plaquePadX,
        footerY + Math.round(frameBottomH * 0.39),
        photoW - 8
      );

      const subFontSize = Math.max(12, Math.round(frameBottomH * 0.2));
      ctx.font = `bold ${subFontSize}px sans-serif`;
      ctx.fillStyle = '#8A2945';
      const row2Text = `${subjectText}  ·  ${actText}${cleanNote ? ` — ${cleanNote}` : ''}`;
      ctx.fillText(
        row2Text,
        plaquePadX,
        footerY + Math.round(frameBottomH * 0.68),
        photoW - 8
      );

      const metaFontSize = Math.max(9, Math.round(frameBottomH * 0.135));
      ctx.font = `${metaFontSize}px sans-serif`;
      ctx.fillStyle = '#7B695F';
      const serverFooterTag = serverTimeActive && !testOverrideDate
        ? 'SERVER Asia/Bangkok'
        : 'TIME STAMP';
      ctx.fillText(
        `BARNHEM NANNY ${captureYear} · ${nightWatchMode ? 'NIGHT WATCH · ' : ''}${serverFooterTag} · ${subjectIdTag} · ${isoStamp}`,
        plaquePadX,
        footerY + Math.round(frameBottomH * 0.90),
        photoW - 8
      );
    } else {
      const targetW = photoW;
      const targetH = photoH;
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      drawImageFn(ctx, targetW, targetH);

      // Subtle top-right organization & live clock badge
      const topLabel = `${orgName} · ${timeStr} น.`;
      ctx.font = 'bold 12px sans-serif';
      const topMetrics = ctx.measureText(topLabel);
      const topPadX = 12;
      const topBoxW = Math.min(targetW - 24, topMetrics.width + topPadX * 2);
      ctx.fillStyle = 'rgba(20, 17, 15, 0.72)';
      ctx.fillRect(targetW - topBoxW - 12, 12, topBoxW, 26);
      ctx.fillStyle = '#FFFDF9';
      ctx.fillText(topLabel, targetW - topBoxW - 12 + topPadX, 29);

      // Bottom measured dark timestamp bar
      const barH = Math.max(72, Math.round(targetH * 0.2));
      const barTop = targetH - barH;
      const grad = ctx.createLinearGradient(0, barTop - 14, 0, targetH);
      grad.addColorStop(0, 'rgba(20, 17, 15, 0)');
      grad.addColorStop(0.2, 'rgba(20, 17, 15, 0.86)');
      grad.addColorStop(1, 'rgba(15, 12, 10, 0.94)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, barTop - 14, targetW, barH + 14);

      ctx.fillStyle = '#F5C469';
      ctx.fillRect(0, barTop, targetW, 2);

      const padX = 14;
      const clockFontSize = Math.max(15, Math.round(barH * 0.27));
      ctx.font = `bold ${clockFontSize}px sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(`${timeStr} น.  ·  ${dateStr}`, padX, barTop + Math.round(barH * 0.34));

      const subFontSize = Math.max(12, Math.round(barH * 0.2));
      ctx.font = `bold ${subFontSize}px sans-serif`;
      ctx.fillStyle = '#FDE68A';
      const row2Text = `${subjectText}  ·  ${actText}${cleanNote ? ` — ${cleanNote}` : ''}`;
      ctx.fillText(row2Text, padX, barTop + Math.round(barH * 0.64), targetW - padX * 2);

      const metaFontSize = Math.max(10, Math.round(barH * 0.14));
      ctx.font = `${metaFontSize}px sans-serif`;
      ctx.fillStyle = '#D6CCC2';
      ctx.fillText(
        `TIME STAMP · ${orgName} · ${subjectIdTag} · ${isoStamp}`,
        padX,
        barTop + Math.round(barH * 0.87),
        targetW - padX * 2
      );
    }

    const estimateKb = (uri: string) => Math.max(1, Math.round((uri.length * 0.75) / 1024));
    let quality = compressionPreset === 'compact' ? 0.64 : 0.76;
    const targetMaxKb = barnhemFrameEnabled
      ? compressionPreset === 'compact'
        ? 95
        : 155
      : compressionPreset === 'compact'
      ? 85
      : 140;
    const minQuality = compressionPreset === 'compact' ? 0.34 : 0.44;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    let compressedKb = estimateKb(dataUrl);
    while (compressedKb > targetMaxKb && quality > minQuality) {
      quality = Number((quality - 0.08).toFixed(2));
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      compressedKb = estimateKb(dataUrl);
    }

    const originalKb =
      rawFileKb && rawFileKb > 0
        ? rawFileKb
        : Math.max(compressedKb, Math.round((photoW * photoH * 1.4) / 1024));

    setSavedPhotoSuccess(null);
    setCapturedPreview({
      dataUrl,
      capturedAtIso: isoStamp,
      compressedKb,
      originalKb,
      preset: compressionPreset,
    });
    stopCamera();
  };

  const handleCaptureLiveFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      onShowAlert({
        icon: '📷',
        title: lang === 'th' ? 'กล้องยังไม่พร้อม' : 'Camera Not Ready',
        message:
          lang === 'th'
            ? 'กรุณารอสักครู่ให้ภาพกล้องแสดงขึ้น หรือใช้ปุ่มเลือกรูป/กล้องเครื่องด้านล่างค่ะ'
            : 'Please wait for video feed or use the Device Camera button below.',
        tone: 'yellow',
      });
      return;
    }

    const shouldMirror = facingMode === 'user' && mirrorPreview;
    burnTimestampOntoCanvas(
      (ctx, w, h) => {
        if (shouldMirror) {
          ctx.save();
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(video, 0, 0, w, h);
          ctx.restore();
        } else {
          ctx.drawImage(video, 0, 0, w, h);
        }
      },
      video.videoWidth,
      video.videoHeight
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const rawFileKb = Math.max(1, Math.round(file.size / 1024));
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        burnTimestampOntoCanvas(
          (ctx, w, h) => {
            ctx.drawImage(img, 0, 0, w, h);
          },
          img.width || 640,
          img.height || 480,
          rawFileKb
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSendImageFile = async (
    srcUrl: string,
    fileName: string,
    caption: string
  ) => {
    setSendingImageFile(true);
    try {
      const resp = await fetch(srcUrl);
      const blob = await resp.blob();
      const jpgFile = new File([blob], fileName, { type: blob.type || 'image/jpeg' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (nav.share && (!nav.canShare || nav.canShare({ files: [jpgFile] }))) {
        await nav.share({
          files: [jpgFile],
          title: `Barnhem Nanny Time Stamp`,
          text: caption,
        });
        onShowAlert({
          icon: '📤✅',
          title: lang === 'th' ? 'ส่งไฟล์ภาพเรียบร้อยแล้ว!' : 'Image File Sent!',
          message: caption,
          tone: 'mint',
        });
        return;
      }

      // Fallback when OS/desktop browser does not support native file share: download JPG + copy caption
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      await copyTextToClipboard(caption);
      onShowAlert({
        icon: '📤💾',
        title: lang === 'th' ? 'เตรียมส่งไฟล์ภาพเรียบร้อยแล้ว!' : 'Image File Ready to Send!',
        message:
          lang === 'th'
            ? `ดาวน์โหลดไฟล์ "${fileName}" ลงเครื่องและคัดลอกข้อความเวลาไว้ให้แล้ว สามารถลากหรือส่งไฟล์ภาพเข้า LINE / แชทได้ทันทีค่ะ`
            : `Downloaded "${fileName}" and copied timestamp caption so you can attach & send immediately.`,
        tone: 'mint',
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'ไม่สามารถส่งไฟล์ภาพได้' : 'Could Not Share File',
        message:
          lang === 'th'
            ? 'กรุณากดปุ่ม "ดาวน์โหลด JPG" เพื่อบันทึกไฟล์ลงเครื่องแล้วส่งต่อได้ทันทีค่ะ'
            : 'Please use the Download JPG button to save and send the image.',
        tone: 'yellow',
      });
    } finally {
      setSendingImageFile(false);
    }
  };

  const handleSaveAndSendToSheet = async () => {
    if (!capturedPreview) return;

    const isStaffPhoto = effectiveCaptureMode === 'staff' && Boolean(staffSubject);
    if (!isStaffPhoto && !selectedKid) {
      onShowAlert({
        icon: '📱',
        title: lang === 'th' ? 'กรุณาเลือกชื่อน้องที่มีมือถือก่อนบันทึก' : 'Select Phone-Owning Member First',
        message:
          lang === 'th'
            ? 'ระบบเซลฟี่เช็คอินสงวนสิทธิ์เฉพาะน้องที่มีมือถือ กรุณาแตะเลือกชื่อน้องด้านบนก่อนบันทึกค่ะ'
            : 'Selfie Check-In is restricted to members with mobile phones. Please select a name above.',
        tone: 'yellow',
      });
      return;
    }

    const subjectId = isStaffPhoto && staffSubject ? staffSubject.id : selectedKid!.id;
    const subjectLabel =
      isStaffPhoto && staffSubject
        ? `${staffSubject.emoji ?? '👩‍🏫'} ${staffSubject.nickname}`
        : selectedKid!.nickname;

    setSendingSheet(true);
    const uploadRes = await uploadImageToSupabaseStorage(
      capturedPreview.dataUrl,
      'checkins',
      isStaffPhoto ? `nanny_${subjectId}` : `selfie_${subjectId}`
    );

    const parsedCapturedMs = Date.parse(capturedPreview.capturedAtIso);
    const dateKey =
      serverTimeActive && !testOverrideDate
        ? getBangkokTimeParts(
            Number.isFinite(parsedCapturedMs) ? parsedCapturedMs : effectiveTimestampDate.getTime(),
            lang
          ).dateKey
        : displayTimeMeta.dateKey;
    const photo: ReturnHomePhoto = {
      id: `tsc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kidId: subjectId,
      kidNickname: subjectLabel,
      dateKey,
      capturedAt: capturedPreview.capturedAtIso,
      imageBase64: uploadRes.publicUrl,
      driveFolderUrl: returnHomeDriveUrl,
      activityTag: selectedActivity.id,
      activityLabel: `${selectedActivity.emoji} ${
        lang === 'th' ? selectedActivity.labelTh : selectedActivity.labelEn
      }`,
      note: customNote.trim() || undefined,
      confirmedBy: isStaffPhoto && staffSubject ? staffSubject.nickname : undefined,
      compressedSizeKb: capturedPreview.compressedKb,
      originalSizeKb: capturedPreview.originalKb,
    };

    onSavePhoto(photo);
    const sentToSheet = await postTimestampPhotoToGoogleSheet(syncWebhookUrl, photo, orgName);
    setSendingSheet(false);

    const timeLabel = new Date(photo.capturedAt).toLocaleTimeString('th-TH', {
      timeZone: serverTimeActive && !testOverrideDate ? 'Asia/Bangkok' : undefined,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    if (!uploadRes.uploadedToStorage && uploadRes.error) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'อัปโหลดรูปเข้า Supabase Storage ไม่สำเร็จ' : 'Storage Upload Failed',
        message: uploadRes.error,
        tone: 'pink',
      });
      return;
    }

    setSavedPhotoSuccess({ timeLabel, sentToSheet });
    setCustomNote('');
    if (!isStaffPhoto) {
      setSelectedSubjectId('');
    }

    onShowAlert({
      icon: sentToSheet ? '📸✅' : '📸💾',
      title: sentToSheet
        ? lang === 'th'
          ? 'บันทึกภาพ Time Stamp และส่งเข้า Google Sheet แล้ว!'
          : 'Timestamp Photo Saved & Sent to Sheet!'
        : lang === 'th'
        ? 'บันทึกภาพ Time Stamp (กรอบ Barnhem Nanny) แล้ว!'
        : 'Timestamp Photo Saved!',
      message: sentToSheet
        ? `${photo.kidNickname} · ${photo.activityLabel ?? ''} · ${timeLabel} น. · 🗜️ ${capturedPreview.compressedKb} KB\n(ส่งข้อมูลเข้าแท็บ TimestampCheckIns ใน Google Sheet เรียบร้อยค่ะ)`
        : `${photo.kidNickname} · ${photo.activityLabel ?? ''} · ${timeLabel} น. · 🗜️ ${capturedPreview.compressedKb} KB\n(บันทึกไฟล์บีบอัดขึ้น Supabase Storage เรียบร้อยค่ะ)`,
      tone: 'mint',
    });
  };

  const handleUnlockGallery = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinGuard.isLocked) {
      onShowAlert({
        icon: '🔒',
        title: lang === 'th' ? 'ระบบล็อกชั่วคราว' : 'Temporarily Locked',
        message: formatPinLockoutMessage(pinGuard.remainingSec, lang),
        tone: 'pink',
      });
      return;
    }
    const clean = galleryPinInput.trim();
    if (staffPins.includes(clean)) {
      pinGuard.recordSuccess();
      setGalleryUnlocked(true);
      setGalleryPinInput('');
    } else {
      const res = pinGuard.recordFailure();
      setGalleryPinInput('');
      onShowAlert({
        icon: res.lockedNow ? '🔒' : '🔐',
        title: res.lockedNow
          ? lang === 'th'
            ? 'ล็อกชั่วคราว 30 วินาที'
            : 'Locked for 30 Seconds'
          : lang === 'th'
          ? 'เฉพาะผู้สร้างและพนักงานเท่านั้น'
          : 'Staff & Creator Only',
        message: res.lockedNow
          ? formatPinLockoutMessage(res.lockSec, lang)
          : `${
              lang === 'th'
                ? 'หน้าคลังภาพและ Google Sheet สงวนสิทธิ์เฉพาะผู้สร้างและพนักงานเท่านั้นค่ะ'
                : 'Photo logs & Google Sheet sync are restricted to Creator & Staff only.'
            }\n${formatPinAttemptsHint(res.attemptsRemaining, lang)}`,
        tone: 'pink',
      });
    }
  };

  const displayedGalleryPhotos = galleryFilter === 'today' ? todayPhotos : allPhotos;

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#2E2520]/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'th' ? 'กล้องเช็คอินไทม์แสตมป์' : 'Timestamp Check-In Camera'}
    >
      <div className="w-full max-w-3xl max-h-[94dvh] flex flex-col rounded-[24px] sm:rounded-[30px] border-4 border-[#BEDBF0] bg-[#FFFDF9] p-4 sm:p-6 pastel-shadow space-y-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EFE6DC]">
          <div className="min-w-0">
            <h3 className="text-base sm:text-xl font-extrabold text-[#163B59] flex items-center gap-2 flex-wrap">
              <span>{nightWatchMode ? '🌙' : effectiveCaptureMode === 'staff' ? '📸' : '🤳'}</span>
              <span className="truncate">
                {nightWatchMode
                  ? lang === 'th'
                    ? `กล้องไนท์วอช Time Stamp · Barnhem Nanny ${currentYearNum}`
                    : `Night Watch Time Stamp · Barnhem Nanny ${currentYearNum}`
                  : effectiveCaptureMode === 'staff'
                  ? lang === 'th'
                    ? `กล้อง Time Stamp · Barnhem Nanny ${currentYearNum}`
                    : `Time Stamp Camera · Barnhem Nanny ${currentYearNum}`
                  : lang === 'th'
                  ? 'ระบบเซลฟี่เช็คอิน (0008)'
                  : 'Selfie Check-In Camera (0008)'}
              </span>
              {effectiveCaptureMode === 'staff' && staffSubject ? (
                <span className="rounded-lg bg-[#FFF0F4] border border-[#F0C4D1] px-2 py-0.5 text-[11px] font-extrabold text-[#8A2945] whitespace-nowrap">
                  {staffSubject.emoji ?? '👩‍🏫'} {staffSubject.nickname}
                </span>
              ) : (
                <span className="rounded-lg bg-[#E4F1FB] border border-[#BEDBF0] px-2 py-0.5 text-[11px] font-extrabold text-[#163B59] whitespace-nowrap">
                  📱 {lang === 'th' ? `เฉพาะคนมีมือถือ (${phoneEligibleKids.length} คน)` : `Phone Owners (${phoneEligibleKids.length})`}
                </span>
              )}
            </h3>
            <p className="text-xs text-[#6E5C52] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                {orgName} · {displayTimeMeta.dateStr} ·{' '}
                <strong className="text-[#163B59]">{displayTimeMeta.timeStr} น.</strong>
              </span>
              {serverTimeActive && !testOverrideDate && (
                <span className="inline-flex items-center rounded-md bg-[#EEF9F4] border border-[#BFE6D6] px-1.5 py-0.5 text-[10px] font-extrabold text-[#114A42]">
                  🌐{' '}
                  {displayTimeMeta.isVerifiedServer
                    ? lang === 'th'
                      ? 'เวลาเซิร์ฟเวอร์จริง (Asia/Bangkok · ไม่ยึดมือถือ)'
                      : 'Verified Server Time (Asia/Bangkok)'
                    : lang === 'th'
                    ? 'เวลาสากล Asia/Bangkok'
                    : 'Asia/Bangkok Time'}
                </span>
              )}
              {testOverrideDate && (
                <span className="inline-flex items-center rounded-md bg-[#FEF3C7] border border-[#F59E0B] px-1.5 py-0.5 text-[10px] font-extrabold text-[#92400E]">
                  🧪 {lang === 'th' ? 'โหมดเวลาทดสอบแอดมิน' : 'Admin Test Clock'}
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] min-w-[42px] rounded-full bg-[#FADADD] hover:bg-[#F7C7CD] text-[#3D322C] font-bold cursor-pointer shrink-0 flex items-center justify-center"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Mode Tabs: Camera vs Staff/Creator-Only Logs & Google Sheet */}
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-[#F3ECE4] border border-[#E5DAD0]">
          <button
            type="button"
            onClick={() => setActiveTab('camera')}
            className={`flex-1 min-h-[40px] rounded-xl px-3 py-1.5 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'camera'
                ? 'bg-white text-[#163B59] shadow-xs'
                : 'text-[#6E5C52] hover:text-[#3D322C]'
            }`}
          >
            {effectiveCaptureMode === 'staff'
              ? lang === 'th'
                ? '📸 กล้อง Time Stamp (กรอบ Barnhem Nanny)'
                : '📸 Time Stamp Camera (Barnhem Nanny)'
              : lang === 'th'
              ? '🤳 กล้องเซลฟี่เช็คอิน (เฉพาะคนมีมือถือ)'
              : '🤳 Selfie Camera (Phone Owners)'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`flex-1 min-h-[40px] rounded-xl px-3 py-1.5 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              activeTab === 'gallery'
                ? 'bg-white text-[#163B59] shadow-xs'
                : 'text-[#6E5C52] hover:text-[#3D322C]'
            }`}
          >
            {isGalleryAccessible ? '🖼️' : '🔐'}{' '}
            {lang === 'th'
              ? `คลังภาพ & Google Sheet (ผู้สร้าง/พนักงาน)`
              : `Logs & Google Sheet (Staff/Creator)`}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
          {activeTab === 'camera' && (
            <div className="space-y-4">
              {/* Step 1: Staff Identity OR Eligible Phone-Owning Kid Select & Activity */}
              <div className="rounded-2xl border border-[#E6DCD2] bg-white p-3.5 space-y-3">
                {staffSubject && !staffOnlyMode && (
                  <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#F1EAE2]">
                    <span className="text-xs font-extrabold text-[#3D322C] mr-1">
                      {lang === 'th' ? 'โหมดถ่ายภาพ:' : 'Capture Mode:'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCaptureMode('staff');
                        setBarnhemFrameEnabled(true);
                        setActivityId('staff_clock_in');
                      }}
                      className={`min-h-[34px] rounded-xl border px-3 py-1 text-xs font-extrabold cursor-pointer transition-colors ${
                        captureMode === 'staff'
                          ? 'border-[#8A2945] bg-[#FFF0F4] text-[#8A2945]'
                          : 'border-[#E6DCD2] bg-white text-[#5E4E45] hover:bg-[#FAF5EF]'
                      }`}
                    >
                      {staffSubject.emoji ?? '👩‍🏫'} {lang === 'th' ? `พี่เลี้ยง: ${staffSubject.nickname}` : `Staff: ${staffSubject.nickname}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCaptureMode('kid');
                        setActivityId('selfie_checkin');
                      }}
                      className={`min-h-[34px] rounded-xl border px-3 py-1 text-xs font-extrabold cursor-pointer transition-colors ${
                        captureMode === 'kid'
                          ? 'border-[#163B59] bg-[#DCEEF8] text-[#163B59]'
                          : 'border-[#E6DCD2] bg-white text-[#5E4E45] hover:bg-[#FAF5EF]'
                      }`}
                    >
                      📱 {lang === 'th' ? 'ถ่ายให้น้องที่มีมือถือ' : 'Phone-Owning Kids'}
                    </button>
                  </div>
                )}

                {effectiveCaptureMode === 'staff' && staffSubject ? (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                      nightWatchMode
                        ? 'border-[#C7B8EE] bg-gradient-to-r from-[#F3EEFE] via-[#FAF7FF] to-[#FFF2F8]'
                        : 'border-[#F0D4DD] bg-gradient-to-r from-[#FFF5F8] to-[#FFFDF8]'
                    }`}
                  >
                    <div
                      className={`text-xs font-extrabold ${
                        nightWatchMode ? 'text-[#432B78]' : 'text-[#8A2945]'
                      }`}
                    >
                      {nightWatchMode ? '🌙' : staffSubject.emoji ?? '👩‍🏫'}{' '}
                      {nightWatchMode
                        ? lang === 'th'
                          ? `ไนท์วอช: ${staffSubject.nickname} · เข้างานช่วง 01:00–03:00 น. (ช่วงไหนก็ได้)`
                          : `Night Watch: ${staffSubject.nickname} (01:00–03:00 window)`
                        : lang === 'th'
                        ? `ผู้ลงเวลา: ${staffSubject.nickname} (ล็อกอินด้วยรหัส PIN แล้ว)`
                        : `Staff Subject: ${staffSubject.nickname} (PIN Verified)`}
                    </div>
                    <span className="text-[11px] font-bold text-[#6B5A96] tabular-nums">
                      {nightWatchMode
                        ? isNightWatchInWindow
                          ? lang === 'th'
                            ? `✅ อยู่ในช่วงเวลา 01:00–03:00 น. (${displayTimeMeta.timeStr} น.)`
                            : `✅ Within 01:00–03:00 (${displayTimeMeta.timeStr})`
                          : lang === 'th'
                          ? `🛡️ เปิดกล้องผ่านสิทธิ์แอดมิน (${displayTimeMeta.timeStr} น.)`
                          : `🛡️ Admin Override (${displayTimeMeta.timeStr})`
                        : lang === 'th'
                        ? '✨ ประดับกรอบ & ลายน้ำ Barnhem Nanny อัตโนมัติ'
                        : '✨ Auto Barnhem Nanny Frame & Watermark'}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-extrabold text-[#3D322C]">
                        1.{' '}
                        {lang === 'th'
                          ? `เลือกชื่อผู้เช็คอิน (เฉพาะผู้ที่มีมือถือ ${phoneEligibleKids.length}/${kids.length} คน)`
                          : `Select Member (Phone Owners Only: ${phoneEligibleKids.length}/${kids.length})`}
                      </label>
                      <div className="flex flex-wrap items-center gap-1">
                        {[
                          { id: 0 as const, label: lang === 'th' ? 'ทั้งหมด' : 'All' },
                          { id: 1 as const, label: lang === 'th' ? 'เด็กเล็ก' : 'Younger' },
                          { id: 2 as const, label: lang === 'th' ? 'เด็กโต' : 'Older' },
                          { id: 3 as const, label: lang === 'th' ? 'พี่ใหญ่' : 'Senior' },
                        ].map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => setGroupFilter(g.id)}
                            className={`min-h-[30px] rounded-lg px-2 py-0.5 text-[11px] font-bold cursor-pointer transition-colors ${
                              groupFilter === g.id
                                ? 'bg-[#3D322C] text-white'
                                : 'bg-[#F5EFE9] text-[#5E4E45] hover:bg-[#EAE1D8]'
                            }`}
                          >
                            {g.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {excludedNoPhoneKids.length > 0 && (
                      <div className="rounded-xl border border-[#F3E2C7] bg-[#FFF9ED] px-3 py-1.5 text-[11px] font-bold text-[#7C5318]">
                        📵{' '}
                        {lang === 'th'
                          ? `ซ่อนน้องที่ไม่มีมือถือ ${excludedNoPhoneKids.length} คน (${excludedNoPhoneKids
                              .map((k) => k.nickname)
                              .join(', ')}) — ระบบนี้สงวนสิทธิ์เฉพาะผู้มีมือถือค่ะ`
                          : `Hidden ${excludedNoPhoneKids.length} member(s) without mobile phones.`}
                      </div>
                    )}

                    {filteredKids.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#DFD2C3] bg-[#FAF6F0] px-3 py-3 text-center text-xs font-bold text-[#7B695F]">
                        {lang === 'th'
                          ? 'ไม่พบรายชื่อน้องที่มีมือถือในหมวดนี้ค่ะ (ตั้งค่ารายชื่อผู้มีมือถือได้ที่โหมดผู้สร้าง)'
                          : 'No phone-owning members found in this group.'}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto py-0.5">
                        {filteredKids.map((kid) => {
                          const active = selectedSubjectId === kid.id;
                          return (
                            <button
                              key={kid.id}
                              type="button"
                              onClick={() => setSelectedSubjectId(kid.id)}
                              className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                                active
                                  ? 'border-[#163B59] bg-[#DCEEF8] text-[#163B59] font-extrabold shadow-2xs'
                                  : 'border-[#E6DCD2] bg-[#FFFDF9] hover:bg-[#FAF3EC] text-[#3D322C]'
                              }`}
                            >
                              {kid.emoji} {kid.nickname}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Activity Type, Frame/Watermark Toggle, Compression Level & Optional Note */}
                <div className="pt-2 border-t border-[#F1EAE2] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-[#3D322C]">
                      {effectiveCaptureMode === 'staff' ? '1.' : '2.'}{' '}
                      {lang === 'th' ? 'ประเภทการเช็คอิน · กรอบรูป & หมายเหตุ' : 'Activity · Frame & Note'}
                    </div>
                    <button
                      type="button"
                      onClick={() => setBarnhemFrameEnabled((v) => !v)}
                      className={`min-h-[32px] rounded-xl border px-2.5 py-1 text-[11px] font-extrabold cursor-pointer transition-colors ${
                        barnhemFrameEnabled
                          ? 'border-[#E4B8C6] bg-[#FFF0F4] text-[#8A2945]'
                          : 'border-[#E5DAD0] bg-[#FAF6F0] text-[#6E5C52]'
                      }`}
                    >
                      ✨{' '}
                      {barnhemFrameEnabled
                        ? lang === 'th'
                          ? 'กรอบ & ลายน้ำ Barnhem Nanny: เปิดอัตโนมัติ'
                          : 'Barnhem Nanny Frame & Watermark: ON'
                        : lang === 'th'
                        ? 'กรอบ & ลายน้ำ Barnhem Nanny: ปิด'
                        : 'Barnhem Nanny Frame & Watermark: OFF'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activityOptions.map((act) => {
                      const active = selectedActivity.id === act.id;
                      return (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => setActivityId(act.id)}
                          className={`min-h-[34px] rounded-xl border px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                            active
                              ? 'border-[#D97706] bg-[#FEF3C7] text-[#78350F] font-extrabold'
                              : 'border-[#E6DCD2] bg-white hover:bg-[#FAF5EF] text-[#5E4E45]'
                          }`}
                        >
                          {act.emoji} {lang === 'th' ? act.labelTh : act.labelEn}
                        </button>
                      );
                    })}
                  </div>

                  {/* Image Compression Mode Selector */}
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#D4EDE6] bg-[#F2FBF8] px-2.5 py-2">
                    <span className="text-[11px] font-extrabold text-[#114A42] mr-1">
                      🗜️ {lang === 'th' ? 'บีบอัดไฟล์ภาพ:' : 'Compression:'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCompressionPreset('compact')}
                      className={`min-h-[28px] rounded-lg px-2.5 py-0.5 text-[11px] font-bold cursor-pointer transition-colors ${
                        compressionPreset === 'compact'
                          ? 'bg-[#114A42] text-white'
                          : 'bg-white border border-[#BFE6DB] text-[#114A42] hover:bg-[#E4F7F1]'
                      }`}
                    >
                      ⚡ {lang === 'th' ? 'บีบอัดพิเศษ (~50–95 KB · ส่งไว)' : 'Compact (~50–95 KB)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompressionPreset('standard')}
                      className={`min-h-[28px] rounded-lg px-2.5 py-0.5 text-[11px] font-bold cursor-pointer transition-colors ${
                        compressionPreset === 'standard'
                          ? 'bg-[#114A42] text-white'
                          : 'bg-white border border-[#BFE6DB] text-[#114A42] hover:bg-[#E4F7F1]'
                      }`}
                    >
                      📸 {lang === 'th' ? 'บีบอัดมาตรฐาน (~90–155 KB · ชัดขึ้น)' : 'Standard (~90–155 KB)'}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={customNote}
                    maxLength={80}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder={
                      effectiveCaptureMode === 'staff'
                        ? lang === 'th'
                          ? 'หมายเหตุเพิ่มเติม (ถ้ามี) เช่น เข้าเวรเช้า / ส่งเวรเย็นเรียบร้อย'
                          : 'Optional shift note...'
                        : lang === 'th'
                        ? 'หมายเหตุเพิ่มเติม (ถ้ามี) เช่น กลับถึงบ้านแล้ว / รายงานตัววันหยุด'
                        : 'Optional note...'
                    }
                    className="w-full min-h-[40px] rounded-xl border border-[#DFD2C3] bg-[#FFFDF9] px-3 py-2 text-xs font-medium text-[#3D322C] focus:outline-none focus:ring-2 focus:ring-[#BEDBF0]"
                  />
                </div>
              </div>

              {/* Step 2: Live Viewfinder OR Captured Preview */}
              {capturedPreview ? (
                <div className="rounded-2xl border-2 border-[#8AD9CA] bg-white p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#114A42]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>
                        {savedPhotoSuccess ? '✅' : '📸'}{' '}
                        {savedPhotoSuccess
                          ? lang === 'th'
                            ? `บันทึกเข้าระบบแล้ว (${savedPhotoSuccess.timeLabel} น.)`
                            : `Saved (${savedPhotoSuccess.timeLabel})`
                          : barnhemFrameEnabled
                          ? lang === 'th'
                            ? 'ถ่ายภาพเสร็จแล้ว · กรอบ & ลายน้ำ Barnhem Nanny'
                            : 'Captured · Barnhem Nanny Frame & Watermark'
                          : lang === 'th'
                          ? 'ภาพเซลฟี่เช็คอินพร้อมไทม์แสตมป์'
                          : 'Compressed Selfie Ready'}
                      </span>
                      <span className="rounded-lg bg-[#E4F7F1] border border-[#8AD9CA] px-2 py-0.5 text-[11px] font-extrabold text-[#0F4C42] tabular-nums">
                        🗜️ {capturedPreview.compressedKb} KB
                        {capturedPreview.originalKb > capturedPreview.compressedKb
                          ? ` (-${Math.round(
                              ((capturedPreview.originalKb - capturedPreview.compressedKb) /
                                capturedPreview.originalKb) *
                                100
                            )}% จาก ${capturedPreview.originalKb} KB)`
                          : ''}
                      </span>
                    </div>
                  </div>
                  <div className="overflow-hidden rounded-xl border border-[#E5DAD0] bg-[#FAF5EF]">
                    <img
                      src={capturedPreview.dataUrl}
                      alt="Timestamp Check-In Preview"
                      className="w-full max-h-[380px] object-contain mx-auto"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={sendingImageFile || sendingSheet}
                      onClick={() => {
                        const dateKey = displayTimeMeta.dateKey;
                        const timeText = new Date(capturedPreview.capturedAtIso).toLocaleString(
                          'th-TH',
                          {
                            timeZone:
                              serverTimeActive && !testOverrideDate ? 'Asia/Bangkok' : undefined,
                          }
                        );
                        const caption = `${
                          nightWatchMode
                            ? '🌙 Barnhem Nanny Night Watch Time Stamp'
                            : '📸 Barnhem Nanny Time Stamp'
                        }\n${resolvedPersonName || orgName} · ${selectedActivity.emoji} ${
                          lang === 'th' ? selectedActivity.labelTh : selectedActivity.labelEn
                        }\n⏰ ${timeText}${
                          serverTimeActive && !testOverrideDate ? ' (เวลาเซิร์ฟเวอร์จริง)' : ''
                        }${customNote.trim() ? `\n📝 ${customNote.trim()}` : ''}`;
                        void handleSendImageFile(
                          capturedPreview.dataUrl,
                          `barnhem_nanny_${nightWatchMode ? 'nightwatch_' : ''}${dateKey}.jpg`,
                          caption
                        );
                      }}
                      className="min-h-[48px] rounded-2xl border-2 border-[#7A1D38] bg-gradient-to-r from-[#A52F52] to-[#8A2945] hover:from-[#8A2945] hover:to-[#701F37] disabled:opacity-60 text-white text-sm font-extrabold px-4 flex items-center justify-center gap-2 cursor-pointer shadow-[0_3px_0_#63182E] active:translate-y-[1px] active:shadow-none transition-all"
                    >
                      <span>📤</span>
                      <span>
                        {sendingImageFile
                          ? lang === 'th'
                            ? '⏳ กำลังเตรียมไฟล์ภาพ...'
                            : '⏳ Preparing Image File...'
                          : lang === 'th'
                          ? `ส่งไฟล์ภาพ (${capturedPreview.compressedKb} KB)`
                          : `Send Image File (${capturedPreview.compressedKb} KB)`}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={sendingSheet}
                      onClick={() => void handleSaveAndSendToSheet()}
                      className={`min-h-[48px] rounded-2xl text-sm font-extrabold px-4 flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60 ${
                        savedPhotoSuccess
                          ? 'border-2 border-[#76C9B6] bg-[#E8FAF5] text-[#0E4D42] hover:bg-[#D5F5EC]'
                          : 'bg-[#114A42] hover:bg-[#0B3630] text-white shadow-[0_3px_0_#082621] active:translate-y-[1px] active:shadow-none'
                      }`}
                    >
                      <span>{savedPhotoSuccess ? '✅' : '💾'}</span>
                      <span>
                        {sendingSheet
                          ? lang === 'th'
                            ? '⏳ กำลังบันทึก & ส่งเข้า Sheet...'
                            : '⏳ Saving & Sending...'
                          : savedPhotoSuccess
                          ? lang === 'th'
                            ? 'บันทึกเข้าระบบ & Sheet แล้ว (ส่งซ้ำ)'
                            : 'Saved to System & Sheet (Resend)'
                          : lang === 'th'
                          ? 'บันทึกเข้าระบบ & ส่ง Google Sheet'
                          : 'Save & Send to Google Sheet'}
                      </span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <a
                      href={capturedPreview.dataUrl}
                      download={`barnhem_nanny_${nightWatchMode ? 'nightwatch_' : ''}${displayTimeMeta.dateKey}.jpg`}
                      className="min-h-[44px] rounded-2xl border border-[#B5D6EC] bg-[#EEF7FE] hover:bg-[#DFEFFD] text-[#163B59] text-xs sm:text-sm font-extrabold px-4 flex items-center justify-center gap-2 transition-colors"
                    >
                      <span>⬇️</span>
                      <span>{lang === 'th' ? 'ดาวน์โหลดไฟล์ภาพ (.JPG)' : 'Download Image (.JPG)'}</span>
                    </a>
                    <button
                      type="button"
                      disabled={sendingSheet || sendingImageFile}
                      onClick={() => {
                        setCapturedPreview(null);
                        setSavedPhotoSuccess(null);
                      }}
                      className="min-h-[44px] rounded-2xl border border-[#E5DAD0] bg-[#FAF5EF] hover:bg-[#F2E9DF] text-[#3D322C] text-xs sm:text-sm font-bold px-4 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <span>🔄</span>
                      <span>
                        {savedPhotoSuccess
                          ? lang === 'th'
                            ? 'ถ่ายภาพถัดไป'
                            : 'Take Another Photo'
                          : lang === 'th'
                          ? 'ถ่ายใหม่'
                          : 'Retake Photo'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Viewfinder Box (Automatically wrapped in Barnhem Nanny Pastel Frame & Watermark when enabled) */}
                  <div
                    className={
                      barnhemFrameEnabled
                        ? 'rounded-2xl border-[3px] border-[#EBC3CF] bg-gradient-to-b from-[#FFF9F4] via-[#FFF0F5] to-[#F5EFFD] p-2 sm:p-3 space-y-2 shadow-xs'
                        : ''
                    }
                  >
                    {barnhemFrameEnabled && (
                      <div className="flex items-center justify-between gap-2 px-1 text-[#8A2945]">
                        <span className="text-[11px] font-bold text-[#C9899D]">
                          {nightWatchMode ? '🌙' : '✦'}
                        </span>
                        <div className="text-center leading-tight">
                          <div
                            className={`text-xs sm:text-sm font-extrabold tracking-wide ${
                              nightWatchMode ? 'text-[#432B78]' : 'text-[#8A2945]'
                            }`}
                          >
                            {nightWatchMode
                              ? `🌙 BARNHEM NANNY ${currentYearNum} · NIGHT WATCH ✦`
                              : `✦ BARNHEM NANNY ${currentYearNum} ✦`}
                          </div>
                          <div className="text-[10px] font-bold text-[#9E6E7D]">
                            {orgName} ·{' '}
                            {nightWatchMode
                              ? 'VERIFIED SERVER TIME (01:00–03:00)'
                              : effectiveCaptureMode === 'staff'
                              ? 'VERIFIED STAFF TIME STAMP'
                              : 'VERIFIED TIME STAMP'}
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-[#C9899D]">✦</span>
                      </div>
                    )}

                    <div
                      className={`relative overflow-hidden bg-[#181412] aspect-video flex items-center justify-center ${
                        barnhemFrameEnabled
                          ? 'rounded-xl border-2 border-[#E8C987]'
                          : 'rounded-2xl border-2 border-[#BEDBF0]'
                      }`}
                    >
                      {camActive ? (
                        <video
                          ref={videoRef}
                          playsInline
                          muted
                          className={`w-full h-full object-cover ${
                            facingMode === 'user' && mirrorPreview ? 'scale-x-[-1]' : ''
                          }`}
                        />
                      ) : (
                        <div className="p-6 text-center space-y-2 text-[#E5DDD5]">
                          <div className="w-14 h-14 mx-auto rounded-full bg-white/10 border border-white/25 flex items-center justify-center text-white">
                            {camLoading ? <span className="text-2xl">⏳</span> : <CameraLensIcon className="w-7 h-7" />}
                          </div>
                          <div className="text-xs sm:text-sm font-bold">
                            {camLoading
                              ? lang === 'th'
                                ? 'กำลังเปิดกล้อง...'
                                : 'Starting camera...'
                              : camError ??
                                (lang === 'th'
                                  ? 'กดปุ่มเปิดกล้องสด หรือเลือกถ่ายจากกล้องเครื่องด้านล่างค่ะ'
                                  : 'Start live camera or use device camera below')}
                          </div>
                          {!camLoading && (
                            <button
                              type="button"
                              onClick={() => void startCamera(facingMode)}
                              className="mt-2 min-h-[40px] rounded-xl bg-white text-[#181412] px-4 py-1.5 text-xs font-extrabold cursor-pointer"
                            >
                              🔄 {lang === 'th' ? 'ลองเปิดกล้องสดอีกครั้ง' : 'Retry Camera'}
                            </button>
                          )}
                        </div>
                      )}

                      {/* Live Translucent Barnhem Nanny Watermark Overlay */}
                      {barnhemFrameEnabled && (
                        <div className="pointer-events-none absolute inset-0 overflow-hidden flex items-center justify-center select-none">
                          <div className="-rotate-12 text-center drop-shadow-[0_1px_4px_rgba(46,37,34,0.35)]">
                            <div className="text-xl sm:text-3xl font-extrabold tracking-widest text-white/30">
                              Barnhem Nanny
                            </div>
                            <div className="text-[10px] sm:text-xs font-bold tracking-wider text-[#FFF5F8]/30 tabular-nums">
                              {nightWatchMode ? '🌙 NIGHT WATCH' : '✦'} {currentYearNum} ·{' '}
                              {displayTimeMeta.timeStr} น. ✦
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Top Corner Tag */}
                      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px] font-bold text-white">
                        <span className="rounded-lg bg-black/55 px-2.5 py-1 backdrop-blur-xs truncate">
                          📍 {orgName}
                        </span>
                        <span
                          className={`rounded-lg px-2.5 py-1 backdrop-blur-xs tabular-nums shrink-0 ${
                            nightWatchMode
                              ? 'bg-[#432B78]/85'
                              : barnhemFrameEnabled
                              ? 'bg-[#8A2945]/80'
                              : 'bg-black/60'
                          }`}
                        >
                          {camActive ? '🔴 LIVE · ' : ''}
                          {displayTimeMeta.timeStr} น.
                        </span>
                      </div>

                      {/* Bottom Measured Scrim Timestamp Overlay (Non-Framed Mode) */}
                      {!barnhemFrameEnabled && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-8 pb-3 px-4 text-white">
                          <div className="text-base sm:text-lg font-extrabold tabular-nums leading-tight">
                            ⏰ {displayTimeMeta.timeStr} น. ·{' '}
                            <span className="text-xs sm:text-sm font-semibold text-[#F5EFE9]">
                              {displayTimeMeta.dateStr}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-[#FDE68A] mt-0.5 truncate">
                            {resolvedPersonName ||
                              (lang === 'th' ? 'กรุณาระบุชื่อด้านบนก่อนบันทึก' : 'Enter name above')}{' '}
                            · {selectedActivity.emoji}{' '}
                            {lang === 'th' ? selectedActivity.labelTh : selectedActivity.labelEn}
                            {customNote.trim() ? ` — ${customNote.trim()}` : ''}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Framed Mode Bottom Pastel Plaque */}
                    {barnhemFrameEnabled && (
                      <div className="border-t-2 border-[#E8C987] pt-2 px-1 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-xs sm:text-sm font-extrabold text-[#3D322C] tabular-nums">
                          <span>
                            ⏰ {displayTimeMeta.timeStr} น. · {displayTimeMeta.dateStr}
                          </span>
                          <span className="text-[11px] text-[#C9899D]">✿</span>
                        </div>
                        <div className="text-xs font-bold text-[#8A2945] truncate">
                          {resolvedPersonName ||
                            (lang === 'th' ? 'กรุณาระบุชื่อด้านบนก่อนบันทึก' : 'Enter name above')}{' '}
                          · {selectedActivity.emoji}{' '}
                          {lang === 'th' ? selectedActivity.labelTh : selectedActivity.labelEn}
                          {customNote.trim() ? ` — ${customNote.trim()}` : ''}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Sleek Pastel Luxury Camera Shutter Dock */}
                  <div className="rounded-2xl border-2 border-[#EED3DC] bg-gradient-to-r from-[#FFF8FA] via-[#FFFDF9] to-[#F5F1FC] px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                    {camActive ? (
                      <button
                        type="button"
                        onClick={handleCaptureLiveFrame}
                        className="w-full sm:w-auto flex-1 flex items-center justify-center gap-3 rounded-2xl border-2 border-[#E8B8C6] bg-white hover:bg-[#FFF5F8] px-4 py-2 cursor-pointer shadow-[0_3px_0_#E6C0CC] active:translate-y-[1px] active:shadow-none transition-all group"
                      >
                        <span className="w-12 h-12 rounded-full border-[3px] border-[#F2C7D4] bg-white p-0.5 shadow-sm flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                          <span className="w-full h-full rounded-full bg-gradient-to-br from-[#C03E62] to-[#8A2945] flex items-center justify-center text-white">
                            <CameraLensIcon className="w-5 h-5" />
                          </span>
                        </span>
                        <span className="text-left">
                          <span className="block text-sm sm:text-base font-extrabold text-[#8A2945]">
                            {lang === 'th' ? 'กดชัตเตอร์ถ่ายภาพประทับเวลา' : 'Snap Timestamp Photo'}
                          </span>
                          <span className="block text-[11px] font-semibold text-[#7B695F]">
                            {barnhemFrameEnabled
                              ? lang === 'th'
                                ? 'ใส่กรอบ & ลายน้ำ Barnhem Nanny อัตโนมัติ'
                                : 'Auto Barnhem Nanny frame & watermark'
                              : lang === 'th'
                              ? 'บันทึกเวลาปัจจุบันลงในภาพ'
                              : 'Burn live timestamp onto photo'}
                          </span>
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void startCamera(facingMode)}
                        className="w-full sm:w-auto flex-1 flex items-center justify-center gap-3 rounded-2xl border-2 border-[#E8B8C6] bg-white hover:bg-[#FFF5F8] px-4 py-2 cursor-pointer shadow-[0_3px_0_#E6C0CC] active:translate-y-[1px] active:shadow-none transition-all group"
                      >
                        <span className="w-12 h-12 rounded-full border-[3px] border-[#F2C7D4] bg-white p-0.5 shadow-sm flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                          <span className="w-full h-full rounded-full bg-gradient-to-br from-[#3D322C] to-[#5E4E45] flex items-center justify-center text-white">
                            <CameraLensIcon className="w-5 h-5" />
                          </span>
                        </span>
                        <span className="text-left">
                          <span className="block text-sm font-extrabold text-[#3D322C]">
                            {lang === 'th' ? 'เปิดกล้องถ่ายภาพสด' : 'Open Live Camera'}
                          </span>
                          <span className="block text-[11px] font-semibold text-[#7B695F]">
                            {lang === 'th' ? 'พร้อมช่องมองภาพ Time Stamp' : 'Live Time Stamp Viewfinder'}
                          </span>
                        </span>
                      </button>
                    )}

                    <label className="w-full sm:w-auto min-h-[64px] rounded-2xl border-2 border-[#9AD8CC] bg-[#E8FAF6] hover:bg-[#D4F3EC] text-[#0F4C42] text-xs sm:text-sm font-extrabold px-4 py-2 flex items-center justify-center gap-2.5 cursor-pointer text-center transition-colors shadow-[0_3px_0_#BCE5DC] active:translate-y-[1px] active:shadow-none">
                      <span className="w-9 h-9 rounded-xl bg-white/85 border border-[#AEE3D8] flex items-center justify-center shrink-0">
                        <CameraLensIcon className="w-4 h-4 text-[#0F4C42]" />
                      </span>
                      <span className="text-left leading-tight">
                        <span className="block">
                          {lang === 'th' ? 'กล้องมือถือ / เลือกรูป' : 'Phone Camera / Upload'}
                        </span>
                        <span className="block text-[10px] font-semibold text-[#2A6F63]">
                          {lang === 'th' ? 'ถ่ายแล้วใส่กรอบให้อัตโนมัติ' : 'Auto-framed after selection'}
                        </span>
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {camActive && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setFacingMode((prev) => {
                              const next = prev === 'user' ? 'environment' : 'user';
                              setMirrorPreview(next === 'user');
                              return next;
                            })
                          }
                          className="min-h-[36px] rounded-xl border border-[#E5DAD0] bg-white hover:bg-[#FAF5EF] px-3 py-1.5 font-bold text-[#3D322C] cursor-pointer"
                        >
                          🔄{' '}
                          {facingMode === 'user'
                            ? lang === 'th'
                              ? 'สลับเป็นกล้องหลัง'
                              : 'Switch to Back Camera'
                            : lang === 'th'
                            ? 'สลับเป็นกล้องหน้า'
                            : 'Switch to Front Camera'}
                        </button>
                        {facingMode === 'user' && (
                          <button
                            type="button"
                            onClick={() => setMirrorPreview((v) => !v)}
                            className="min-h-[36px] rounded-xl border border-[#E5DAD0] bg-white hover:bg-[#FAF5EF] px-3 py-1.5 font-bold text-[#3D322C] cursor-pointer"
                          >
                            🪞{' '}
                            {mirrorPreview
                              ? lang === 'th'
                                ? 'กลับด้านกระจก: เปิด'
                                : 'Mirror: On'
                              : lang === 'th'
                              ? 'กลับด้านกระจก: ปิด'
                              : 'Mirror: Off'}
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="min-h-[36px] rounded-xl border border-[#F3B7C0] bg-[#FFF0F3] hover:bg-[#FFE0E7] px-3 py-1.5 font-bold text-[#8B1D36] cursor-pointer"
                      >
                        ⏹️ {lang === 'th' ? 'พักกล้อง' : 'Stop Camera'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'gallery' && (
            !isGalleryAccessible ? (
              <div className="rounded-2xl border-2 border-[#F3B7C0] bg-white p-6 max-w-md mx-auto space-y-4 text-center">
                <div className="text-4xl">🔐</div>
                <div>
                  <h4 className="text-base font-extrabold text-[#8B1D36]">
                    {lang === 'th'
                      ? 'สงวนสิทธิ์เฉพาะผู้สร้างและพนักงานเท่านั้น'
                      : 'Creator & Staff Only'}
                  </h4>
                  <p className="text-xs text-[#6E5C52] mt-1">
                    {lang === 'th'
                      ? 'กรอกรหัส PIN 4 หลักของพี่เลี้ยง ผู้จัดการ หรือผู้สร้าง เพื่อดูคลังภาพเช็คอินและส่งข้อมูลเข้า Google Sheet ค่ะ'
                      : 'Enter a 4-digit Staff, Manager, or Creator PIN to view check-in logs and sync to Google Sheet.'}
                  </p>
                </div>

                {pinGuard.isLocked && (
                  <div className="rounded-xl border border-[#EE9CAF] bg-[#FFE8ED] px-3 py-2 text-xs font-bold text-[#8B1D36] tabular-nums">
                    🔒 {formatPinLockoutMessage(pinGuard.remainingSec, lang)}
                  </div>
                )}

                <form onSubmit={handleUnlockGallery} className="space-y-3">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    disabled={pinGuard.isLocked}
                    value={galleryPinInput}
                    onChange={(e) =>
                      setGalleryPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    placeholder="••••"
                    className="w-full min-h-[48px] rounded-xl border-2 border-[#E5DAD0] bg-[#FFFDF9] px-4 text-center text-lg font-extrabold tracking-[0.45em] text-[#3D322C]"
                  />
                  <button
                    type="submit"
                    disabled={pinGuard.isLocked}
                    className="w-full min-h-[44px] rounded-xl bg-[#3D322C] hover:bg-[#261E1A] disabled:opacity-50 text-white text-sm font-extrabold cursor-pointer"
                  >
                    🔓 {lang === 'th' ? 'ปลดล็อกเข้าหน้าผู้สร้าง / พนักงาน' : 'Unlock Logs & Sheet'}
                  </button>
                </form>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Staff / Creator Google Sheet Controls */}
                <div className="rounded-2xl border border-[#8AD9CA] bg-[#F1FBF8] p-3.5 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-[#114A42]">
                        📊 {lang === 'th' ? 'การเชื่อมต่อ Google Sheet (TimestampCheckIns)' : 'Google Sheet Integration'}
                      </div>
                      <div className="text-[11px] text-[#2B5850] mt-0.5 truncate max-w-md">
                        {syncWebhookUrl?.trim()
                          ? lang === 'th'
                            ? `เชื่อมต่อลิงก์ Webhook แล้ว — ภาพใหม่ทุกภาพจะถูกส่งเข้าชีตอัตโนมัติค่ะ`
                            : 'Webhook active — new check-in photos auto-dispatch to your Google Sheet.'
                          : lang === 'th'
                          ? 'ยังไม่ได้ตั้งค่าลิงก์ Webhook (ตั้งค่าได้ที่หน้าโหมดผู้สร้าง)'
                          : 'No Google Sheet Webhook URL configured yet (set inside Creator Mode).'}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextToClipboard(GOOGLE_APPS_SCRIPT_TEMPLATE);
                          setShowAppsScriptBox((v) => !v);
                          onShowAlert({
                            icon: '📋',
                            title: ok
                              ? lang === 'th'
                                ? 'คัดลอกโค้ด Apps Script แล้ว!'
                                : 'Apps Script Copied!'
                              : 'Apps Script',
                            message:
                              lang === 'th'
                                ? 'นำไปวางใน Google Sheet > ส่วนขยาย > Apps Script และ Deploy เป็น Web App เพื่อให้บันทึกลงแท็บ TimestampCheckIns ได้ทันทีค่ะ'
                                : 'Paste into Google Sheet > Extensions > Apps Script and deploy as Web App.',
                            tone: 'mint',
                          });
                        }}
                        className="min-h-[34px] rounded-xl bg-[#114A42] hover:bg-[#0D3A34] text-white px-3 py-1 font-bold cursor-pointer"
                      >
                        📋 {lang === 'th' ? 'คัดลอกโค้ด Apps Script' : 'Copy Apps Script'}
                      </button>
                    </div>
                  </div>
                  {showAppsScriptBox && (
                    <pre className="rounded-xl bg-[#181412] text-[#F5EFE9] p-3 text-[10px] overflow-x-auto max-h-40">
                      {GOOGLE_APPS_SCRIPT_TEMPLATE}
                    </pre>
                  )}
                </div>

                {/* Filter Today vs All */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F3ECE4]">
                    <button
                      type="button"
                      onClick={() => setGalleryFilter('today')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer tabular-nums ${
                        galleryFilter === 'today'
                          ? 'bg-white text-[#163B59] shadow-2xs'
                          : 'text-[#6E5C52]'
                      }`}
                    >
                      {lang === 'th' ? `วันนี้ (${todayPhotos.length})` : `Today (${todayPhotos.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGalleryFilter('all')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer tabular-nums ${
                        galleryFilter === 'all'
                          ? 'bg-white text-[#163B59] shadow-2xs'
                          : 'text-[#6E5C52]'
                      }`}
                    >
                      {lang === 'th' ? `ทั้งหมด (${allPhotos.length})` : `All (${allPhotos.length})`}
                    </button>
                  </div>
                </div>

                {displayedGalleryPhotos.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#DFD2C3] bg-[#FAF6F0] p-8 text-center space-y-3">
                    <div className="text-4xl">📸</div>
                    <div className="text-sm font-bold text-[#3D322C]">
                      {lang === 'th'
                        ? 'ยังไม่มีภาพเช็คอินไทม์แสตมป์ในหมวดนี้ค่ะ'
                        : 'No timestamp check-in photos found.'}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {displayedGalleryPhotos.map((photo) => {
                      const timeStr = new Date(photo.capturedAt).toLocaleString('th-TH', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      return (
                        <div
                          key={photo.id}
                          className="rounded-2xl border border-[#E5DAD0] bg-white overflow-hidden flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => setLightboxPhoto(photo)}
                            className="relative aspect-video bg-[#181412] overflow-hidden cursor-pointer group"
                          >
                            <img
                              src={photo.imageBase64}
                              alt={photo.kidNickname}
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                            />
                          </button>
                          <div className="p-3 space-y-2 text-xs">
                            <div className="min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <div className="font-extrabold text-[#3D322C] truncate">
                                  {photo.kidNickname}{' '}
                                  {photo.activityLabel ? `· ${photo.activityLabel}` : ''}
                                </div>
                                {photo.compressedSizeKb && (
                                  <span className="rounded-md bg-[#E4F7F1] border border-[#BFE6DB] px-1.5 py-0.5 text-[10px] font-extrabold text-[#114A42] shrink-0 tabular-nums">
                                    🗜️ {photo.compressedSizeKb} KB
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#6E5C52] tabular-nums truncate">
                                ⏰ {timeStr} น.{photo.note ? ` · ${photo.note}` : ''}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={sendingImageFile}
                                onClick={() => {
                                  const caption = `📸 Barnhem Nanny Time Stamp\n${photo.kidNickname}${
                                    photo.activityLabel ? ` · ${photo.activityLabel}` : ''
                                  }\n⏰ ${timeStr} น.${photo.note ? `\n📝 ${photo.note}` : ''}`;
                                  void handleSendImageFile(
                                    photo.imageBase64,
                                    `barnhem_${photo.kidId}_${photo.dateKey}.jpg`,
                                    caption
                                  );
                                }}
                                className="min-h-[32px] rounded-lg border border-[#E8B8C6] bg-[#FFF0F4] hover:bg-[#FFE0E9] px-2.5 py-1 text-[11px] font-extrabold text-[#8A2945] cursor-pointer"
                              >
                                📤 {lang === 'th' ? 'ส่งไฟล์ภาพ' : 'Send File'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!syncWebhookUrl?.trim()) {
                                    onShowAlert({
                                      icon: '⚠️',
                                      title: lang === 'th' ? 'ยังไม่ได้ตั้งค่าลิงก์ Google Sheet' : 'No Webhook URL',
                                      message:
                                        lang === 'th'
                                          ? 'กรุณาตั้งค่าลิงก์ Web App URL ในโหมดผู้สร้างก่อนส่งค่ะ'
                                          : 'Configure Google Sheet Web App URL in Creator mode first.',
                                      tone: 'yellow',
                                    });
                                    return;
                                  }
                                  const ok = await postTimestampPhotoToGoogleSheet(
                                    syncWebhookUrl,
                                    photo,
                                    orgName
                                  );
                                  onShowAlert({
                                    icon: ok ? '📤✅' : '⚠️',
                                    title: ok
                                      ? lang === 'th'
                                        ? 'ส่งภาพเข้า Google Sheet แล้ว!'
                                        : 'Sent to Google Sheet!'
                                      : lang === 'th'
                                      ? 'ส่งไม่สำเร็จ'
                                      : 'Send Failed',
                                    message: `${photo.kidNickname} · ${timeStr}`,
                                    tone: ok ? 'mint' : 'pink',
                                  });
                                }}
                                className="min-h-[32px] rounded-lg border border-[#8AD9CA] bg-[#E8FAF6] hover:bg-[#D4F3EC] px-2.5 py-1 text-[11px] font-bold text-[#114A42] cursor-pointer"
                              >
                                📊 {lang === 'th' ? 'ส่งเข้า Sheet' : 'Send Sheet'}
                              </button>
                              <a
                                href={photo.imageBase64}
                                download={`barnhem_${photo.kidId}_${photo.dateKey}.jpg`}
                                className="min-h-[32px] rounded-lg border border-[#BEDBF0] bg-[#F5FAFF] hover:bg-[#E7F3FD] px-2.5 py-1 text-[11px] font-bold text-[#1B4A73] flex items-center"
                              >
                                ⬇️ {lang === 'th' ? 'โหลด JPG' : 'JPG'}
                              </a>
                              {onDeletePhoto && (
                                <button
                                  type="button"
                                  onClick={() => onDeletePhoto(photo.id)}
                                  title={lang === 'th' ? 'ลบภาพนี้' : 'Delete photo'}
                                  className="min-h-[32px] rounded-lg border border-[#F3B7C0] bg-[#FFF0F3] hover:bg-[#FFE0E7] px-2 text-[11px] font-bold text-[#8B1D36] cursor-pointer ml-auto"
                                >
                                  🗑️
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="max-w-3xl w-full rounded-2xl bg-[#181412] p-3 space-y-2.5 border border-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxPhoto.imageBase64}
              alt={lightboxPhoto.kidNickname}
              className="w-full max-h-[78dvh] object-contain rounded-xl"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white px-1">
              <span>
                {lightboxPhoto.kidNickname}
                {lightboxPhoto.activityLabel ? ` · ${lightboxPhoto.activityLabel}` : ''} ·{' '}
                {new Date(lightboxPhoto.capturedAt).toLocaleString('th-TH')}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={sendingImageFile}
                  onClick={() => {
                    const caption = `📸 Barnhem Nanny Time Stamp\n${lightboxPhoto.kidNickname}${
                      lightboxPhoto.activityLabel ? ` · ${lightboxPhoto.activityLabel}` : ''
                    }\n⏰ ${new Date(lightboxPhoto.capturedAt).toLocaleString('th-TH')}${
                      lightboxPhoto.note ? `\n📝 ${lightboxPhoto.note}` : ''
                    }`;
                    void handleSendImageFile(
                      lightboxPhoto.imageBase64,
                      `barnhem_${lightboxPhoto.kidId}_${lightboxPhoto.dateKey}.jpg`,
                      caption
                    );
                  }}
                  className="rounded-xl bg-[#A52F52] hover:bg-[#8A2945] px-3 py-1.5 font-bold text-white cursor-pointer"
                >
                  📤 {lang === 'th' ? 'ส่งไฟล์ภาพ' : 'Send File'}
                </button>
                <a
                  href={lightboxPhoto.imageBase64}
                  download={`barnhem_${lightboxPhoto.kidId}_${lightboxPhoto.dateKey}.jpg`}
                  className="rounded-xl bg-[#114A42] hover:bg-[#166055] px-3 py-1.5 font-bold text-white"
                >
                  ⬇️ {lang === 'th' ? 'ดาวน์โหลด JPG' : 'Download JPG'}
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className="rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 font-bold text-white cursor-pointer"
                >
                  ✕ {lang === 'th' ? 'ปิด' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
