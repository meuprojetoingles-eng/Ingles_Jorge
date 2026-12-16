CREATE OR REPLACE FUNCTION public.get_progress_stats(tz text DEFAULT 'UTC')
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'total_seconds', COALESCE((SELECT sum(duration_seconds) FROM public.practice_sessions WHERE user_id = (select auth.uid())), 0),
    'session_count', (SELECT count(*) FROM public.practice_sessions WHERE user_id = (select auth.uid())),
    'avg_score', COALESCE((SELECT round(avg(clarity_score)) FROM public.practice_sessions WHERE user_id = (select auth.uid())), 0),
    'days', COALESCE((
      SELECT jsonb_agg(d ORDER BY d.day)
      FROM (
        SELECT (created_at AT TIME ZONE tz)::date AS day,
               sum(duration_seconds) AS seconds,
               count(*) AS sessions,
               round(avg(clarity_score)) AS avg_score
        FROM public.practice_sessions
        WHERE user_id = (select auth.uid())
          AND created_at > now() - interval '120 days'
        GROUP BY 1
      ) d
    ), '[]'::jsonb)
  );
$$;
REVOKE EXECUTE ON FUNCTION public.get_progress_stats(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_progress_stats(text) TO authenticated, service_role;