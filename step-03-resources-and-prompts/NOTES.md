Live /mcp URL: https://learn-mcp-step-03.rabia-mcp-lab.workers.dev/mcp
Route: FDE Hackathon
Hours: total 2

Done when: when claude and chatgpt gave the expected summarized answeres

## Tool, resource or prompt?

| Feature | Kind | Who picks it | Why |
| --- | --- | --- | --- |
| `create_note` | Tool | The model | It changes data. |
| `delete_note` | Tool | The model | It erases data. A resource can only be read. |
| `list_notes` | Tool | The model | The model searches by customer or type while it answers a question. |
| `get_note` | Tool | The model | The model opens a note that it found itself. |
| `note://{id}` | Resource | The app, or the person using it | It is read-only, and a rep attaches one note on purpose. |
| `summarize_notes` | Prompt | A person, from a menu | It is the same request each time, and a manager decides when to ask. |

What should move: nothing now. `get_note` and `note://{id}` give the same text, and both stay, because some apps show only tools. In step 10, the instructions in `summarize_notes` could become a skill.

## Why prompts are rarely used today, and how a skill differs

An MCP prompt works only if the app has a menu for prompts and a person knows to open it. Many apps show a server's tools but no prompts, so few servers offer them, although they are still in the MCP spec.

A skill (step 10) is a set of written instructions that the server offers as a resource.

| | Prompt: `summarize_notes` | Skill |
| --- | --- | --- |
| Who picks it | A person, from a menu | Usually the model, from the skill's description |
| When it loads | When the person picks it | When the task matches, so nobody has to remember it |
| Across apps | Only in apps with a prompt menu | In apps that load skills. A server can also offer the same text through a tool, for apps that only show tools |

A prompt is still a good fit when a person must be the one who decides to start the task.

## What each app shows (tested on 30 December 2026)

| App | Tools | Notes as resources | `summarize_notes` in a menu |
| --- | --- | --- | --- |
| Claude (Code tab) | Work | Not in the + menu | Not found with `/summarize` |
| ChatGPT | Work | Not in the + menu or the `/` list | Not in the + menu or the `/` list |
| MCP Inspector | Listed | A note opens: `inspector-resource.png` | Returns its text: `inspector-prompt.png` |

In Claude and ChatGPT, the text of `summarize_notes` was copied from the Inspector and pasted into a chat. Both apps then found the note with the server's tools and wrote the summary (`claude.png`, `chatgpt.png`).

## My decisions

What the menu shows for each note: a single compact line combining the customer name, note type, date, and a brief opening snippet of the text.

What goes in the box of `summarize_notes`: customer. The bootcamp suggested a tag. My reasons:

- High-value grouping: Managers typically review notes to prepare for account check-ins, track deal progress, or troubleshoot issues for a specific client, making a single-customer rollup immediately actionable.
- Cleaner synthesis: Grouping all calls, visits, and follow-ups for one customer tells a cohesive story over time

## Reflection

What I learned: i have learnt about the resource and prompt and the importance of these as well as when to use as a tool.

What was hard, and how I got past it: mcp inspector step and the claude helped me to get it passed easily by guiding me in steps

What I will learn next on my own: I will keep on learning about these topics more
