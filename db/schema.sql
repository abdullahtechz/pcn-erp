CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS settings(id int PRIMARY KEY DEFAULT 1 CHECK(id=1),
 fine_per_day int NOT NULL DEFAULT 2500, allowed_leaves int NOT NULL DEFAULT 2, min_attendance int NOT NULL DEFAULT 75,
 grace_minutes int NOT NULL DEFAULT 15, deduction_per_day int NOT NULL DEFAULT 2500,
 shift_start time NOT NULL DEFAULT '08:00', shift_end time NOT NULL DEFAULT '17:00', section_capacity int NOT NULL DEFAULT 40);
INSERT INTO settings(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS students(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), roll_no text UNIQUE NOT NULL, biometric_id text UNIQUE NOT NULL,
 full_name text NOT NULL, program text NOT NULL, section text NOT NULL DEFAULT 'A', tuition_fee int NOT NULL DEFAULT 0, lab_fee int NOT NULL DEFAULT 0,
 hostel_resident boolean NOT NULL DEFAULT false, blood_group text, active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS staff(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), biometric_id text UNIQUE NOT NULL, full_name text NOT NULL,
 role_title text NOT NULL, basic_salary int NOT NULL, allowed_leaves int, active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), username text UNIQUE NOT NULL, password_hash text NOT NULL,
 role text NOT NULL CHECK(role IN('principal','accountant','faculty','student')), student_id uuid REFERENCES students(id),
 must_change boolean NOT NULL DEFAULT true, active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS devices(serial text PRIMARY KEY, name text NOT NULL, active boolean NOT NULL DEFAULT true, last_seen timestamptz);
CREATE TABLE IF NOT EXISTS biometric_logs(id bigserial PRIMARY KEY, biometric_id text NOT NULL, person_type text NOT NULL DEFAULT 'unknown',
 punch_time timestamptz NOT NULL, device_id text, verify_mode text, status text, UNIQUE(biometric_id,punch_time));
CREATE INDEX IF NOT EXISTS punch_day ON biometric_logs(biometric_id,punch_time);
CREATE TABLE IF NOT EXISTS holidays(day date PRIMARY KEY, note text);
CREATE TABLE IF NOT EXISTS approved_leaves(id bigserial PRIMARY KEY, biometric_id text NOT NULL, day date NOT NULL, reason text NOT NULL, UNIQUE(biometric_id,day));
CREATE TABLE IF NOT EXISTS fee_challans(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES students(id), month date NOT NULL,
 base_fee int NOT NULL, absences int NOT NULL DEFAULT 0, shortage_fine int NOT NULL DEFAULT 0, adjustment int NOT NULL DEFAULT 0, net_total int NOT NULL,
 paid_status text NOT NULL DEFAULT 'unpaid' CHECK(paid_status IN('unpaid','paid')), paid_at timestamptz, paid_by text, UNIQUE(student_id,month));
CREATE TABLE IF NOT EXISTS payroll_records(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL REFERENCES staff(id), month date NOT NULL,
 basic_salary int NOT NULL, leaves_taken int NOT NULL DEFAULT 0, excess_leaves int NOT NULL DEFAULT 0, deduction int NOT NULL DEFAULT 0, adjustment int NOT NULL DEFAULT 0,
 net_pay int NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','approved')), approved_by text, approved_at timestamptz, UNIQUE(staff_id,month));
CREATE TABLE IF NOT EXISTS results(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL REFERENCES students(id), title text NOT NULL, term text NOT NULL,
 percentage numeric(5,2) NOT NULL, grade text NOT NULL, remarks text, file_path text, file_name text, mime text, uploaded_by text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS broadcasts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), audience text NOT NULL CHECK(audience IN('all','students','staff','hostel')),
 message text NOT NULL, created_by text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS audit_logs(id bigserial PRIMARY KEY, actor text, action text NOT NULL, target_table text, target_id text, old_value jsonb, new_value jsonb, reason text, created_at timestamptz NOT NULL DEFAULT now());
CREATE OR REPLACE FUNCTION no_delete() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'Deleting from % is not allowed', TG_TABLE_NAME; END $$ LANGUAGE plpgsql;
CREATE OR REPLACE FUNCTION no_update() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'Audit records cannot be changed'; END $$ LANGUAGE plpgsql;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['fee_challans','payroll_records','biometric_logs','audit_logs'] LOOP
 EXECUTE format('DROP TRIGGER IF EXISTS nodel ON %I; CREATE TRIGGER nodel BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION no_delete()',t,t); END LOOP; END $$;
DROP TRIGGER IF EXISTS noupd ON audit_logs; CREATE TRIGGER noupd BEFORE UPDATE ON audit_logs FOR EACH ROW EXECUTE FUNCTION no_update();
