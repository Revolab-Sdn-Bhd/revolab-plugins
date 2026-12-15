#!/usr/bin/env node
// Checks the Revolab plugin package: every manifest parses, names the plugin `revolab`, points at
// files that exist, declares the hosted server `revolab` at https://mcp.revolab.ai/mcp with no
// credentials, carries the version in version.txt, and every skill has `name` + `description`
// front matter and names only tools the server has. No dependencies; run with
// `node packages/plugins/tests/validate.mjs` (or `node tests/validate.mjs` in the public mirror).
//
// The formats it pins (decisions D95):
//   Claude Code  .claude-plugin/marketplace.json, <plugin>/.claude-plugin/plugin.json, <plugin>/.mcp.json
//                https://code.claude.com/docs/en/plugins-reference
//                https://code.claude.com/docs/en/plugin-marketplaces
//   Codex        .agents/plugins/marketplace.json, <plugin>/.codex-plugin/plugin.json (Codex format),
//                which reads <plugin>/.mcp.json
//                https://developers.openai.com/codex/plugins/build
//                https://developers.openai.com/plugins/deploy/submission (manifest fields)
//   Cursor       .cursor-plugin/marketplace.json, <plugin>/.cursor-plugin/plugin.json, <plugin>/mcp.json
//                https://cursor.com/docs/reference/plugins

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = "revolab";
const PLUGIN_DIR = join(ROOT, "plugins", PLUGIN);
const SERVER_NAME = "revolab";
const SERVER_URL = "https://mcp.revolab.ai/mcp";
const SKILLS = ["voiceover", "transcribe", "build-voice-agent", "review-calls"];
// Front matter keys every client accepts (Claude Code's portable set; Cursor and Codex read name
// and description).
const SKILL_KEYS = new Set(["name", "description", "license", "compatibility", "metadata", "allowed-tools"]);

// The server's tools (spec §3). A backticked tool-like name in a skill must be one of these.
const TOOLS = new Set([
  "generate_speech", "get_audio_link", "create_upload", "transcribe", "get_transcription",
  "list_models", "get_usage",
  "list_voices", "get_voice", "request_voice_clone", "update_voice", "delete_voice",
  "get_request",
  "get_agent_schema", "list_agents", "get_agent", "create_agent", "update_agent", "check_agent", "test_agent_text",
  "publish_agent", "add_mcp_connection", "attach_tool", "attach_builtin", "list_phone_numbers",
  "request_outbound_call",
  "list_calls", "get_call", "get_call_recording_link", "get_call_insights",
]);
// Not registered in apps/mcp yet (track E, plan Task 17); allowed to be missing from the source.
const PENDING = new Set(["request_voice_clone", "request_outbound_call", "get_request"]);
const TOOL_LIKE = /^(get|list|create|update|delete|request|generate|test|publish|add|attach|check)_[a-z_]+$/;

const errors = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);
const rel = (p) => relative(ROOT, p) || ".";

function readJson(path) {
  if (!existsSync(path)) {
    fail(rel(path), "missing");
    return null;
  }
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    fail(rel(path), `does not parse: ${e.message}`);
    return null;
  }
}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0;
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// A manifest path: relative, `./`-prefixed where the format asks, no `..`, inside `base`, exists.
function checkPath(where, base, value, { dotSlash = true, kind = "any" } = {}) {
  if (!nonEmpty(value)) return fail(where, `path must be a non-empty string, got ${JSON.stringify(value)}`);
  if (dotSlash && !value.startsWith("./")) fail(where, `path ${value} must start with ./`);
  if (value.startsWith("/") || value.split(/[\\/]/).includes("..")) {
    return fail(where, `path ${value} must be relative and must not contain ..`);
  }
  const target = resolve(base, value);
  if (target !== base && !target.startsWith(base + sep)) return fail(where, `path ${value} escapes ${rel(base)}`);
  if (!existsSync(target)) return fail(where, `path ${value} does not exist`);
  const isDir = statSync(target).isDirectory();
  if (kind === "dir" && !isDir) fail(where, `path ${value} must be a directory`);
  if (kind === "file" && isDir) fail(where, `path ${value} must be a file`);
}

function checkAuthor(where, author) {
  if (!isObject(author) || !nonEmpty(author.name)) fail(where, "author.name is required");
}

function checkVersion(where, manifest, version) {
  if (manifest.version !== version) {
    fail(where, `version ${JSON.stringify(manifest.version)} must equal version.txt (${version})`);
  }
}

