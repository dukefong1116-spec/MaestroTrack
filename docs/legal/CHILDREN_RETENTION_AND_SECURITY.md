# Children under 13: retention policy and security program

**Draft for counsel.** COPPA (as amended, in force April 2026) asks for both in writing. This describes what the code does; change them together.

## How long we keep it

| What | Why | Deleted |
| --- | --- | --- |
| Birthday and parent's email, before approval | To ask the parent | After 14 days, or at once if they say no |
| Profile, practice log, pieces, notes, recordings, pictures | To run the child's account | When a parent deletes it, or 30 days after they stop their approval |
| Birthday and parent's email, after approval | Parent page; the 13th birthday | At 13, or with the account |
| Links emailed to a parent | Opening the parent page | They stop working after 1 hour, and are removed at the next daily run |
| A deleted account's ID number (no other detail) | To clear anything a device still sent | About a day later |

A daily job (`GET /api/family`, `vercel.json`) does the timed deletions. **[TO CONFIRM]** how long Firebase, Vercel and Resend keep backups, logs and sent emails.

## How it is protected

- **Who is responsible:** **[NAME]**. Reviewed once a year, and whenever this part of the app changes.
- **Least data:** no email, last name, location or contacts are asked of a child. Page-visit counting is off for them and on the parent page.
- **No disclosure:** friends, league, teachers and share links are refused by the database rules and the server, not only hidden in the app.
- **Closed records:** approvals, birthdays and parents' emails can be read only by the server.
- **Links and passwords:** links are long random codes, stored only as hashes. Opening one never approves anything. Firebase holds passwords.
- **Limits:** how many emails one address or connection can ask for.
- **Tests:** `rules.family.test.ts` attacks each of the above; run it before every release (`npm run test:rules`).
- **Providers:** Google Firebase, Vercel, Resend. **[TO CONFIRM]** written assurances from each that they protect children's data.
- **If something goes wrong:** stop the feature, find who is affected, tell parents, and get legal advice.
