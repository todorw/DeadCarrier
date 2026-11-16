# DEAD CARRIER

*A numbers-station horror game.*

January 1992. The Soviet Union has been gone for three weeks. You have taken a cheap flat on the ninth floor of a tower block. The last tenant left in a hurry. She left a military shortwave receiver bolted to the kitchen table, a red one-time pad, and a note:

> *Every night at three a woman reads numbers on 5427. Write every digit down. Whatever you hear — never answer.*

Four nights. Tune the receiver, write down what the voice reads, decode it with the pad, and decide what to do when the second voice starts calling your number. There are three endings.

## Play

1. Open `index.html` in **Chrome or Edge**. No install, no server, no internet needed.
2. Wear headphones and turn the lights off. The game is mostly sound.
3. A first playthrough takes about 30–45 minutes. Progress saves at the start of each night.

## Controls

| | |
|---|---|
| **Look around** | Hover and click things on the table |
| **Tune** | Drag the big knob, scroll on it, or click the red scale. Keys: `←` `→` 1 kHz, `Shift` + `←` `→` 10 kHz, `↑` `↓` 100 kHz |
| **Write** | Type the digits as you hear them. `Backspace` erases, `Tab` jumps to the next group, click any box to fix it |
| **Tape deck** | `REC` while she reads, `PLAY` to hear it again |
| **Decode** | Open the pad, flip to the sheet named by the first group, *lay it under the page* |
| **Transmit** | Once the plate is off: hold `Space` or hold the red key |
| **Pause / back** | `Esc` |

The settings include a hearing assist that shows the spoken digits on screen, plus volume and a reduced-flicker option.

There is more on the band than Vera's note tells you. Take your time with the dial.

## How the cipher works (it's real)

Cold War agents decoded numbers stations exactly like this:

1. The first group is the **indicator**: which sheet of the one-time pad to use.
2. Subtract the pad from the received digits, digit by digit, **never borrowing** (`3 − 7 = 6`).
3. Read the result on a **straddling checkerboard**. The eight most common letters (`A T O N E S I R`) get one digit. A `2` or `6` starts a two-digit letter. `68` is a space, `69` switches to figures.

The game does the arithmetic for you once the sheet is laid down. Your job is to hear right. One wrong digit garbles a letter, and a wrong sheet garbles everything.

## How it's built

Plain HTML, CSS and JavaScript. No engine, no build step, no dependencies.

| File | What it does |
|---|---|
| `js/scene.js` | The room, drawn procedurally on canvas: albedo × real-time light map (lamp, dial glow, window), emissive pass, film grain, vignette. |
| `js/audio.js` | Web Audio. A simulated shortwave receiver (selectivity, AGC-quieted static, QSB fading, heterodyne whistle, a tired speaker), synthesized foley, room tone, tape deck, telephone. |
| `js/stations.js` | Everything on the band: Kolybel's music box and reader, the Directorate, a buzzer, Morse, a polite station with no messages, a distant choir. |
| `js/cipher.js` | One-time pad + straddling checkerboard. |
| `js/story.js` | The documents, the four nights and the three endings. **Spoilers in the header comment.** |
| `js/ui.js` | Receiver close-up, notebook/worksheet, pad, folder, window, screens. |
| `js/game.js` | State, clock, input, decoding, saving, flow. |
| `js/voice-data.js` | Generated voice clips (see below). |

### Regenerating the voices

The station voices are the Windows speech voices (Zira reads for Kolybel, David for the Directorate). They are rendered once to WAV, then processed live through the simulated receiver:

```powershell
powershell -ExecutionPolicy Bypass -File tools\gen-voice.ps1 C:\temp\clips
node tools\pack-voice.js C:\temp\clips
```

## Credits

Design, code, sound and writing: made for this project. Fonts are bundled in `fonts/`: Barlow Condensed, IBM Plex Mono, Caveat (SIL Open Font License 1.1) and Special Elite (Apache 2.0). See `fonts/LICENSES.txt`.

The setting is fictional. Number stations are not: they have been on the air since the Cold War, and some still are.
