# AI v2.0 setup: meeting notes to suggestions

What it does: notes reach a meeting (pasted, emailed to the notes inbox, or dropped in the shared Drive folder), Claude Haiku 5.5 reads them, and the meeting owner gets suggestions (tasks, decisions, CRM log entries, next steps), each with the line of the notes it came from. Nothing is created until a person presses Accept. A task given to someone else becomes the usual "asks you to take" request.

Cost: about $1 to $3 a month for five people. The OS stops AI for the month at the budget in Settings > AI (default $10) and tells admins at 80%.

Everything below is done once. Steps 1 to 3 can be done by Claude if the Supabase connector in Claude is connected with the company account (huguenothealthcare@gmail.com).

## 1. Database

Supabase > SQL editor > New query > paste all of `supabase/schema.sql` > Run. It is safe to run again. This adds the AI read and write rules (suggestions are seen only by the person they are for and admins; only the server writes them).

## 2. Secrets

Supabase > Edge Functions > Secrets:

| Name | Value |
| --- | --- |
| `ANTHROPIC_API_KEY` | Already added. Never paste it in chat or in the repo. |
| `INTAKE_SECRET` | Any long random text, for example 40 characters from a password generator. The Apps Script in step 4 sends it so only it can deliver notes. |

In the Anthropic Console (company account), also set a monthly spend limit, for example $20, as a second guard.

## 3. Edge functions

From the repo folder, signed in to the Supabase CLI with the company account:

```
npx supabase login
npx supabase functions deploy ai-meeting-extract notes-intake --project-ref hqqizsarsphtdzjtvggk
```

`supabase/config.toml` turns the gateway's JWT check off for both functions; each one checks its caller itself (a signed-in member who is in the meeting, or the intake secret).

At this point Meetings > Import notes (paste) and the "Find action items" button work.

## 4. Notes inbox and Drive folder (Google Apps Script)

This runs inside the company Google account, so no Google Cloud project, password or token is needed.

1. Sign in to Google as huguenothealthcare@gmail.com and open https://script.google.com > New project. Name it "Huguenot OS notes pickup".
2. Project Settings (gear) > tick "Show appsscript.json manifest file in editor".
3. Editor: replace `Code.gs` with `tools/apps-script/notes-intake.gs`, and `appsscript.json` with `tools/apps-script/appsscript.json`.
4. Project Settings > Script properties > add:
   - `INTAKE_URL` = `https://hqqizsarsphtdzjtvggk.supabase.co/functions/v1/notes-intake`
   - `INTAKE_SECRET` = the same value as in step 2
5. Editor > choose `setup` > Run. Google asks for permission: Review permissions > choose the company account > Advanced > Go to Huguenot OS notes pickup > Allow. (The warning appears because the script is private to the company, not published.)
6. In Google Drive, share the new folder 회의록 수신함 with each team member as Editor.

Settings > AI then shows "checked 2 minutes ago" for mail and Drive.