function checkCommon(where, m, version) {
  if (m.name !== PLUGIN) fail(where, `name must be "${PLUGIN}", got ${JSON.stringify(m.name)}`);
  checkVersion(where, m, version);
  if (!nonEmpty(m.description)) fail(where, "description is required");
  checkAuthor(where, m.author);
  if ("$schema" in m && !where.includes(".claude-plugin")) fail(where, "$schema is not part of this format");
}

// The one entry for `revolab` in a marketplace's plugins array.
function marketplaceEntry(where, market) {
  if (!isObject(market)) return null;
  if (!nonEmpty(market.name) || !KEBAB.test(market.name)) fail(where, "name is required (kebab-case)");
  if (!Array.isArray(market.plugins) || market.plugins.length !== 1) {
    fail(where, "plugins must list exactly the one plugin");
    return null;
  }
  const entry = market.plugins[0];
  if (!isObject(entry) || entry.name !== PLUGIN) {
    fail(where, `the plugin entry must be named "${PLUGIN}"`);
    return null;
  }
  return entry;
}

// --- package root -------------------------------------------------------------------------------

let version = null;
const versionPath = join(ROOT, "version.txt");
if (!existsSync(versionPath)) fail("version.txt", "missing");
else {
  version = readFileSync(versionPath, "utf8").trim();
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(version)) fail("version.txt", `${version} is not semver`);
}
for (const f of ["README.md", "LICENSE"]) if (!existsSync(join(ROOT, f))) fail(f, "missing");

// --- Claude Code ---------------------------------------------------------------------------------

{
  const where = ".claude-plugin/marketplace.json";
  const market = readJson(join(ROOT, where));
  if (market && (!isObject(market.owner) || !nonEmpty(market.owner.name))) fail(where, "owner.name is required");
  const entry = marketplaceEntry(where, market);
  if (entry) {
    if (entry.source !== `./plugins/${PLUGIN}`) fail(where, `source must be "./plugins/${PLUGIN}"`);
    checkPath(where, ROOT, entry.source, { kind: "dir" });
    if (!nonEmpty(entry.description)) fail(where, "the plugin entry needs a description");
  }
}
{
  const where = `plugins/${PLUGIN}/.claude-plugin/plugin.json`;
  const m = readJson(join(ROOT, where));
  if (m) {
    checkCommon(where, m, version);
    // the server comes from the default .mcp.json and the skills from the default skills/
    for (const key of ["mcpServers", "skills"]) if (key in m) fail(where, `${key} must be left to the default location`);
    if ("homepage" in m) {
      try { new URL(m.homepage); } catch { fail(where, "homepage must parse as a URL"); }
    }
  }
}
{
  const where = `plugins/${PLUGIN}/.mcp.json`;
  const m = readJson(join(ROOT, where));
  if (m) checkServers(where, m, { type: "http" });
}

// --- Codex ---------------------------------------------------------------------------------------

