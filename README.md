# Minimal Skills Manager

> **Status: proposal.** Nothing is built yet. This README describes the plan so people can review it and send feedback.

A deliberately minimal skills manager. Run one command, see every AI agent skill installed on your machine in a local web page, close it when you are done:

```bash
npx minimal-skills-manager
```

## The problem

Each AI coding agent keeps its skills in its own folder: Claude Code in `~/.claude/skills/`, Cursor in `~/.cursor/skills/`, Codex in `~/.codex/skills/`, plus shared folders such as `~/.agents/skills/` that get symlinked into the others. Plugins add skills in yet another place.

If you use more than one agent, no single place shows which skills you have, which agent sees each one, or which `SKILL.md` files are broken.

## The proposal

One `npx` command starts a local server and opens a web page that lists every skill, grouped by agent.

Complete skill managers already exist (see [Similar projects](#similar-projects)). They are desktop apps and terminal UIs that sync, install, audit and publish skills, which is more than most people need to check what they have once in a while. This project is the simpler option: open, look, close.

- **Nothing to install.** `npx` runs it, and `Ctrl+C` stops it.
- **Local only.** The server listens on `127.0.0.1` and never sends your skills anywhere.
- **Read-only in the MVP.** The first version only reads from disk.

### Skill list

Every skill grouped by agent, with search and an agents sidebar. A skill shared across agents through a symlink shows a badge with the agents that see it. A skill with an invalid `SKILL.md` shows a warning instead of breaking the page.

![Skill list wireframe](resources/docs/images/skill-list.png)

### Skill detail

The skill's real path on disk, the agents it belongs to, its frontmatter, the rendered `SKILL.md` and the files in its folder.

![Skill detail wireframe](resources/docs/images/skill-detail.png)

## Minimal by design

You check your skills once in a while, so the tool should not live on your machine the rest of the time. It runs while you look and is gone when you press `Ctrl+C`.

To stay that way, the project will not have:

- a desktop app or an installer;
- a background process, tray icon or auto-start;
- accounts, a database or a config file;
- features beyond viewing skills and, later, editing them.

A feature that breaks one of these rules is out of scope, even if it would be useful.

## How it works

![System flow](resources/docs/images/system-flow.png)

1. `npx minimal-skills-manager` runs the CLI. It uses port `4125` (or `--port <number>`), moves to the next port if that one is busy, starts the server and opens the browser (skipped with the optional `--no-open`).
2. The server scans each agent's global skills folder. A skill is any folder containing a `SKILL.md`. Name and description come from its YAML frontmatter.
3. Every skill path is resolved with `realpath`, so a skill symlinked into three agents shows up as one skill that belongs to three agents.
4. The web app reads the list from `GET /api/skills` and a single skill from `GET /api/skills/:id`. The server refuses any path outside the known skill folders.

Supported agents in the MVP: Claude Code (skills and plugins), Cursor and Codex, plus the shared `~/.agents/skills/` folder. Adding an agent means adding one entry with its name and folders.

## Scope

**In the MVP:** listing, searching and reading skills from the user's global folders.

**Next:** editing a skill from the web page.

**Not planned for now:** project-level skills inside repositories, and remote access.

## Similar projects

Several tools already manage agent skills, among them [Skills-Manager](https://github.com/jiweiyeah/Skills-Manager), [skills-manager](https://github.com/xingkongliang/skills-manager), [agent-skills-manager](https://github.com/umutbozdag/agent-skills-manager), [asm](https://github.com/luongnv89/asm) and GitHub's [`gh skill`](https://github.blog/changelog/2026-04-16-manage-agent-skills-with-github-cli/). Most of them are desktop apps or terminal UIs with syncing, installing, auditing and publishing built in. They are complete products for a task most people do occasionally. This project covers only seeing and editing what you have, with a zero-install `npx` command and a plain local web page.

## Docs

- [Project context](resources/docs/context.md)
- [MVP design spec](resources/specs/2026-11-25-mvp-skills-viewer-design.md)
- Wireframe sources: [`mvp-skills-viewer.excalidraw`](resources/wireframes/mvp-skills-viewer.excalidraw) and [`system-flow.excalidraw`](resources/wireframes/system-flow.excalidraw) (open them at [excalidraw.com](https://excalidraw.com))
