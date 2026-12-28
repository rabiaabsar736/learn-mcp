Live /mcp URL: https://learn-mcp-step-01.rabia-mcp-lab.workers.dev/mcp
Route: FDE Hackathon
Hours: total 6

Done when: the two tools for the greet and get_time works and it should work with ChatGpt and Claude

## What this server does

It is a small MCP server on Cloudflare Workers with two tools:

- `greet` takes a name and returns a friendly greeting.
- `get_time` returns the current time in a timezone, for example Asia/Karachi. Without a timezone, it uses UTC and says so.

The server has no sign-in, so anyone with the URL can use the tools. They hold no private data.

## How to run it on your computer

Run these commands inside `step-01-hello-world/`:

1. `npm install` (only the first time)
2. `npm run dev`

The local address is shown in the terminal, usually `http://localhost:5173/`. Add `mcp` to the end for the MCP URL. Press Ctrl+C to stop the server.

## How to test it

- `npm run typecheck` checks the TypeScript types.
- `npm test` runs five tests. One of them sends 20 calls at the same time and checks that each caller gets their own name.

To test it in Claude or ChatGPT, add the live URL as a custom connector or plugin, then ask: "Use greet to say hello to Ayesha".

## How to deploy it

1. `npx cf auth login` (only if you are not signed in; approve it in the browser)
2. `npm run deploy`

Then check that the live URL still works.

## My decisions

I chose that when nobody gives the time then the UTc gets  displayed

## Known problem: the MCP Inspector on this laptop

The MCP Inspector times out on this laptop, with both the local and the live server. Some local MCP requests also got broken replies, even from a tiny test server without this code. Norton AntiVirus is suspected, because it checks this laptop's web traffic, but this is not proven. Both tools were tested with direct requests and the automated tests instead. `greet` and `get_time` also both work in Claude and ChatGPT, and the time matched the laptop's clock.

## Secrets

This step uses no secrets, so there is no `.dev.vars` file.

## Reflection

What I learned: I have learned about what is basically a mcp,what is its work,what is cloudfare

What was hard, and how I got past it: the hardest part was to get use to all the new terms introduced in this step. i used google gemini and claude to explain everything as if explaining to a beginner

What I will learn next on my own: i will keep on learning more on the concepts discussed in the ReadMe of this step
