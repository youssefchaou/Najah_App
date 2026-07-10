/*
# School Management - Phase 2 Schema

## Summary
Adds events, file attachments, quotes, and student management support.
Creates storage buckets for homework files and financial documents.

## New Tables
1. `events` - school events visible to parents (title, description, date, location, type)
2. `attachments` - file attachments for homework (teacher) and financial transactions (admin)
3. `quotes` - price quotes/devis prepared by admin for parents

## Modified Tables
- `students` - now also managed by admin (no change to schema, policy updates needed)

## Storage Buckets
- `homework-files` - for teacher homework attachments
- `financial-docs` - for admin financial document attachments
- `quote-docs` - for quote PDF/document attachments

## Security
- RLS on all new tables
- Storage bucket policies for authenticated users
*/

-- EVENTS
CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  event_date date NOT NULL,
  location text,
  type text NOT NULL DEFAULT 'general' CHECK (type IN ('general','holiday','meeting','exam','activity')),
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_events" ON events;
CREATE POLICY "select_events" ON events FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_events" ON events;
CREATE POLICY "insert_events" ON events FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('admin','teacher'))
  );

DROP POLICY IF EXISTS "update_events" ON events;
CREATE POLICY "update_events" ON events FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('admin','teacher'))
  );

DROP POLICY IF EXISTS "delete_events" ON events;
CREATE POLICY "delete_events" ON events FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role IN ('admin','teacher'))
  );

-- ATTACHMENTS
CREATE TABLE IF NOT EXISTS attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('homework','financial','quote')),
  entity_id uuid NOT NULL,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size bigint,
  mime_type text,
  uploaded_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_attachments" ON attachments;
CREATE POLICY "select_attachments" ON attachments FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_attachments" ON attachments;
CREATE POLICY "insert_attachments" ON attachments FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid())
  );

DROP POLICY IF EXISTS "delete_attachments" ON attachments;
CREATE POLICY "delete_attachments" ON attachments FOR DELETE
  TO authenticated USING (
    uploaded_by = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  );

-- QUOTES (Devis)
CREATE TABLE IF NOT EXISTS quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_number text NOT NULL,
  parent_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  student_id uuid REFERENCES students(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  amount numeric(12,2) NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','rejected','expired')),
  due_date date,
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_quotes" ON quotes;
CREATE POLICY "select_quotes" ON quotes FOR SELECT
  TO authenticated USING (
    auth.uid() = parent_id
    OR EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  );

DROP POLICY IF EXISTS "insert_quotes" ON quotes;
CREATE POLICY "insert_quotes" ON quotes FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  );

DROP POLICY IF EXISTS "update_quotes" ON quotes;
CREATE POLICY "update_quotes" ON quotes FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  );

DROP POLICY IF EXISTS "delete_quotes" ON quotes;
CREATE POLICY "delete_quotes" ON quotes FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  );

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_events_date ON events(event_date);
CREATE INDEX IF NOT EXISTS idx_attachments_entity ON attachments(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_quotes_parent_id ON quotes(parent_id);
CREATE INDEX IF NOT EXISTS idx_quotes_student_id ON quotes(student_id);

-- STORAGE BUCKETS
INSERT INTO storage.buckets (id, name, public) VALUES
  ('homework-files', 'homework-files', false),
  ('financial-docs', 'financial-docs', false),
  ('quote-docs', 'quote-docs', false)
ON CONFLICT (id) DO NOTHING;

-- STORAGE POLICIES for homework-files
DROP POLICY IF EXISTS "auth_upload_homework" ON storage.objects;
CREATE POLICY "auth_upload_homework" ON storage.objects FOR INSERT
  TO authenticated WITH CHECK (bucket_id = 'homework-files');

DROP POLICY IF EXISTS "auth_read_homework" ON storage.objects;
CREATE POLICY "auth_read_homework" ON storage.objects FOR SELECT
  TO authenticated USING (bucket_id = 'homework-files');

DROP POLICY IF EXISTS "auth_delete_homework" ON storage.objects;
CREATE POLICY "auth_delete_homework" ON storage.objects FOR DELETE
  TO authenticated USING (bucket_id = 'homework-files');

-- STORAGE POLICIES for financial-docs
DROP POLICY IF EXISTS "auth_upload_financial" ON storage.objects;
CREATE POLICY "auth_upload_financial" ON storage.objects FOR INSERT
  TO authenticated WITH CHECK (bucket_id = 'financial-docs');

DROP POLICY IF EXISTS "auth_read_financial" ON storage.objects;
CREATE POLICY "auth_read_financial" ON storage.objects FOR SELECT
  TO authenticated USING (bucket_id = 'financial-docs');

DROP POLICY IF EXISTS "auth_delete_financial" ON storage.objects;
CREATE POLICY "auth_delete_financial" ON storage.objects FOR DELETE
  TO authenticated USING (bucket_id = 'financial-docs');

-- STORAGE POLICIES for quote-docs
DROP POLICY IF EXISTS "auth_upload_quote" ON storage.objects;
CREATE POLICY "auth_upload_quote" ON storage.objects FOR INSERT
  TO authenticated WITH CHECK (bucket_id = 'quote-docs');

DROP POLICY IF EXISTS "auth_read_quote" ON storage.objects;
CREATE POLICY "auth_read_quote" ON storage.objects FOR SELECT
  TO authenticated USING (bucket_id = 'quote-docs');

DROP POLICY IF EXISTS "auth_delete_quote" ON storage.objects;
CREATE POLICY "auth_delete_quote" ON storage.objects FOR DELETE
  TO authenticated USING (bucket_id = 'quote-docs');
