Live /mcp URL: https://learn-mcp-step-02.rabia-mcp-lab.workers.dev/mcp
Route: FDE Hackathon
Hours: total 6

Done when: the list,open,create and detele tools work fine in both apps that is in claude and chatGPT

## What this server does

It keeps short notes about customers in Cloudflare Workers KV, with four tools:

- `list_notes` finds notes by customer or type and shows the start of each one.
- `get_note` opens one note in full.
- `create_note` saves a new note.
- `delete_note` deletes one note for good.

There is no sign-in yet, so anyone with the URL can read, add and delete notes. Use only made-up customers.

## How to run, test and deploy it

Inside `step-02-tool-design/`: `npm install`, then `npm run dev` (runs it on this computer), `npm run typecheck`, `npm test` and `npm run deploy`.

## My decisions

I made 4 options on the form as i thought it would a better idea,the fixed list of call,visit and follow-up and the rror message that sends Claude to list_notes

## Secrets

This step uses no secrets, so there is no `.dev.vars` file.

## Reflection

What I learned: I have learned about notes writing and how important it is to write a description and the notes

What was hard, and how I got past it: The new terms like labels ,schemas and i got past it by asking questions to gemini as well

What I will learn next on my own: I will try to keep learning about all these concepts in future as well
