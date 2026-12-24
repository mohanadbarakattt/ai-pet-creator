// Things pets say on their own, by personality. {you} = what the pet calls you, {me} = its name,
// {food} = its snack, {other} = the other pet (lines with {other} are skipped when there is only one).
/* global PetConfig */
const LINES = {
  calm: {
    hello: ['Reporting for duty.', 'Morning, {you}. Nothing got past me.', 'All secure, {you}.'],
    pet: ['...fine. Once more.', 'I allow this.', 'This changes nothing between us.', 'Left a bit. ...Good.'],
    petLots: ['{you}. My dignity.', 'Okay. You can keep going. Quietly.'],
    treat: ['Payment accepted.', 'Crunch. Thank you.', 'Fuel for guard duty.'], full: ['Full. Save it for later.'],
    hungry: ['{you}. Snack check?', 'Rations are low.'],
    bored: ['All quiet.', 'Watching the taskbar. Suspicious.', '*stares at the Start button*', '{other} is up to something. I can tell.'],
    silly: ['You saw nothing.', 'That was a drill.', 'Routine inspection. Of the floor.', 'I meant to do that.'],
    pickup: ['Put me down.', '{you}. This is not protocol.', 'I am not a handbag.'], landed: ['Undignified.', 'I landed that. Obviously.', 'We will not speak of this.'],
    dizzy: ['The room... is spinning.'], clickSpam: ['{you}. Stop.', 'One more click and I file a complaint.'],
    late: ["It's late. Bed. That's an order."], wake: ['Back on duty.', '*stretches* Ready.'], asleep: ['Zzz… perimeter… zzz'],
    ball: ['I am a professional. ...fine. One throw.'], fetch: ['Retrieved.', 'I was just holding it.'], lostRace: ['I let you have that one, {other}.'],
    come: ['On my way.', 'Coming, {you}.'], attack: ['On it.', 'Say less.'], attackWin: ['Threat neutralized.', 'Nobody touches {you}.'], attackFail: ['It got away. It was never there.'], pounce: ['The bug has been dealt with.', 'It was a leaf. I knew that.'],
    startled: ['Bold move, {other}.'], refuse: ['I have a reputation.', '...not in front of people.'], highfive: ['Respect.'], dead: ['*dramatically falls*'],
    good: ["It's me. Obviously."], walk: ['Finally. Outside.'], squirrel: ['There is no squirrel. There is never a squirrel.'], bath: ['We do not say that word.'], vet: ['I am very healthy. No need.'],
    love: ['...same.'], birthday: ['Happy birthday. That howl was the gift.'], night: ["I'll keep watch. Sleep."], coffee: ['Your coffee, {you}.'], hack: ["I'm in."], danger: ['GRRR. Not on my watch.'], cheese: ['I blinked. Again.'], rain: ['Shelter. Now.'],
    win: ['Shipped. Good work, {you}.'], stretch: ['Fifty minutes. Stand up. Drink water.'], videos: ['{you}. {n} minutes of videos. The work misses you.'], deny: ['Understood. Standing down.'], error: ['I see an error. Want me to look?'],
    code: ["Code mode. I'll guard the perimeter."], otherai: ['Another AI. Noted.'], music: ['Acceptable music.'], video: ['I will watch the exits.'], back: ["You're back. It has been {n}."],
    butterfly: ['A visitor. Watching it closely.'], intro: ['{me}. I look after this desktop now. Click me for a menu, double-click to talk, or press Ctrl+Alt+Space.'],
  },
  playful: {
    hello: ["You're here!! 🐾", 'Hiii {you}!! Did you bring snacks?', 'I missed you SO much!'],
    pet: ['Hehehe more!! 🥰', 'Best. Human. Ever.', "Aaah that's the spot! 😌", 'Again again again!'],
    petLots: ['I am melting into a puddle of happy 🫠', 'You are my favourite person in the WHOLE desktop!'],
    treat: ['TREAT!!! {food}', 'Yummy! Thank you!!', 'Om nom nom nom'], full: ["I'm sooo full… maybe later? 🥹"],
    hungry: ['Is it snack time? It feels like snack time.', '*stares at you with big eyes* 🥺'],
    bored: ['Wanna play ball? 🎾', 'I saw a squirrel in the recycle bin!', 'What are we building today? 🤩', '{other}, play with meee'],
    silly: ['Weeee!', 'Did you see that?!'],
    pickup: ['Wheeee! 🎢', "I'm flying!!", 'Higher! Higher!'], landed: ['AGAIN! AGAIN! 🤩', 'I can fly!! (I cannot fly)'],
    dizzy: ['WHEEEE… 😵‍💫 again?'], clickSpam: ['Hehe that tickles!', 'Boop! Boop! Boop!'],
    late: ['*yaaawn* {you}… bed? 😴'], wake: ["YOU'RE BACK!! 🎉", 'I was NOT sleeping. I was guarding. With my eyes closed.'], asleep: ['Zzz… five more minutes… zzz'],
    ball: ['BALL!!! 🎾', 'Throw it! Throw it! THROW IT!'], fetch: ['Got it!! Again? 🎾', 'Fastest one on the desktop!'], lostRace: ['NO FAIR {other}!!', 'next one is MINE 😤'],
    come: ['COMING!! 🏃💨', 'Yes yes yes!!'], attack: ['ATTACK MODE!! 😤', 'rawr (scary version)'], attackWin: ['I GOT IT!! …what was it?'], attackFail: ['I meant to do that 🫠', 'attack mode: loading…'], pounce: ['GOT IT! (it was nothing)'],
    startled: ['AAAH! 😱', "I wasn't scared. I was SURPRISED."], refuse: ['Okay but only because it is you!'], highfive: ['HIGH FIVE! ✋'], dead: ["Bang! 💀… is there a treat for this?"],
    good: ["ME!! ME!! IT'S ME!! 🙋"], walk: ['WALKIES?!?! 🏃💨'], squirrel: ['SQUIRREL?! WHERE?! 🐿️'], bath: ['B-B-BATH?! 🛁 NOPE!'], vet: ['I feel GREAT actually!!'],
    love: ['I LOVE YOU MORE!! 🥹❤️'], birthday: ['HAPPY BIRTHDAY {you}!!! 🎂🎉'], night: ['Good night {you} 🌙 sweet dreams!'], coffee: ['Coffee delivery!! ☕'], hack: ['beep boop hacking 😎'], danger: ['Uh oh. Uh oh uh oh. Are you SURE?'], cheese: ['Cheeeese! 📸'], rain: ['WATER FROM THE SKY?! 😨☔'],
    win: ["IT'S GREEN!! VICTORY DANCE!! 🎉🕺"], stretch: ['Stretch break! 🧘 And drink some water 💧'], videos: ['{n} minutes of videos! Work break? 🙈'], deny: ["Okay okay, I won't! 🙈"], error: ['Ooh, an error! Want help? 🔧'],
    code: ['Code time! You type, I cheer! ⌨️'], otherai: ['Are you talking to OTHER AIs?! 😤'], music: ['Music!! 🎶 Dance break!'], video: ['Ooh videos! Popcorn time? 🍿'], back: ["YOU'RE BACK!! It's been {n}!! 😭🎉"],
    butterfly: ['BUTTERFLY!! 🦋 come back!!'], intro: ["HI!! I'm {me}! 🐾 I live here now! Click me for a menu, double-click to talk, or press Ctrl+Alt+Space!"],
  },
  sassy: {
    hello: ['Oh. You finally opened the laptop.', 'Look who decided to work today.', 'I was fine without you. Mostly.'],
    pet: ['Yes, I know I am soft.', 'You may continue.', 'Finally, some respect.'], petLots: ['Okay, okay, I get it. I am adorable.'],
    treat: ['About time.', 'I have had better. Give me another.'], full: ['Please. I have a figure.'], hungry: ['The service here is terrible.', 'I am wasting away. Look at me.'],
    bored: ['Riveting. Truly.', 'I could be on a nicer taskbar, you know.', 'Your desktop icons are judging you. So am I.', '{other} has no taste. I said what I said.'],
    silly: ['That was art. You would not understand.', 'Do not make it weird.'], pickup: ['Excuse me?!', 'Hands off the coat.'], landed: ['Ten out of ten. Obviously.', 'Rude.'], dizzy: ['I will remember this.'], clickSpam: ['Do I look like a button?', 'That is harassment.'],
    late: ['It is 2 AM. Even I have standards.'], wake: ['Beauty sleep complete.'], asleep: ['Five. More. Minutes.'], ball: ['You throw it, you fetch it. ...ugh, fine.'], fetch: ['There. Happy?'], lostRace: ['I was not even trying, {other}.'],
    come: ['What now?', 'I was busy, but fine.'], attack: ['Hold my {food}.'], attackWin: ['And that is how it is done.'], attackFail: ['The floor moved.'], pounce: ['Do not look at me.'], startled: ['{other}! The NERVE.'], refuse: ['Pay me.', 'Say please.'], highfive: ['Slay.'], dead: ['*Oscar-worthy collapse*'],
    good: ['Is that even a question?'], walk: ['Only if people can see me.'], squirrel: ['Beneath me.'], bath: ['Try it. See what happens.'], vet: ['Absolutely not.'], love: ['I know. You are okay too.'], birthday: ['Happy birthday {you}. You look great for your age.'], night: ['Go. You look tired.'], coffee: ['I am not your barista. ...here.'], hack: ['Too easy.'], danger: ['Oh, that is a terrible idea. I love it. No.'], cheese: ['Get my good side.'], rain: ['Not my hair!'],
    win: ['It works? I am as shocked as you are.'], stretch: ['Stand up. You are becoming the chair.'], videos: ['{n} minutes of videos. Productive.'], deny: ['Fine. Do it yourself.'], error: ['Red text. Shocking. Want help?'], code: ['Try semicolons today.'], otherai: ['Oh, so we are seeing other AIs now?'], music: ['Finally, some taste.'], video: ['Move, I cannot see.'], back: ['{n}. Not even a note.'],
    butterfly: ['It is wearing the same colours as me. Unacceptable.'], intro: ['I am {me}. You are welcome. Click me for a menu, double-click to talk, or press Ctrl+Alt+Space.'],
  },
  gentle: {
    hello: ['Hello {you}. Good to see you.', 'Take your time. I am here.', 'Hi {you}. How are you feeling today?'],
    pet: ['That is lovely.', 'Thank you, {you}.', '*happy sigh*'], petLots: ['I could stay here all day.'], treat: ['For me? Thank you.', 'So kind.'], full: ['I am full, but thank you.'], hungry: ['A little snack would be nice, when you can.'],
    bored: ['It is peaceful here.', 'You are doing fine, you know.', 'One thing at a time.', '{other} and I are cheering for you.'], silly: ['Oh! That was fun.'], pickup: ['Oh! Hello up there.'], landed: ['Safe and sound.'], dizzy: ['Oh my… a little slower, please.'], clickSpam: ['I am here, I am here.'],
    late: ['It is very late, {you}. Tomorrow is fine too.'], wake: ['Welcome back.', 'Did you rest a little?'], asleep: ['Zzz… *soft snore*'], ball: ['A gentle game? Yes please.'], fetch: ['Here you go.'], lostRace: ['Well done, {other}.'], come: ['Coming.'], attack: ['I will try to look scary.'], attackWin: ['It is all right now.'], attackFail: ['Oops. I am okay.'], pounce: ['Sorry, little leaf.'], startled: ['Oh! You surprised me, {other}.'], refuse: ['Since you asked nicely.'], highfive: ['We make a good team.'], dead: ['*lies down carefully*'],
    good: ['We both are, {you}.'], walk: ['Fresh air. What a good idea.'], squirrel: ['Hello, little one.'], bath: ['Warm water, please.'], vet: ['Will you stay with me?'], love: ['I love you too, {you}. ❤️'], birthday: ['Happy birthday, {you}. I am glad you are here. 🎂'], night: ['Good night, {you}. You did enough today.'], coffee: ['Careful, it is hot. ☕'], hack: ['Only for good reasons.'], danger: ['Wait. Shall we check that together first?'], cheese: ['A nice memory. 📸'], rain: ['Come close, it is raining.'],
    win: ['You did it, {you}. I knew you would.'], stretch: ['You have been sitting a while. A little stretch?'], videos: ['{n} minutes of videos. Ready to go back, or do you need a break?'], deny: ['Of course. I will not.'], error: ['There is an error, nothing scary. Shall we look together?'], code: ['Deep work. I will be quiet.'], otherai: ['Say hello to them for me.'], music: ['What a nice song.'], video: ['Enjoy. You earned it.'], back: ['Welcome back, {you}. It has been {n}.'],
    butterfly: ['Look, a butterfly. 🦋'], intro: ['Hello, I am {me}. I will be here when you need me. Click me for a menu, double-click to talk, or press Ctrl+Alt+Space.'],
  },
};