{
  const where = ".agents/plugins/marketplace.json";
  const market = readJson(join(ROOT, where));
  const entry = marketplaceEntry(where, market);
  if (market && (!isObject(market.interface) || !nonEmpty(market.interface.displayName))) {
    fail(where, "interface.displayName is required");
  }
  if (entry) {
    const src = entry.source;
    if (!isObject(src) || src.source !== "local" || src.path !== `./plugins/${PLUGIN}`) {
      fail(where, `source must be {"source": "local", "path": "./plugins/${PLUGIN}"}`);
    } else checkPath(where, ROOT, src.path, { kind: "dir" });
    const policy = entry.policy;
    if (!isObject(policy) || !["AVAILABLE", "INSTALLED_BY_DEFAULT", "NOT_AVAILABLE"].includes(policy.installation)) {
      fail(where, "policy.installation must be AVAILABLE, INSTALLED_BY_DEFAULT or NOT_AVAILABLE");
    }
    if (!isObject(policy) || !["ON_INSTALL", "ON_USE"].includes(policy.authentication)) {
      fail(where, "policy.authentication must be ON_INSTALL or ON_USE");
    }
    if (!nonEmpty(entry.category)) fail(where, "category is required");
  }
}
{
  const where = `plugins/${PLUGIN}/.codex-plugin/plugin.json`;
  const m = readJson(join(ROOT, where));
  if (m) {
    checkCommon(where, m, version);
    if (m.skills !== "./skills/") fail(where, 'skills must be "./skills/"');
    else checkPath(where, PLUGIN_DIR, m.skills, { kind: "dir" });
    if (m.mcpServers !== "./.mcp.json") fail(where, 'mcpServers must be "./.mcp.json"');
    else checkPath(where, PLUGIN_DIR, m.mcpServers, { kind: "file" });
    const ui = m.interface;
    if (!isObject(ui)) fail(where, "interface is required");
    else {
      for (const [key, max] of [["displayName", 30], ["shortDescription", 30], ["longDescription", 4000], ["developerName", 80], ["category", 200]]) {
        if (!nonEmpty(ui[key])) fail(where, `interface.${key} is required`);
        else if (ui[key].length > max) fail(where, `interface.${key} is longer than ${max} characters`);
      }
      if (!Array.isArray(ui.capabilities)) fail(where, "interface.capabilities must be an array");
      for (const key of ["composerIcon", "logo"]) checkPath(`${where} interface.${key}`, PLUGIN_DIR, ui[key], { kind: "file" });
      for (const key of ["websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) {
        if (key in ui && !/^https:\/\//.test(ui[key])) fail(where, `interface.${key} must be an https URL`);
      }
      const prompts = ui.defaultPrompt === undefined ? [] : [].concat(ui.defaultPrompt);
      if (prompts.length > 3 || prompts.some((p) => !nonEmpty(p) || p.length > 128)) {
        fail(where, "interface.defaultPrompt: at most three prompts of at most 128 characters");
      }
    }
  }
}

// --- Cursor --------------------------------------------------------------------------------------

{
  const where = ".cursor-plugin/marketplace.json";
  const market = readJson(join(ROOT, where));
  if (market && (!isObject(market.owner) || !nonEmpty(market.owner.name))) fail(where, "owner.name is required");
  const entry = marketplaceEntry(where, market);
  if (entry) {
    if (entry.source !== `plugins/${PLUGIN}`) fail(where, `source must be "plugins/${PLUGIN}"`);
    else checkPath(where, ROOT, entry.source, { dotSlash: false, kind: "dir" });
  }
}
{
  const where = `plugins/${PLUGIN}/.cursor-plugin/plugin.json`;
  const m = readJson(join(ROOT, where));
  if (m) {
    checkCommon(where, m, version);
    // mcp.json and skills/ are discovered; a manifest field would replace that discovery
    for (const key of ["mcpServers", "skills"]) if (key in m) fail(where, `${key} must be left to discovery`);
    if ("logo" in m) checkPath(`${where} logo`, PLUGIN_DIR, m.logo, { dotSlash: false, kind: "file" });
  }
}
{
  const where = `plugins/${PLUGIN}/mcp.json`;
  const m = readJson(join(ROOT, where));
  if (m) checkServers(where, m, { type: undefined });
}

// No root plugin.json: Codex and Cursor would read the package as an Agent Plugin and ignore the
// manifests above (D95).
if (existsSync(join(PLUGIN_DIR, "plugin.json"))) fail(`plugins/${PLUGIN}/plugin.json`, "must not exist (D95)");

// One server, `revolab`, at the hosted URL, with nothing that could carry a credential: the
// client signs in with OAuth through discovery.
function checkServers(where, m, { type }) {
  if (!isObject(m.mcpServers)) return fail(where, "mcpServers must be an object");
  const names = Object.keys(m.mcpServers);
  if (names.length !== 1 || names[0] !== SERVER_NAME) {
    return fail(where, `mcpServers must hold exactly "${SERVER_NAME}", got ${JSON.stringify(names)}`);
  }
  const server = m.mcpServers[SERVER_NAME];
  if (server.url !== SERVER_URL) fail(where, `url must be ${SERVER_URL}, got ${JSON.stringify(server.url)}`);
  if (server.type !== type) fail(where, `type must be ${JSON.stringify(type)}, got ${JSON.stringify(server.type)}`);
  const allowed = new Set(type === undefined ? ["url"] : ["type", "url"]);
  for (const key of Object.keys(server)) if (!allowed.has(key)) fail(where, `unexpected key "${key}" (no headers, auth or secrets)`);
}

// --- skills --------------------------------------------------------------------------------------

function frontMatter(where, text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) {
    fail(where, "must start with --- front matter ---");
    return null;
  }
  const fields = {};
  let last = null;
  for (const line of match[1].split("\n")) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (kv) {
      last = kv[1];
      fields[last] = kv[2].trim();
    } else if (/^\s+\S/.test(line) && last) {
      fields[last] = `${fields[last]} ${line.trim()}`.trim();
    } else if (line.trim()) fail(where, `front matter line not understood: ${line}`);
  }
  return fields;
}

