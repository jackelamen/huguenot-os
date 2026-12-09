# Google Calendar sync: setup

The OS copies its dates to Google Calendar in the company account (huguenothealthcare@gmail.com) every 5 minutes.
It is one way: the OS is the source. Change a meeting in the OS, not in Google, or the next run puts it back.

What goes where:

- **Huguenot OS** calendar: meetings (with time, place, agenda and a link back), company days and closed days, time off.
  Each member who turns on *Show the company calendar* gets it shared to their own Google account, view only.
- **Huguenot OS · 개인 알림** calendar: personal reminders. Never shared. Each reminder invites only its owner, at its time.
- Meetings invite each attendee who turns on *Invite me to my meetings*, so Google shows its own pop-up and phone
  notification 10 minutes before. Guests get an email only when the time or guest list changes.

Each person chooses for themselves in **Settings > Google Calendar**. Invites only ever go to one of that person's own
sign-in addresses. Admins turn the whole sync on and choose what goes on the company calendar.

## One-time setup (about 10 minutes, admin)

The sync runs in the same Apps Script project as the notes pickup (docs/ai-setup.md), so it uses the same
`INTAKE_URL` and `INTAKE_SECRET` Script properties. Nothing new to sign up for.

1. **Deploy the function** `calendar-sync` (Claude can do this through the Supabase connector; by hand:
   `supabase functions deploy calendar-sync --no-verify-jwt`). No new secrets.
2. Open the Apps Script project in the company account (script.google.com, the notes pickup project).
3. **Replace `appsscript.json`** with `tools/apps-script/appsscript.json` (it adds the Calendar service and scope).
   If the file is hidden: Project Settings > tick *Show "appsscript.json" manifest file in editor*.
4. **Replace `notes-intake.gs`** with the new version (its `setup()` no longer deletes the calendar trigger).
5. **Add a file** `calendar-sync.gs` (Files > + > Script) and paste `tools/apps-script/calendar-sync.gs`.
6. Pick `setupCalendar` in the function menu and press **Run**. Google asks for permission once (now including
   Calendar): choose the company account, Advanced, Go to project, Allow.
7. In the OS: **Settings > Google Calendar**, turn on *Sync with Google Calendar*. Each person then turns on what they want.

Within 5 minutes Settings shows *Syncing every 5 minutes* and the event count. *Open in Google* opens the calendar.

## Stop or undo

- Turn the switch off in Settings: nothing more is changed in Google.
- Run `stopCalendar` in Apps Script to stop the trigger.
- Delete the two calendars in Google Calendar to remove everything the OS put there.

## Troubleshooting

- Settings shows *Sync stopped*: the script has not reported for 20 minutes. Open Apps Script > Executions.
- An error line in the card comes straight from the last run (for example a bad address). Fix it in the OS; the next run retries.
- Run `syncCalendar` by hand to see the log of one run.
