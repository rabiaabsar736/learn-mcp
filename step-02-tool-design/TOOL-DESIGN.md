# A bad tool and a good tool

Both tools are meant to do the same job: save a note about a customer.

- **Bad:** `process_entry`, in [src/examples/bad-create-note.ts](src/examples/bad-create-note.ts). It is not connected to the server.
- **Good:** `create_note`, in [src/tools/create-note.ts](src/tools/create-note.ts).

The model never sees the code inside a tool. It decides from the name, the description and the input schema, so those must explain everything.

## Side by side

| Part | Bad: `process_entry` | Good: `create_note` | Why the good one is called correctly more often |
| --- | --- | --- | --- |
| Name | "Process" and "entry" could mean anything | Says the action and the thing | Some apps search tools by the user's words. People say "note", not "entry" |
| Description | "Processes an entry in the system." | Says what it saves, when to use it and what it can't do | The model can match it to "write down that I called Ali" |
| Customer and note | One text field called `data` | Two required fields, each with an example | The customer's name can't be forgotten |
| Type | Any text | Only `call`, `visit` or `follow-up` | The model can't invent "Phone", so filtering by type works |
| Date | Any text, such as "Friday" | A real date as `YYYY-MM-DD`, or nothing | A wrong date is refused, with a message that says how to fix it |
| Answer | "OK" | The saved note with its ID | The model can open or delete the same note later |
| Annotations | None | Says that it changes data but deletes nothing | The app can decide when to ask the user first |

## One request, two results

A sales rep says: "I just called Ali at Karachi Foods. He wants a price list on Friday."

**With `process_entry`,** the model may not pick the tool at all, because nothing in it mentions notes or customers. If it does, it might send this, and the tool accepts it:

```json
{ "data": "Ali price list", "type": "Phone", "date": "Friday" }
```

The shop's name is lost, "Phone" is not a type we use, and nobody knows which Friday it was.

**With `create_note`,** the schema asks for each part:

```json
{
  "customer": "Karachi Foods",
  "note": "Called Ali, wants a price list on Friday",
  "type": "call",
  "due_date": "2027-01-01"
}
```

If the model sent "Friday" as the date, the tool would refuse it and explain the right form, so the model could try again.

## What this comparison is based on

It follows from how models choose tools, and from the tests of `create_note` in this step. The two tools were not raced against each other in a real app, so there is no measured score here.
