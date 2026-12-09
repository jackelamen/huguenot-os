# Company Drive for files: setup

New task files go to the company **Shared Drive**, so everyone on the team can open them in Google Drive and they stay with
the company, not with one person. A small preview of each photo stays in the OS so photos show on task cards.
If Drive is not connected, or Google is down, files go to the OS's own storage as before (see docs/task-files.md).

How it works: the browser sends the file to the OS function `drive-files`, which checks the person is a team member and not a
viewer, then asks the Apps Script in the company account (tools/apps-script/drive-files.gs) to write it into the Shared Drive,
3 MB at a time. Nobody signs in to Google for this. Files land in `Tasks / <task title> · <id>`.

## One-time setup (about 15 minutes, admin)

1. **Shared Drive id.** Open the Shared Drive in the company account. The address ends with the drive's id:
   `drive.google.com/drive/folders/<ID>`. Copy the ID. Check that huguenothealthcare@gmail.com is a **Manager** or
   **Content manager** (Manage members).
2. **Apps Script.** Open the notes pickup project (script.google.com, company account).
   - Replace `appsscript.json` with `tools/apps-script/appsscript.json` (adds the web app setting; scopes are unchanged).
   - Add a file `drive-files.gs` (Files > + > Script) and paste `tools/apps-script/drive-files.gs`.
     Keep `notes-intake.gs` and `calendar-sync.gs` as they are.
   - Project Settings > Script properties > add `DRIVE_ROOT_ID` = the ID from step 1.
   - Pick `checkDrive` in the function menu and **Run**. The log should end with OK.
3. **Deploy as a web app.** Deploy > New deployment > type Web app. Execute as: **Me**. Who has access: **Anyone**.
   Deploy, allow access if asked, and copy the **Web app URL** (ends in `/exec`).
   Anyone can reach the address, but every call needs the secret INTAKE_SECRET, so only the OS can use it.
4. **Supabase secret.** Supabase (company account) > Edge Functions > Secrets > add `DRIVE_SCRIPT_URL` = the Web app URL.
   Deploy the function `drive-files` with verify_jwt off (Claude can do this through the Supabase connector;
   by hand: `supabase functions deploy drive-files --no-verify-jwt`).
5. **Who can open files.** Add each team member's Google email to the Shared Drive as **Viewer** (Manage members).
   The OS cannot do this for you. A member who is not added sees Google's "request access" page instead of the file.
6. **Try it.** In the OS, attach a file to a task. It shows "Company Drive" next to its name, and appears in the Shared Drive
   under Tasks.

## Notes

- If you redeploy the web app after editing the script, choose **Manage deployments > Edit > New version**, so the URL stays the same.
- Removing a file in the OS moves it to the Shared Drive's trash (kept 30 days).
- Old files stay in the OS's own storage and keep working. Moving them over is a later step.
- Limits: 25 MB per file, 10 files at a time. Shared Drive storage counts against the Google account's plan.
