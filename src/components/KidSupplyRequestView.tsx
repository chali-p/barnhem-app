import React, { useMemo, useRef, useState } from 'react';
import { uploadImageToSupabaseStorage } from '../services/supabaseStorage';
import {
  Language,
  Member,
  ModalAlertPayload,
  SupplyRequest,
} from '../types/barnhem';
import {
  formatPinAttemptsHint,
  formatPinLockoutMessage,
  usePinGuard,
} from '../utils/pinGuard';
import { getDateKey } from '../utils/timeRules';

interface KidSupplyRequestViewProps {
  orgName: string;
  kids: Member[];
  supplyRequests: SupplyRequest[];
  linkedKidMember: Member | null;
  now: Date;
  lang: Language;
  onSubmitSupplyRequest: (req: SupplyRequest) => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
  onBackHome: () => void;
}

type CompressionPreset = 'compact' | 'readable';

interface CompressedReceiptResult {
  dataUrl: string;
  originalKb: number;
  compressedKb: number;
}

const CATEGORY_LABEL_TH: Record<SupplyRequest['category'], string> = {
  hygiene: '🪥 ของใช้ส่วนตัว',
  study: '✏️ อุปกรณ์การเรียน',
  uniform: '👔 ชุดนักเรียน / รองเท้า',
  other: '📦 อื่นๆ',
};

const RECEIPT_CATEGORY_LABEL_TH: Record<SupplyRequest['category'], string> = {
  study: '✏️ อุปกรณ์การเรียน',
  hygiene: '🪥 ของใช้ส่วนตัว',
  uniform: '👔 ชุด/รองเท้า',
  other: '🧾 บิล/ค่าใช้จ่ายอื่นๆ',
};

function formatKb(kb?: number): string {
  if (!kb || kb <= 0) return '';
  if (kb >= 1024) return `${(kb / 1024).toFixed(2)} MB`;
  return `${kb} KB`;
}

function formatReceiptDateTh(dateStr?: string, lang: Language = 'th'): string {
  if (!dateStr) return '-';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

async function compressReceiptImageFile(
  file: File,
  preset: CompressionPreset
): Promise<CompressedReceiptResult> {
  const originalKb = Math.max(1, Math.round(file.size / 1024));
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image format'));
    image.src = rawDataUrl;
  });

  const maxDim = preset === 'compact' ? 760 : 1080;
  const srcW = img.width || maxDim;
  const srcH = img.height || maxDim;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const targetW = Math.max(240, Math.round(srcW * scale));
  const targetH = Math.max(240, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas not supported');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let quality = preset === 'compact' ? 0.62 : 0.74;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  const estimateKb = (uri: string) => Math.max(1, Math.round((uri.length * 0.75) / 1024));

  // Keep payload compact for Firestore (max ~190 KB)
  let compressedKb = estimateKb(dataUrl);
  while (compressedKb > 190 && quality > 0.36) {
    quality = Number((quality - 0.1).toFixed(2));
    dataUrl = canvas.toDataURL('image/jpeg', quality);
    compressedKb = estimateKb(dataUrl);
  }

  return { dataUrl, originalKb, compressedKb };
}

