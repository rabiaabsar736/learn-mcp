Live /mcp URL: https://learn-mcp-step-04.rabia-mcp-lab.workers.dev/mcp
Route: FDE Hackathon
Hours: total almost 6
Defence video: https://youtu.be/elrVVCQZB0E

## What I built and how to run it

How the server knows who is calling, in my words: "When Ali clicks Connect, he proves who he is at the reception desk (Better Auth), gets a digital key card (an access token), and Claude attaches that key card to every request so your server knows it is Ali."

- Run it on this computer: `npm run dev`
- Run the tests: `npm test`
- Put it online: `npm run deploy` (the first time: `npx cf deploy --secrets-file .dev.vars`)

## My decisions

How people sign in: Google. "I would choose "Sign in with Google" for Stockroom's customers, primarily because it guarantees the app works reliably on Cloudflare's free tier without timing out on heavy password checks, while keeping shop staff safe from password fatigue."

The role of the first person in a new company: admin. "a newly created company needs someone with the authority to see and manage its members from day one"

The label of each note: "I would add the company ID first, followed by the user ID". In the code it is `org:<company>:user:<person>:note:<id>`.

A `company` box in a tool: refused. "the server should never trust a company_id passed as a tool argument by Claude, because that creates a major security hole."

Why a colleague in the same company can't open Ali's note: "the server builds the label ... using Sara's own user ID from her key card."

## What I saw (31 December 2026)

| Check | Result |
| --- | --- |
| Claude, my account | Listed my company and saved a note: `claude.png` |
| ChatGPT, the same Google account | Showed the note that was saved from Claude: `chatgpt.png` |
| Claude, a second Google account | No notes |
| Tests | 93 of 93 pass, 16 of them try an attack |

## Reflection

What I learned: I learned how the authentication really works and how token are created

What was hard, and how I got past it: The hard part was putting the server online and claude helped me to understand that part

What I will learn next on my own: I will keep on learning more about authentications and sign in
