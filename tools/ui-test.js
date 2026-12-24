// Dev only: walks through the app like a person would, saves screenshots, and fails on any page error.
// Run it with a throwaway home:  PETS_DATA=<empty folder> PETS_UI_TEST=<folder for screenshots> npm start
const fs = require('fs');
const path = require('path');

module.exports = async ({ win, out, app }) => {
  const errors = [];
  win.webContents.on('console-message', e => { if (e.level === 'error') errors.push(`${e.message} (${path.basename(e.sourceId || '')}:${e.lineNumber})`); });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const js = async code => { try { return await win.webContents.executeJavaScript(code); } catch (e) { errors.push(`${e.message} in ${code.slice(0, 80)}`); } };
  const shot = async name => fs.writeFileSync(path.join(out, name + '.png'), (await win.webContents.capturePage()).toPNG());
  const check = (name, ok) => { console.log(`[ui-test] ${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) errors.push(name); };
  const press = sel => js(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const type = (sel, v) => js(`(() => { const i = document.querySelector(${JSON.stringify(sel)}); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);

  check('first run opens the creator', await js('!!document.querySelector(".creator") && !World.pets.one'));
  await shot('1-creator');
  await press('[data-a="save"]');
  check('a pet needs a name', await js('!!document.querySelector(".creator .need")'));
  await type('[data-k="name"]', 'Mimi: <b>');
  await press('[data-k="species"][data-v="cat"]'); await press('[data-a="coat"][data-i="2"]'); await press('[data-k="personality"][data-v="sassy"]');
  await type('[data-k="callsYou"]', 'Sam');
  await type('[data-k="name"]', 'Mochi'); await wait(300); await shot('2-cat'); await type('[data-k="name"]', 'Mimi: <b>');
  await press('[data-a="save"]'); await wait(1500);
  check('one pet, cleaned name', await js('Object.keys(World.pets).length === 1 && World.pets.one.cfg.name === "Mimi b"'));
  check('it introduces itself', await js('bubbles.one?.textContent.includes("Mimi b")'));
  await shot('3-alive');
  // every game and trick with a single pet: nothing may assume a second one
  for (const w of ['attack', 'sit', 'treat', 'ball', 'good night', 'say cheese', 'bath', 'who\'s a good girl?', 'i love you', 'my birthday', 'rm -rf', 'vet', 'squirrel', 'rain', 'moonwalk', 'coffee', 'help', 'اقعد']) await js(`localCommand(${JSON.stringify(w)}, 'one')`);
  check('a real question goes to Claude', await js(`!localCommand('how do I undo a force push on my branch safely', 'one') && !localCommand('write an email about coffee', 'one')`));
  for (const m of ['stalk', 'sprint', 'zoomies', 'howl', 'play_dead', 'sneeze', 'dance']) { await js(`World.pets.one.trick('${m}')`); await wait(250); }
  await js('nextEvent = 0; settings.focus = false; worldEvent(); superPets(); onIdle({ idle: true }); onIdle({ idle: false }); victory(); openBones()');
  await wait(400); await js('document.querySelector(".panel")?.remove(); openCreator()');
  await press('[data-a="add"]'); await type('[data-k="name"]', 'Mimi b'); await press('[data-k="species"][data-v="fox"]'); await press('[data-k="language"][data-v="ar"]'); await press('[data-k="personality"][data-v="calm"]'); await wait(300); await shot('4-second');
  await press('[data-a="save"]'); await wait(600);
  check('two pets with different names', await js('World.pets.two && World.pets.two.cfg.name !== World.pets.one.cfg.name'));
  await js(`World.pets.one.x = 300; World.pets.two.x = 560; World.pets.one.setMode('sit', 99); World.pets.two.setMode('sit', 99); openMenu('two', 560, GROUND() - 80)`); await wait(400); await shot('5-menu');
  await js(`closeMenu(); askPerm({ id: 1, petId: 'two', summary: 'run: npm install', reason: 'changes things', risk: 'high' }); openChat('one')`); await wait(400); await shot('6-chat');
  check('permission card shown', await js('!!document.querySelector(".perm.two")'));
  await js('closePerm(1); closeChat(); openSettings()'); await wait(300); await shot('7-settings');
  await js('document.querySelector(".panel").remove(); openCreator()'); await press('[data-a="tab"][data-i="1"]'); await press('[data-a="remove"]'); await press('[data-a="save"]'); await wait(400);
  check('back to one pet', await js('!World.pets.two && !!World.pets.one'));
  check('saved', await js('window.pets.getState().then(s => s.pack.length === 1 && s.pack[0].species === "cat")'));
  await wait(5000); // let the delayed lines and timers fire
  console.log(errors.length ? '[ui-test] FAILED\n' + errors.join('\n') : '[ui-test] all passed');
  app.exit(errors.length ? 1 : 0);
};
