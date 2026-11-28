# Project context — Minimal Skills Manager

> Initial context document. It may become permanent or be absorbed into `project.md` and the specs later.

## Goal

An `npx` command that starts a local server and a web portal to view, organize and edit the skills of every AI agent in use (Claude Code, Codex, Cursor, etc.) in one place.

The server reads and writes skills on disk. The web portal shows the skills grouped by agent.

## Minimal by design

The existing skill managers are full products: desktop apps with syncing, installing, auditing and publishing. Managing skills is an occasional task, so this project stays minimal: run `npx`, look at the web page, stop the process.

Rules every feature is checked against:

- No desktop app and no installer. `npx` is the only entry point.
- No background process, tray icon or auto-start. The process lives only while the user is looking.
- No accounts, database or config file. The disk is the only state.
- Scope is viewing skills and, later, editing them. Anything else needs a strong reason and must not break the rules above.

## Repository layout

| Path | Content |
|---|---|
| `src/server/` | CLI and local server |
| `src/web/` | Web app |
| `resources/docs/context.md` | This file: initial context and open decisions |
| `resources/specs/` | Specs and design documents |
| `resources/specs/plans/` | Implementation plans |
| `resources/docs/images/` | Images used by the README |
| `resources/wireframes/` | Excalidraw sources of the wireframes and system flow |

## How skills are stored

Each agent reads skills from its own global folder, usually `~/.<agent>/skills/`. Tools such as the `skills` CLI install into a shared folder (`~/.agents/skills/`) and symlink each skill into the agent folders.

Design consequence: the same skill can show up under several agents through symlinks. The portal must present it as one skill, not as one copy per agent.

## Similar projects (research from 2026-11-25)

Several projects already exist. Almost all are desktop apps or TUIs.

| Project | Format | Notes |
|---|---|---|
| [jiweiyeah/Skills-Manager](https://github.com/jiweiyeah/Skills-Manager) | Desktop (Tauri) | Syncs to 32 tools via symlinks |
| [xingkongliang/skills-manager](https://github.com/xingkongliang/skills-manager) | Desktop | 50+ tools, includes Grok |
| [umutbozdag/agent-skills-manager](https://github.com/umutbozdag/agent-skills-manager) | Dashboard | Search, filters and an editor |
| [yusing/skills-mgr](https://pkg.go.dev/github.com/yusing/skills-mgr) | CLI/TUI | One tab per agent, includes Grok |
| [luongnv89/asm](https://github.com/luongnv89/asm) | TUI + CLI | Installs, searches and audits, 17 providers |
| [`gh skill`](https://github.blog/changelog/2026-04-16-manage-agent-skills-with-github-cli/) | Official GitHub CLI | Installs and publishes skills from repos |

The `npx` + local web format is barely covered. Trying two or three of these is worth it before settling on a long-term differentiator.

## Decisions

- [x] Distribution: `npx minimal-skills-manager` (package name still to be confirmed on npm).
- [x] MVP: read-only. List every skill in the web portal, grouped by agent.
- [x] Server: Node.js `>=22` with TypeScript and the built-in `node:http`, no Express or Fastify. Only runtime dependency: `yaml`.
- [x] Web: TypeScript split into modules (pages, components, router, API client) on an `index.html` shell, bundled with `esbuild`, and Tailwind CSS (Tailwind CLI), both built before publishing. Details in the [MVP spec](../specs/2026-11-25-mvp-skills-viewer-design.md#stack).
- [ ] Final npm package name.

## Backlog (outside the MVP)

- Edit a skill from the web portal.

The MVP design lives in [`resources/specs/2026-11-25-mvp-skills-viewer-design.md`](../specs/2026-11-25-mvp-skills-viewer-design.md).
