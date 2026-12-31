# Lesson progress

- Step: 04, sign-in with Better Auth and D1 (opened 30 December 2026; step 03 is committed, tagged and pushed)
- Last piece finished: instructions 4 and 5. Sign-in is in step-04-auth/src/auth, and `door.ts` checks every /mcp request (401 with the sign-in address, 403 without the notes permission, role looked up each time). 66 tests pass. Tables exist only on the laptop, not in the online D1. Not deployed. Notes are still shared by everyone who is signed in
- Next: the learner reviews door.ts and commits "step-04: add sign-in and protect the server", then designs the note key (org, user, note) for instruction 6. Also in 6: list-changed messages go to all listeners of every company, so decide what to do. Then 7 (remote migration, secrets, deploy)
- Known problem: on this laptop, some local replies on `localhost` break with "terminated" (step 02 too). A plain Node server with no Cloudflare code also breaks when the request has the `MCP-Protocol-Version` header and the reply has a `content-length`, so something on the laptop alters local traffic. Which program is not proven. Check real replies on the deployed server
- MCP Inspector on this laptop: `npx @modelcontextprotocol/inspector --web --server-url <url> --transport http --protocol-era modern` (without `modern` it timed out)
- Python is not installed, so the work-checker skill's script can't run
- Ideas to check again: `ttlMs` and `cacheScope` (explained once in a line, not yet asked); the difference between "no restriction" and "the server does not know who is asking"
- For the build: read book field guide F3 and F8 first (auth instance made per request, CIMD fetcher with an allowlist and `redirect: "manual"`, consent page `form-action`, separate `auth.cli.ts` for migrations). It measured about 80 ms of processor time for a password sign-in, against 10 ms on the free plan, and hasn't tried it online. `better-auth.com` didn't resolve from this laptop's terminal
