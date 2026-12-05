# คู่มือเชื่อมต่อ Supabase เต็มรูปแบบ + GitHub + Vercel (Barnhem Super App)

## ขั้นตอนที่ 1: ตั้งค่าฐานข้อมูลและ Real-Time Audit Log ใน Supabase
1. เปิด **Supabase Dashboard** ของโปรเจกต์ `https://hewwmqbmdmfvflajchce.supabase.co`
2. ไปที่เมนู **SQL Editor** → **New query**
3. คัดลอกโค้ดทั้งหมดจากไฟล์ `supabase_barnhem_full_setup.sql` มาวาง แล้วกด **Run**
   - สร้างตารางหลัก 6 ตาราง (`barnhem_members`, `barnhem_rewards`, `barnhem_sick_reports`, `barnhem_snack_bills`, `barnhem_supply_requests`, `barnhem_settings`)
   - สร้างตารางบันทึกทุกการเปลี่ยนแปลงแบบเรียลไทม์ `barnhem_audit_logs` พร้อม Trigger อัตโนมัติ (บันทึกทุก `INSERT`, `UPDATE`, `DELETE` พร้อมผู้ทำรายการและฟิลด์ที่เปลี่ยน)
   - เปิด **Supabase Realtime** ครบทั้ง 7 ตาราง และตั้งค่า Storage Bucket `project_new_media` สำหรับรูปภาพ
4. ไปที่ **Authentication** → **Providers** → เปิดใช้งาน **Google** (ใส่ Google Client ID & Secret)

---

## ขั้นตอนที่ 2: ส่งโค้ดขึ้น GitHub
1. กดปุ่ม **Export to GitHub** ใน AI Studio หรือรันคำสั่งบนเครื่อง:
   ```bash
   git init
   git add .
   git commit -m "Barnhem Super App ready for Vercel & Supabase"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/<REPO_NAME>.git
   git push -u origin main
   ```
   *(ไฟล์ `.env*` จะไม่ถูกอัปโหลดขึ้น GitHub อัตโนมัติตาม `.gitignore` เพื่อความปลอดภัย)*

---

## ขั้นตอนที่ 3: Deploy บน Vercel
1. เข้า [vercel.com](https://vercel.com) → **Add New...** → **Project** → เลือก Repository จาก GitHub
2. Vercel จะอ่านค่าจาก `vercel.json` ให้อัตโนมัติ (`Framework: Vite`, `Build Command: npm run build`, `Output Directory: dist`)
3. ในหัวข้อ **Environment Variables** ให้เพิ่ม 3 ค่านี้:
   - `VITE_SUPABASE_URL` = `https://hewwmqbmdmfvflajchce.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = *(Anon / Public Key จาก Supabase → Project Settings → API)*
   - `VITE_SUPABASE_STORAGE_BUCKET` = `project_new_media`
4. กด **Deploy** แล้วคัดลอกลิงก์เว็บ Vercel ที่ได้ (เช่น `https://your-app.vercel.app`)

---

## ขั้นตอนที่ 4: ผูกลิงก์ Vercel กับ Supabase Google Login (สำคัญ)
1. กลับไปที่ **Supabase Dashboard** → **Authentication** → **URL Configuration**
2. ช่อง **Site URL**: ใส่ URL ของ Vercel เช่น `https://your-app.vercel.app`
3. ช่อง **Redirect URLs**: กดเพิ่ม `https://your-app.vercel.app/**`
4. เข้าหน้าเว็บ Vercel → เข้า **โหมดผู้สร้างสูงสุด (Creator Mode)** → กด **☁️ เชื่อมต่อ Google (Supabase)** ด้วยอีเมล `barnhem.tscf@gmail.com` → กด **⬆️ บันทึกข้อมูลขึ้น Supabase** เพื่อซิงค์ข้อมูลเริ่มต้นเข้าคลาวด์ทันที