export const KidSupplyRequestView: React.FC<KidSupplyRequestViewProps> = ({
  orgName,
  kids,
  supplyRequests,
  linkedKidMember,
  now,
  lang,
  onSubmitSupplyRequest,
  onShowAlert,
  onBackHome,
}) => {
  const pinGuard = usePinGuard('pin0005_supply_request');
  const [verifiedKidId, setVerifiedKidId] = useState<string | null>(
    linkedKidMember?.id ?? null
  );
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);

  // Active workspace box: Supply Request vs Yellow Receipt Folder
  const [activeFolderTab, setActiveFolderTab] = useState<'supply' | 'receipt'>('supply');

  // Supply Request Form State
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<SupplyRequest['category']>('hygiene');
  const [urgency, setUrgency] = useState<SupplyRequest['urgency']>('normal');
  const [note, setNote] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SupplyRequest['status']>('all');
  const [onlyMine, setOnlyMine] = useState(false);

  // Yellow Receipt Folder Form State
  const receiptFileInputRef = useRef<HTMLInputElement | null>(null);
  const [receiptTitle, setReceiptTitle] = useState('');
  const [receiptCategory, setReceiptCategory] = useState<SupplyRequest['category']>('study');
  const [receiptDate, setReceiptDate] = useState<string>(() => getDateKey(now));
  const [receiptAmount, setReceiptAmount] = useState<string>('');
  const [receiptNote, setReceiptNote] = useState('');
  const [compressionPreset, setCompressionPreset] = useState<CompressionPreset>('compact');
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [receiptPhotoBase64, setReceiptPhotoBase64] = useState<string | undefined>(undefined);
  const [receiptOriginalKb, setReceiptOriginalKb] = useState<number | undefined>(undefined);
  const [receiptCompressedKb, setReceiptCompressedKb] = useState<number | undefined>(undefined);
  const [receiptSearch, setReceiptSearch] = useState('');
  const [receiptStatusFilter, setReceiptStatusFilter] = useState<'all' | SupplyRequest['status']>('all');
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  const verifiedKid = useMemo(
    () => kids.find((k) => k.id === verifiedKidId) ?? null,
    [kids, verifiedKidId]
  );

  const supplyOnlyList = useMemo(
    () => supplyRequests.filter((r) => r.entryType !== 'receipt'),
    [supplyRequests]
  );

  const receiptList = useMemo(
    () => supplyRequests.filter((r) => r.entryType === 'receipt'),
    [supplyRequests]
  );

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let delivered = 0;
    for (const r of supplyOnlyList) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'approved') approved += 1;
      else if (r.status === 'delivered') delivered += 1;
    }
    return { total: supplyOnlyList.length, pending, approved, delivered };
  }, [supplyOnlyList]);

  const receiptCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let delivered = 0;
    let totalAmount = 0;
    for (const r of receiptList) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'approved') approved += 1;
      else if (r.status === 'delivered') delivered += 1;
      if (typeof r.receiptAmountThb === 'number' && Number.isFinite(r.receiptAmountThb)) {
        totalAmount += r.receiptAmountThb;
      }
    }
    return { total: receiptList.length, pending, approved, delivered, totalAmount };
  }, [receiptList]);

  const filteredRequests = useMemo(() => {
    return supplyOnlyList.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (onlyMine && verifiedKid && r.kidId !== verifiedKid.id) return false;
      return true;
    });
  }, [supplyOnlyList, statusFilter, onlyMine, verifiedKid]);

  const filteredReceipts = useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    return receiptList.filter((r) => {
      if (receiptStatusFilter !== 'all' && r.status !== receiptStatusFilter) return false;
      if (onlyMine && verifiedKid && r.kidId !== verifiedKid.id) return false;
      if (!q) return true;
      return (
        r.itemName.toLowerCase().includes(q) ||
        r.kidNickname.toLowerCase().includes(q) ||
        (r.note ?? '').toLowerCase().includes(q) ||
        (r.receiptDate ?? '').includes(q)
      );
    });
  }, [receiptList, receiptStatusFilter, onlyMine, verifiedKid, receiptSearch]);

  const verifyKidPin = (rawPin: string) => {
    const clean = rawPin.trim();
    if (pinGuard.isLocked) {
      onShowAlert({
        icon: '🔒',
        title: lang === 'th' ? 'ล็อกชั่วคราว 30 วินาที' : 'Temporarily Locked',
        message: formatPinLockoutMessage(pinGuard.remainingSec, lang),
        tone: 'pink',
      });
      return;
    }
    if (!/^\d{4}$/.test(clean)) {
      onShowAlert({
        icon: '🔑',
        title: lang === 'th' ? 'กรุณากรอก PIN น้อง 4 หลัก' : 'Enter 4-Digit Kid PIN',
        message:
          lang === 'th'
            ? 'กรอกรหัส PIN ประจำตัวน้อง 4 หลัก เพื่อยืนยันชื่อผู้ส่งรายการค่ะ'
            : 'Please enter your 4-digit kid PIN to verify your identity.',
        tone: 'blue',
      });
      return;
    }
    const matched = kids.find((k) => k.pin.trim() === clean);
    if (!matched) {
      const res = pinGuard.recordFailure();
      setPinInput('');
      onShowAlert({
        icon: res.lockedNow ? '🔒' : '🔐',
        title: res.lockedNow
          ? lang === 'th'
            ? 'ล็อกชั่วคราว 30 วินาที'
            : 'Locked for 30s'
          : lang === 'th'
          ? 'ไม่พบรหัส PIN ของน้อง'
          : 'Kid PIN Not Found',
        message: res.lockedNow
          ? formatPinLockoutMessage(res.lockSec, lang)
          : `${
              lang === 'th'
                ? 'กรุณาตรวจสอบรหัส PIN 4 หลักของน้องอีกครั้งค่ะ'
                : 'Please check your 4-digit kid PIN.'
            }\n${formatPinAttemptsHint(res.attemptsRemaining, lang)}`,
        tone: 'pink',
      });
      return;
    }
    pinGuard.recordSuccess();
    setVerifiedKidId(matched.id);
    setPinInput('');
  };

  const handleSubmitSupply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedKid) {
      onShowAlert({
        icon: '🔐',
        title: lang === 'th' ? 'กรุณายืนยันรหัส PIN น้องก่อนค่ะ' : 'Verify Kid PIN First',
        message:
          lang === 'th'
            ? 'กรอกรหัส PIN 4 หลักของน้องในช่องยืนยันตัวตน เพื่อระบุชื่อผู้ขอเบิกค่ะ'
            : 'Enter your 4-digit kid PIN above so staff know who needs the item.',
        tone: 'blue',
      });
      return;
    }
    if (!itemName.trim()) {
      onShowAlert({
        icon: '📦',
        title: lang === 'th' ? 'กรุณาระบุชื่อสิ่งของที่ขอเบิก' : 'Item Name Required',
        message:
          lang === 'th'
            ? 'เช่น แปรงสีฟัน ยาสีฟัน สมุด ปากกา ถุงเท้า'
            : 'Please enter the item you need.',
        tone: 'yellow',
      });
      return;
    }

    onSubmitSupplyRequest({
      id: `sup_${Date.now()}`,
      entryType: 'supply',
      kidId: verifiedKid.id,
      kidNickname: verifiedKid.nickname,
      itemName: itemName.trim(),
      category,
      urgency,
      note: note.trim() || '-',
      status: 'pending',
      createdAt: now.toISOString(),
    });
    setItemName('');
    setNote('');
    setUrgency('normal');
    onShowAlert({
      icon: '📦✨',
      title: lang === 'th' ? 'ส่งคำขอเบิกของใช้แล้ว!' : 'Supply Request Sent!',
      message:
        lang === 'th'
          ? `บันทึกคำขอของน้อง${verifiedKid.nickname} ส่งถึงพี่เลี้ยงและผู้จัดการเรียบร้อย รอติดตามสถานะด้านล่างได้เลยค่ะ`
          : `Request from ${verifiedKid.nickname} sent to caretakers.`,
      tone: 'mint',
    });
  };

  const handleReceiptPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompressingPhoto(true);
    try {
      const compressed = await compressReceiptImageFile(file, compressionPreset);
      setReceiptPhotoBase64(compressed.dataUrl);
      setReceiptOriginalKb(compressed.originalKb);
      setReceiptCompressedKb(compressed.compressedKb);
    } catch {
      onShowAlert({
        icon: '🖼️',
        title: lang === 'th' ? 'ไม่สามารถอ่านไฟล์รูปภาพได้' : 'Could Not Process Image',
        message:
          lang === 'th'
            ? 'กรุณาเลือกรูปภาพใบเสร็จ (JPG / PNG) อีกครั้งค่ะ'
            : 'Please choose a valid JPG or PNG receipt photo.',
        tone: 'pink',
      });
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedKid) {
      onShowAlert({
        icon: '🔐',
        title: lang === 'th' ? 'กรุณายืนยันรหัส PIN น้องก่อนค่ะ' : 'Verify Kid PIN First',
        message:
          lang === 'th'
            ? 'กรอกรหัส PIN 4 หลักของน้องด้านบน เพื่อระบุเจ้าของใบเสร็จก่อนหย่อนเข้าแฟ้มเหลืองค่ะ'
            : 'Enter your 4-digit kid PIN first.',
        tone: 'yellow',
      });
      return;
    }
    if (!receiptTitle.trim()) {
      onShowAlert({
        icon: '🧾',
        title: lang === 'th' ? 'กรุณาเขียนรายละเอียดว่าใบเสร็จอะไร' : 'Receipt Details Required',
        message:
          lang === 'th'
            ? 'เช่น ใบเสร็จซื้อสมุด-ปากกา / ค่าอุปกรณ์โครงงาน / ค่ายาแก้ไข้'
            : 'Please describe what this receipt is for.',
        tone: 'yellow',
      });
      return;
    }
    if (!receiptDate) {
      onShowAlert({
        icon: '📅',
        title: lang === 'th' ? 'กรุณาเลือกวันที่ในใบเสร็จ' : 'Receipt Date Required',
        message:
          lang === 'th'
            ? 'เลือกวันที่ตามหน้าใบเสร็จด้วยค่ะ'
            : 'Please select the date on the receipt.',
        tone: 'yellow',
      });
      return;
    }
    if (!receiptPhotoBase64) {
      onShowAlert({
        icon: '📷',
        title: lang === 'th' ? 'กรุณาแนบภาพใบเสร็จค่ะ' : 'Receipt Photo Required',
        message:
          lang === 'th'
            ? 'กดปุ่ม "ถ่ายภาพ / เลือกรูปใบเสร็จ" ระบบจะย่อขนาดไฟล์ให้อัตโนมัติก่อนส่งค่ะ'
            : 'Please attach a receipt photo (it will be compressed automatically).',
        tone: 'yellow',
      });
      return;
    }

    const parsedAmount = Number(receiptAmount);
    const validAmount =
      receiptAmount.trim() !== '' && Number.isFinite(parsedAmount) && parsedAmount > 0
        ? Math.round(parsedAmount * 100) / 100
        : undefined;

    setCompressingPhoto(true);
    const uploadRes = await uploadImageToSupabaseStorage(
      receiptPhotoBase64,
      'receipts',
      `receipt_${verifiedKid.id}`
    );
    setCompressingPhoto(false);

    onSubmitSupplyRequest({
      id: `rcpt_${Date.now()}`,
      entryType: 'receipt',
      kidId: verifiedKid.id,
      kidNickname: verifiedKid.nickname,
      itemName: receiptTitle.trim(),
      category: receiptCategory,
      urgency: 'normal',
      note: receiptNote.trim() || '-',
      receiptDate,
      receiptAmountThb: validAmount,
      receiptPhotoBase64: uploadRes.publicUrl,
      receiptFileSizeKb: receiptCompressedKb,
      receiptOriginalSizeKb: receiptOriginalKb,
      status: 'pending',
      createdAt: now.toISOString(),
    });

    setReceiptTitle('');
    setReceiptAmount('');
    setReceiptNote('');
    setReceiptPhotoBase64(undefined);
    setReceiptOriginalKb(undefined);
    setReceiptCompressedKb(undefined);

    if (!uploadRes.uploadedToStorage && uploadRes.error) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'อัปโหลดรูปเข้า Storage ไม่สำเร็จ (สำรองในฐานข้อมูลแทน)' : 'Storage Upload Failed',
        message: uploadRes.error,
        tone: 'pink',
      });
      return;
    }

    onShowAlert({
      icon: '🗂️✨',
      title: lang === 'th' ? 'หย่อนใบเสร็จเข้าแฟ้มเหลืองแล้ว!' : 'Receipt Saved to Folder!',
      message:
        lang === 'th'
          ? `บันทึกใบเสร็จของน้อง${verifiedKid.nickname} (วันที่ ${formatReceiptDateTh(
              receiptDate,
              'th'
            )}) เข้าแฟ้มและอัปโหลดไฟล์ขึ้น Supabase Storage เรียบร้อยค่ะ`
          : `Saved receipt from ${verifiedKid.nickname} into the yellow folder.`,
      tone: 'yellow',
    });
  };

  const renderPinVerifyBox = (accentBorder: string, accentBtn: string) => {
    if (verifiedKid) {
      return (
        <div className="rounded-2xl border border-[#A5DDD3] bg-white px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xl shrink-0">{verifiedKid.emoji}</span>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-[#1D5A50]">
                🔓 {lang === 'th' ? 'ยืนยันตัวตนแล้ว' : 'Verified Kid'}
              </div>
              <div className="text-xs font-extrabold text-[#3D322C] truncate">
                น้อง{verifiedKid.nickname} ({verifiedKid.fullName})
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setVerifiedKidId(null);
              setOnlyMine(false);
              setPinInput('');
            }}
            className={`rounded-xl border ${accentBorder} bg-[#FFFDF9] hover:bg-[#F5F5F5] px-2.5 py-1 text-[11px] font-bold text-[#3D322C] cursor-pointer shrink-0`}
          >
            🔄 {lang === 'th' ? 'สลับคน' : 'Switch'}
          </button>
        </div>
      );
    }

    return (
      <div className={`rounded-2xl border ${accentBorder} bg-white p-3 space-y-1.5`}>
        <div className="text-xs font-bold text-[#3D322C]">
          🔐 {lang === 'th' ? 'ยืนยันรหัส PIN น้อง 4 หลักก่อนส่งรายการ' : 'Enter 4-Digit Kid PIN'}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            maxLength={4}
            disabled={pinGuard.isLocked}
            value={pinInput}
            onChange={(e) => {
              const val = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPinInput(val);
              if (val.length === 4) {
                verifyKidPin(val);
              }
            }}
            placeholder={
              pinGuard.isLocked
                ? `🔒 รอ ${pinGuard.remainingSec}s`
                : lang === 'th'
                ? 'รหัส PIN น้อง 4 หลัก...'
                : '4-digit Kid PIN...'
            }
            className={`flex-1 min-w-0 rounded-xl border ${accentBorder} bg-[#FFFDF9] px-3 py-2 text-xs font-bold text-[#3D322C] focus:outline-none`}
          />
          <button
            type="button"
            onClick={() => setShowPin((s) => !s)}
            className="rounded-xl border border-[#EBD8C3] bg-white px-2.5 py-2 text-xs cursor-pointer"
          >
            {showPin ? '🙈' : '👁️'}
          </button>
          <button
            type="button"
            disabled={pinGuard.isLocked}
            onClick={() => verifyKidPin(pinInput)}
            className={`rounded-xl ${accentBtn} disabled:opacity-50 text-white px-3 py-2 text-xs font-bold cursor-pointer`}
          >
            {lang === 'th' ? 'ยืนยัน' : 'OK'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Header Card */}
      <section className="rounded-[28px] border-2 border-[#BEDBF0] bg-[#FFFDF9] p-5 sm:p-6 pastel-shadow space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#BEDBF0] bg-[#EDF6FF] px-3 py-1 text-xs font-extrabold text-[#1D4D73]">
              <span>🔑 PIN 0005</span>
              <span>·</span>
              <span>{orgName}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#3D322C]">
              📦 {lang === 'th' ? 'ขอเบิกของใช้ & แฟ้มเหลืองส่งใบเสร็จ' : 'Supply Requests & Yellow Receipt Folder'}
            </h1>
            <p className="text-xs sm:text-sm text-[#6E5C52]">
              {lang === 'th'
                ? 'เลือกส่งคำขอเบิกของใช้ใหม่ หรือเปิดแฟ้มเหลืองด้านข้างเพื่อแนบรูปใบเสร็จ (ระบบย่อขนาดไฟล์ให้อัตโนมัติค่ะ)'
                : 'Submit supply requests or drop compressed receipt photos into the yellow receipt folder.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[42px] rounded-2xl border border-[#EBD8C3] bg-white hover:bg-[#FADADD]/40 px-4 py-2 text-xs sm:text-sm font-bold text-[#3D322C] cursor-pointer whitespace-nowrap"
          >
            ← {lang === 'th' ? 'ออก / กลับหน้าแรก' : 'Back Home'}
          </button>
        </div>

        {/* Two Side-by-Side Workspace Boxes: 1) Supply Request Box + 2) Yellow Manila Receipt Folder Box */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          {/* Left Box: ใบเสนอเบิกของ */}
          <button
            type="button"
            onClick={() => setActiveFolderTab('supply')}
            className={`group text-left rounded-[22px] border-2 p-4 transition-all cursor-pointer relative ${
              activeFolderTab === 'supply'
                ? 'border-[#5CA4DA] bg-gradient-to-br from-[#EFF7FF] to-[#DFEEFF] shadow-md ring-2 ring-[#BEDBF0]'
                : 'border-[#D5E6F5] bg-[#F8FBFF] hover:border-[#94C4E8] opacity-90'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-12 w-12 rounded-2xl bg-white border border-[#BEDBF0] flex items-center justify-center text-2xl shrink-0 shadow-xs">
                  📦
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold text-[#1D4D73] flex items-center gap-1.5">
                    <span>{lang === 'th' ? 'ใบเสนอเบิกของ' : 'Supply Requisition'}</span>
                    {activeFolderTab === 'supply' && (
                      <span className="rounded-md bg-[#1D4D73] text-white px-1.5 py-0.5 text-[10px]">
                        {lang === 'th' ? 'กำลังเปิดดู' : 'Active'}
                      </span>
                    )}
                  </div>
                  <div className="text-base font-extrabold text-[#1E3A5F] truncate">
                    {lang === 'th' ? 'ขอเบิกของใช้จำเป็น & อุปกรณ์เรียน' : 'New Supply Request'}
                  </div>
                </div>
              </div>
              <span className="rounded-xl bg-white border border-[#BEDBF0] px-2.5 py-1 text-xs font-extrabold text-[#1D4D73] tabular-nums shrink-0">
                {counts.total} รายการ
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold">
              <span className="rounded-lg bg-white/90 border border-[#D5E6F5] px-2.5 py-1 text-[#6E5C52] tabular-nums">
                ⏳ รอตรวจ {counts.pending}
              </span>
              <span className="rounded-lg bg-[#FFFBEB] border border-[#F0D999] px-2.5 py-1 text-[#7A5411] tabular-nums">
                👍 อนุมัติ {counts.approved}
              </span>
              <span className="rounded-lg bg-[#EFFAF7] border border-[#A5DDD3] px-2.5 py-1 text-[#1D5A50] tabular-nums">
                🎉 รับของแล้ว {counts.delivered}
              </span>
            </div>
          </button>

          {/* Right Box: กล่องแฟ้มเหลืองส่งใบเสร็จ (Styled like a Yellow Manila Folder!) */}
          <button
            type="button"
            onClick={() => setActiveFolderTab('receipt')}
            className="group text-left cursor-pointer relative pt-3 focus:outline-none"
          >
            {/* Manila Folder Top Tab */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-t-2xl border-2 border-b-0 px-3.5 py-1 text-[11px] font-extrabold transition-colors ${
                activeFolderTab === 'receipt'
                  ? 'border-[#D9A926] bg-[#FFE373] text-[#5C4100]'
                  : 'border-[#E6C75A] bg-[#FFF0A6] text-[#6B4E08] group-hover:bg-[#FFE373]'
              }`}
            >
              <span>📁</span>
              <span>{lang === 'th' ? 'แฟ้มส่งใบเสร็จ' : 'Receipt Folder'}</span>
              {activeFolderTab === 'receipt' && (
                <span className="rounded bg-[#785300] text-white px-1.5 py-0.5 text-[9px]">
                  {lang === 'th' ? 'กำลังเปิดแฟ้ม' : 'Open'}
                </span>
              )}
            </div>

            {/* Manila Folder Body */}
            <div
              className={`rounded-b-[22px] rounded-tr-[22px] border-2 p-4 transition-all ${
                activeFolderTab === 'receipt'
                  ? 'border-[#D9A926] bg-gradient-to-br from-[#FFF9D2] via-[#FFF0A8] to-[#FFE169] shadow-md ring-2 ring-[#F7DC79]'
                  : 'border-[#E6C75A] bg-gradient-to-br from-[#FFFBEB] via-[#FFF4BD] to-[#FFE98F] hover:border-[#D9A926]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-12 w-12 rounded-2xl bg-[#FFFDF5] border-2 border-[#E6C75A] flex items-center justify-center text-2xl shrink-0 shadow-xs">
                    🗂️
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-[#7A5400]">
                      {lang === 'th' ? 'กล่องแฟ้มเหลือง · แนบบิล/ใบเสร็จ' : 'Yellow Folder · Receipts'}
                    </div>
                    <div className="text-base font-extrabold text-[#4A3400] truncate">
                      {lang === 'th' ? 'ส่งรูปใบเสร็จ & ย่อไฟล์อัตโนมัติ' : 'Submit Receipt Photos'}
                    </div>
                  </div>
                </div>
                <span className="rounded-xl bg-[#FFFDF5] border border-[#DFB938] px-2.5 py-1 text-xs font-extrabold text-[#6E4D00] tabular-nums shrink-0">
                  {receiptCounts.total} ใบ
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold">
                <span className="rounded-lg bg-[#FFFDF5]/95 border border-[#EAD06C] px-2.5 py-1 text-[#7A5400] tabular-nums">
                  ⏳ รอตรวจ {receiptCounts.pending}
                </span>
                <span className="rounded-lg bg-[#FFFDF5]/95 border border-[#A5DDD3] px-2.5 py-1 text-[#1D5A50] tabular-nums">
                  ✅ ตรวจแล้ว {receiptCounts.approved + receiptCounts.delivered}
                </span>
                {receiptCounts.totalAmount > 0 && (
                  <span className="rounded-lg bg-[#FFFDF5]/95 border border-[#EAD06C] px-2.5 py-1 text-[#5C4100] tabular-nums">
                    💰 รวม {receiptCounts.totalAmount.toLocaleString()} ฿
                  </span>
                )}
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* TAB 1: SUPPLY REQUEST WORKSPACE */}
      {activeFolderTab === 'supply' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Kid PIN Verify + Submit Form */}
          <section className="lg:col-span-5 rounded-[24px] border-2 border-[#BEDBF0] bg-[#F5FAFE] p-5 space-y-3.5 h-fit pastel-shadow">
            <div className="font-extrabold text-base text-[#1D4D73]">
              ✍️ {lang === 'th' ? 'ส่งคำขอเบิกของใช้ใหม่' : 'New Supply Request'}
            </div>

            {renderPinVerifyBox('border-[#BEDBF0]', 'bg-[#1D4D73] hover:bg-[#163C5A]')}

            <form onSubmit={handleSubmitSupply} className="space-y-2.5">
              <div>
                <label className="block text-xs font-bold text-[#3D322C] mb-1">
                  {lang === 'th' ? 'สิ่งของที่ขอเบิก *' : 'Item Name *'}
                </label>
                <input
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder={
                    lang === 'th'
                      ? 'เช่น แปรงสีฟัน สบู่ สมุด ปากกา ถุงเท้า...'
                      : 'e.g. Toothbrush, Notebook, Pens...'
                  }
                  className="w-full rounded-xl border border-[#BEDBF0] bg-white px-3 py-2 text-sm text-[#3D322C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#3D322C] mb-1">
                  {lang === 'th' ? 'หมวดหมู่' : 'Category'}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupplyRequest['category'])}
                  className="w-full rounded-xl border border-[#BEDBF0] bg-white px-3 py-2 text-xs font-bold text-[#3D322C]"
                >
                  <option value="hygiene">🪥 ของใช้ส่วนตัว (สบู่ / ยาสีฟัน / แชมพู)</option>
                  <option value="study">✏️ อุปกรณ์การเรียน (สมุด / ปากกา / สี)</option>
                  <option value="uniform">👔 ชุดนักเรียน / ถุงเท้า / รองเท้า</option>
                  <option value="other">📦 อื่นๆ</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setUrgency((u) => (u === 'normal' ? 'urgent' : 'normal'))
                  }
                  className={`rounded-xl px-3 py-2 text-xs font-bold border cursor-pointer shrink-0 ${
                    urgency === 'urgent'
                      ? 'bg-[#FADADD] border-[#E66C84] text-[#6B2D39]'
                      : 'bg-white border-[#BEDBF0] text-[#5E4E45]'
                  }`}
                >
                  {urgency === 'urgent' ? '🚨 ด่วนมาก (หมดแล้ว)' : '⏳ ปกติ'}
                </button>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={lang === 'th' ? 'หมายเหตุเพิ่มเติม (เช่น ไซส์/สี)...' : 'Note (optional)...'}
                  className="flex-1 min-w-0 rounded-xl border border-[#BEDBF0] bg-white px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-2xl bg-[#3D322C] hover:bg-[#2A221E] text-white text-sm font-extrabold cursor-pointer"
              >
                📤 {lang === 'th' ? 'ส่งคำขอเบิกถึงพี่เลี้ยง' : 'Submit Supply Request'}
              </button>
            </form>
          </section>

          {/* Right: All Requests List */}
          <section className="lg:col-span-7 rounded-[24px] border-2 border-[#EBD8C3] bg-white p-5 space-y-3 pastel-shadow">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-base text-[#3D322C]">
                📋 {lang === 'th' ? 'รายการขอเบิกของใช้ทั้งหมด' : 'All Supply Requests'} ({filteredRequests.length})
              </div>

              {verifiedKid && (
                <button
                  type="button"
                  onClick={() => setOnlyMine((v) => !v)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    onlyMine
                      ? 'border-[#3D322C] bg-[#3D322C] text-white'
                      : 'border-[#EBD8C3] bg-[#FFFDF9] text-[#5E4E45]'
                  }`}
                >
                  {onlyMine
                    ? `✓ เฉพาะของน้อง${verifiedKid.nickname}`
                    : `ดูเฉพาะของน้อง${verifiedKid.nickname}`}
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', labelTh: 'ทั้งหมด', labelEn: 'All' },
                  { id: 'pending', labelTh: '⏳ รอตรวจ', labelEn: 'Pending' },
                  { id: 'approved', labelTh: '👍 อนุมัติแล้ว', labelEn: 'Approved' },
                  { id: 'delivered', labelTh: '🎉 ส่งมอบแล้ว', labelEn: 'Delivered' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold border cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-[#FFF5BA] border-[#E0C76B] text-[#3D322C]'
                      : 'bg-[#FFFDF9] border-[#EBD8C3] text-[#6E5C52]'
                  }`}
                >
                  {lang === 'th' ? tab.labelTh : tab.labelEn}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-0.5">
              {filteredRequests.length === 0 ? (
                <p className="text-sm text-[#7B695F] text-center py-8">
                  {lang === 'th' ? 'ยังไม่มีรายการขอเบิกในหมวดนี้ค่ะ' : 'No supply requests in this filter.'}
                </p>
              ) : (
                filteredRequests.map((req) => (
                  <div
                    key={req.id}
                    className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
                      verifiedKid && req.kidId === verifiedKid.id
                        ? 'border-[#96C3E6] bg-[#F5FAFE]'
                        : 'border-[#EBD8C3] bg-[#FFFDF9]'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="font-extrabold text-sm text-[#3D322C]">
                        {req.urgency === 'urgent' ? '🚨 ' : '📦 '}
                        น้อง{req.kidNickname} ขอเบิก: {req.itemName}
                      </div>
                      <div className="text-[#6E5C52]">
                        {CATEGORY_LABEL_TH[req.category]} · หมายเหตุ: {req.note || '-'}
                      </div>
                      <div className="text-[11px] text-[#7B695F] tabular-nums">
                        🕒{' '}
                        {new Date(req.createdAt).toLocaleString(
                          lang === 'th' ? 'th-TH' : 'en-US',
                          { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
                        )}
                        {req.approvedBy ? ` · ผู้ดำเนินการ: ${req.approvedBy}` : ''}
                      </div>
                    </div>
                    <span
                      className={`rounded-xl px-3 py-1.5 font-extrabold shrink-0 ${
                        req.status === 'delivered'
                          ? 'bg-[#D4F0F0] text-[#1D5A50]'
                          : req.status === 'approved'
                          ? 'bg-[#FFF5BA] text-[#6B5412]'
                          : 'bg-[#F4ECE4] text-[#5E4E45]'
                      }`}
                    >
                      {req.status === 'delivered'
                        ? '🎉 ส่งมอบแล้ว'
                        : req.status === 'approved'
                        ? '👍 อนุมัติแล้ว รอจัดส่ง'
                        : '⏳ รอตรวจ'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: YELLOW MANILA RECEIPT FOLDER WORKSPACE */}
      {activeFolderTab === 'receipt' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Yellow Receipt Drop Form */}
          <section className="lg:col-span-5 relative pt-3 h-fit">
            {/* Folder Tab */}
            <div className="inline-flex items-center gap-1.5 rounded-t-2xl border-2 border-b-0 border-[#D9A926] bg-[#FFE373] px-4 py-1 text-xs font-extrabold text-[#5C4100]">
              <span>📁</span>
              <span>{lang === 'th' ? 'หย่อนใบเสร็จเข้าแฟ้ม' : 'Drop Receipt'}</span>
            </div>

            <div className="rounded-b-[24px] rounded-tr-[24px] border-2 border-[#D9A926] bg-gradient-to-br from-[#FFFBEB] via-[#FFF5BF] to-[#FFEA8C] p-5 space-y-3.5 pastel-shadow">
              <div>
                <div className="font-extrabold text-base text-[#4A3400] flex items-center gap-2">
                  <span>🗂️</span>
                  <span>{lang === 'th' ? 'กล่องแฟ้มเหลือง: ส่งใบเสร็จ' : 'Yellow Receipt Folder'}</span>
                </div>
                <p className="text-[11px] font-semibold text-[#7A5400] mt-0.5">
                  {lang === 'th'
                    ? 'เขียนรายละเอียด วันที่ และแนบภาพใบเสร็จ ระบบจะย่อขนาดไฟล์ให้เล็กลงอัตโนมัติค่ะ'
                    : 'Enter details, date, and attach a photo. Images are auto-compressed.'}
                </p>
              </div>

              {renderPinVerifyBox('border-[#DFB938]', 'bg-[#7A5400] hover:bg-[#5E4100]')}

              <form onSubmit={handleSubmitReceipt} className="space-y-3">
                {/* Category chips */}
                <div>
                  <label className="block text-xs font-bold text-[#4A3400] mb-1">
                    {lang === 'th' ? 'หมวดหมู่ใบเสร็จ' : 'Receipt Category'}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'study', label: '✏️ อุปกรณ์การเรียน' },
                        { id: 'hygiene', label: '🪥 ของใช้ส่วนตัว' },
                        { id: 'uniform', label: '👔 ชุด / รองเท้า' },
                        { id: 'other', label: '🧾 บิลอื่นๆ' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setReceiptCategory(opt.id)}
                        className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold text-left cursor-pointer transition-colors ${
                          receiptCategory === opt.id
                            ? 'border-[#7A5400] bg-[#7A5400] text-white'
                            : 'border-[#E6C75A] bg-[#FFFDF5] text-[#5C4100] hover:bg-[#FFF8DB]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Receipt Details */}
                <div>
                  <label className="block text-xs font-bold text-[#4A3400] mb-1">
                    {lang === 'th' ? 'ใบเสร็จอะไร / รายละเอียด *' : 'What is this receipt for? *'}
                  </label>
                  <input
                    type="text"
                    value={receiptTitle}
                    onChange={(e) => setReceiptTitle(e.target.value)}
                    placeholder={
                      lang === 'th'
                        ? 'เช่น ใบเสร็จซื้อสมุด-ปากกา / ค่าอุปกรณ์โครงงาน / ค่ายา...'
                        : 'e.g. Notebooks & pens from store...'
                    }
                    className="w-full rounded-xl border border-[#DFB938] bg-[#FFFDF7] px-3 py-2 text-sm font-semibold text-[#3D322C]"
                  />
                </div>

                {/* Date + Amount */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#4A3400] mb-1">
                      📅 {lang === 'th' ? 'วันที่ในใบเสร็จ *' : 'Receipt Date *'}
                    </label>
                    <input
                      type="date"
                      value={receiptDate}
                      onChange={(e) => setReceiptDate(e.target.value)}
                      className="w-full rounded-xl border border-[#DFB938] bg-[#FFFDF7] px-2.5 py-2 text-xs font-bold text-[#3D322C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#4A3400] mb-1">
                      💰 {lang === 'th' ? 'ยอดเงิน (บาท)' : 'Amount (THB)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={receiptAmount}
                      onChange={(e) => setReceiptAmount(e.target.value)}
                      placeholder={lang === 'th' ? 'ไม่บังคับ เช่น 125' : 'Optional'}
                      className="w-full rounded-xl border border-[#DFB938] bg-[#FFFDF7] px-2.5 py-2 text-xs font-bold text-[#3D322C] tabular-nums"
                    />
                  </div>
                </div>

                {/* Note */}
                <div>
                  <label className="block text-xs font-bold text-[#4A3400] mb-1">
                    📝 {lang === 'th' ? 'หมายเหตุเพิ่มเติม (ถ้ามี)' : 'Note (optional)'}
                  </label>
                  <input
                    type="text"
                    value={receiptNote}
                    onChange={(e) => setReceiptNote(e.target.value)}
                    placeholder={
                      lang === 'th'
                        ? 'เช่น ร้านเครื่องเขียนหน้า รร. / ซื้อพร้อมน้อง...'
                        : 'Store name or extra detail...'
                    }
                    className="w-full rounded-xl border border-[#DFB938] bg-[#FFFDF7] px-3 py-2 text-xs text-[#3D322C]"
                  />
                </div>

                {/* Image Compression Preset & Upload */}
                <div className="rounded-2xl border border-[#DFB938] bg-[#FFFDF7] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-extrabold text-[#4A3400]">
                      🗜️ {lang === 'th' ? 'ขนาดการย่อภาพใบเสร็จ' : 'Image Compression'}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setCompressionPreset('compact')}
                        className={`rounded-lg px-2 py-1 text-[10px] font-extrabold border cursor-pointer ${
                          compressionPreset === 'compact'
                            ? 'border-[#7A5400] bg-[#FFE373] text-[#4A3400]'
                            : 'border-[#EBD8C3] bg-white text-[#6E5C52]'
                        }`}
                      >
                        📐 ย่อเล็ก (~60 KB)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCompressionPreset('readable')}
                        className={`rounded-lg px-2 py-1 text-[10px] font-extrabold border cursor-pointer ${
                          compressionPreset === 'readable'
                            ? 'border-[#7A5400] bg-[#FFE373] text-[#4A3400]'
                            : 'border-[#EBD8C3] bg-white text-[#6E5C52]'
                        }`}
                      >
                        🔍 คมชัด (~120 KB)
                      </button>
                    </div>
                  </div>

                  <input
                    ref={receiptFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptPhotoUpload}
                    className="hidden"
                  />

                  {!receiptPhotoBase64 ? (
                    <button
                      type="button"
                      disabled={compressingPhoto}
                      onClick={() => receiptFileInputRef.current?.click()}
                      className="w-full rounded-xl border-2 border-dashed border-[#D9A926] bg-[#FFFDF2] hover:bg-[#FFF5C8] px-3 py-4 text-center cursor-pointer transition-colors"
                    >
                      <div className="text-2xl mb-1">{compressingPhoto ? '⏳' : '📷'}</div>
                      <div className="text-xs font-extrabold text-[#5C4100]">
                        {compressingPhoto
                          ? lang === 'th'
                            ? 'กำลังย่อขนาดภาพใบเสร็จ...'
                            : 'Compressing receipt photo...'
                          : lang === 'th'
                          ? 'แตะเพื่อถ่ายรูป / เลือกภาพใบเสร็จ (ย่อขนาดให้อัตโนมัติ)'
                          : 'Tap to take / upload receipt photo (auto-compressed)'}
                      </div>
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              src: receiptPhotoBase64,
                              title: receiptTitle.trim() || 'ตัวอย่างภาพใบเสร็จ (ย่อขนาดแล้ว)',
                              subtitle: receiptCompressedKb
                                ? `ขนาดหลังย่อ ${formatKb(receiptCompressedKb)}`
                                : undefined,
                            })
                          }
                          className="relative group rounded-xl overflow-hidden border-2 border-[#DFB938] shrink-0 cursor-pointer"
                        >
                          <img
                            src={receiptPhotoBase64}
                            alt="Receipt preview"
                            className="h-20 w-20 object-cover"
                          />
                          <span className="absolute bottom-0 inset-x-0 bg-black/60 text-white text-[9px] font-bold py-0.5 text-center">
                            🔍 ขยายดู
                          </span>
                        </button>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-extrabold text-[#1D5A50]">
                            ✅ {lang === 'th' ? 'ย่อขนาดไฟล์เรียบร้อย!' : 'Compressed!'}
                          </div>
                          {receiptOriginalKb && receiptCompressedKb && (
                            <div className="text-[11px] font-bold text-[#6E5C52] tabular-nums">
                              เดิม {formatKb(receiptOriginalKb)} → เหลือ{' '}
                              <span className="text-[#1D5A50] font-extrabold">
                                {formatKb(receiptCompressedKb)}
                              </span>
                              {receiptOriginalKb > receiptCompressedKb && (
                                <span className="ml-1 rounded bg-[#E6F7F2] px-1.5 py-0.5 text-[10px] text-[#1D5A50]">
                                  -
                                  {Math.max(
                                    1,
                                    Math.round(
                                      ((receiptOriginalKb - receiptCompressedKb) / receiptOriginalKb) *
                                        100
                                    )
                                  )}
                                  %
                                </span>
                              )}
                            </div>
                          )}
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            <button
                              type="button"
                              onClick={() => receiptFileInputRef.current?.click()}
                              className="rounded-lg border border-[#DFB938] bg-[#FFF6C8] hover:bg-[#FFEA8C] px-2 py-1 text-[10px] font-bold text-[#5C4100] cursor-pointer"
                            >
                              🔄 เปลี่ยนรูป
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReceiptPhotoBase64(undefined);
                                setReceiptOriginalKb(undefined);
                                setReceiptCompressedKb(undefined);
                              }}
                              className="rounded-lg border border-[#F3C5CE] bg-[#FFF0F3] hover:bg-[#FADADD] px-2 py-1 text-[10px] font-bold text-[#8B1D36] cursor-pointer"
                            >
                              ✕ ลบรูป
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-2xl bg-[#5C4100] hover:bg-[#432F00] text-white text-sm font-extrabold cursor-pointer shadow-xs"
                >
                  📁 {lang === 'th' ? 'หย่อนใบเสร็จเข้าแฟ้มเหลือง' : 'Save Receipt to Yellow Folder'}
                </button>
              </form>
            </div>
          </section>

          {/* Right: Yellow Manila Receipt Archive List */}
          <section className="lg:col-span-7 relative pt-3">
            <div className="inline-flex items-center gap-1.5 rounded-t-2xl border-2 border-b-0 border-[#E6C75A] bg-[#FFF0A6] px-4 py-1 text-xs font-extrabold text-[#5C4100]">
              <span>🗂️</span>
              <span>
                {lang === 'th'
                  ? `แฟ้มเก็บเอกสารใบเสร็จ (${filteredReceipts.length})`
                  : `Saved Receipts (${filteredReceipts.length})`}
              </span>
            </div>

            <div className="rounded-b-[24px] rounded-tr-[24px] border-2 border-[#E6C75A] bg-gradient-to-b from-[#FFFDF5] to-[#FFF9DF] p-5 space-y-3 pastel-shadow">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold text-base text-[#4A3400]">
                    🧾 {lang === 'th' ? 'เอกสารในแฟ้มเหลืองทั้งหมด' : 'All Folder Receipts'} ({filteredReceipts.length})
                  </div>
                  <div className="text-[11px] font-semibold text-[#7A5400]">
                    {lang === 'th'
                      ? 'แตะที่รูปใบเสร็จเพื่อขยายดูรายละเอียดได้ค่ะ'
                      : 'Tap any receipt thumbnail to zoom in.'}
                  </div>
                </div>

                {verifiedKid && (
                  <button
                    type="button"
                    onClick={() => setOnlyMine((v) => !v)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      onlyMine
                        ? 'border-[#5C4100] bg-[#5C4100] text-white'
                        : 'border-[#E6C75A] bg-white text-[#5C4100]'
                    }`}
                  >
                    {onlyMine
                      ? `✓ เฉพาะของน้อง${verifiedKid.nickname}`
                      : `ดูเฉพาะของน้อง${verifiedKid.nickname}`}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', labelTh: 'ทั้งหมด', labelEn: 'All' },
                      { id: 'pending', labelTh: '⏳ รอตรวจ', labelEn: 'Pending' },
                      { id: 'approved', labelTh: '👍 ตรวจรับแล้ว', labelEn: 'Verified' },
                      { id: 'delivered', labelTh: '💰 เคลียร์บิลแล้ว', labelEn: 'Cleared' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setReceiptStatusFilter(tab.id)}
                      className={`rounded-xl px-2.5 py-1 text-xs font-bold border cursor-pointer ${
                        receiptStatusFilter === tab.id
                          ? 'bg-[#FFE373] border-[#D9A926] text-[#4A3400]'
                          : 'bg-white border-[#EAD06C] text-[#6E5C52]'
                      }`}
                    >
                      {lang === 'th' ? tab.labelTh : tab.labelEn}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={receiptSearch}
                  onChange={(e) => setReceiptSearch(e.target.value)}
                  placeholder={lang === 'th' ? '🔍 ค้นหาใบเสร็จ / ชื่อน้อง...' : '🔍 Search receipt...'}
                  className="flex-1 min-w-[160px] rounded-xl border border-[#EAD06C] bg-white px-3 py-1.5 text-xs text-[#3D322C]"
                />
              </div>

              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-0.5">
                {filteredReceipts.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#DFB938] bg-[#FFFDF7] px-4 py-10 text-center space-y-1">
                    <div className="text-3xl">📂</div>
                    <p className="text-sm font-bold text-[#6E5C52]">
                      {lang === 'th'
                        ? 'แฟ้มเหลืองยังว่างอยู่ค่ะ (แนบใบเสร็จแรกทางซ้ายได้เลย)'
                        : 'The yellow receipt folder is empty yet.'}
                    </p>
                  </div>
                ) : (
                  filteredReceipts.map((rcp) => (
                    <div
                      key={rcp.id}
                      className={`rounded-2xl border p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs ${
                        verifiedKid && rcp.kidId === verifiedKid.id
                          ? 'border-[#D9A926] bg-[#FFFDF0]'
                          : 'border-[#EAD06C] bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {rcp.receiptPhotoBase64 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxImage({
                                src: rcp.receiptPhotoBase64!,
                                title: `🧾 ${rcp.itemName} (น้อง${rcp.kidNickname})`,
                                subtitle: `วันที่ ${formatReceiptDateTh(rcp.receiptDate, lang)}${
                                  typeof rcp.receiptAmountThb === 'number'
                                    ? ` · ยอด ${rcp.receiptAmountThb.toLocaleString()} ฿`
                                    : ''
                                }${
                                  rcp.receiptFileSizeKb
                                    ? ` · ขนาดไฟล์ ${formatKb(rcp.receiptFileSizeKb)}`
                                    : ''
                                }`,
                              })
                            }
                            className="relative h-16 w-16 rounded-xl border-2 border-[#E6C75A] overflow-hidden shrink-0 cursor-pointer group"
                          >
                            <img
                              src={rcp.receiptPhotoBase64}
                              alt={rcp.itemName}
                              className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <span className="absolute bottom-0 inset-x-0 bg-black/55 text-white text-[9px] font-bold text-center py-0.5">
                              🔍 ดูภาพ
                            </span>
                          </button>
                        ) : (
                          <div className="h-16 w-16 rounded-xl border border-[#EAD06C] bg-[#FFF8DB] flex items-center justify-center text-2xl shrink-0">
                            🧾
                          </div>
                        )}

                        <div className="space-y-1 min-w-0">
                          <div className="font-extrabold text-sm text-[#3D322C] flex flex-wrap items-center gap-1.5">
                            <span>น้อง{rcp.kidNickname}: {rcp.itemName}</span>
                            {typeof rcp.receiptAmountThb === 'number' && rcp.receiptAmountThb > 0 && (
                              <span className="rounded-lg bg-[#FFF3B8] border border-[#E6C75A] px-2 py-0.5 text-[11px] font-extrabold text-[#5C4100] tabular-nums">
                                {rcp.receiptAmountThb.toLocaleString()} ฿
                              </span>
                            )}
                          </div>
                          <div className="text-[#6E5C52] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>📅 วันที่ในใบเสร็จ: <strong>{formatReceiptDateTh(rcp.receiptDate, lang)}</strong></span>
                            <span>·</span>
                            <span>{RECEIPT_CATEGORY_LABEL_TH[rcp.category]}</span>
                            {rcp.receiptFileSizeKb && (
                              <>
                                <span>·</span>
                                <span className="text-[#1D5A50] font-bold tabular-nums">
                                  🗜️ {formatKb(rcp.receiptFileSizeKb)}
                                </span>
                              </>
                            )}
                          </div>
                          {rcp.note && rcp.note !== '-' && (
                            <div className="text-[#7B695F]">หมายเหตุ: {rcp.note}</div>
                          )}
                          <div className="text-[11px] text-[#8C7A6E] tabular-nums">
                            ส่งเมื่อ{' '}
                            {new Date(rcp.createdAt).toLocaleString(
                              lang === 'th' ? 'th-TH' : 'en-US',
                              { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
                            )}
                            {rcp.approvedBy ? ` · ตรวจโดย: ${rcp.approvedBy}` : ''}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`rounded-xl px-3 py-1.5 font-extrabold shrink-0 ${
                          rcp.status === 'delivered'
                            ? 'bg-[#D4F0F0] text-[#1D5A50]'
                            : rcp.status === 'approved'
                            ? 'bg-[#FFF5BA] text-[#6B5412]'
                            : 'bg-[#F4ECE4] text-[#5E4E45]'
                        }`}
                      >
                        {rcp.status === 'delivered'
                          ? '💰 เคลียร์บิลแล้ว'
                          : rcp.status === 'approved'
                          ? '👍 ตรวจรับแล้ว'
                          : '⏳ รอตรวจใบเสร็จ'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Fullscreen Receipt Photo Zoom Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="w-full max-w-xl rounded-[26px] border-2 border-[#E6C75A] bg-[#FFFDF9] p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#3D322C] truncate">
                  {lightboxImage.title}
                </div>
                {lightboxImage.subtitle && (
                  <div className="text-xs font-semibold text-[#6E5C52]">
                    {lightboxImage.subtitle}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="h-9 w-9 rounded-full bg-[#FADADD] hover:bg-[#F7C7CD] text-[#3D322C] font-bold cursor-pointer shrink-0"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="rounded-2xl border border-[#EBD8C3] bg-[#FAF6F0] p-2 flex items-center justify-center max-h-[72dvh] overflow-auto">
              <img
                src={lightboxImage.src}
                alt={lightboxImage.title}
                className="max-h-[68dvh] w-auto rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
