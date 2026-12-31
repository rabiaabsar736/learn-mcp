# Lesson progress

- Step: 04, sign-in with Better Auth and D1 (opened 30 December 2026; step 03 is committed, tagged and pushed)
- Last piece finished: instructions 4, 5 and 6. Notes are saved as `org:<company>:user:<person>:note:<id>` (the learner chose company, then person), `list_company_members` is only for admins, and list-changed messages were removed because they reached every company. Types and 77 tests pass. Tables exist only on the laptop, not in the online D1. Not deployed
- Next: the learner says why the note ID alone is not enough protection, commits "step-04: give each person their own notes", then instruction 7 (remote migration, three secrets set by the learner, deploy, sign in from Claude and ChatGPT)
- Known problem: on this laptop, some local replies on `localhost` break with "terminated" (step 02 too). A plain Node server with no Cloudflare code also breaks when the request has the `MCP-Protocol-Version` header and the reply has a `content-length`, so something on the laptop alters local traffic. Which program is not proven. Check real replies on the deployed server
- MCP Inspector on this laptop: `npx @modelcontextprotocol/inspector --web --server-url <url> --transport http --protocol-era modern` (without `modern` it timed out)
- Python is not installed, so the work-checker skill's script can't run
- Ideas to check again: `ttlMs` and `cacheScope` (explained once in a line, not yet asked); the difference between "no restriction" and "the server does not know who is asking"
- For the build: read book field guide F3 and F8 first (auth instance made per request, CIMD fetcher with an allowlist and `redirect: "manual"`, consent page `form-action`, separate `auth.cli.ts` for migrations). It measured about 80 ms of processor time for a password sign-in, against 10 ms on the free plan, and hasn't tried it online. `better-auth.com` didn't resolve from this laptop's terminal
