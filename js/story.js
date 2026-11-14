/* DEAD CARRIER — story.js
 *
 * THE LORE (spoilers, obviously)
 * KOLYBEL ("Cradle"), 1958–1991. Orphans raised at Internat No. 4 in the closed town of
 * Pervomaisk-17 were put to sleep every night by a music box and a woman reading numbers.
 * Grown, they were given ordinary lives and ordinary flats, no memory of any of it, and a
 * three-digit number. The nightly broadcast keeps them dormant; a different sequence, read
 * on a different channel, wakes them. The reader was Lidia Arkhipova, their night governess.
 * In December 1991 the Union dissolved, the programme was "transferred", and the men of
 * Department 4 began waking their assets in numerical order. Vera Sokolova, 370, went first.
 * Lidia refused to stop reading. You are 371. You took Vera's flat. You did not choose it.
 */
(function () {
  'use strict';
  const el = U.el, esc = U.esc;
  const A = window.AudioEngine;
  const Story = {};

  /* ======================= documents ======================= */
  function node(html, cls) { const d = el('div', 'doc ' + cls); d.innerHTML = html; return d; }
  Story.docs = {
    vera_note: {
      title: 'A note on the table',
      render: () => node(
        '<p>To whoever gets this flat —</p>' +
        '<p>The receiver stays. Don\'t bother, it\'s bolted to the table.</p>' +
        '<p>Every night at three a woman reads numbers on <b>5427</b>. Her numbers are for 370. That is me.</p>' +
        '<p>Write every digit down. The first group she reads is the sheet number in the red pad. Lay that sheet under your numbers and subtract — never borrow, never carry. The card turns the digits into letters.</p>' +
        '<p>Burn each sheet when you are done with it.</p>' +
        '<p>If one night she calls a number that isn\'t 370, I am gone, and she is talking to you.</p>' +
        '<p>Whatever you hear — <u>never answer.</u></p>' +
        '<p style="text-align:right">— V. S.</p>', 'hand card')
    },
    lease: {
      title: 'Tenancy agreement No. 1149',
      render: G => {
        const d = node(
          '<h3>ДОГОВОР НАЙМА · TENANCY AGREEMENT No. 1149</h3>' +
          '<div class="meta">HOUSING COMMITTEE, OKTYABRSKY DISTRICT · 13.01.1992</div>' +
          '<p><b>Address:</b> Liberty Prospekt (formerly Lenin Prospekt) 6, Block 6, Flat 9-14, ninth floor.</p>' +
          '<p><b>Tenant:</b> <span class="field">' + esc(G.name || '') + '</span></p>' +
          '<p><b>Previous tenant:</b> SOKOLOVA V. I., b. 1961. Vacated 26.12.1991. Reason: <span class="redact">██████████</span></p>' +
          '<p><b>Furnishings:</b> table (1), chair (1), lamp (1), radio receiver R-417 (1) — fixed to the table, <u>not to be removed</u> by order of the Committee.</p>' +
          '<p><b>Note:</b> Allocation made directly by Department 4. No waiting list applies.</p>' +
          '<p>Rent: 14 roubles 20 kopecks per month, payable at the district office.</p>', 'typed');
        const s = el('span', 'stamp', 'ВЫДАНО · ISSUED'); s.style.right = '48px'; s.style.bottom = '40px'; d.appendChild(s);
        return d;
      }
    },
    vera_diary: {
      title: 'Vera\'s notebook, Nov–Dec 1991',
      render: () => node(
        '<p><span class="date">2 Nov.</span> Numbers again. Two full pages, in my hand, in pencil. I went to bed at eleven. I don\'t remember getting up.</p>' +
        '<p><span class="date">9 Nov.</span> Decoded last night\'s page with the red pad. GOOD NIGHT GOOD NIGHT GOOD NIGHT.</p>' +
        '<p><span class="date">17 Nov.</span> Called Mama to ask about the Internat in Pervomaisk. She said there was no internat. She said it twice, then she hung up.</p>' +
        '<p><span class="date">30 Nov.</span> I know the voice. She read to us after lights out, in the long dormitory with the green lamps. We had numbers on our beds instead of names. Mine was 370.</p>' +
        '<p><span class="date">12 Dec.</span> A man came to repair the telephone. Nobody had called a repairman. After he left there was a grey pad behind the coat stand. Series 77. I have hidden it in the one place they will never look — inside their own instrument.</p>' +
        '<p><span class="date">25 Dec.</span> A second voice tonight. A man, just above her. He called 370. The only word I understood was TOMORROW.</p>', 'hand')
    },
    clipping: {
      title: 'Newspaper clipping, 28.12.1991',
      render: () => node(
        '<div class="mast"><div class="name">ВЕЧЕРНИЙ ВЕСТНИК</div><div class="date">EVENING HERALD · SATURDAY 28 DECEMBER 1991 · PAGE 4</div></div>' +
        '<h4>Transmitter closed. Villagers say it still plays.</h4>' +
        '<p>The Ministry of Defence of the former USSR has stopped funding the "Kolybel" meteorological transmitter near the closed town of Pervomaisk-17. Its staff of forty were dismissed on 24 December.</p>' +
        '<p>Residents of nearby Ust-Lomovka report that the station has gone on broadcasting at night. "A child\'s tune, like a music box," said one pensioner, "and then a woman, counting."</p>' +
        '<p>A ministry spokesman said the transmitter had been "switched off and sealed" and could not be broadcasting anything. Asked who the woman might be, he declined to comment.</p>' +
        '<p>The station\'s former senior announcer, L. A. Arkhipova, 63, could not be reached. Neighbours say she has not been home since Christmas.</p>', 'news')
    },
    memo: {
      title: 'Department 4 — note, 19.12.1991',
      render: () => {
        const d = node(
          '<h3>СОВЕРШЕННО СЕКРЕТНО · TOP SECRET</h3>' +
          '<div class="meta">COPY No. 2 OF 3 · DEPARTMENT 4 · PROGRAMME «KOLYBEL» · FOR THE TRANSITION COMMITTEE · 19.12.1991</div>' +
          '<p>1. Subjects: 400 (Internat No. 4, Pervomaisk-17, intakes 1958–1975). Placed in civilian life under Department 4 housing allocation. Subjects have no conscious knowledge of the programme.</p>' +
          '<p>2. Maintenance: nightly broadcast at 03:00 on 5427 kHz (reader: ARKHIPOVA L. A.). Subjects transcribe in sleep. The content of the messages is irrelevant; the voice and the interval signal maintain dormancy.</p>' +
          '<p>3. Activation: by voice sequence on a separate channel, <span class="redact">█████████████████████</span>. The subject responds within minutes. Activation is irreversible.</p>' +
          '<p>4. On dissolution of the Union, programme assets are to be <span class="redact">████████</span> to <span class="redact">██████████████</span>.</p>' +
          '<p>5. ARKHIPOVA has refused reassignment, has not surrendered the transmitter, and continues to broadcast.</p>' +
          '<p>6. Activations will proceed in numerical order from 26.12.91.<br>&nbsp;&nbsp;&nbsp;370 — completed.</p>', 'typed');
        const s = el('span', 'stamp', 'ДЕЛО 4/К'); s.style.right = '40px'; s.style.top = '34px'; d.appendChild(s);
        return d;
      }
    },
    vera_last: {
      title: 'Vera — inside the telephone',
      render: () => node(
        '<p>If you found this, you are 371. I\'m sorry.</p>' +
        '<p>The plate on the receiver: there is a transmitter under it. I built it years ago, at the factory. I never knew why. Maybe some part of me knew.</p>' +
        '<p>If you hold the key down while he reads, your carrier sits on top of his voice. Nobody in this city will hear him. Not you, not 372, not any of us.</p>' +
        '<p>But a transmitter can be found. The moment you key it, they will know exactly which window is yours.</p>' +
        '<p>I didn\'t have the courage. I listened instead.</p>' +
        '<p style="text-align:right">— V.</p>', 'hand')
    },
    photo: {
      title: 'A photograph, under the door',
      render: G => {
        const d = el('div', 'doc photo');
        d.appendChild(UI.classPhoto(G.name));
        const back = el('div', 'back', 'On the back, in pencil: <b>371 — ' + esc(G.name) + ', age 7.</b><br>Below it, in blue ink, another hand: <i>I remember every one of you. — L.</i>');
        d.appendChild(back);
        return d;
      }
    }
  };

  /* ======================= messages ======================= */
  Story.ACTIVATION = ['37104', '00371', '91919', '40400', '26113', '77090', '37137', '50205', '11968', '03710'];

  /* ======================= helpers for scripts ======================= */
  async function holdForBroadcast(G, freq) {
    await G.at(2 * 60 + 59);
    G.clock.hold = true;
    const t = G.realTime;
    await G.until(() => G.tunedTo(freq, 3) || G.realTime - t > 50);
    G.clock.hold = false;
    G.setClock(3 * 60);
  }

  /* ======================= nights ======================= */
  Story.nights = {};

  Story.nights[1] = {
    date: '14 JANUARY 1992',
    start: 2 * 60 + 41,
    async run(G) {
      const S = Scene.S;
      S.noteVisible = true; S.redTarget = 0; S.figureTarget = 0; S.blindsTarget = 0;
      G.unlock('lease', { silent: true });
      G.objective('Read the note left on the table.');
      await G.sleep(1.2);
      await G.say(['FIRST NIGHT IN THE NEW FLAT.', 'I CAN\'T SLEEP.'], { small: true });
      await G.until(() => G.flags.seen_vera_note);
      await G.sleep(0.6);
      G.objective('Turn on the receiver. Tune to 5427 kHz before 03:00.');
      G.toast('Click the <b>receiver</b> to sit at it.');
      await G.until(() => S.radioOn);
      await G.sleep(1.5);
      if (UI.view === 'listen') G.toast('Drag the big knob or use <kbd>←</kbd><kbd>→</kbd> <kbd>↑</kbd><kbd>↓</kbd>. Watch the meter.', 5000);
      G.once(() => G.tunedTo(FREQ.LULLABY, 2) && UI.view === 'listen', async () => {
        await G.say(['A MUSIC BOX.', 'SOMEBODY\'S CHILDHOOD, ON SHORTWAVE.'], { small: true });
      });
      await holdForBroadcast(G, FREQ.LULLABY);
      G.message('n1', { station: 'lullaby', call: '371', sheet: '40217', text: 'WELCOME HOME VERA IS GONE SLEEP WELL' });
      G.transmit('n1');
      G.repeat('n1', 22);
      G.objective('Write down every digit she reads.');
      await G.waitTx('n1', 'start');
      if (G.tunedTo(FREQ.LULLABY, 3)) G.toast('She calls <b>371</b> three times, then the number of groups. Don\'t write those down.', 6000);
      await G.waitTx('n1', 'indicator');
      if (G.tunedTo(FREQ.LULLABY, 3)) G.toast('Now write. This first five-digit group is the <b>sheet number</b>; it goes in the top box. Every group is read twice.', 7000);
      await G.waitTx('n1', 'end');
      G.objective('Open the red pad. Find the sheet named by her first group. Lay it under your numbers.');
      await G.until(() => G.isRead('n1'));
      await G.sleep(1.5);
      await G.say(['SHE CALLED *371.*', 'NOT 370.', 'VERA\'S NOTE: «IF SHE CALLS A DIFFERENT NUMBER,', 'I AM GONE, AND SHE IS TALKING TO *YOU.*»']);
      S.redTarget = 1;
      G.hooks.window = async () => {
        if (G.flags.n1_red) return;
        G.flags.n1_red = true;
        await U.wait(900);
        await G.say(['ONE WINDOW IN BLOCK 7 IS LIT.', '*RED.*', 'NINTH FLOOR. LEVEL WITH MINE.'], { small: true });
      };
      await G.waitSleep('Burn the sheet, as Vera said. Then turn off the lamp and sleep.');
      await G.endNight();
    }
  };

  Story.nights[2] = {
    date: '15 JANUARY 1992',
    start: 2 * 60 + 40,
    async run(G) {
      const S = Scene.S;
      S.noteVisible = false; S.redTarget = 0; S.figureTarget = 0;
      G.message('n2s', { station: 'lullaby', call: '371', sheet: '40218', text: 'GOOD NIGHT GOOD NIGHT GOOD NIGHT' });
      G.sleepPage('n2s', '15.01 · 04:12');
      G.unlock('vera_diary', { silent: true });
      G.unlock('clipping', { silent: true });
      await G.sleep(1);
      await G.say(['THE NOTEBOOK IS OPEN.', 'A NEW PAGE OF NUMBERS, IN *MY* HANDWRITING.', 'I DON\'T REMEMBER WRITING IT.'], { small: true });
      G.objective('Decode the page you don\'t remember writing. (Red pad, the notebook\'s first group.)');
      await G.until(() => G.isRead('n2s'));
      await G.sleep(1);
      await G.say(['GOOD NIGHT. GOOD NIGHT. GOOD NIGHT.', 'SHE SAID IT AT 04:12.', 'AND I SAT HERE AND WROTE IT DOWN', 'IN MY *SLEEP.*'], { small: true });
      G.toast('Two new papers in Vera\'s <b>folder</b>.', 4200);
      G.objective('Read Vera\'s folder. At 03:00, 5427.');
      await holdForBroadcast(G, FREQ.LULLABY);
      G.message('n2', { station: 'lullaby', call: '371', sheet: '40219', text: 'THEY TOOK VERA DO NOT ANSWER THE TELEPHONE' });
      G.transmit('n2');
      G.repeat('n2', 22);
      G.objective('03:00. Write it down. Decode it.');
      let ends = 0;
      G.onTx('n2', 'end', () => ends++);
      await G.until(() => G.isRead('n2') || ends >= 2);
      await G.sleep(G.isRead('n2') ? 6 : 2);
      // the telephone
      G.objective('');
      let answered = false;
      await G.phoneCall({
        rings: 9,
        onAnswer: async () => {
          answered = true;
          G.flags.answered = true;
          await U.wait(1300);
          const len = A.phoneSay([{ wait: 1.2 }, { name: 'mb76', adv: 0.5 }, { name: 'mb72', adv: 0.5 }, { name: 'mb69', adv: 0.5 }, { name: 'mb71', adv: 0.9 }, { wait: 0.8 }, { name: 'd3', gap: 0.05 }, { name: 'd7', gap: 0.05 }, { name: 'd1', gap: 0.9 }, { name: 'd3', gap: 0.05 }, { name: 'd7', gap: 0.05 }, { name: 'd1', gap: 0.2 }]);
          await U.wait(len * 1000 + 400);
          A.sfx('click', { gain: 0.5, pan: -0.3 });
          await U.wait(600);
          await G.say(['A MAN\'S VOICE.', 'NOT HERS.'], { small: true });
        }
      });
      if (!answered) await G.say(['IT STOPS.'], { small: true });
      G.flags.answered = answered;
      S.redTarget = 1; S.figureTarget = 1;
      G.hooks.window = async () => {
        if (G.flags.n2_fig) return;
        G.flags.n2_fig = true;
        await U.wait(1200);
        await G.say(['THE RED WINDOW AGAIN.', 'SOMEONE IS STANDING IN IT.', 'JUST *STANDING.*'], { small: true });
      };
      if (!G.isRead('n2')) G.objective('Decode her message.');
      await G.until(() => G.isRead('n2'));
      await G.waitSleep();
      await G.endNight();
    }
  };

  Story.nights[3] = {
    date: '16 JANUARY 1992',
    start: 2 * 60 + 43,
    async run(G) {
      const S = Scene.S;
      S.redTarget = 0; S.figureTarget = 0;
      await G.sleep(1);
      await G.say(['THIRD NIGHT.', 'I HAVEN\'T TOLD ANYONE.', 'WHO WOULD I TELL?'], { small: true });
      G.objective('03:00 — 5427 kHz.');
      G.hooks.phone = async () => {
        if (G.flags.phoneOpened) { await G.say(['THE TELEPHONE IS IN PIECES.'], { small: true }); return; }
        if (!G.flags.n3D_seen) { await G.say(['THE LINE HUMS. NOBODY THERE.'], { small: true }); return; }
        G.flags.phoneOpened = true;
        for (let i = 0; i < 4; i++) A.sfx('detent', { gain: 0.6, delay: i * 0.45, rate: 0.6 });
        A.sfx('pickup', { gain: 0.6, delay: 2, pan: -0.4 });
        await U.wait(2400);
        A.paper(0.6);
        G.flags.greyPad = true; Scene.S.greyPad = true;
        G.unlock('memo', { silent: true }); G.unlock('vera_last', { silent: true });
        await G.say(['«INSIDE THEIR OWN INSTRUMENT.»', 'TAPED UNDER THE BASE PLATE:', 'A *GREY* PAD. SERIES 77. AND TWO PAPERS.'], { small: true });
        G.toast('The grey pad is in the <b>one-time pad</b>. The papers are in the <b>folder</b>.', 5000);
      };
      await holdForBroadcast(G, FREQ.LULLABY);
      G.message('n3L', { station: 'lullaby', call: '371', sheet: '40220', text: 'THE MAN IS NOT ME UNDER THE PLATE IS A KEY' });
      G.transmit('n3L');
      G.repeat('n3L', 70);
      G.objective('03:00. Write it down.');
      await G.waitTx('n3L', 'end');
      await G.sleep(3);
      // the second voice
      const D = Stations.directorate;
      Stations.moveDirectorate(FREQ.DIRECTORATE);
      D.setMode('interval');
      if (G.tunedTo(FREQ.LULLABY, 6)) G.say(['ANOTHER CARRIER.', 'JUST *ABOVE* HERS.'], { small: true });
      G.objective('A second station, just above 5427. Write that down too.');
      await G.sleep(16);
      const facts = [];
      facts.push(S.lampTarget ? 'LAMP ON' : 'LAMP OFF');
      facts.push(G.flags.answered ? 'YOU ANSWERED' : 'YOU DID NOT ANSWER');
      G.message('n3D', { station: 'directorate', call: '371', sheet: '77104', text: '371 ' + facts.join(' ') + ' WE SEE YOU' });
      G.onTx('n3D', 'start', () => { G.flags.n3D_seen = true; G.autoNewPage(); });
      G.transmit('n3D');
      G.repeat('n3D', 40);
      await G.until(() => G.flags.n3D_seen);
      G.once(() => G.np.pages.some(p => p.cells.slice(0, 5).join('') === '77104') && !G.flags.greyPad, async () => {
        await U.wait(1500);
        await G.say(['SHEET 77104.', 'IT ISN\'T IN THE RED PAD.'], { small: true });
        G.objective('Sheet 77104 is not in the red pad. Vera wrote about a grey one…');
        await G.sleepUntil(70, () => G.flags.greyPad);
        if (!G.flags.greyPad) await G.say(['«INSIDE THEIR OWN INSTRUMENT.»', 'THE MAN WHO CAME TO FIX THE *TELEPHONE.*'], { small: true });
      });
      await G.until(() => G.isRead('n3D') || G.isRead('n3L'));
      const afterD = async () => {
        await G.sleep(1);
        A.stinger();
        await U.wait(2300);
        await G.say(['WE SEE YOU.'], { hold: 2400 });
        S.redTarget = 1; S.figureTarget = 1;
        G.hooks.window = async () => {
          if (G.flags.n3_win) return;
          G.flags.n3_win = true;
          await U.wait(1500);
          await G.say(['HE IS THERE.', 'HE IS LOOKING *STRAIGHT* AT ME.'], { small: true });
          S.figureTarget = 0;
          await U.wait(1800);
          S.redTarget = 0;
          await G.say(['THE LIGHT GOES OUT.'], { small: true });
        };
      };
      if (G.isRead('n3D')) await afterD(); else G.once(() => G.isRead('n3D'), afterD);
      await G.until(() => G.isRead('n3D') && G.isRead('n3L'));
      await G.sleep(4);
      G.flags.plateKnown = true;
      await G.say(['«THE MAN IS NOT ME. UNDER THE PLATE IS A KEY.»'], { small: true });
      await G.waitSleep('The plate on the receiver. Then turn off the lamp.');
      await G.endNight();
    }
  };

  Story.nights[4] = {
    date: '17 JANUARY 1992',
    start: 2 * 60 + 45,
    async run(G) {
      const S = Scene.S;
      S.redTarget = 0; S.figureTarget = 0;
      G.flags.plateKnown = true;
      await G.sleep(5);
      A.knock(3, { gain: 0.9, pan: 0.15 });
      await U.wait(1600);
      await G.say(['SOMEONE IS AT THE DOOR.'], { small: true, hold: 1600 });
      await G.sleep(4);
      A.steps(6, { gain: 0.3, gap: 0.7, pan: 0.2 });
      await G.sleep(1.2);
      A.sfx('slide', { gain: 0.5, pan: 0.15, wet: 0.3, lp: 3000 });
      await G.sleep(1.5);
      G.hooks.photo = () => {
        S.photoVisible = false;
        A.paper(0.5);
        G.unlock('photo', { silent: true });
        G.openView('dossier', 'photo');
      };
      S.photoVisible = true;
      G.objective('Something was pushed under the door.');
      await G.say(['SOMETHING WAS PUSHED UNDER IT.'], { small: true });
      await G.until(() => G.flags.seen_photo);
      await G.sleep(0.5);
      A.stinger();
      await U.wait(2600);
      await G.say(['INTERNAT NUMBER FOUR.', 'I DON\'T REMEMBER THE PHOTOGRAPH.', 'I REMEMBER THE *GREEN LAMPS.*'], { small: true });
      G.objective('03:00 — 5427 kHz.');
      await holdForBroadcast(G, FREQ.LULLABY);
      G.message('n4', { station: 'lullaby', call: '371', sheet: '40221', text: G.first + ' FORGIVE ME AT FOUR ON 7709 HOLD THE KEY' });
      G.transmit('n4');
      G.repeat('n4', 20);
      G.objective('03:00. The last message. Write it down.');
      await G.until(() => G.isRead('n4'));
      await G.sleep(1.2);
      A.stinger();
      await U.wait(2300);
      await G.caption('*' + G.first + '.*', { hold: 2600 });
      await G.say(['SHE KNOWS MY NAME.', 'SHE HAS ALWAYS KNOWN IT.'], { small: true });
      await G.say(['AT FOUR, ON 7709, THEY WAKE ME.', 'UNLESS I *ANSWER.*'], { small: true });
      G.objective('04:00 — 7709 kHz. Open the plate on the receiver. Hold the key while he reads.');
      await G.sleep(8);
      // time passes
      await G.skipTo(3 * 60 + 55);
      A.steps(10, { gain: 0.22, gap: 0.8, pan: -0.3, lp: 260 });
      G.clock.rate = 1 / 4;
      await G.at(3 * 60 + 57);
      Stations.lullaby.setMode('silent');
      A.removeStation('ghost');
      if (G.tunedTo(FREQ.LULLABY, 4)) G.say(['SHE HAS STOPPED.', 'THE CARRIER IS STILL THERE. *WAITING.*'], { small: true });
      await G.at(3 * 60 + 58);
      Stations.moveDirectorate(FREQ.ACTIVATION);
      Stations.directorate.setMode('interval');
      await G.at(4 * 60);
      G.clock.rate = 1 / 6;
      await Story.finale(G);
    }
  };

  /* ======================= the finale ======================= */
  Story.finale = async function (G) {
    const S = Scene.S;
    const F = G.finale = { active: true, heard: new Array(10).fill(0), groupT: new Array(10).fill(0), cur: -1, txOn: 0, total: 0, phoneAnswered: false, done: false };
    const msg = { id: 'act', activation: true, call: '371', groups: Story.ACTIVATION };
    G.messages.act = msg;
    Stations.directorate.onEvent = (k, m, x) => G.emitTx(k, m, x);
    G.onTx('act', 'group', i => { F.cur = i; });
    G.onTx('act', 'groupEnd', () => { F.cur = -1; });
    G.onTx('act', 'end', () => { F.done = true; });
    Stations.directorate.transmit(msg);
    A.setTension(0.7);
    A.heartbeat(true, 66);
    S.flickerOn = true;
    // knocking, if he can find you
    let knockStage = 0;
    G.finaleTick = dt => {
      if (!F.active) return;
      F.total += dt;
      const listening = A.radio.on && !A.radio.tx && G.tunedTo(FREQ.ACTIVATION, 2.5) && A.radio.vol > 0.06;
      if (F.cur >= 0) { F.groupT[F.cur] += dt; if (listening) F.heard[F.cur] += dt; }
      const jamming = A.radio.on && A.radio.tx && Scene.S.txOpen && G.tunedTo(FREQ.ACTIVATION, 3);
      if (jamming) F.txOn += dt;
      const stages = [8, 17, 27, 37];
      if (knockStage < stages.length && F.txOn > stages[knockStage]) {
        const k = knockStage++;
        if (k === 0) A.knock(3, { gain: 0.8 });
        if (k === 1) A.knock(4, { gain: 1, gap: 0.26 });
        if (k === 2) { A.knock(7, { gain: 1.2, gap: 0.16, lp: 2000 }); A.heartbeat(true, 96); }
        if (k === 3) { A.knock(2, { gain: 1.3, gap: 0.5, lp: 2400 }); }
      }
    };
    // the telephone rings: he will try the line too
    G.phoneCall({
      rings: 14, delay: 6,
      onAnswer: async () => {
        F.phoneAnswered = true;
        const len = A.phoneSay([{ wait: 0.8 }, { name: 'd3', gap: 0.05 }, { name: 'd7', gap: 0.05 }, { name: 'd1', gap: 0.8 }, { name: 'd_wakeup', gap: 0.2 }]);
        await U.wait(len * 1000);
        F.done = true;
      }
    });
    await G.until(() => F.done);
    F.active = false;
    G.finaleTick = null;
    G.phoneStop();
    document.querySelector('#ptt-hint').classList.add('hidden');
    A.heartbeat(false);
    S.flickerOn = false;
    const heardGroups = F.heard.filter((h, i) => F.groupT[i] > 0 && h >= F.groupT[i] * 0.5).length;
    let ending;
    if (F.phoneAnswered || heardGroups >= 6) ending = 'wake';
    else if (F.txOn >= F.total * 0.6 && F.txOn > 18) ending = 'carrier';
    else ending = 'sleep';
    G.flags.heardGroups = heardGroups;
    G.flags.txSeconds = Math.round(F.txOn);
    await Story.endings[ending](G);
  };

  /* ======================= endings ======================= */
  const tag = (t, c) => ({ t, c: c || 'tag-red' });
  Story.endings = {
    async wake(G) {
      const S = Scene.S;
      A.setTension(0);
      G.setTx(false);
      await U.wait(800);
      await G.say(['THREE SEVEN ONE.'], { hold: 1800 });
      await G.say(['I STAND UP.', 'I PUT ON MY COAT.', 'I DO NOT TURN OFF THE LAMP.'], { small: true, hold: 1300 });
      A.steps(5, { gain: 0.6, gap: 0.6, pan: 0.2, lp: 1200 });
      await U.wait(3200);
      A.sfx('switch', { gain: 0.5, pan: 0.4, wet: 0.6, rate: 0.6 });
      S.fadeTarget = 1;
      await U.wait(2400);
      await G.finish('wake', [
        { tags: [tag('18 JANUARY 1992 · 04:09'), tag('FLAT 9-14', 'tape')] },
        { t: 'THE TENANT OF FLAT 9-14 WAS SEEN LEAVING BLOCK 6 ON FOOT.', hold: 1800 },
        { t: 'THE RECEIVER WAS STILL ON.', hold: 1400 },
        { t: 'THE NOTEBOOK ON THE TABLE HELD *FORTY* PAGES OF NUMBERS.', hold: 1600 },
        { t: 'ALL IN THE TENANT\'S HANDWRITING.', hold: 1800 },
        { stamp: '371 — COMPLETED', hold: 1800 },
        { clear: true },
        { t: 'ACTIVATIONS CONTINUED IN NUMERICAL ORDER.', hold: 1600 },
        { t: '372 WAS WOKEN THE NEXT NIGHT.', hold: 2200 }
      ], 'WAKE', 'You listened. That was all they ever needed.');
    },
    async sleep(G) {
      const S = Scene.S;
      A.setTension(0);
      await U.wait(1000);
      await G.say(['IT\'S OVER. WHATEVER IT WAS.', 'THE ROOM IS VERY QUIET.'], { small: true });
      await U.wait(1000);
      S.lampTarget = 0;
      A.sfx('switch', { gain: 0.4, pan: 0.5 });
      await U.wait(1200);
      S.fadeTarget = 1;
      await U.wait(2400);
      await G.finish('sleep', [
        { tags: [tag('18 JANUARY 1992 · 04:02'), tag('OKTYABRSKY DISTRICT', 'tape')] },
        { t: 'AT 04:02, SEVENTEEN PEOPLE IN THE DISTRICT GOT OUT OF BED AND LEFT THEIR HOMES.', hold: 2000 },
        { t: 'NONE OF THEM HAD EVER MET.', hold: 1500 },
        { t: 'NONE OF THEM WERE *FOUND.*', hold: 2000 },
        { clear: true },
        { t: 'YOU MOVED OUT IN FEBRUARY.', hold: 1500 },
        { t: 'YOU STILL WAKE AT THREE.', hold: 1600 },
        { t: 'SOME MORNINGS THERE ARE *NUMBERS* ON THE PAD BY YOUR BED.', hold: 2400 }
      ], 'SLEEP', 'You did not hear it. Everyone else did.');
    },
    async carrier(G) {
      const S = Scene.S;
      G.setTx(false);
      A.setTension(0);
      await U.wait(1200);
      await G.say(['HE HAS STOPPED READING.', 'THE KNOCKING HAS STOPPED.'], { small: true });
      await U.wait(1500);
      // Lidia, one last time, too close
      const L = Stations.lullaby;
      L.setMode('off');
      await U.wait(600);
      for (const n of [76, 72, 69, 71]) { A.sfx('mb' + n, { gain: 0.5, wet: 0.5 }); await U.wait(520); }
      await U.wait(900);
      A.closeSay('z_thankyou', { gain: 0.75, wet: 0.3 });
      await U.wait(2100);
      A.closeSay('z_goodbye', { gain: 0.75, wet: 0.3 });
      await U.wait(2400);
      S.radioOn = false; A.setPower(false);
      await U.wait(1400);
      S.fadeTarget = 1;
      await U.wait(2400);
      const secs = G.flags.txSeconds || 60;
      await G.finish('carrier', [
        { tags: [tag('18 JANUARY 1992 · 04:01'), tag('TALLINN · AMATEUR LOG', 'tape')] },
        { t: 'A RADIO AMATEUR IN TALLINN LOGGED AN UNMODULATED CARRIER ON 7709 kHz.', hold: 2000 },
        { t: 'IT LASTED ' + secs + ' SECONDS.', hold: 1500 },
        { t: 'NO VOICE. NO TONE. *NOTHING.*', hold: 2000 },
        { clear: true },
        { t: 'THAT NIGHT, NOBODY IN THE CITY WOKE.', hold: 1800 },
        { t: 'KOLYBEL HAS NOT BEEN HEARD SINCE.', hold: 1800 },
        { stamp: 'FLAT 9-14 · VACANT', hold: 1600 },
        { t: 'THE DOOR WAS FOUND *UNLOCKED.*', hold: 2600 }
      ], 'DEAD CARRIER', 'You answered with nothing. It was the only reply they could not read.');
    }
  };

  window.Story = Story;
})();
