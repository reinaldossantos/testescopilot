-- ============================================================
-- MIGRAÇÃO: Campo avatar_url na tabela usuarios
-- Execute no SQL Editor do Supabase
-- ============================================================

-- 1. Adiciona campo de avatar
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- 2. Cria bucket para avatars no Storage do Supabase
-- Execute também no SQL Editor:
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- 3. Policy: qualquer usuário autenticado pode fazer upload do próprio avatar
CREATE POLICY IF NOT EXISTS "Users can upload own avatar"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'avatars');

CREATE POLICY IF NOT EXISTS "Avatars are publicly accessible"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'avatars');

CREATE POLICY IF NOT EXISTS "Users can update own avatar"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'avatars');

-- 4. Verifica
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'usuarios' AND column_name = 'avatar_url';
