import React from 'react';
import {
  CloudUser,
  getSupabaseConfigError,
  isSupabaseConfigured,
} from '../supabase';
import { RealtimeSyncStatus } from '../services/supabaseSync';
import { AppState, Language, ModalAlertPayload } from '../types/barnhem';
import { buildExecutiveLineDigest } from '../utils/houseChores';

interface CloudSyncBannerProps {
  cloudUser: CloudUser | null;
  cloudSyncing: boolean;
  cloudSyncError?: string | null;
  realtimeStatus?: RealtimeSyncStatus;
  state: AppState;
  now: Date;
  lang: Language;
  onForceSeedCloud: () => Promise<void>;
  onPullFromCloud?: () => Promise<void>;
  onShowAlert: (payload: ModalAlertPayload) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const CloudSyncBanner: React.FC<CloudSyncBannerProps> = ({
  cloudSyncing,
  cloudSyncError = null,
  realtimeStatus = 'idle',
  state,
  now,
  lang,
  onForceSeedCloud,
  onPullFromCloud,
  onShowAlert,
  collapsed = false,
  onToggleCollapse,
}) => {
  const configError = getSupabaseConfigError(lang);
  const supabaseReady = isSupabaseConfigured();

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

  const useOwnStorage = Boolean(state.settings.useOwnStorageOnly);
  const lastSyncedText = state.lastSyncedAt
    ? new Date(state.lastSyncedAt).toLocaleTimeString(lang === 'th' ? 'th-TH' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  const displayError = cloudSyncError || configError;
  const isRealtimeActive = supabaseReady && !useOwnStorage;

  return (
    <div className="no-print rounded-[28px] border-2 border-[#DCEEF8] bg-[#FFFDF9] p-4 space-y-3 pastel-shadow">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`h-11 w-11 shrink-0 rounded-2xl flex items-center justify-center text-xl ${
              useOwnStorage
                ? 'bg-[#E8FAF6]'
                : displayError
                ? 'bg-[#FFE8ED]'
                : isRealtimeActive
                ? 'bg-[#D4F0F0]'
                : 'bg-[#FFF5BA]'
            }`}
          >
            {useOwnStorage
              ? '💾'
              : displayError
              ? '⚠️'
              : isRealtimeActive
              ? '☁️'
              : '📲'}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#3D322C] truncate">
              {useOwnStorage
                ? lang === 'th'
                  ? 'โหมดเก็บข้อมูลเฉพาะในเครื่องชั่วคราว'
                  : 'Local Storage Mode'
                : isRealtimeActive
                ? realtimeStatus === 'subscribed'
                  ? lang === 'th'
                    ? 'เชื่อมต่อฐานข้อมูล Supabase เรียลไทม์แล้ว (ภายในองค์กร · PIN 4 หลัก)'
                    : 'Supabase Live Database Connected (Internal · 4-Digit PIN)'
                  : realtimeStatus === 'error'
                  ? lang === 'th'
                    ? 'การเชื่อมต่อ Realtime Supabase ขัดข้อง'
                    : 'Supabase Realtime Connection Error'
                  : lang === 'th'
                  ? 'กำลังเชื่อมต่อซิงค์เรียลไทม์ Supabase...'
                  : 'Connecting Supabase Realtime...'
                : lang === 'th'
                ? 'ยังไม่ได้ตั้งค่าคีย์เชื่อมต่อ Supabase'
                : 'Supabase Key Not Configured'}
            </div>
            <div className="text-xs text-[#6E5C52]">
              {useOwnStorage
                ? state.settings.syncWebhookUrl?.trim()
                  ? lang === 'th'
                    ? 'บันทึกบนเครื่องนี้ + ส่งข้อมูลอัตโนมัติไปยัง Google Sheet ขององค์กร'
                    : 'Stored locally + auto-synced to organization Google Sheet'
                  : lang === 'th'
                  ? 'บันทึกบนเครื่องนี้ 100%'
                  : 'Stored locally only'
                : cloudSyncing
                ? lang === 'th'
                  ? 'กำลังซิงค์ข้อมูลกับฐานข้อมูล Supabase...'
                  : 'Syncing with Supabase database...'
                : isRealtimeActive
                ? lang === 'th'
                  ? `อัปเดตข้อมูลข้ามทุกเครื่องในองค์กรอัตโนมัติแบบเรียลไทม์${
                      lastSyncedText ? ` · ซิงค์ล่าสุด ${lastSyncedText}` : ''
                    }`
                  : `Automatic cross-device real-time sync${
                      lastSyncedText ? ` · Last synced ${lastSyncedText}` : ''
                    }`
                : lang === 'th'
                ? 'กรุณาตรวจสอบค่า VITE_EXTERNAL_SUPABASE_URL และ VITE_EXTERNAL_SUPABASE_ANON_KEY'
                : 'Please verify Supabase URL & Anon Key configuration.'}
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

              {isRealtimeActive && onPullFromCloud && (
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void onPullFromCloud()}
                  className="min-h-[42px] rounded-2xl bg-[#DCEEF8] hover:bg-[#C6E2F3] px-3.5 py-2 text-xs font-bold text-[#1E445C] cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  ⬇️ {lang === 'th' ? 'ดึงข้อมูลล่าสุดจาก Supabase' : 'Pull from Supabase'}
                </button>
              )}

              {isRealtimeActive && (
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void onForceSeedCloud()}
                  className="min-h-[42px] rounded-2xl bg-[#D4F0F0] hover:bg-[#B8E5E1] px-3.5 py-2 text-xs font-bold text-[#214F4B] cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  ⬆️ {lang === 'th' ? 'บันทึกข้อมูลเครื่องนี้ขึ้น Supabase' : 'Push to Supabase'}
                </button>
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
