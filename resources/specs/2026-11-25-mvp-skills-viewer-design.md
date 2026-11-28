# Spec — Skills viewer MVP

**Status**: Draft
**Plan**: not written yet
**Date**: 2026-11-25
**Context**: [`resources/docs/context.md`](../docs/context.md)

## Goal

Run `npx minimal-skills-manager` and open a browser page listing every skill installed on the machine, grouped by agent, with each skill openable to read its content.

The MVP follows the minimal-by-design rules in [`context.md`](../docs/context.md#minimal-by-design): no installer, no background process, no config file, no database.

## Out of scope for the MVP

- Editing skills from the web portal. It is the only backlog item, planned right after the MVP. The MVP writes nothing to disk.
- Project-level skills (`.claude/skills/` inside a repository). The MVP reads only the user's global folders.
- Remote access. The server listens on `127.0.0.1` only.

## Flow

1. The user runs `npx minimal-skills-manager`.
2. The CLI starts the server on port `4125` and opens the browser. The port is arbitrary and kept away from common dev defaults (`3000`, `4173`, `5173`, `8080`). If it is busy, the CLI tries the next ports until one is free. `--port <number>` overrides the default. `--no-open` is optional and skips opening the browser.
3. The web app requests the skill list from the server and shows it grouped by agent.
4. `Ctrl+C` stops the server.

## Stack

All source code lives in `src/` at the repository root: `src/server/` for the CLI and server, `src/web/` for the web app.

The goal is as few runtime dependencies as possible, so `npx` downloads little and starts fast.

### Server

- Node.js `>=22` with TypeScript, using only built-in modules: `node:http`, `node:fs`, `node:path`, `node:os` and `node:child_process`.
- `node:http` has no router. The server matches the two API routes and the static files by hand.
- Port: try `listen` on `4125` and, on `EADDRINUSE`, try the next port.
- Opening the browser: `open` on macOS, `xdg-open` on Linux and `start` on Windows, through `node:child_process`. No `open` package.
- The TypeScript is compiled to JavaScript with `tsc` before publishing. Node does not strip types from files inside `node_modules`, which is where `npx` runs the package from.
- Runtime dependency: `yaml`, to parse the `SKILL.md` frontmatter. Descriptions can use multi-line YAML, so a hand-written parser is not worth the risk.

### Web

- TypeScript and Tailwind CSS, no framework. The source is split into modules by responsibility, for example:

  ```
  src/web/
    index.html            # shell: layout, sidebar slot, content slot
    main.ts               # entry: starts the router
    router.ts             # hash routing
    api.ts                # typed client for /api/skills
    pages/
      skill-list.ts
      skill-detail.ts
    components/
      sidebar.ts
      skill-card.ts
      badge.ts
    styles.css            # Tailwind entry
  ```

- `index.html` is only the shell. Each page and component lives in its own file and renders into it.
- `esbuild` bundles the modules into one JS file, and the Tailwind CLI generates the CSS. Both run at build time and are dev dependencies.
- The CSS is shipped prebuilt in the package. The Tailwind CDN is not an option: it needs network access at runtime and is not meant for production.
- Markdown rendering: `marked`, bundled into the JS file at build time, so it is not a runtime dependency.
- The rendered HTML is sanitized with `DOMPurify`, also bundled at build time. `marked` does not sanitize, and a skill installed from a third party can carry HTML or scripts that would run next to the local API.
- Routing between the list and detail pages uses the URL hash (`#/skills/<id>`), so the server serves only `index.html` and its assets.

## Skill sources

Each agent is a `SkillSource` with a name and a list of folders. Supporting a new agent means adding one entry to that list.

| Agent | Folders read |
|---|---|
| Shared | `~/.agents/skills/` |
| Claude Code | `~/.claude/skills/` |
| Claude Code (plugins) | `<installPath>/skills/` of each plugin listed in `~/.claude/plugins/installed_plugins.json` |
| Cursor | `~/.cursor/skills/` |
| Codex | `~/.codex/skills/` |

Plugins are read through `installed_plugins.json` because `~/.claude/plugins/cache/` keeps old versions and `marketplaces/` holds plugins that are not installed. The file is internal to Claude Code, so if it is missing or its format is unknown, plugins are skipped without an error. Disabled plugins, claude.ai synced plugins and custom skill folders set in `plugin.json` are left for after the MVP.

Missing folders are skipped without an error. Folders starting with `.` (such as `.trash` or `.system`) are skipped unless decided otherwise.

## Reading rules

- A skill is a folder containing a `SKILL.md`.
- Name and description come from the `SKILL.md` YAML frontmatter (`name`, `description`). Without frontmatter, the name is the folder name and the description is empty.
- A skill's ID is its real path on disk, resolved with `realpath`. A skill that appears under several agents through symlinks has a single ID.
- Each skill records the agents it appears under and whether, for each one, it is a regular folder or a symlink.
- An invalid `SKILL.md` does not break the listing: the skill shows up with an error warning.

## Server API

| Route | Response |
|---|---|
| `GET /api/skills` | Skill list with `id`, `name`, `description`, `agents` (name and whether it is a symlink) and `path` |
| `GET /api/skills/:id` | The skill with its `SKILL.md` content and the list of files in its folder |

`:id` is the real path encoded as base64url. The server only answers for paths inside the source folders, so it never serves arbitrary files from disk.

## Web

- List page: skills grouped by agent, with search by name and description. A shared skill is repeated under each agent it appears in, with a badge listing those agents.
- Detail page: the `SKILL.md` rendered as markdown, the frontmatter shown separately, and the list of files in the folder.