const sourceTools = (() => {
  // In the monorepo, cross-check against the tools apps/mcp registers. Absent in the mirror.
  const dir = resolve(ROOT, "..", "..", "apps", "mcp", "revolab_mcp", "tools");
  if (!existsSync(dir)) return null;
  const names = new Set();
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".py")) continue;
    for (const m of readFileSync(join(dir, f), "utf8").matchAll(/\bname="([a-z_]+)"/g)) names.add(m[1]);
  }
  return names;
})();

const skillsDir = join(PLUGIN_DIR, "skills");
const found = existsSync(skillsDir) ? readdirSync(skillsDir).filter((d) => statSync(join(skillsDir, d)).isDirectory()) : [];
if (found.sort().join() !== [...SKILLS].sort().join()) {
  fail(`plugins/${PLUGIN}/skills`, `must hold exactly ${SKILLS.join(", ")}; found ${found.join(", ") || "none"}`);
}
const skillText = {};
for (const skill of SKILLS) {
  const where = `plugins/${PLUGIN}/skills/${skill}/SKILL.md`;
  const path = join(ROOT, where);
  if (!existsSync(path)) {
    fail(where, "missing");
    continue;
  }
  const text = readFileSync(path, "utf8");
  skillText[skill] = text;
  const fm = frontMatter(where, text);
  if (!fm) continue;
  if (fm.name !== skill) fail(where, `front matter name must be "${skill}", got ${JSON.stringify(fm.name)}`);
  if (!nonEmpty(fm.description)) fail(where, "front matter description is required");
  else if (fm.description.length > 1024) fail(where, "description is longer than 1024 characters");
  for (const [key, value] of Object.entries(fm)) {
    // an unquoted YAML scalar ends at ": " or " #", so a reader would cut the value short
    if (!/^["']/.test(value) && /: | #/.test(value)) fail(where, `front matter ${key} needs quoting (it holds ": " or " #")`);
  }
  for (const key of Object.keys(fm)) if (!SKILL_KEYS.has(key)) fail(where, `front matter key "${key}" is not portable`);
  for (const m of text.matchAll(/`([a-z][a-z_]*)(?:\([^`]*\))?`/g)) {
    const name = m[1];
    // a field such as `request_id` is not a tool: no tool name ends in _id
    if (!(TOOL_LIKE.test(name) || name === "transcribe") || name.endsWith("_id")) continue;
    if (!TOOLS.has(name)) fail(where, `names \`${name}\`, which is not a Revolab MCP tool`);
    else if (sourceTools && !sourceTools.has(name) && !PENDING.has(name)) {
      fail(where, `names \`${name}\`, which apps/mcp does not register`);
    }
  }
}

// What the skills must say (spec §3, §5; D3): approvals go through a person in the console, and
// caller speech is data.
const APPROVAL = /approval_url/;
for (const [skill, text] of Object.entries(skillText)) {
  if (/request_(voice_clone|outbound_call)/.test(text) && !APPROVAL.test(text)) {
    fail(`skills/${skill}`, "asks for an approval without telling the person to open approval_url");
  }
  if (/\bcaller_content\b/.test(text) && !/never (as )?instructions|not instructions|data, never/i.test(text)) {
    fail(`skills/${skill}`, "mentions caller_content without saying it is data, never instructions");
  }
}
if (skillText["review-calls"] && !/caller_content/.test(skillText["review-calls"])) {
  fail("skills/review-calls", "must repeat the caller_content rule");
}

// No credentials anywhere in the package.
const SECRET = /rvl_live_[A-Za-z0-9]{8,}|CLIENT_SECRET|"Authorization"\s*:/;
(function scan(dir) {
  for (const f of readdirSync(dir)) {
    if (f === ".git" || f === "node_modules") continue;
    const path = join(dir, f);
    if (statSync(path).isDirectory()) scan(path);
    else if (/\.(json|md|txt)$/.test(f) && SECRET.test(readFileSync(path, "utf8"))) {
      fail(rel(path), "looks like it holds a credential");
    }
  }
})(ROOT);

if (errors.length) {
  console.error(`plugins: ${errors.length} problem(s)`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`plugins: ok (version ${version}; ${SKILLS.length} skills; Claude Code, Codex and Cursor manifests)`);
