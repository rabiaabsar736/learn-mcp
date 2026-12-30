# Lesson progress

- Step: 04, sign-in with Better Auth and D1 (opened 30 December 2026; step 03 is committed, tagged and pushed)
- Last piece finished: instruction 1. Step 03 is copied into step-04-auth and renamed, with its own notes store (learn-mcp-step-04-notes). Types and 37 tests pass. Not deployed
- Next: the learner commits the plain copy in GitHub Desktop, then how a sign-in becomes a token (lesson 18.2, hotel key card example), then instruction 2 (plan the auth)
- Known problem: on this laptop, some local replies on `localhost` break with "terminated" (step 02 too). A plain Node server with no Cloudflare code also breaks when the request has the `MCP-Protocol-Version` header and the reply has a `content-length`, so something on the laptop alters local traffic. Which program is not proven. Check real replies on the deployed server
- MCP Inspector on this laptop: `npx @modelcontextprotocol/inspector --web --server-url <url> --transport http --protocol-era modern` (without `modern` it timed out)
- Python is not installed, so the work-checker skill's script can't run
- Ideas to check again: `ttlMs` and `cacheScope` (explained once in a line, not yet asked); the difference between "no restriction" and "the server does not know who is asking"
