// Things the dogs say on their own. Raad = dry Dobermann guard. Spiky = happy golden chaos.
window.LINES = {
  raad: {
    hello: ['Boss. Perimeter secured.', 'Reporting for duty.', 'Morning, boss. Nothing got past me.'],
    pet: ['...fine. Once more.', 'I allow this.', 'This changes nothing between us.', 'Acceptable.', 'Left a bit. ...Good.'],
    petLots: ['Boss. My dignity.', 'Okay. You can keep going. Quietly.'],
    treat: ['Payment accepted.', 'Crunch. Thank you.', 'Fuel for guard duty.'],
    hungry: ['Boss. Snack check?', 'Rations are low.'],
    bored: ['All quiet.', 'Watching the taskbar. Suspicious.', '*stares at the Start button*', 'Spiky ate a USB cable once. I saw.', 'I chased my tail. For security reasons.', 'You saw nothing, boss.'],
    silly: ['You saw nothing.', 'That was a drill.', 'Routine inspection. Of the floor.', '...carry on.', 'Tactical nap position.'],
    pickup: ['Put me down.', 'Boss. This is not protocol.', 'I am a guard dog. Not a handbag.'],
    clickSpam: ['Boss. Stop.', 'One more click and I file a complaint.'],
    late: ["It's late. Bed. That's an order.", 'Even guard dogs sleep, boss.'],
    wake: ['Back on duty.', '*stretches* Ready.'],
    ball: ['I am a professional. I do not fetch.', '...fine. One throw.'],
  },
  spiky: {
    hello: ['YA BASHA!! You\'re here!! 🐾', 'Sabah el kheir! ☀️ I missed you SO much!', 'Hiii!! Did you bring snacks?'],
    pet: ['Hehehe more!! 🥰', 'Best. Human. Ever.', 'Aaah that\'s the spot! 😌', 'Tail goes brrrr', 'Again again again!'],
    petLots: ['I am melting into a puddle of happy 🫠', 'You are my favourite person in the WHOLE desktop!'],
    treat: ['TREAT!!! 🦴', 'Yummy! Shokran ya basha!', 'Om nom nom nom'],
    hungry: ['Is it snack time? It feels like snack time.', '*stares at you with big eyes* 🥺', 'My tummy said a bad word'],
    bored: ['Wanna play ball? 🎾', 'Raad never plays with me…', 'I saw a squirrel in the recycle bin!', 'Yalla, let\'s do something!', 'What are we building today? 🤩'],
    pickup: ['Wheeee! 🎢', 'I\'m flying!!', 'Higher! Higher!'],
    clickSpam: ['Hehe that tickles!', 'Boop! Boop! Boop!'],
    late: ['*yaaawn* ya basha… bed? 😴', 'Even Raad is sleepy… and he never sleeps!'],
    wake: ['YOU\'RE BACK!! 🎉', 'I was NOT sleeping. I was guarding. With my eyes closed.'],
    ball: ['BALL!!! 🎾', 'Throw it! Throw it! THROW IT!'],
    fetch: ['Got it!! Again? 🎾', 'Tani! تاني!', 'Fastest dog on the desktop!'],
  },
};

// window title → reaction (local, no AI). First match wins. Each reaction fires at most every few minutes.
window.REACTIONS = [
  { re: /vercel/i, dog: 'spiky', lines: ['Deploy time?! If it goes green I\'m doing the victory dance! 🕺'], key: 'vercel' },
  { re: /(failed|error|exception|traceback|crash)/i, dog: 'raad', lines: ['Boss. I see an error. Want us to look?'], key: 'error', offer: 'Look at the error on my screen, explain it simply and suggest a fix.' },
  { re: /github/i, dog: 'raad', lines: ['Inspecting the repo. Approved.', 'Reviewing commits. Mostly acceptable.'], key: 'github' },
  { re: /(visual studio code|cursor)/i, dog: 'raad', lines: ['Code mode. I\'ll guard the perimeter.', 'Focus time. I bark at distractions.'], key: 'code' },
  { re: /(chatgpt|grok|gemini|codex|claude\.ai)/i, dog: 'spiky', lines: ['Are you talking to OTHER AIs?! 😤', 'We are better. Just saying. — Raad agrees.'], key: 'otherai' },
  { re: /youtube/i, dog: 'spiky', lines: ['Ooh videos! Is there a dog in it? 🐶', 'Popcorn time? 🍿'], key: 'youtube' },
  { re: /netflix|shahid|watch it/i, dog: 'spiky', lines: ['Movie night! I\'ll lie here and watch with you 🍿'], key: 'netflix', trick: 'lie' },
  { re: /spotify|anghami|soundcloud/i, dog: 'spiky', lines: ['Music!! 🎶 Dance break!'], key: 'music', trick: 'dance' },
  { re: /whatsapp/i, dog: 'spiky', lines: ['Tell them Spiky says hi! 👋'], key: 'whatsapp' },
  { re: /gmail|outlook/i, dog: 'spiky', lines: ['Mail! Is it treats? It\'s never treats…'], key: 'mail' },
  { re: /linkedin/i, dog: 'spiky', lines: ['Go get that job, ya basha! 💼'], key: 'linkedin' },
  { re: /(polar|gumroad|whop|stripe|paymob)/i, dog: 'spiky', lines: ['Money stuff! Ka-ching! 💸 Can we buy treats?'], key: 'money' },
  { re: /(figma|canva)/i, dog: 'spiky', lines: ['Ooh pretty colours! 🎨'], key: 'design' },
  { re: /pumpkit|spiky.and.raad/i, dog: 'spiky', lines: ['That\'s US!! We\'re famous!! 🐾🐾'], key: 'pumpkit', trick: 'dance' },
];
