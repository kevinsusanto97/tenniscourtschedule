# Tennis Court Schedule

A mobile-friendly page that shows which tennis court hours are free, by day and across the week. Hosted on Vercel from the `docs/` folder.

## Update the schedule

1. Open `/admin` on the site and paste the new schedule. Problems (typos, impossible dates, a day name that doesn't match its date) are listed there. **Preview on site** shows how it will look.
2. Enter the committee PIN and tap **Save & publish**. The page commits `docs/schedule.txt` to GitHub and Vercel redeploys in about a minute; the page tells you when it's live.

If publishing isn't set up, the admin page falls back to editing `schedule.txt` on GitHub.

Format of `docs/schedule.txt`:

```
30 November 2026
06:00 - 07:00
07:00 - 08:00
SELASA, 1 DESEMBER 2026
10:00 - 11:00
```

A day line can be just a date (`30 November 2026`, `30 Nov`, `30/11/2026`); the day name is filled in from the date. Publishing rewrites the file in one consistent format. Listed hours show as **free**; hours not listed show as booked. Indonesian or English day and month names both work.

### Publishing setup (once)

In Vercel → project **Settings → Environment Variables** (Production), add:

- `ADMIN_PIN`: the PIN the committee types on `/admin`
- `GITHUB_TOKEN`: a GitHub fine-grained token with access to only this repository and the permission **Contents: Read and write**

Then redeploy. Renew the token before it expires; the admin page says so if GitHub refuses it.

## Files

- `docs/index.html`: the schedule page members see
- `docs/admin.html`: paste-and-check page for the committee
- `docs/schedule.txt`: the schedule data
- `docs/schedule.js`: reads and checks the schedule text (shared by the pages and the publish API)
- `api/schedule.js`: publishes a new schedule from `/admin` by committing `docs/schedule.txt`
- `api/votes.js`: stores and returns votes (Vercel function, Supabase)
- `supabase/votes.sql`: creates the votes table

## Votes

Members tap **Vote** on a time and enter their name. Everyone sees who voted on each time and in the **Voted times** list. Votes are stored in the Supabase table `votes`.

Setup (already done for this project):

1. Supabase → **SQL Editor** → run `supabase/votes.sql`. It creates the table and lets members read, add and remove votes.
2. `api/votes.js` holds the Project URL and the publishable key. Both are public by design; access comes from the policies in step 1. To use a different project, change them there or set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (or a secret key in `SUPABASE_SERVICE_ROLE_KEY`) in Vercel.

There are no accounts: anyone with the link can vote under any name, so it suits a club group, not a public page.

## Vercel settings

Framework Preset `Other`, no build command. The root `vercel.json` serves the site from `docs/`, so Root Directory can stay at the repo root.
