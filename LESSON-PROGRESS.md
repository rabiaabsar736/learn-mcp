# Lesson progress

- Step: 04, sign-in with Better Auth and D1 (opened 30 December 2026; step 03 is committed, tagged and pushed)
- Last piece finished: instructions 4 to 7 are committed (784dab7) and online at https://learn-mcp-step-04.rabia-mcp-lab.workers.dev/mcp. Instruction 8 (security review) is done on the laptop: test/attacks.test.ts tries 16 attacks. Two got through and are fixed: a limit for asking too often that nobody can fake their way around, and no CORS headers. Types and 93 tests pass
- Next: the learner commits "step-04: fix two findings from the security review" and says yes to the deploy of the fixes, then a check from outside. Then instruction 9 (optional SSO, probably skip), talk it through, NOTES.md, defence 1, checklist and tag
- Known problem: on this laptop, some local replies on `localhost` break with "terminated" (step 02 too). A plain Node server with no Cloudflare code also breaks when the request has the `MCP-Protocol-Version` header and the reply has a `content-length`, so something on the laptop alters local traffic. Which program is not proven. Check real replies on the deployed server
- MCP Inspector on this laptop: `npx @modelcontextprotocol/inspector --web --server-url <url> --transport http --protocol-era modern` (without `modern` it timed out)
- Python is not installed, so the work-checker skill's script can't run
- Ideas to check again: `ttlMs` and `cacheScope` (explained once in a line, not yet asked); the difference between "no restriction" and "the server does not know who is asking"
- For the build: read book field guide F3 and F8 first (auth instance made per request, CIMD fetcher with an allowlist and `redirect: "manual"`, consent page `form-action`, separate `auth.cli.ts` for migrations). It measured about 80 ms of processor time for a password sign-in, against 10 ms on the free plan, and hasn't tried it online. `better-auth.com` didn't resolve from this laptop's terminal
