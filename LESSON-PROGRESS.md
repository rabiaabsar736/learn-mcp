# Lesson progress

- Step: 05, relational databases with Neon (not opened yet). Step 04 is finished and online at https://learn-mcp-step-04.rabia-mcp-lab.workers.dev/mcp, if the tag `step-04-done` exists. If it doesn't, help the learner sync the fork and tag first
- Last piece finished: step 04 in full (93 tests, security review, live test with two Google accounts, NOTES.md, defence 1). On this laptop, curl and node often cannot read the body of a 401 answer, but the browser can
- Next: open step 05 from the beginning. Practice questions for step 04 were offered (not graded)
- Known problem: on this laptop, some local replies on `localhost` break with "terminated" (step 02 too). A plain Node server with no Cloudflare code also breaks when the request has the `MCP-Protocol-Version` header and the reply has a `content-length`, so something on the laptop alters local traffic. Which program is not proven. Check real replies on the deployed server
- MCP Inspector on this laptop: `npx @modelcontextprotocol/inspector --web --server-url <url> --transport http --protocol-era modern` (without `modern` it timed out)
- Python is not installed, so the work-checker skill's script can't run
- Ideas to check again: `ttlMs` and `cacheScope` (explained once in a line, not yet asked); why the note's label needs both the company and the person
- What helps this learner: one small thing at a time, everyday examples, exact clicks, and why each thing is needed before how to do it. Long tables and lists were confusing. New words, such as "defence", need explaining first. The learner's own PowerShell window is signed in to Cloudflare. First deploy with secrets: `npx cf deploy --secrets-file .dev.vars`