How it decides what to take:
- Mail: only messages sent to huguenothealthcare+notes@gmail.com, from an address on the OS sign-in list (or a person's email in Settings > Team), and only when Gmail's sender checks passed. Others get the Gmail label "OS/not imported" and show in Settings > AI > Received notes.
- Drive: Google Docs (including Meet's "Take notes with Gemini"), .txt, .md, .vtt, .srt, .docx and PDF (converted by Google with OCR). The file owner must be a team member; files owned by the company account go to the first admin. A file is picked up 3 minutes after its last change. If several folders share the name, all are read (or set the Script property FOLDER_ID). To test, run `pollDrive` by hand: the Execution log lists each file and what happened to it.
- Each note joins the meeting on the same day that the sender attends with a similar title, or becomes a new meeting owned by the sender.

## 5. Team habit

Granola (free plan): at the end of a meeting, Share > Send via email > huguenothealthcare+notes@gmail.com. Save that address as a contact. The meeting owner gets one notification when the suggestions are ready.

## Where things are

- `modules/ai.js`: the panel on each meeting, Inbox > AI suggestions, Import notes, Settings > AI (`#ai`).
- `supabase/functions/_shared/core.ts`: prices, budget, quote check, meeting matching, output schema (tested by `qa/ai.test.mjs`).
- `supabase/functions/_shared/llm.ts`: the only place a model is called. Model and budget come from Settings > AI.
- `supabase/functions/_prompts/meeting_extract.ts`: the prompt. Bump `VERSION` when changing it; each suggestion stores the version that made it.
- Data: `ai_suggestions`, `ai_runs`, `ai_settings`, `ai_intake` in the records table. Rules in `records_guard()` (schema.sql) and `blockedReason()` (app/core.js).

## v2.1: OS Insights and the 07:50 morning briefing

- Function `ai-insights` (verify_jwt off, checks callers itself). Actions: `scan` (plain rules, no AI, no cost) and `brief` (Haiku ranks and writes; falls back to a plain list when AI is off, over budget or failing).
- Run `supabase/schema.sql`, then `supabase/schedule.sql` once (or the combined `ai-v2.1-setup.sql`). The schedule enables pg_cron and pg_net, stores a random secret in the vault, and adds two jobs: scan every 15 minutes, briefing at 07:50 KST Monday to Friday. The function skips holidays, company closed days and anyone away all day.
- Test: Home > Me > "Make my briefing now", Inbox > Needs attention > Check now, Settings > AI for the rule switches and thresholds.
- Collections: `insights`, `ai_briefings` (the person it is for reads and rates it). Rules live in `supabase/functions/_shared/insights.js`, shared with the browser and `qa/insights.test.mjs`.
- Gotcha: inside `ai_cron_ok`, name vault columns with an alias; a bare `secret` matches the encrypted column.

## v2.2: Ask the OS

The **Ask** button in the top bar opens a panel where anyone signed in asks a question in Korean or English.

- Edge function `ai-ask` (verify_jwt off; it checks the session itself). It reads records with the asker's own sign-in, so the same row-level security as the app applies: nobody gets an answer built from records they could not open. AI collections, notifications and sign-in data are never offered to the model.
- Read only. The model has four tools (`search`, `list`, `get`, `answer`, in `supabase/functions/_shared/ask.js`). Nothing is created or changed.
- Every answer carries numbered links to its records. A source the model names but did not read in that question is dropped with its marker.
- Cost: Haiku at low effort, at most 7 model turns per question, usually 2 or 3 (well under $0.01). Each question writes one `ai_runs` row (tokens, cost, steps, number of sources). The question and answer are not stored anywhere on the server; the panel keeps them in the browser tab only.
- Limits: 60 questions per person per day; the monthly AI budget applies. Switch: Settings > AI > Ask the OS. When AI is off, the budget is used up, or in demo mode, the panel falls back to plain word matches with no AI.
- No database change is needed. Deploy: `ai-ask/index.ts` plus `_shared/{db,llm,pipeline,core,ask_run}.ts`, `_shared/ask.js`, `_prompts/{ask,meeting_extract}.ts`.
- Tests: `node --experimental-strip-types qa/ask.test.mjs`.

## v2.3: a personal assistant for each person

Ask the OS is now each person's own assistant (same panel, same `ai-ask` function, Haiku, 60 messages a day, monthly cap).

- **Soul**: name, what it calls you, tone, answer language, personality, working style, values. Edited in Settings > My assistant (`#assistant`). Blank fields use a per-person default (Korean or English text, name 아리 / Ari).
- **Memory**: facts and preferences the person chose to save. The assistant proposes a memory; it is saved only when the person confirms. Visible, editable and deletable on the same page.
- **Privacy**: both live in `public.assistant_notes`, readable only by their owner under RLS, admins included. The function reads them with the asker's own sign-in. They are not written to `ai_runs`.
- **Actions**: the model proposes (task, reminder, task change, CRM note, memory, its own settings). The panel shows each as a card; confirming writes it with `store.put` in the browser, so `blockedReason` and `records_guard` apply and the usual notifications go out.
- **Setup**: run `supabase/migrations/2026-12-09-assistant.sql` once in the SQL editor. Until then the assistant uses its defaults and the settings page says the SQL is missing.
- Code: `supabase/functions/_shared/assistant.js` (defaults, checks, proposal schema), `modules/assistant.js` (data, confirm, settings page), `modules/ask.js` (panel). Tests: `node --experimental-strip-types qa/assistant.test.mjs`.

### Step 2: assistant to assistant

- Ask your assistant to check something with a teammate ("ask Gwangsu whether ..."). It drafts a request card; you send it.
- The teammate gets a notification and a count on their Ask button. In their panel: **Draft a reply** (their own assistant drafts it from the records they can see), **Write it myself**, **Make it my task**, or **Can't help**. Nothing goes back until they press Send.
- The answer shows at the top of your panel. Requests are `asst_requests` rows in `records`, seen only by the two people (not admins). Rules in `records_guard` and `blockedReason`.
- Setup: run `supabase/migrations/2026-12-09-assistant-requests.sql` (after the assistant SQL).
