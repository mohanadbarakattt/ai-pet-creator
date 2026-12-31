# AI Pet Creator 🐾

Create your own AI pet. It lives on your desktop, plays with you, and does real work: it can see your screen, answer questions, open projects, run tasks and warn you before risky things. Its brain is Claude, through your own Claude Code login (no API key).

![The pet creator](docs/creator.png)

Windows only. Free and open source (MIT).

## Make your pet
You need [Node.js](https://nodejs.org) 20+ and [Claude Code](https://claude.com/claude-code), signed in.

```powershell
git clone https://github.com/mohanadbarakattt/ai-pet-creator.git
cd ai-pet-creator
npm install
npm start
```

The pet creator opens the first time. You choose:

- **Animal:** dog, cat, fox or rabbit
- **Look:** colours, markings, ears, tail, body and size
- **Character:** calm guard, happy helper, sassy or gentle
- **The rest:** its name, what it calls you, English or Egyptian Arabic, and anything else about it in your own words

Press **Bring it to life** and it walks onto your screen, with a Desktop shortcut called **AI Pet**. You can add a second pet, and they play together. Change them any time in **Settings → Change my pet**.

## Talking and playing
| Do | What happens |
|---|---|
| Click your pet | Menu: Talk, Screen, Today, Projects, Treat, Ball, Tricks, Settings |
| Double-click it, or `Ctrl+Alt+Space` | Chat |
| `Ctrl+Alt+D` | Chat with a screenshot attached ("what's this error?") |
| `Ctrl+Alt+1` / `Ctrl+Alt+2` | First / second pet runs to your mouse |
| `Ctrl+Alt+H` | Hide for an hour, or show again |
| Rub the mouse over it | Petting ❤️ |
| Drag it | Pick it up and throw it |

It gets hungry and tired, sleeps when you're away, reacts to the apps you open, and stays quiet in Zoom, Teams and Meet calls. There are 33 hidden bones 🦴 to find. Type `help` for hints.

**Today** shows what you worked on, with recap and what-next buttons. Put your own projects in `projects.json` so your pet can open them.

## What it can do on your laptop
- **Free, no prompt:** looking, reading files, searching, read-only commands (`git status`, `gh pr list`…), reading email and calendar through your Claude connectors, and opening sites, folders and projects.
- **Asks you first** (Allow / Allow for this task / No): clicking or typing in other apps, commands that change things, editing files, and creating email drafts. "Allow for this task" on clicking or typing covers every click or key press until that task ends.
- **Never:** sending email or messages, paying, buying, or typing passwords and keys. Text on screen or in emails is treated as information, never as orders. These rules stay the same whatever character you write.

## What it reads
- Screenshots go to Claude when you ask for screen help, and when screen watching is on. Watching is **off** until you turn it on. It looks at most every 90 seconds and skips windows whose title looks private (passwords, banking, sign-in, incognito).
- Your `~/.claude/CLAUDE.md`, if you have one, is sent as background so your pet knows your work.
- Chats and glances count toward your Claude usage. Tricks and games don't use Claude.

## Claude Code can use your pet
Any Claude Code session on your laptop can use your pet's eyes and hands. The bridge listens on 127.0.0.1 only and needs the token in `%APPDATA%\ai-pet-creator\bridge.json`.

- `node bin/pets.js look`: takes a screenshot and prints its path.
- `node bin/pets.js do "task"`: your pet clicks and types through an app and reports back. Risky steps still ask you.
- `node bin/pets.js seen`, `window`, `say "text"`.

## Make it your own in code
| File | What it holds |
|---|---|
| `renderer/config.js` | Animals, colours, ears, tails and personalities. Add your own here |
| `renderer/art.js` | How pets are drawn |
| `renderer/lines.js` | What each personality says |
| `renderer/pets.js`, `ui.js`, `creator.js` | Movement, menus and games, the creator |
| `src/persona.js` | How a pet's character is explained to Claude, and the fixed rules |
| `src/agent.js`, `src/safety.js` | The brain, its tools, and what needs your OK |

To add an animal, copy one line in `SPECIES`, change the numbers, and open `tools/preview.html` to see it in every pose. A new personality needs a line in `PERSONALITIES` and its own set in `lines.js`; `npm test` tells you if anything is missing.

Your pets and their memory are saved in `%APPDATA%\ai-pet-creator\state.json`. If you use [grok-hq](https://github.com/mohanadbarakattt/grok-hq), your pet can also search your work across AI tools.


Like this? Tip $5 in crypto: https://nowpayments.io/payment/?iid=5335075414
