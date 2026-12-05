-- ============================================================================
-- Barnhem Super App — Full Production Supabase SQL Setup (Lovable Safe)
-- คุณสมบัติ:
--   1) ใช้ CREATE TABLE IF NOT EXISTS + ADD COLUMN IF NOT EXISTS ทุกตาราง
--      (ไม่ลบ/ไม่ทับข้อมูลเดิมที่เชื่อมต่อกับ Lovable อยู่)
--   2) ตารางบันทึกประวัติการเปลี่ยนแปลงอัตโนมัติแบบเรียลไทม์ (barnhem_audit_logs)
--   3) ตั้งค่า RLS (Row Level Security) & Policy ให้โหมด PIN 4 หลักภายในองค์กร อ่าน-เขียน-อัปเดตได้ปกติไม่ติดสิทธิ์ (รองรับทั้ง UUID และ TEXT สำหรับ created_by/updated_by)
--   4) เปิดใช้งาน Supabase Realtime (ALTER PUBLICATION supabase_realtime ADD TABLE ...) ครบทุกตาราง
--   5) ตั้งค่า Storage Bucket 'barnhem-uploads' และ 'project_new_media' สำหรับอัปโหลดรูปภาพ
--
-- วิธีใช้งาน: คัดลอกทั้งหมดไปวางใน Supabase Dashboard -> SQL Editor -> กด Run ครั้งเดียว
-- (สามารถรันซ้ำได้โดยไม่กระทบข้อมูลเดิม)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) ตารางหลักทั้ง 6 ตาราง (ตรงตามโครงสร้างของ src/services/supabaseSync.ts)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.barnhem_members (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.barnhem_members
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_by TEXT,
  ADD COLUMN IF NOT EXISTS updated_by TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.barnhem_rewards (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.barnhem_rewards
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_by TEXT,
  ADD COLUMN IF NOT EXISTS updated_by TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.barnhem_sick_reports (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.barnhem_sick_reports
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_by TEXT,
  ADD COLUMN IF NOT EXISTS updated_by TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.barnhem_snack_bills (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.barnhem_snack_bills
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_by TEXT,
  ADD COLUMN IF NOT EXISTS updated_by TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.barnhem_supply_requests (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.barnhem_supply_requests
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_by TEXT,
  ADD COLUMN IF NOT EXISTS updated_by TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.barnhem_settings (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  allowed_emails TEXT[] NOT NULL DEFAULT ARRAY['barnhem.tscf@gmail.com']::TEXT[],
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.barnhem_settings
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS allowed_emails TEXT[] NOT NULL DEFAULT ARRAY['barnhem.tscf@gmail.com']::TEXT[],
  ADD COLUMN IF NOT EXISTS created_by TEXT,
  ADD COLUMN IF NOT EXISTS updated_by TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_barnhem_members_updated_at
  ON public.barnhem_members (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_barnhem_rewards_record_type
  ON public.barnhem_rewards ((data ->> 'recordType'));
CREATE INDEX IF NOT EXISTS idx_barnhem_settings_record_type
  ON public.barnhem_settings ((data ->> 'recordType'));
CREATE INDEX IF NOT EXISTS idx_barnhem_supply_requests_updated_at
  ON public.barnhem_supply_requests (updated_at DESC);

-- ----------------------------------------------------------------------------
-- 2) ตารางบันทึกทุกการกระทำและการเปลี่ยนแปลงแบบเรียลไทม์ (Real-Time Audit Log)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.barnhem_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  record_type TEXT,
  actor_uid TEXT,
  actor_email TEXT,
  old_data JSONB,
  new_data JSONB,
  changed_fields TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.barnhem_audit_logs
  ADD COLUMN IF NOT EXISTS table_name TEXT,
  ADD COLUMN IF NOT EXISTS record_id TEXT,
  ADD COLUMN IF NOT EXISTS action TEXT,
  ADD COLUMN IF NOT EXISTS record_type TEXT,
  ADD COLUMN IF NOT EXISTS actor_uid TEXT,
  ADD COLUMN IF NOT EXISTS actor_email TEXT,
  ADD COLUMN IF NOT EXISTS old_data JSONB,
  ADD COLUMN IF NOT EXISTS new_data JSONB,
  ADD COLUMN IF NOT EXISTS changed_fields TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_barnhem_audit_logs_changed_at
  ON public.barnhem_audit_logs (changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_barnhem_audit_logs_table_record
  ON public.barnhem_audit_logs (table_name, record_id);

-- ฟังก์ชันอัปเดต updated_at อัตโนมัติเมื่อมีการแก้ไขแถว
CREATE OR REPLACE FUNCTION public.fn_barnhem_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- ฟังก์ชันบันทึกประวัติการเพิ่ม/แก้ไข/ลบ ทุกตารางลง barnhem_audit_logs อัตโนมัติ
CREATE OR REPLACE FUNCTION public.fn_barnhem_audit_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_uid TEXT;
  v_actor_email TEXT;
  v_record_id TEXT;
  v_record_type TEXT;
  v_old_data JSONB := NULL;
  v_new_data JSONB := NULL;
  v_changed_fields TEXT[] := ARRAY[]::TEXT[];
  v_key TEXT;
BEGIN
  v_actor_uid := COALESCE(
    NULLIF(auth.uid()::text, ''),
    NULLIF((CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN NEW.updated_by ELSE OLD.updated_by END)::text, ''),
    NULLIF((CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN NEW.created_by ELSE OLD.created_by END)::text, '')
  );
  v_actor_email := NULLIF(LOWER(COALESCE(auth.jwt() ->> 'email', '')), '');

  IF TG_OP = 'INSERT' THEN
    v_record_id := NEW.id::text;
    v_new_data := NEW.data;
    v_record_type := COALESCE(NEW.data ->> 'recordType', TG_TABLE_NAME::text);
  ELSIF TG_OP = 'UPDATE' THEN
    v_record_id := NEW.id::text;
    v_old_data := OLD.data;
    v_new_data := NEW.data;
    v_record_type := COALESCE(NEW.data ->> 'recordType', OLD.data ->> 'recordType', TG_TABLE_NAME::text);

    IF OLD.data IS DISTINCT FROM NEW.data THEN
      FOR v_key IN
        SELECT DISTINCT k
        FROM (
          SELECT jsonb_object_keys(COALESCE(OLD.data, '{}'::jsonb)) AS k
          UNION
          SELECT jsonb_object_keys(COALESCE(NEW.data, '{}'::jsonb)) AS k
        ) keys
      LOOP
        IF COALESCE(OLD.data -> v_key, 'null'::jsonb) IS DISTINCT FROM COALESCE(NEW.data -> v_key, 'null'::jsonb) THEN
          v_changed_fields := array_append(v_changed_fields, v_key);
        END IF;
      END LOOP;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    v_record_id := OLD.id::text;
    v_old_data := OLD.data;
    v_record_type := COALESCE(OLD.data ->> 'recordType', TG_TABLE_NAME::text);
  END IF;

  INSERT INTO public.barnhem_audit_logs (
    table_name,
    record_id,
    action,
    record_type,
    actor_uid,
    actor_email,
    old_data,
    new_data,
    changed_fields,
    changed_at
  )
  VALUES (
    TG_TABLE_NAME::text,
    v_record_id,
    TG_OP::text,
    v_record_type,
    v_actor_uid,
    COALESCE(
      v_actor_email,
      CASE
        WHEN v_actor_uid IS NULL OR v_actor_uid = '00000000-0000-4000-8000-0000000000b1' THEN 'pin_4digit_internal'
        ELSE v_actor_uid
      END,
      'pin_4digit_internal'
    ),
    v_old_data,
    v_new_data,
    v_changed_fields,
    NOW()
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- ผูก Triggers กับทุกตารางหลักทั้ง 6 ตาราง
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'barnhem_members',
    'barnhem_rewards',
    'barnhem_sick_reports',
    'barnhem_snack_bills',
    'barnhem_supply_requests',
    'barnhem_settings'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_touch_updated_at ON public.%I', tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_touch_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.fn_barnhem_touch_updated_at()',
      tbl
    );

    EXECUTE format('DROP TRIGGER IF EXISTS trg_audit_log ON public.%I', tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_audit_log AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.fn_barnhem_audit_trigger()',
      tbl
    );
  END LOOP;
END $$;

-- View อ่านง่ายสำหรับดูประวัติการเปลี่ยนแปลงล่าสุดใน Supabase Table Editor
CREATE OR REPLACE VIEW public.barnhem_recent_changes_v AS
SELECT
  id,
  changed_at,
  table_name,
  action,
  record_id,
  record_type,
  actor_email,
  changed_fields
FROM public.barnhem_audit_logs
ORDER BY changed_at DESC
LIMIT 200;

-- ----------------------------------------------------------------------------
-- 3) ฟังก์ชันตรวจสอบสิทธิ์สมาชิกมูลนิธิ (RPC: barnhem_is_foundation_member)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.barnhem_is_foundation_member()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
  v_allowed BOOLEAN := FALSE;
BEGIN
  v_email := LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', '')));
  IF v_email = '' THEN
    RETURN FALSE;
  END IF;

  IF v_email = 'barnhem.tscf@gmail.com' THEN
    RETURN TRUE;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.barnhem_settings s
    WHERE s.id = 'main'
      AND EXISTS (
        SELECT 1
        FROM UNNEST(s.allowed_emails) AS allowed
        WHERE LOWER(TRIM(allowed)) = v_email
      )
  )
  INTO v_allowed;

  RETURN COALESCE(v_allowed, FALSE);
END;
$$;

REVOKE ALL ON FUNCTION public.barnhem_is_foundation_member() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.barnhem_is_foundation_member() TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4) สิทธิ์ & Row Level Security (RLS Policies)
--    เปิดให้หน้าเว็บและแท็บเล็ตส่วนกลาง อ่าน/เขียน/อัปเดตได้ปกติโดยไม่ติดสิทธิ์
-- ----------------------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON TABLE public.barnhem_members TO anon, authenticated;
GRANT ALL ON TABLE public.barnhem_rewards TO anon, authenticated;
GRANT ALL ON TABLE public.barnhem_sick_reports TO anon, authenticated;
GRANT ALL ON TABLE public.barnhem_snack_bills TO anon, authenticated;
GRANT ALL ON TABLE public.barnhem_supply_requests TO anon, authenticated;
GRANT ALL ON TABLE public.barnhem_settings TO anon, authenticated;
GRANT SELECT ON TABLE public.barnhem_audit_logs TO anon, authenticated;
GRANT SELECT ON public.barnhem_recent_changes_v TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.barnhem_audit_logs_id_seq TO anon, authenticated;

ALTER TABLE public.barnhem_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_sick_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_snack_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_supply_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_audit_logs ENABLE ROW LEVEL SECURITY;

-- ล้าง Policy เก่าที่อาจบล็อกสิทธิ์ แล้วสร้าง Policy ใหม่สำหรับทั้ง anon และ authenticated
DROP POLICY IF EXISTS "barnhem_members_foundation_all" ON public.barnhem_members;
DROP POLICY IF EXISTS "barnhem_members_public_all" ON public.barnhem_members;
CREATE POLICY "barnhem_members_public_all"
  ON public.barnhem_members
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "barnhem_rewards_foundation_all" ON public.barnhem_rewards;
DROP POLICY IF EXISTS "barnhem_rewards_public_all" ON public.barnhem_rewards;
CREATE POLICY "barnhem_rewards_public_all"
  ON public.barnhem_rewards
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "barnhem_sick_reports_foundation_all" ON public.barnhem_sick_reports;
DROP POLICY IF EXISTS "barnhem_sick_reports_public_all" ON public.barnhem_sick_reports;
CREATE POLICY "barnhem_sick_reports_public_all"
  ON public.barnhem_sick_reports
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "barnhem_snack_bills_foundation_all" ON public.barnhem_snack_bills;
DROP POLICY IF EXISTS "barnhem_snack_bills_public_all" ON public.barnhem_snack_bills;
CREATE POLICY "barnhem_snack_bills_public_all"
  ON public.barnhem_snack_bills
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "barnhem_supply_requests_foundation_all" ON public.barnhem_supply_requests;
DROP POLICY IF EXISTS "barnhem_supply_requests_kiosk_access" ON public.barnhem_supply_requests;
DROP POLICY IF EXISTS "barnhem_supply_requests_kiosk_insert" ON public.barnhem_supply_requests;
DROP POLICY IF EXISTS "barnhem_supply_requests_kiosk_update" ON public.barnhem_supply_requests;
DROP POLICY IF EXISTS "barnhem_supply_requests_public_all" ON public.barnhem_supply_requests;
CREATE POLICY "barnhem_supply_requests_public_all"
  ON public.barnhem_supply_requests
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "barnhem_settings_foundation_all" ON public.barnhem_settings;
DROP POLICY IF EXISTS "barnhem_settings_self_registration" ON public.barnhem_settings;
DROP POLICY IF EXISTS "barnhem_settings_nanny_kiosk_select" ON public.barnhem_settings;
DROP POLICY IF EXISTS "barnhem_settings_nanny_kiosk_insert" ON public.barnhem_settings;
DROP POLICY IF EXISTS "barnhem_settings_nanny_kiosk_update" ON public.barnhem_settings;
DROP POLICY IF EXISTS "barnhem_settings_public_all" ON public.barnhem_settings;
CREATE POLICY "barnhem_settings_public_all"
  ON public.barnhem_settings
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- Audit Log: อ่านได้อย่างเดียว (เขียนผ่าน Trigger fn_barnhem_audit_trigger เท่านั้น เพื่อความปลอดภัยของประวัติ)
DROP POLICY IF EXISTS "barnhem_audit_logs_read_foundation" ON public.barnhem_audit_logs;
DROP POLICY IF EXISTS "barnhem_audit_logs_public_select" ON public.barnhem_audit_logs;
CREATE POLICY "barnhem_audit_logs_public_select"
  ON public.barnhem_audit_logs
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- ----------------------------------------------------------------------------
-- 5) เปิดใช้งาน Supabase Realtime สำหรับทุกตารางหลัก + Audit Log
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  tbl TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;

  FOREACH tbl IN ARRAY ARRAY[
    'barnhem_members',
    'barnhem_rewards',
    'barnhem_sick_reports',
    'barnhem_snack_bills',
    'barnhem_supply_requests',
    'barnhem_settings',
    'barnhem_audit_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', tbl);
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

-- ----------------------------------------------------------------------------
-- 6) Storage Buckets ('barnhem-uploads' & 'project_new_media')
--    สำหรับภาพเช็คอิน / ไนท์วอช / ใบเสร็จ / ของหาย
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'barnhem-uploads',
    'barnhem-uploads',
    true,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'project_new_media',
    'project_new_media',
    true,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "barnhem_uploads_select" ON storage.objects;
CREATE POLICY "barnhem_uploads_select"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id IN ('barnhem-uploads', 'project_new_media'));

DROP POLICY IF EXISTS "barnhem_uploads_insert" ON storage.objects;
CREATE POLICY "barnhem_uploads_insert"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id IN ('barnhem-uploads', 'project_new_media'));

DROP POLICY IF EXISTS "barnhem_uploads_update" ON storage.objects;
CREATE POLICY "barnhem_uploads_update"
  ON storage.objects
  FOR UPDATE
  TO anon, authenticated
  USING (bucket_id IN ('barnhem-uploads', 'project_new_media'))
  WITH CHECK (bucket_id IN ('barnhem-uploads', 'project_new_media'));

DROP POLICY IF EXISTS "barnhem_uploads_delete" ON storage.objects;
CREATE POLICY "barnhem_uploads_delete"
  ON storage.objects
  FOR DELETE
  TO anon, authenticated
  USING (bucket_id IN ('barnhem-uploads', 'project_new_media'));

-- ลบ policy ชื่อเก่าถ้ามี (เพื่อไม่ให้ชนกัน)
DROP POLICY IF EXISTS "project_new_media_select" ON storage.objects;
DROP POLICY IF EXISTS "project_new_media_insert" ON storage.objects;
DROP POLICY IF EXISTS "project_new_media_update" ON storage.objects;
DROP POLICY IF EXISTS "project_new_media_delete" ON storage.objects;