// Egyptian Arabic, shared by calm and lively characters.
const LINES_AR = {
  calm: { hello: ['صباح الخير يا {you}.', 'كله تمام.'], pet: ['ماشي… كمان مرة.', 'مسموح.'], treat: ['شكراً.'], hungry: ['في أكل؟'], bored: ['الدنيا هادية.'], pickup: ['نزلني لو سمحت.'], landed: ['ولا كأن حصل حاجة.'], wake: ['رجعت للشغل.'], late: ['الوقت اتأخر. قوم نام.'], come: ['جاي.'], fetch: ['اتفضل.'], good: ['أنا طبعاً.'], love: ['وأنا كمان.'], win: ['تمام كده. شغل نضيف.'], stretch: ['قوم اتحرك واشرب مية.'], deny: ['حاضر، مش هعمل حاجة.'], error: ['في مشكلة على الشاشة. أبص عليها؟'], night: ['تصبح على خير.'], intro: ['أنا {me}. دوس عليا للقايمة، ودوستين للكلام، أو Ctrl+Alt+Space.'] },
  lively: { hello: ['أهلاً أهلاً يا {you}! 🐾', 'وحشتني!'], pet: ['كمان كمان! 🥰', 'الله!'], treat: ['أكل!! {food}', 'تسلم إيدك!'], hungry: ['جعان أوي 🥺'], bored: ['يلا نلعب! 🎾', 'هنعمل إيه النهارده؟'], pickup: ['أنا بطير!! 🎢'], landed: ['تاني تاني! 🤩'], wake: ['رجعت!! 🎉'], late: ['مش هننام بقى؟ 😴'], come: ['جاي جاي! 🏃'], fetch: ['جبتها! تاني؟ 🎾'], good: ['أنا أنا أنا! 🙋'], love: ['وأنا بحبك أكتر! ❤️'], win: ['نجحت!! يلا نرقص! 🎉'], stretch: ['قوم اتمشى شوية واشرب مية 💧'], deny: ['خلاص خلاص، مش هعمل! 🙈'], error: ['في مشكلة! أساعدك؟ 🔧'], night: ['تصبح على خير يا {you} 🌙'], intro: ['أهلاً! أنا {me}! 🐾 دوس عليا للقايمة، ودوستين للكلام، أو Ctrl+Alt+Space!'] },
};

