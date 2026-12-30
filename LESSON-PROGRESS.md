# Lesson progress

- Step: 04, sign-in with Better Auth and D1 (step 03 is finished: built, deployed, tested and written up)
- Last piece finished: step 03 checked by hand (types, 37 tests, live server, no secrets). If the tag `step-03-done` is missing, the learner still has to commit, tag and push it
- Next: open step 04 in a new session
- Known problem: on this laptop, some local replies on `localhost` break with "terminated" (step 02 too). A plain Node server with no Cloudflare code also breaks when the request has the `MCP-Protocol-Version` header and the reply has a `content-length`, so something on the laptop alters local traffic. Which program is not proven. Check real replies on the deployed server
- MCP Inspector on this laptop: `npx @modelcontextprotocol/inspector --web --server-url <url> --transport http --protocol-era modern` (without `modern` it timed out)
- Python is not installed, so the work-checker skill's script can't run
- Ideas to check again: `ttlMs` and `cacheScope` (explained once in a line, not yet asked)
