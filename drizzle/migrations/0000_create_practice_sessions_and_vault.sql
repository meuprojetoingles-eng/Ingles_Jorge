CREATE TABLE public.practice_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  topic text NOT NULL,
  category text NOT NULL DEFAULT 'free',
  difficulty text NOT NULL DEFAULT 'medium',
  duration_seconds integer NOT NULL DEFAULT 0,
  clarity_score integer NOT NULL DEFAULT 0,
  transcript jsonb NOT NULL DEFAULT '[]'::jsonb,
  scorecard jsonb NOT NULL DEFAULT '{}'::jsonb,
  audio_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX practice_sessions_user_created_idx ON public.practice_sessions (user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.practice_sessions TO authenticated;
GRANT ALL ON public.practice_sessions TO service_role;
ALTER TABLE public.practice_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own sessions select" ON public.practice_sessions FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own sessions insert" ON public.practice_sessions FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own sessions update" ON public.practice_sessions FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own sessions delete" ON public.practice_sessions FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.vault_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  session_id uuid REFERENCES public.practice_sessions(id) ON DELETE CASCADE,
  expression text NOT NULL,
  meaning text NOT NULL DEFAULT '',
  example text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vault_items_user_created_idx ON public.vault_items (user_id, created_at DESC);
CREATE INDEX vault_items_session_id_idx ON public.vault_items (session_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vault_items TO authenticated;
GRANT ALL ON public.vault_items TO service_role;
ALTER TABLE public.vault_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own vault select" ON public.vault_items FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own vault insert" ON public.vault_items FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own vault update" ON public.vault_items FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own vault delete" ON public.vault_items FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE POLICY "Own recordings select" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'recordings' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Own recordings insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'recordings' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Own recordings delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'recordings' AND (storage.foldername(name))[1] = (select auth.uid())::text);