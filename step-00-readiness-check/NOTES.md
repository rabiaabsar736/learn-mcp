# Step 00 notes: Are You Ready? Readiness Check

Route: FDE Hackathon   
Hours: in class 6 · at home 6 · total:12

## Tool versions

Checked on my Windows laptop on 2026-12-26 (Node.js 24 LTS installed with winget on 2026-12-20):

| Tool | Version |
| --- | --- |
| `node --version` | v24.22.3 (24.22.1 or later: yes) |
| `npm --version` | 11.19.1 |
| `git --version` | git version 2.52.0.windows.1 |
| `npx cf --version` | 1.2.0 |

Skill self-tests: work-checker 38 of 38 and practice-questions 29 of 29 pass on Linux. On Windows both scripts fail as shipped (Windows paths, starting `npm`, and four live-server tests, probably blocked by antivirus). With workarounds in a temporary copy, practice-questions passes 29 of 29 and work-checker 34 of 38.

## The seven checks

| Check | Passed? | What I read |
| --- | --- | --- |
| 1. Git and GitHub | Yes: forked and cloned in GitHub Desktop; commit, tag `step-00-done` and push done by me in GitHub Desktop | Nothing |
| 2. The terminal | Yes, after a correction: a variable set with `$env:` lives only in that PowerShell window's process, so a new window doesn't have it (only `setx` saves one permanently) | Nothing |
| 3. Reading TypeScript | Yes, on a second set of questions answered in my own words (an empty `sku` fails `z.string().min(1)`; without `await`, `res` is a Promise, so it returns "Stock service answered undefined") | Nothing |
| 4. HTTP, JSON and APIs | Yes: 200, `application/json; charset=utf-8`, `main`, 404 for a missing repo | Nothing |
| 5. SQL basics | Yes, after small corrections: one row `Karachi Foods \| 500`; `orders.customer_id` is a foreign key to `customers.id` | Nothing |
| 6. Keeping secrets safe | Yes, on a second try: locally from `.dev.vars`; deployed with `cf workers secrets update NEON_URL` (not Wrangler); rotate a leaked key first | Section 6 of the step README |
| 7. Working with Claude in a Claude project | Yes: installed the mcp-server-dev plugin, started `build-mcp-server` from the `/` menu (answer: a remote server over streamable HTTP), compared Claude's permissions with my project settings and added my missing GitHub fork, approved commands by hand (the Node.js install), and GitHub Desktop shows no commit I didn't make | Nothing |

## Reflection

- What I learned:I learned a lot and some basics about git and GitHub,terminal,typescript,http,json ,api,sql and working with claude 
- What was hard, and how I got past it:the hardest part was the initial install of everything esp GitHub desktop but i kept trying and overcome that problem
- What I will learn next on my own:i will keep on learning more about the topics which i mentioned above