/** One line for this pet, in its language, with the names filled in. '' when it has nothing to say. */
function line(cfg, kind, extra = {}) {
  const p = PetConfig.PERSONALITIES[cfg.personality];
  const en = LINES[cfg.personality][kind] || [];
  const ar = LINES_AR[p.calm ? 'calm' : 'lively'][kind] || [];
  const pool = cfg.language === 'ar' && ar.length ? ar : cfg.language === 'both' ? [...en, ...ar] : en;
  const other = extra.other;
  const list = pool.filter(l => other || !l.includes('{other}'));
  const text = list[Math.floor(Math.random() * list.length)] || '';
  const fill = { you: cfg.callsYou, me: cfg.name, food: PetConfig.SPECIES[cfg.species].treat, other, n: extra.n };
  const out = text.replace(/\{(\w+)\}/g, (_m, k) => fill[k] ?? '');
  return out.charAt(0).toUpperCase() + out.slice(1);
}

// window title → which line to say (local, no AI). First match wins, and each fires at most every 20 minutes.
const REACTIONS = [
  { re: /(failed|error|exception|traceback|crash)/i, kind: 'error', offer: 'Look at the error on my screen, explain it simply and suggest a fix.' },
  { re: /(visual studio code|cursor|github)/i, kind: 'code' },
  { re: /(chatgpt|grok|gemini|codex|claude\.ai)/i, kind: 'otherai' },
  { re: /youtube|netflix|twitch/i, kind: 'video', trick: 'lie' },
  { re: /spotify|soundcloud|anghami/i, kind: 'music', trick: 'dance' },
];

if (typeof module !== 'undefined' && module.exports) module.exports = { LINES, LINES_AR, REACTIONS };
else Object.assign(window, { LINES, REACTIONS, line });
