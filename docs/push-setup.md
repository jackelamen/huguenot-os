# Push notifications

The OS sends notifications to phones and computers through Web Push, even when the OS is closed.

## What is sent, and to whom

| Kind | Who gets it | When |
| --- | --- | --- |
| My reminders | the reminder's own person | when its time comes (also after a snooze); never more than 10 minutes late |
| Meetings | each invitee (`meetings.attendees`) | 5, 10, 15 or 30 minutes before (the "How early" setting, default 10) |
| Tasks given to me | the person in `to` | assigned, asked to take one, accepted, declined |
| Mentions and replies | the person in `to` | mentions in tasks and channels, comments on your work, thread replies |
| Assistant requests | the person in `to` | a teammate's assistant asks, or answers |
| Today's focus | each person | the 07:50 KST briefing notification |
| Other updates | the person in `to` | everything else that lands in the Inbox |

Every in-app notification is already private to its `to` person, so a push goes only to that person's devices. Each person can switch categories off, set quiet hours (default 22:00 to 07:00 KST) and pause on days off (all-day time off in the calendar). Their own reminders always come; meetings come in quiet hours but not on days off. A master switch pauses every device.

Dedupe: when the OS is open in front, Chrome, Edge and Firefox skip the system pop-up because the in-app bell and pop-ups already show it. Safari must show every push (it turns push off otherwise), so it uses the same tag as the in-app alert. A reminder the open OS tab already popped up is not pushed again.

## How it is wired

1. A device turns on: `app/push.js` asks the `push` function for the public key (`action: key`), subscribes, and saves the device with `public.push_register()`.
2. A new row in `notifications` fires the trigger `records_push`, which calls the function (`action: notify`) through pg_net.
3. pg_cron runs `action: tick` every minute for reminders and meetings.
4. `push_log` records what was sent, so nothing goes twice.
5. The VAPID key pair is created by the function the first time and kept in the vault (`push_vapid`). Setting the secrets `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` overrides it (changing keys means every device must turn on again).

## Setup (once)

1. Supabase > SQL editor > paste `supabase/migrations/2026-12-09-push.sql` > Run. It needs `schedule.sql` to have run first (it reuses its cron secret).
2. The edge function `push` is deployed with verify_jwt off (`supabase/config.toml`).
3. On each device: open the OS, Settings > Notifications > Turn on for this device. A test arrives straight away.

## iPhone and iPad

Web Push works only in the app added to the Home Screen, on iOS or iPadOS 16.4 or later. In Safari, Settings shows the Add to Home Screen steps instead of the button.

## Checking

- `select key, at from push_log order by at desc limit 20;` what was sent.
- `select person_id, device, last_ok_at, fails from push_subscriptions;` devices (rows with many fails are removed after 10).
- `select status_code, content from net._http_response order by created desc limit 5;` the function's answers.
