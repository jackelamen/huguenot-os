# Files on tasks

What it does: anyone on the team can attach photos, screenshots, PDFs and documents to a task. Open a task, then press **Attach files**, drop files onto the task window, or paste a screenshot (Ctrl+V or ⌘V). On a phone, Attach files offers the camera and the photo library. Images show as thumbnails you can tap to enlarge; other files show as a list with name, size, who added it and when.

## Who can do what

- Members and admins can attach files to any task they can open, the same as commenting. Viewers can look but not attach.
- A file is removed by the person who added it, or by an admin. If an admin removes someone's file, that person is told.
- The task's owner and assignee get a notification when someone else attaches files.
- Deleting a task deletes its files too.
- Tutorials (practice mode) never upload: a file picked there shows on screen only and is gone when the tutorial ends.

## Where the files live

New files go to the company Google Shared Drive when it is connected (docs/drive-setup.md); photos keep a small preview in the OS. Files added before that, or while Drive is not connected, live in the OS's own storage as described next.

In the OS's own Supabase project, in the private storage bucket `files` (the same one Docs uses), under `tasks/<task id>/`. Nothing is public: a file opens only through a link the OS makes for a signed-in member, and that link stops working after one hour.

Why not Google Drive: Drive would need a new Apps Script web app that accepts uploads, a shared secret, and every member signed in to Google with the folder shared to them, and the OS still could not show thumbnails without making files public. Supabase Storage was already set up with the same sign-in and access list as the rest of the OS, so it is the simpler and safer choice for five people. A nightly copy of task files to the company Drive can be added later if you want a backup there.

## Limits

- 25 MB per file, up to 10 files at a time. Large phone photos are scaled down to 2560 px on the long side before upload, so a typical photo is under 1 MB.
- The Supabase free plan includes 1 GB of file storage in total. At about 1 MB per photo that is roughly a thousand photos. Supabase > Storage shows how much is used.

## One-time setup (Jack)

Only if Claude has not already done it for you (it will say so in the project thread):

1. Open Supabase (company account) > SQL editor > New query.
2. Paste everything in `supabase/migrations/2026-12-08-task-files.sql` and press **Run**. It is safe to run again.

This sets the 25 MB limit on the bucket, lets only the uploader or an admin remove a file, and lets a deleted task take its files with it. Uploading works before this step; removing someone else's file and cleaning up after a deleted task need it.
