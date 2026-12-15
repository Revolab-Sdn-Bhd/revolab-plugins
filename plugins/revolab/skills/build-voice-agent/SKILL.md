---
name: build-voice-agent
description: Build, test and publish a Revolab voice agent (a phone or web agent that talks to callers) through the Revolab MCP server, give it tools, and place an outbound test call once a person approves it. Use when the user asks to create or change a voice agent, a receptionist, a booking or support line, or to call a number with an agent.
license: MIT
---

# Build a voice agent with Revolab

Use the `revolab` MCP server's agent tools. They act in the one project the user picked when they
connected.

## 1. Understand the agent

Before writing anything, get from the user: what the agent is for, who calls it, the languages
it speaks, what it must never do, when it should end or transfer a call, and what it needs to
look up or book. Ask for what is missing rather than inventing business rules.

## 2. Write the spec

1. Call `get_agent_schema` and follow it; do not guess field names.
2. Pick a voice with `list_voices` (a voice that speaks the agent's language) and, if the user
   cares, a model with `list_models` (`kind` `voice_agent`).
3. To change an existing agent, `list_agents` then `get_agent` to read its current draft first.
4. `create_agent` with the whole spec makes a draft. `update_agent` replaces a draft with the
   whole spec given, so send the full spec back, changed, never only the changed part. A spec that
   does not validate comes back as an error saying what to fix: fix it and try again. The result
   may carry `findings`: contradictions in the draft (for example a greeting in another language
   than the primary one), each with what to fix. The draft is saved either way; fix each finding
   with `update_agent`, or ask the user if only they know which side is wrong. `check_agent`
   returns the same findings for a saved draft and changes nothing.

## 3. Give it tools (only if it needs them)

- Built-in tools: `attach_builtin` with `end_call`, `wait`, `send_dtmf`, or `transfer_call` with
  its destinations (`label`, E.164 `number`).
- A remote MCP server the agent should call: `add_mcp_connection` (https URL and any static
  headers the user gives you) returns a `connection_id`; then `attach_tool` with it (all tools,
  or only `allowed_tools`). Google Calendar is connected on the console's Connections page first,
  then attached the same way. Only connect servers the user named.

## 4. Test before publishing

Call `test_agent_text` with the agent's id and a short conversation
(`[{role: "user", text: "..."}]`). Try the main path, a caller who goes off topic, and a caller
who asks for something the agent must refuse. Show the user the replies and the tools the agent
would call, and fix the spec until they are happy.

## 5. Publish

`publish_agent` turns the draft into a new version that every call uses from then on, including
live phone numbers (`list_phone_numbers` shows which number answers with which agent). Confirm
with the user before publishing an agent that already takes calls.

## 6. An outbound test call needs approval

`request_outbound_call` (`agent_id`, `to_number` in E.164 such as `+60123456789`, optional
`variables`) does not call anyone. It creates a request and returns `request_id`, `approval_url`
and `expires_at` (24 hours). Tell the user to open the `approval_url` and approve or decline it
in the Revolab console; only a project member can, and the call starts only then, with the
project's usual balance checks.

Follow it with `get_request` and the `request_id` when the user says they decided: `pending`,
`approved`, `declined`, `expired`, `done` (the result holds the `call_id`) or `failed` (the
result says why). Do not ask the user to approve on your behalf in chat, do not open or submit
the approval page yourself, and do not try another tool or route to place the call without it.
The same holds for `request_voice_clone`.

After the call, the `review-calls` skill reads how it went.
