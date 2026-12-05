-- ============================================================================
-- Barnhem Super App — Full Production Supabase SQL Setup
-- Includes:
--   1) 6 Core Tables matching src/services/supabaseSync.ts
--   2) Real-Time Audit Log Table (barnhem_audit_logs) + Automatic Triggers
--   3) RPC Function barnhem_is_foundation_member() & Strict RLS Policies
--   4) Supabase Realtime Publication for ALL 7 Tables (REPLICA IDENTITY FULL)
--   5) Storage Bucket 'project_new_media' & Policies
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

CREATE TABLE IF NOT EXISTS public.barnhem_rewards (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.barnhem_sick_reports (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.barnhem_snack_bills (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.barnhem_supply_requests (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.barnhem_settings (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  allowed_emails TEXT[] NOT NULL DEFAULT ARRAY['barnhem.tscf@gmail.com']::TEXT[],
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN NEW.updated_by ELSE OLD.updated_by END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN NEW.created_by ELSE OLD.created_by END
  );
  v_actor_email := NULLIF(LOWER(COALESCE(auth.jwt() ->> 'email', '')), '');

  IF TG_OP = 'INSERT' THEN
    v_record_id := NEW.id;
    v_new_data := NEW.data;
    v_record_type := COALESCE(NEW.data ->> 'recordType', TG_TABLE_NAME);
  ELSIF TG_OP = 'UPDATE' THEN
    v_record_id := NEW.id;
    v_old_data := OLD.data;
    v_new_data := NEW.data;
    v_record_type := COALESCE(NEW.data ->> 'recordType', OLD.data ->> 'recordType', TG_TABLE_NAME);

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

    IF TG_TABLE_NAME = 'barnhem_settings' AND (OLD.allowed_emails IS DISTINCT FROM NEW.allowed_emails) THEN
      v_changed_fields := array_append(v_changed_fields, 'allowed_emails');
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    v_record_id := OLD.id;
    v_old_data := OLD.data;
    v_record_type := COALESCE(OLD.data ->> 'recordType', TG_TABLE_NAME);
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
    TG_TABLE_NAME,
    v_record_id,
    TG_OP,
    v_record_type,
    v_actor_uid,
    COALESCE(v_actor_email, 'kiosk_or_anon'),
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
-- ----------------------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON TABLE public.barnhem_members TO authenticated;
GRANT ALL ON TABLE public.barnhem_rewards TO authenticated;
GRANT ALL ON TABLE public.barnhem_sick_reports TO authenticated;
GRANT ALL ON TABLE public.barnhem_snack_bills TO authenticated;
GRANT ALL ON TABLE public.barnhem_supply_requests TO anon, authenticated;
GRANT ALL ON TABLE public.barnhem_settings TO anon, authenticated;
GRANT SELECT ON TABLE public.barnhem_audit_logs TO authenticated;
GRANT SELECT ON public.barnhem_recent_changes_v TO authenticated;

ALTER TABLE public.barnhem_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_sick_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_snack_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_supply_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barnhem_audit_logs ENABLE ROW LEVEL SECURITY;

-- สมาชิก รางวัล แจ้งป่วย บิลขนม: เฉพาะผู้ใช้ Google ที่ได้รับอนุญาต
DROP POLICY IF EXISTS "barnhem_members_foundation_all" ON public.barnhem_members;
CREATE POLICY "barnhem_members_foundation_all"
  ON public.barnhem_members
  FOR ALL
  TO authenticated
  USING (public.barnhem_is_foundation_member())
  WITH CHECK (public.barnhem_is_foundation_member());

DROP POLICY IF EXISTS "barnhem_rewards_foundation_all" ON public.barnhem_rewards;
CREATE POLICY "barnhem_rewards_foundation_all"
  ON public.barnhem_rewards
  FOR ALL
  TO authenticated
  USING (public.barnhem_is_foundation_member())
  WITH CHECK (public.barnhem_is_foundation_member());

DROP POLICY IF EXISTS "barnhem_sick_reports_foundation_all" ON public.barnhem_sick_reports;
CREATE POLICY "barnhem_sick_reports_foundation_all"
  ON public.barnhem_sick_reports
  FOR ALL
  TO authenticated
  USING (public.barnhem_is_foundation_member())
  WITH CHECK (public.barnhem_is_foundation_member());

DROP POLICY IF EXISTS "barnhem_snack_bills_foundation_all" ON public.barnhem_snack_bills;
CREATE POLICY "barnhem_snack_bills_foundation_all"
  ON public.barnhem_snack_bills
  FOR ALL
  TO authenticated
  USING (public.barnhem_is_foundation_member())
  WITH CHECK (public.barnhem_is_foundation_member());

-- คำขอเบิกของใช้ & แฟ้มใบเสร็จ (PIN 0005): รองรับทั้ง Google Login และเครื่องแท็บเล็ตส่วนกลาง
DROP POLICY IF EXISTS "barnhem_supply_requests_foundation_all" ON public.barnhem_supply_requests;
CREATE POLICY "barnhem_supply_requests_foundation_all"
  ON public.barnhem_supply_requests
  FOR ALL
  TO authenticated
  USING (public.barnhem_is_foundation_member())
  WITH CHECK (public.barnhem_is_foundation_member());

DROP POLICY IF EXISTS "barnhem_supply_requests_kiosk_access" ON public.barnhem_supply_requests;
CREATE POLICY "barnhem_supply_requests_kiosk_access"
  ON public.barnhem_supply_requests
  FOR SELECT
  TO anon
  USING (true);

DROP POLICY IF EXISTS "barnhem_supply_requests_kiosk_insert" ON public.barnhem_supply_requests;
CREATE POLICY "barnhem_supply_requests_kiosk_insert"
  ON public.barnhem_supply_requests
  FOR INSERT
  TO anon
  WITH CHECK (true);

DROP POLICY IF EXISTS "barnhem_supply_requests_kiosk_update" ON public.barnhem_supply_requests;
CREATE POLICY "barnhem_supply_requests_kiosk_update"
  ON public.barnhem_supply_requests
  FOR UPDATE
  TO anon
  USING (true)
  WITH CHECK (true);

-- ตารางตั้งค่า / ประกาศ / โหวต / ตารางกะ 2026-2027 / ลงทะเบียน
DROP POLICY IF EXISTS "barnhem_settings_foundation_all" ON public.barnhem_settings;
CREATE POLICY "barnhem_settings_foundation_all"
  ON public.barnhem_settings
  FOR ALL
  TO authenticated
  USING (public.barnhem_is_foundation_member())
  WITH CHECK (public.barnhem_is_foundation_member());

-- ให้ผู้สมัครใหม่จัดการแถว registration__<uid> ของตัวเองได้
DROP POLICY IF EXISTS "barnhem_settings_self_registration" ON public.barnhem_settings;
CREATE POLICY "barnhem_settings_self_registration"
  ON public.barnhem_settings
  FOR ALL
  TO authenticated
  USING (id = ('registration__' || auth.uid()::text))
  WITH CHECK (id = ('registration__' || auth.uid()::text));

-- ให้เครื่องแท็บเล็ตส่วนกลางซิงค์ตารางกะพี่เลี้ยง & ไนท์วอช (nanny_2027__main) ได้แบบเรียลไทม์
DROP POLICY IF EXISTS "barnhem_settings_nanny_kiosk_select" ON public.barnhem_settings;
CREATE POLICY "barnhem_settings_nanny_kiosk_select"
  ON public.barnhem_settings
  FOR SELECT
  TO anon
  USING (id = 'nanny_2027__main');

DROP POLICY IF EXISTS "barnhem_settings_nanny_kiosk_insert" ON public.barnhem_settings;
CREATE POLICY "barnhem_settings_nanny_kiosk_insert"
  ON public.barnhem_settings
  FOR INSERT
  TO anon
  WITH CHECK (id = 'nanny_2027__main');

DROP POLICY IF EXISTS "barnhem_settings_nanny_kiosk_update" ON public.barnhem_settings;
CREATE POLICY "barnhem_settings_nanny_kiosk_update"
  ON public.barnhem_settings
  FOR UPDATE
  TO anon
  USING (id = 'nanny_2027__main')
  WITH CHECK (id = 'nanny_2027__main');

-- Audit Log: อ่านได้เฉพาะสมาชิกมูลนิธิที่ยืนยันตัวตนแล้ว (แก้ไข/ลบไม่ได้)
DROP POLICY IF EXISTS "barnhem_audit_logs_read_foundation" ON public.barnhem_audit_logs;
CREATE POLICY "barnhem_audit_logs_read_foundation"
  ON public.barnhem_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.barnhem_is_foundation_member());

-- ----------------------------------------------------------------------------
-- 5) เปิดใช้งาน Supabase Realtime สำหรับทุกตาราง (รวม Audit Log)
-- ----------------------------------------------------------------------------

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
-- 6) Storage Bucket 'project_new_media' สำหรับภาพเช็คอิน / ไนท์วอช / ใบเสร็จ / ของหาย
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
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
