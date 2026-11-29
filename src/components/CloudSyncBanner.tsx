import React, { useState } from 'react';
import {
  CloudUser,
  getSupabaseConfigError,
  signInWithGoogleCloud,
  signOutCloud,
} from '../supabase';
import { isMasterAdminEmail, MASTER_ADMIN_EMAIL } from '../services/supabaseSync';
import { AppState, Language, ModalAlertPayload } from '../types/barnhem';
import { buildExecutiveLineDigest } from '../utils/houseChores';

interface CloudSyncBannerProps {
  cloudUser: CloudUser | null;
  cloudSyncing: boolean;
  cloudSyncError?: string | null;
  isCloudAccountAuthorized?: boolean;
  state: AppState;
  now: Date;
  lang: Language;
  onForceSeedCloud: () => Promise<void>;
  onPullFromCloud?: () => Promise<void>;
  onUpdateAllowedEmails?: (nextEmails: string[]) => void;
  onShowAlert: (payload: ModalAlertPayload) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const CloudSyncBanner: React.FC<CloudSyncBannerProps> = ({
  cloudUser,
  cloudSyncing,
  cloudSyncError = null,
  isCloudAccountAuthorized,
  state,
  now,
  lang,
  onForceSeedCloud,
  onPullFromCloud,
  onUpdateAllowedEmails,
  onShowAlert,
  collapsed = false,
  onToggleCollapse,
}) => {
  const [authBusy, setAuthBusy] = useState(false);
  const [newAllowedEmail, setNewAllowedEmail] = useState('');
  const [showAllowlist, setShowAllowlist] = useState(false);

  const configError = getSupabaseConfigError(lang);

  const copyExecutiveDigest = async () => {
    const text = buildExecutiveLineDigest(state, now, lang);
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      document.body.removeChild(textarea);
    }

    onShowAlert({
      icon: '📊📋',
      title: copied
        ? lang === 'th'
          ? 'คัดลอกสรุปรายงานส่ง LINE ผู้บริหารแล้ว!'
          : 'Executive LINE Digest Copied!'
        : lang === 'th'
        ? 'สรุปรายงานประจำวันพร้อมส่ง'
        : 'Daily Executive Digest Ready',
      message: text,
      tone: 'blue',
    });
  };

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogleCloud();
    } catch (err) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'เชื่อมต่อ Supabase ไม่สำเร็จ' : 'Supabase Sign-In Failed',
        message: err instanceof Error ? err.message : String(err),
        tone: 'pink',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const useOwnStorage = Boolean(state.settings.useOwnStorageOnly);
  const allowedList = Array.from(
    new Set([
      MASTER_ADMIN_EMAIL.toLowerCase(),
      ...(state.settings.allowedEmails ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean),
    ])
  );
  const authorizedForSync =
    isCloudAccountAuthorized !== undefined
      ? isCloudAccountAuthorized
      : Boolean(
          cloudUser &&
            (isMasterAdminEmail(cloudUser.email) ||
              allowedList.includes((cloudUser.email ?? '').trim().toLowerCase()))
        );
  const lastSyncedText = state.lastSyncedAt
    ? new Date(state.lastSyncedAt).toLocaleTimeString(lang === 'th' ? 'th-TH' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  const displayError = cloudSyncError || configError;

  const handleAddAllowedEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newAllowedEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      onShowAlert({
        icon: '⚠️',
        title: lang === 'th' ? 'รูปแบบอีเมลไม่ถูกต้อง' : 'Invalid Email',
        message:
          lang === 'th'
            ? 'กรุณากรอกอีเมล Google ที่ถูกต้อง เช่น staff@gmail.com ค่ะ'
            : 'Please enter a valid Google email address.',
        tone: 'pink',
      });
      return;
    }
    if (allowedList.includes(clean)) {
      setNewAllowedEmail('');
      return;
    }
    onUpdateAllowedEmails?.([...allowedList, clean]);
    setNewAllowedEmail('');
  };

  return (
    <div className="no-print rounded-[28px] border-2 border-[#DCEEF8] bg-[#FFFDF9] p-4 space-y-3 pastel-shadow">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`h-11 w-11 shrink-0 rounded-2xl flex items-center justify-center text-xl ${
              useOwnStorage
                ? 'bg-[#E8FAF6]'
                : displayError || (cloudUser && !authorizedForSync)
                ? 'bg-[#FFE8ED]'
                : cloudUser
                ? 'bg-[#D4F0F0]'
                : 'bg-[#FFF5BA]'
            }`}
          >
            {useOwnStorage
              ? '💾'
              : displayError || (cloudUser && !authorizedForSync)
              ? '⚠️'
              : cloudUser
              ? '☁️'
              : '📲'}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#3D322C] truncate">
              {useOwnStorage
                ? lang === 'th'
                  ? 'โหมดเก็บข้อมูลองค์กรเอง (ไม่ใช้พื้นที่คลาวด์กลาง 0 KB)'
                  : 'Own Organization Storage Mode (0 KB Central Cloud)'
                : cloudUser && !authorizedForSync
                ? lang === 'th'
                  ? `ล็อกอินด้วย ${cloudUser.email} (อีเมลนี้ยังไม่อยู่ในสิทธิ์ allowed_emails)`
                  : `Signed in as ${cloudUser.email} (Not in allowed_emails)`
                : cloudUser
                ? lang === 'th'
                  ? `เชื่อมต่อฐานข้อมูล Supabase เรียลไทม์แล้ว (${cloudUser.email})`
                  : `Supabase Live Database Connected (${cloudUser.email})`
                : lang === 'th'
                ? 'ยังไม่ได้เชื่อมต่อฐานข้อมูล Supabase (กดเชื่อมต่อ Google เพื่อซิงค์จริง)'
                : 'Not Connected to Supabase (Sign in with Google to Sync Live Database)'}
            </div>
            <div className="text-xs text-[#6E5C52]">
              {useOwnStorage
                ? state.settings.syncWebhookUrl?.trim()
                  ? lang === 'th'
                    ? 'บันทึกบนเครื่องนี้ + ส่งข้อมูลอัตโนมัติไปยัง Google Sheet ขององค์กรคุณเอง'
                    : 'Stored locally + auto-synced to your organization Google Sheet'
                  : lang === 'th'
                  ? 'บันทึกบนเครื่องนี้ 100% (ตั้งค่าลิงก์ Google Sheet ด้านบนเพื่อสำรองข้อมูลอัตโนมัติ)'
                  : 'Stored 100% locally (add your Google Sheet URL above for external backup)'
                : cloudUser && !authorizedForSync
                ? lang === 'th'
                  ? `กรุณาล็อกอินครั้งแรกด้วยบัญชี ${MASTER_ADMIN_EMAIL} หรือให้ผู้ดูแลเพิ่มอีเมลนี้ในรายการ allowed_emails ค่ะ`
                  : `Sign in with ${MASTER_ADMIN_EMAIL} first, or have an admin add this email to allowed_emails.`
                : cloudSyncing
                ? lang === 'th'
                  ? 'กำลังดึงและบันทึกข้อมูลกับฐานข้อมูล Supabase...'
                  : 'Syncing with Supabase database...'
                : cloudUser
                ? lang === 'th'
                  ? `ซิงค์ข้อมูล Supabase แบบเรียลไทม์${lastSyncedText ? ` · อัปเดตล่าสุด ${lastSyncedText}` : ''}`
                  : `Real-time Supabase sync${lastSyncedText ? ` · Last synced ${lastSyncedText}` : ''}`
                : lang === 'th'
                ? `แนะนำให้ล็อกอิน Google บัญชี ${MASTER_ADMIN_EMAIL} ก่อนเป็นเครื่องแรกเพื่อสร้างข้อมูลเริ่มต้นใน Supabase ค่ะ`
                : `Sign in with ${MASTER_ADMIN_EMAIL} first to initialize rows in Supabase.`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!collapsed && (
            <>
              <button
                type="button"
                onClick={() => void copyExecutiveDigest()}
                className="min-h-[42px] rounded-2xl bg-[#FFF5BA] hover:bg-[#FCEB8E] border border-[#F4DB73] px-4 py-2 text-xs font-bold text-[#3D322C] cursor-pointer whitespace-nowrap"
              >
                📋 {lang === 'th' ? 'คัดลอกสรุปรายงานส่ง LINE ผู้บริหาร' : 'Copy LINE Executive Digest'}
              </button>

              {!cloudUser ? (
                <button
                  type="button"
                  disabled={authBusy || Boolean(configError)}
                  onClick={() => void handleGoogleLogin()}
                  className="min-h-[42px] rounded-2xl bg-[#3D322C] hover:bg-[#2B221D] text-white px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {authBusy
                    ? lang === 'th'
                      ? 'กำลังเชื่อมต่อ...'
                      : 'Connecting...'
                    : lang === 'th'
                    ? '☁️ เชื่อมต่อ Google (Supabase)'
                    : '☁️ Connect Google (Supabase)'}
                </button>
              ) : (
                <>
                  {!useOwnStorage && authorizedForSync && onPullFromCloud && (
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={() => void onPullFromCloud()}
                      className="min-h-[42px] rounded-2xl bg-[#DCEEF8] hover:bg-[#C6E2F3] px-3.5 py-2 text-xs font-bold text-[#1E445C] cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      ⬇️ {lang === 'th' ? 'ดึงข้อมูลล่าสุดจาก Supabase' : 'Pull from Supabase'}
                    </button>
                  )}
                  {!useOwnStorage && authorizedForSync && (
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={() => void onForceSeedCloud()}
                      className="min-h-[42px] rounded-2xl bg-[#D4F0F0] hover:bg-[#B8E5E1] px-3.5 py-2 text-xs font-bold text-[#214F4B] cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      ⬆️ {lang === 'th' ? 'บันทึกข้อมูลเครื่องนี้ขึ้น Supabase' : 'Push to Supabase'}
                    </button>
                  )}
                  {!useOwnStorage && authorizedForSync && onUpdateAllowedEmails && (
                    <button
                      type="button"
                      onClick={() => setShowAllowlist((prev) => !prev)}
                      className="min-h-[42px] rounded-2xl bg-[#EAE4F2] hover:bg-[#DCD2EB] px-3.5 py-2 text-xs font-bold text-[#4B3573] cursor-pointer whitespace-nowrap"
                    >
                      📧 {lang === 'th' ? `สิทธิ์อีเมล (${allowedList.length})` : `Allowed Emails (${allowedList.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void signOutCloud()}
                    className="min-h-[42px] rounded-2xl bg-[#FADADD] hover:bg-[#F3B7C0] px-3.5 py-2 text-xs font-bold text-[#7B2E3B] cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'th' ? 'ออกจากระบบ Supabase' : 'Disconnect'}
                  </button>
                </>
              )}
            </>
          )}

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap border ${
                collapsed
                  ? 'bg-[#DCEEF8] hover:bg-[#C6E2F3] border-[#A7D3EC] text-[#1E445C]'
                  : 'bg-[#F7F1EB] hover:bg-[#EDE2D7] border-[#E2D4C5] text-[#5C4B42]'
              }`}
            >
              {collapsed
                ? lang === 'th'
                  ? '👁️ แสดง ▾'
                  : '👁️ Show ▾'
                : lang === 'th'
                ? '🙈 ซ่อน ▴'
                : '🙈 Hide ▴'}
            </button>
          )}
        </div>
      </div>

      {!collapsed && showAllowlist && authorizedForSync && onUpdateAllowedEmails && (
        <div className="rounded-2xl border border-[#DFD3F2] bg-[#FAF7FE] p-3.5 space-y-2.5">
          <div className="text-xs font-bold text-[#4B3573]">
            📧{' '}
            {lang === 'th'
              ? 'รายชื่ออีเมล Google ที่อนุญาตให้เข้าถึง Supabase (barnhem_settings.allowed_emails)'
              : 'Allowed Google Emails (barnhem_settings.allowed_emails)'}
          </div>
          <form onSubmit={handleAddAllowedEmail} className="flex flex-wrap gap-2">
            <input
              type="email"
              value={newAllowedEmail}
              onChange={(e) => setNewAllowedEmail(e.target.value)}
              placeholder={lang === 'th' ? 'เพิ่มอีเมล Google เช่น staff@gmail.com' : 'Add Google email...'}
              className="flex-1 min-w-[200px] rounded-xl border border-[#D4C5EA] bg-white px-3 py-1.5 text-xs text-[#3D322C]"
            />
            <button
              type="submit"
              className="min-h-[36px] rounded-xl bg-[#4B3573] hover:bg-[#3A285B] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer"
            >
              ➕ {lang === 'th' ? 'เพิ่มสิทธิ์อีเมล' : 'Add Email'}
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {allowedList.map((email) => {
              const isBootstrap = email === MASTER_ADMIN_EMAIL.toLowerCase();
              return (
                <div
                  key={email}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD3F2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3D322C]"
                >
                  <span>{email}</span>
                  {isBootstrap ? (
                    <span className="text-[10px] text-[#6E5C52]">
                      ({lang === 'th' ? 'บัญชีหลัก' : 'Owner'})
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateAllowedEmails(allowedList.filter((item) => item !== email))
                      }
                      aria-label={`Remove ${email}`}
                      className="text-[#B91C1C] hover:text-[#7F1D1D] font-bold cursor-pointer px-1"
                    >
                      ✕
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!collapsed && displayError && (
        <div className="rounded-2xl border border-[#EE9CAF] bg-[#FFE8ED] px-3.5 py-2.5 text-xs text-[#8B1D36] flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">
            ⚠️ {lang === 'th' ? 'ข้อผิดพลาดฐานข้อมูล Supabase: ' : 'Supabase error: '}
            {displayError}
          </span>
          {onPullFromCloud && !configError && (
            <button
              type="button"
              onClick={() => void onPullFromCloud()}
              className="rounded-xl bg-white border border-[#EE9CAF] hover:bg-[#FFF5F7] px-3 py-1 font-bold cursor-pointer"
            >
              🔄 {lang === 'th' ? 'ลองซิงค์อีกครั้ง' : 'Retry Sync'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
