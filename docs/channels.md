# Channels

`modules/chat.js`. Slack-style team chat by topic.

## Writing
- Rich message box (contenteditable). **Aa** shows or hides the formatting bar: bold, italic, underline, strike, heading, link, numbered and bulleted lists, quote, inline code, code block. Keyboard: Ctrl/Cmd+B, I, U, K, Shift+X.
- Typing `- `, `1. `, `> ` or three backticks at the start of a line starts a list, quote or code block.
- Enter sends, Shift+Enter adds a line (a new item in a list; on an empty item it leaves the list). In a code block Enter adds a line.
- `+` attaches files (also paste or drop on the room). Up to 10 per message, 25 MB each. Stored in Supabase Storage under `chat/<channelId>/` (demo mode keeps them in the browser, 2 MB each).
- Emoji picker with English and Korean search; @mentions as before.

## Storage format
Messages are saved as plain markdown in `chat_messages.text`, so search, Ask the OS and notifications read text:
`**bold**`, `_italic_`, `++underline++`, `~~strike~~`, `` `code` ``, fenced code blocks, `> quote`, `- list`, `1. list`, `### heading`, `[text](https://…)`.
`render()` escapes everything first and only adds known tags; links are https, http or mailto only.

## Reactions and threads
- `chat_reactions { msgId, channelId, by, emoji, at }`, one row per person per emoji.
- Thread replies are `chat_messages` with `parentId`. Replying notifies the parent's author and earlier repliers. Deleting a message that has replies keeps a "This message was deleted." placeholder.

## Private channels
- `chat_channels.private = true` with `members[]`. Invite only: only members see the channel, its messages, reactions and files, admins included.
- Any member can invite; only the person who made it (`createdBy`) removes others or deletes it; anyone can leave (`chat_leave()` in the database).
- Rules live in three places that must match: `blockedReason()`/`canChange()` in `app/core.js`, `records_guard()` plus the read policy and `chat_visible()` in `supabase/schema.sql`, and the storage read policy. Migration: `supabase/migrations/2026-12-09-private-channels.sql`.
