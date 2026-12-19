<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Voice calls go browser → `/api/live` WebSocket (`src/lib/live-relay.server.ts`, dispatched in `src/server.ts`, served in dev by `live-vite-plugin.ts`) → AI Gateway Live. Why: the relay must stay open for heartbeats; a one-shot endpoint hangs up the call.
- The relay verifies the caller's access token and takes topic and difficulty from the `app.start` message before opening a Gateway session. Why: calls are billed, so only signed-in learners may start one.
- `src/hooks/use-live-voice.ts` owns microphone, WebRTC, heartbeat and cleanup; pages use its state and actions only. Why: duplicated media effects leak paid sessions.
- Voice-call resume after background (mic track health, ask-Sam timeout, wake-lock eligibility, flag recovery) lives in the browser-safe `voice-session` module so the call hook, orb and tests share them. Why: locking the phone must not leave SpeechRecognition, the mic or AudioContext stuck.
- The post-call report is one structured-output Responses call in `src/lib/scorecard.server.ts`, saved by the `createSessionReport` server function. Why: scoring, saving the session and filling the vault must happen together.
- Signed-in pages live under `src/routes/_authenticated/` and read their own rows with the browser client (RLS); totals come from the `get_progress_stats` SQL function. Why: aggregates must cover all rows, not one page of them.
- Pure rules (streak, score clamp, transcript joining, minimum words) live in `src/lib/progress.ts`, `scorecard.ts`, `transcript.ts` with tests in `src/test/rules.test.ts`.
- After changing models, rerun `bunx ai-gateway generate --model openai/gpt-live-1.1 --model openai/gpt-6-astra`. Why: generated types select each model's request contract.
- Call levels are the single list `difficultyIds` in `src/lib/topics.ts`; the relay, the report input and the pages validate with it, and each level needs a Sam note in `difficultyNotes`. Why: a level missing in one place silently falls back to medium.
- Call speak modes are the single list `speakModeIds` in `src/lib/speak-mode.ts`; the chat API, recognition language, report input and pages validate with it. Why: a missing mode silently falls back to English speech.
- Shadowing (`src/components/shadowing.tsx`) records and checks the learner's repetition in the browser only; the word comparison is the pure `compareShadowing` in `src/lib/shadowing.ts`. Why: practice must be instant and free, with no upload or AI call per attempt.
