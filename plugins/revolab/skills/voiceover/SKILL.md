---
name: voiceover
description: Turn text into speech with a Revolab voice through the Revolab MCP server - a voiceover, a narration, an announcement or a prompt for a phone menu, in Malay, English or another language Revolab speaks. Use when the user asks to read text aloud, make an audio file of a script, or try a voice. Returns a link to the audio, never the audio itself.
license: MIT
---

# Voiceover with Revolab

Make speech with the `revolab` MCP server's speech tools. Every generation costs money and is
billed to the project the user picked when they connected, so generate what they asked for, not
extra takes they did not ask for.

## Steps

1. **Pick a voice.** Call `list_voices` (filter with `language`, e.g. `ms` or `en`, and `type`
   `premade` or `cloned`). If the user named a voice, match it by name; if they did not, offer two
   or three that speak the language and ask, or pick one and say which. `get_voice` shows one
   voice in full, including a clone's status: only a `ready` voice can speak.
2. **Pick a model only if it matters.** `generate_speech` uses the default TTS model when `model`
   is left out. Call `list_models` with `kind` `tts` when the user asks for a particular model or
   quality.
3. **Prepare the text.** Send the words to be spoken, as written for the ear: spell out what
   should be read a particular way (numbers, abbreviations, units). Split a long script into
   paragraphs and generate them one at a time, so a failure costs one paragraph.
4. **Generate.** Call `generate_speech` with `text`, `voice_id`, and `language` (BCP-47, e.g.
   `ms`) when the text is not in the voice's primary language; `speed` (0.5 to 2.0) only if asked.
5. **Hand back the link.** The answer has `audio_id`, `url` (valid for 1 hour) and `duration_s`.
   Give the user the URL and the duration. If they need it later, call `get_audio_link` with the
   `audio_id` for a fresh link. If the user wants the file on disk and you have a terminal,
   download it from the URL (`curl -o voiceover.wav '<url>'`).

## When something fails

Tool errors say what to do; pass them on in plain words.

- *Speech & transcription is off for this connection*: the user turns it on at the address in
  the message; nothing else will work until they do.
- *Insufficient balance* or *spend limit*: the project needs credit or a higher limit in the
  Revolab console. Do not retry.
- *429 / rate limited*: wait for the `retry_after` the error gives, then try once more.
- `audio_not_ready` from `get_audio_link`: the file is still being stored; ask again in a few
  seconds. `audio_not_found`: the clip is gone (the project's retention removed it); generate again
  only if the user wants to pay for it again.

## Cloning a voice

A new cloned voice is not made here: it needs `request_voice_clone`, which waits for a project
member's approval in the Revolab console. Give the user the `approval_url` it returns and let
them approve it there; never try to approve it yourself or work around the wait. See the
`build-voice-agent` skill's section on approvals.
