-- ============================================================================
-- Barnhem Super App — Complete Supabase Schema, Storage & RLS Setup
-- Prefix: project_new_ (ทุก Table และ Storage Bucket)
-- คัดลอกทั้งหมดไปรันครั้งเดียวใน Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

-- 1) ตารางสมาชิก (เด็ก, พี่เลี้ยง, แม่ครัว, ครูพิเศษ, ผู้จัดการ)
CREATE TABLE IF NOT EXISTS public.project_new_members (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'barnhem_main',
  member_id TEXT NOT NULL,
  role TEXT NOT NULL,
  kid_group SMALLINT,
  nickname TEXT NOT NULL,
  full_name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'M',
  pin TEXT NOT NULL,
  emoji TEXT NOT NULL DEFAULT '🌟',
  stars INTEGER NOT NULL DEFAULT 0,
  personal_drive_url TEXT,
  restricted_docs_url TEXT,
  active_cover_stage INTEGER NOT NULL DEFAULT 1,
  unlocked_cover_stages JSONB NOT NULL DEFAULT '[1]'::jsonb,
  collected_scene_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  owned_shop_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  avatar JSONB NOT NULL DEFAULT '{}'::jsonb,
  pet JSONB,
  my_space JSONB NOT NULL DEFAULT '{}'::jsonb,
  health_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  streak JSONB NOT NULL DEFAULT '{}'::jsonb,
  custom_house_chore TEXT,
  allowance JSONB,
  penalty JSONB NOT NULL DEFAULT '{}'::jsonb,
  kitchen_duty JSONB NOT NULL DEFAULT '{}'::jsonb,
  daily JSONB NOT NULL DEFAULT '{}'::jsonb,
  star_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  linked_email TEXT,
  email_login_bonus_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  owner_uid TEXT,
  shared_emails JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_new_members_org_id
  ON public.project_new_members (org_id);
CREATE INDEX IF NOT EXISTS idx_project_new_members_linked_email
  ON public.project_new_members (linked_email);

-- 2) ตารางข้อมูลบันทึกต่างๆ (ประกาศ, โหวต, ทริป, เบิกของ/ใบเสร็จ, แจ้งป่วย, ของหาย, ภาพเช็คอิน ฯลฯ)
CREATE TABLE IF NOT EXISTS public.project_new_records (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'barnhem_main',
  record_type TEXT NOT NULL,
  record_id TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  owner_uid TEXT,
  shared_emails JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_new_records_org_type
  ON public.project_new_records (org_id, record_type);

-- 3) ตารางตั้งค่าระบบของบ้าน / องค์กร
CREATE TABLE IF NOT EXISTS public.project_new_config (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'barnhem_main',
  sync_webhook_url TEXT NOT NULL DEFAULT '',
  return_home_drive_url TEXT NOT NULL DEFAULT '',
  creator_pins JSONB NOT NULL DEFAULT '["9999"]'::jsonb,
  is_public_holiday_today BOOLEAN NOT NULL DEFAULT FALSE,
  simulated_time_iso TEXT,
  tutor_max_stars_per_kid_per_day INTEGER NOT NULL DEFAULT 10,
  active_festival_override TEXT NOT NULL DEFAULT 'auto',
  daily_allowance_thb INTEGER NOT NULL DEFAULT 70,
  school_days_per_week INTEGER NOT NULL DEFAULT 5,
  early_15min_bonus_stars INTEGER NOT NULL DEFAULT 1,
  star_to_coin_stars INTEGER NOT NULL DEFAULT 30,
  star_to_coin_thb INTEGER NOT NULL DEFAULT 5,
  last_weekly_cleared_at TEXT,
  use_own_storage_only BOOLEAN NOT NULL DEFAULT FALSE,
  enable_coins_and_piggy_bank BOOLEAN NOT NULL DEFAULT FALSE,
  show_home_announcement_box BOOLEAN NOT NULL DEFAULT TRUE,
  enable_selfie_check_in_0008 BOOLEAN NOT NULL DEFAULT FALSE,
  organization_preset TEXT,
  automation_addons JSONB,
  custom_quick_commands JSONB,
  timed_command_schedule JSONB,
  homework_curfew_mins INTEGER,
  kids_without_phone_ids JSONB,
  command_permissions JSONB,
  custom_penalty_presets JSONB,
  weekend_late_penalty_preset TEXT,
  kid_away_secret_code TEXT,
  kid_away_secret_date_key TEXT,
  owner_uid TEXT,
  shared_emails JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_new_config_org_id
  ON public.project_new_config (org_id);

-- 4) ตารางกระดานโหวตและประกาศสาธารณะสำหรับเครื่อง Kiosk / แท็บเล็ต
CREATE TABLE IF NOT EXISTS public.project_new_kiosk_board (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL DEFAULT 'barnhem_main',
  polls JSONB NOT NULL DEFAULT '[]'::jsonb,
  announcements JSONB NOT NULL DEFAULT '[]'::jsonb,
  owner_uid TEXT,
  shared_emails JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5) ตารางคำขอสมัครใช้งานแพลตฟอร์ม / เปิดองค์กรใหม่
