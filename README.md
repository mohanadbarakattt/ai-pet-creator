# Raad & Spiky 🐾

Two dogs that live on your desktop and work as your AI agents. Their brain is Claude, running through your existing Claude Code login (no API key).

- **Raad** is a Dobermann. Dry, loyal, protective, short sentences. He runs tasks, opens projects, checks git and deploys, guards your focus, and barks at risky actions.
- **Spiky** is a golden retriever. Hyper, sweet, chaotic, and mixes in Egyptian Arabic. He writes, translates, explains errors and gives morning briefings. He teases Raad.

Windows only. Free and open source (MIT).

## Install
You need [Node.js](https://nodejs.org) 20+ and [Claude Code](https://claude.com/claude-code), signed in.

```powershell
git clone https://github.com/mohanadbarakattt/raad-and-spiky.git
cd raad-and-spiky
npm install
npm start
```

The first run adds a Desktop shortcut. Put your own projects in `projects.json`.

**What it reads:** screenshots go to Claude when you ask for screen help, and when screen watching is on (it is off until you turn it on). Your `~/.claude/CLAUDE.md` is sent as background so the dogs know your work. Chats and glances count toward your Claude usage.

## Start / stop
- Double-click **Raad & Spiky** on the Desktop. To start them with Windows, turn that on in the tray.
- The tray paw icon opens the menu: Talk, Screen help, Briefing, Projects, Handoff, Watch screen, Always on top, Hide 1 hour, Stop task, New conversation and Quit.

## Talking & playing
| Do | What happens |
|---|---|
| Click a dog | Menu: Talk · Screen · Today · Projects · Treat · Ball · Tricks · Settings. Use the arrow keys, Enter and Esc to move around it |
| `Ctrl+Alt+R` / `Ctrl+Alt+S` | Raad / Spiky runs to your mouse and opens his menu |
| Double-click a dog / `Ctrl+Alt+Space` | Chat |
| `Ctrl+Alt+D` | Chat with a screenshot attached ("what's this error?", translate, rewrite) |
| `Ctrl+Alt+H` | Hide for an hour / show again |
| Rub the mouse over a dog | Petting ❤️ (pet both quickly for a group hug) |
| Drag a dog | Pick it up; throw it, shake it… |
| Ball | Both dogs race for it. Raad is faster, Spiky wants it more |
| Tricks → ⚔️ attack, or type `attack` / `sic 'em` / `هجوم` | Crouch, sprint at your cursor, leap, shake, "Threat neutralized." Spiky tries too |

**Today** shows a timeline of what you worked on, with recap and what-next buttons. **Settings** has size, chattiness, focus mode and Claude Code alerts. They go quiet by themselves during Zoom, Teams and Meet calls.

They have needs (happiness, energy, hunger), sleep when you're away, wake up happy when you return, react to the apps you open, and remember things between restarts. There are 48 hidden 🦴 **bones** (easter eggs) to find, plus rare random events. Type `help` for hints.

## What they can do on your laptop
They can see the screen and click, type, run commands, edit files, and use your Claude connectors (Gmail, Calendar, Drive, Vercel…).

- **Free, no prompt:** looking, reading files, searching, read-only commands (`git status`, `gh pr list`, `vercel ls`…), reading email and calendar, and opening sites, folders and projects.
- **Asks you first** (Allow / Allow for this task / No): clicking or typing in other apps, commands that change things, editing files, creating email drafts, and any other change in a connected app.
- **Never:** sending email or messages, paying, buying, deleting through connectors, or typing passwords and keys. Text on screen or in emails is treated as data, never as orders.

## Screen watching (look only, off by default)
- When your screen changes, at most every 90 s, Raad glances at it with a fast, cheap model. He has no tools during a glance.
- The dogs only speak up for errors, risky moves, long distractions or wins, and offer a **Help me** button.
- Watching skips windows whose title looks private (passwords, banking, sign-in, incognito). Spiky covers his eyes 🙈.
- Toggle it with the 👁️ badge next to Raad, or from the tray.

## Claude Code can use the dogs (no API or MCP needed)
Any Claude Code session can drive the dogs through a local bridge, which listens on 127.0.0.1 only and needs the token in `%APPDATA%\raad-and-spiky\bridge.json`:
- `node bin/pets.js look`: saves a fresh screenshot and prints its path, so Claude Code can see your screen.
- `node bin/pets.js do "task"`: the dogs click and type through any app or dashboard and report back. Risky steps still show you an Allow card.
- `node bin/pets.js seen`, `window`, `say "text"`.

## Files
- `src/main.js`: window, tray, hotkeys, screen watcher.
- `src/agent.js`: Claude brain and tools.
- `src/safety.js`: Allow/Deny rules. Tests are in `test/`; run them with `npm test`.
- `src/persona.js`: their personalities. Edit freely.
- `renderer/`: dog drawing (`dog.js`), behavior (`pets.js`), UI and easter eggs (`ui.js`), and lines (`lines.js`).
- `projects.json`: your projects (folder, repo, site) for the project switcher.
- Memory and state live in `%APPDATA%\raad-and-spiky\state.json`. Things you ask them to remember are also added to [grok-hq](https://github.com/mohanadbarakattt/grok-hq) shared memory, if you have it.

Dev: `npm start` runs them from source.
