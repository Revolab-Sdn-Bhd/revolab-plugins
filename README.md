# Revolab plugins

Revolab voice AI for coding agents. The `revolab` plugin connects your agent to the hosted
Revolab MCP server, `https://mcp.revolab.ai/mcp`, and adds four skills that show it how to use it.
It works in **Claude Code**, **Codex** and **Cursor**.

You sign in with your Revolab account the first time the agent connects (OAuth; there is no API
key to paste). On the consent screen you pick one project and what the connection may do:
Speech & transcription, Voices, Voice agents & calls, Call review. Usage is billed to that project
like an API key, within its balance and spend limits. You can change the permissions or revoke
the connection at any time at
[platform.revolab.ai/dashboard/connections](https://platform.revolab.ai/dashboard/connections).

## Skills

| Skill | What it does |
| --- | --- |
| [voiceover](plugins/revolab/skills/voiceover/SKILL.md) | Turn text into speech with a Revolab voice and hand back a link to the audio |
| [transcribe](plugins/revolab/skills/transcribe/SKILL.md) | Transcribe a local file, a public link, generated speech or a call recording |
| [build-voice-agent](plugins/revolab/skills/build-voice-agent/SKILL.md) | Write, test and publish a voice agent, give it tools, request an outbound test call |
| [review-calls](plugins/revolab/skills/review-calls/SKILL.md) | List calls, read outcomes, scores and transcripts, see an agent's trend |

Cloning a voice and placing an outbound call never happen straight from the agent: the tool
returns an approval link, and a project member approves or declines the request in the Revolab
console within 24 hours.

## Install

### Claude Code

```
/plugin marketplace add Revolab-Sdn-Bhd/revolab-plugins
/plugin install revolab@revolab
```

Then run `/mcp` and sign in to `revolab` when Claude Code asks. To try a local copy without the
marketplace: `claude --plugin-dir ./plugins/revolab`.

### Codex

```
codex plugin marketplace add Revolab-Sdn-Bhd/revolab-plugins
```

Then open `/plugins` in Codex CLI (or the Plugins tab in the ChatGPT desktop app), install
**Revolab**, and sign in when asked.

### Cursor

Cursor installs plugins from a marketplace. On a Teams or Enterprise plan, an admin adds this
repository as a team marketplace (**Dashboard > Plugins & MCPs > Team Marketplaces > Add
Marketplace > Import from Repo**, `https://github.com/Revolab-Sdn-Bhd/revolab-plugins`); members
then install **revolab** from **Customize**. Otherwise copy `plugins/revolab` to
`~/.cursor/plugins/local/revolab` and reload the window. Sign in when Cursor connects to the
server.

To add only the server, without the skills, use the buttons on
[revolab.ai/mcp](https://revolab.ai/mcp).

## Requirements

- A Revolab account with a project (sign up at [platform.revolab.ai](https://platform.revolab.ai)).
- Credit in that project for speech, transcription and calls.

## What is in this repository

| Path | Read by |
| --- | --- |
| `.claude-plugin/marketplace.json` | Claude Code marketplace |
| `.agents/plugins/marketplace.json` | Codex marketplace |
| `.cursor-plugin/marketplace.json` | Cursor marketplace |
| `plugins/revolab/.claude-plugin/plugin.json`, `plugins/revolab/.mcp.json` | Claude Code |
| `plugins/revolab/.codex-plugin/plugin.json` (reads `.mcp.json`) | Codex |
| `plugins/revolab/.cursor-plugin/plugin.json`, `plugins/revolab/mcp.json` | Cursor |
| `plugins/revolab/skills/` | all three |
| `tests/validate.mjs` | `node tests/validate.mjs` checks every manifest and skill |

This repository is a mirror. The source lives in Revolab's platform repository and each release
is copied here as one commit tagged `v<version>`; changes made here directly are overwritten by
the next release.

## License

MIT