CREATE TABLE IF NOT EXISTS public.project_new_registrations (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  applicant_name TEXT NOT NULL DEFAULT '',
  nickname TEXT NOT NULL DEFAULT '',
  organization_name TEXT NOT NULL DEFAULT '',
  application_type TEXT NOT NULL DEFAULT 'open_organization',
  organization_preset TEXT,
  automation_addons JSONB,
  contact_info TEXT NOT NULL DEFAULT '',
  experience_or_size TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  assigned_org_id TEXT NOT NULL,
  admin_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- สิทธิ์การใช้งาน & RLS Policies (เปิดให้ทำงานได้ทันทีโดยไม่ติด Error เรื่องสิทธิ์)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON TABLE public.project_new_members TO anon, authenticated;
GRANT ALL ON TABLE public.project_new_records TO anon, authenticated;
GRANT ALL ON TABLE public.project_new_config TO anon, authenticated;
GRANT ALL ON TABLE public.project_new_kiosk_board TO anon, authenticated;
GRANT ALL ON TABLE public.project_new_registrations TO anon, authenticated;

ALTER TABLE public.project_new_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_new_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_new_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_new_kiosk_board ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_new_registrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "project_new_members_full_access" ON public.project_new_members;
CREATE POLICY "project_new_members_full_access"
  ON public.project_new_members
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "project_new_records_full_access" ON public.project_new_records;
CREATE POLICY "project_new_records_full_access"
  ON public.project_new_records
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "project_new_config_full_access" ON public.project_new_config;
CREATE POLICY "project_new_config_full_access"
  ON public.project_new_config
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "project_new_kiosk_board_full_access" ON public.project_new_kiosk_board;
CREATE POLICY "project_new_kiosk_board_full_access"
  ON public.project_new_kiosk_board
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "project_new_registrations_full_access" ON public.project_new_registrations;
CREATE POLICY "project_new_registrations_full_access"
  ON public.project_new_registrations
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================================================
-- เปิดใช้งาน Supabase Realtime สำหรับทุกตาราง project_new_*
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'project_new_members',
    'project_new_records',
    'project_new_config',
    'project_new_kiosk_board',
    'project_new_registrations'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- Storage Bucket สำหรับเก็บภาพใบเสร็จ / ภาพเช็คอิน / ภาพแจ้งของหาย
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'project_new_media',
  'project_new_media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "project_new_media_select" ON storage.objects;
CREATE POLICY "project_new_media_select"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'project_new_media');

DROP POLICY IF EXISTS "project_new_media_insert" ON storage.objects;
CREATE POLICY "project_new_media_insert"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'project_new_media');

DROP POLICY IF EXISTS "project_new_media_update" ON storage.objects;
CREATE POLICY "project_new_media_update"
  ON storage.objects
  FOR UPDATE
  TO anon, authenticated
  USING (bucket_id = 'project_new_media')
  WITH CHECK (bucket_id = 'project_new_media');

DROP POLICY IF EXISTS "project_new_media_delete" ON storage.objects;
CREATE POLICY "project_new_media_delete"
  ON storage.objects
  FOR DELETE
  TO anon, authenticated
  USING (bucket_id = 'project_new_media');
