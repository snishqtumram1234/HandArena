# Elemental Shadow Arena (working title)

A 2D silhouette fighting game played with bare hands in front of a laptop webcam. One hand moves the fighter, the other casts elemental powers. Runs in the browser with no extra hardware.

**Goal:** someone who has never seen the game can start fighting within 60 seconds, and it looks spectacular to anyone watching.

## Working with the user

- The user talks in Hinglish. Reply in simple Hinglish; write code, comments and commits in English.
- Build one phase at a time (see Build phases). After each phase, say how to run it and what to try with their hands, then wait for feedback.
- You cannot test real hand tracking. Never claim a gesture "works"; ask the user to try it and tune from what they report.

## Originality

The inspiration is the silhouette fighting genre. All characters, arenas, names, UI, animations and sounds must be original. Do not copy or download assets from Shadow Fight or any other game. Draw everything in code.

## Tech stack

- Vite + TypeScript (strict)
- `@mediapipe/tasks-vision` HandLandmarker, video mode, 2 hands
- Canvas 2D for rendering, with pre-rendered glow sprites and `lighter` blending
- Web Audio API for synthesized sound effects
- Vitest for logic tests
- No backend and no game engine. Ask before adding a dependency.

Keep the MediaPipe model and WASM files in `public/` so the game works offline after setup. Check the current MediaPipe docs for API details rather than relying on memory.

Commands to set up in `package.json`:

```
npm run dev      # play locally (camera works on localhost)
npm run build    # type-check and build
npm test         # logic tests
```

A deployed version needs HTTPS, or the browser will block the camera.

## Controls

Default is left hand = move, right hand = power. Provide a swap option for left-handed players.

### Move hand

Only the fingers count. Where the hand is does not matter.

| Gesture | Action |
|---|---|
| Index finger only | Walk right |
| Index + middle finger | Walk left |
| Index + middle + ring finger | Jump, keeping the walking direction |
| Fist | Block |
| Open palm, or hand not visible | Stand still |

### Power hand

| Gesture | Action | Energy | Damage | Behaviour |
|---|---|---|---|---|
| Index finger only | Strike | 0 | 5 | Fast close-range hit |
| Open palm | Fire | 20 | 10 | Fireball, medium speed, can be jumped |
| Index + middle finger | Lightning | 30 | 14 | Near-instant bolt after a 250 ms visible warning |
| Hold fist 700 ms, then open | Black hole | 60 | 25 | Fast orb that attaches to the opponent, pulls them in, then bursts |

- Actions fire when a gesture **begins** and repeat until another gesture is shown: Strike every 360 ms, Fire 750 ms and Lightning 1000 ms while there is energy. A black hole happens once per charge. The move hand works the same way, and three fingers keep jumping. An unclear hand is not another gesture.
- Opening the hand after a charged fist releases the black hole and must **not** also cast fire. Ignore open palm for 400 ms after release.
- Opening a fist before it is charged casts fire. So does opening a charged fist without enough energy for a black hole.
- Missing energy or a stun only delays the next Fire or Lightning. A bolt cancelled by a hit gives its energy back.
- Ring and pinky fingers that lift a little must not change the gesture. On the power hand, three fingers count as an open palm.

## Gesture detection rules

- Use landmark geometry: a finger is extended when its tip is clearly farther from the wrist than its middle (PIP) joint. Do not depend on the thumb.
- Normalize distances by palm size so it works near or far from the camera.
- A gesture must be stable for about 30 ms (fist, open palm) or 55 ms (one to three fingers) before it counts. One to three fingers also wait until the fingers stop moving.
- Mirror the preview like a mirror. Confirm left/right during calibration, because handedness labels can come out flipped depending on mirroring.
- If hands cross or labels flicker, keep each hand's identity by its last known position.
- If a hand is lost for under 200 ms, keep its last state. After that, the fighter stands still.
- If both hands are lost for 2 seconds, pause and show "Show your hands".

## Fight rules

- 100 health, 100 energy, energy regenerates 12 per second.
- Best of 3 rounds, 60 seconds each. On timeout, higher health wins.
- Blocking reduces damage by 75%, but black hole breaks block.
- A hit causes a short stun and knockback, followed by brief immunity so nobody gets locked in a combo.
- All numbers live in `src/config.ts`. Never hardcode balance values elsewhere.

### AI opponent

- Easy, Normal and Hard differ in reaction delay, block chance and aggression.
- The AI obeys the same energy, cooldown and warning rules as the player.
- Easy must be beatable by a first-time player.

## Look and feel

- Dark, realistically shaped and shaded fighters (cloth, leather, metal) with glowing eyes, lit by the arena and by whichever power is active.
- The game fills the window, with a full screen button. Three detailed arenas to choose from at the bottom: a colosseum at sunset, a moonlit temple and a volcano forge. Each has slow parallax and drifting embers, petals or ash.
- Paint scenery once and draw fighters on small processor-drawn canvases, so drawing does not slow down hand tracking.
- Fire is orange, lightning is electric blue, black hole is violet with a bright ring.
- Fighters are jointed skeletons animated in code, with idle, walk, jump, strike, cast, block, hit, fall and win poses. Blend between poses; never snap.
- Big hits get a brief freeze, screen shake, particles and a sound.
- Small mirrored webcam preview in a corner, with the hand skeleton drawn over it and the detected gesture named. The same element glows around the player's hand in the preview.
- Offer a reduced flashing and shake option, and never strobe the full screen.

## Anyone can play

1. **Start screen:** explain why the camera is needed, then request it on a button click.
2. **Calibration:** show both hands, confirm left/right. The hand check asks for every gesture twice: the first round fits each finger's limits to the player, the second scores them. New limits are kept only when they score better. Save only these numbers, on the device.
3. **Training:** try each action against a dummy, with a picture of the gesture and a clear success signal. Skippable. It ends with a gentle one-round sample match with live tips.
4. **Fight.**

- Keyboard fallback is always available: A/D move, W jump, S block, J strike, K fire, L lightning, hold and release I for black hole. It is also how to test without a camera.
- Show clear messages for camera denied, no camera, and camera in use by another app.
- Webcam frames stay on the device. Never record or upload them.

## Architecture

```
src/
  main.ts           startup and game loop
  config.ts         all balance and tuning values
  input/            camera, hand tracking, gestures, keyboard
  game/             fighters, powers, collisions, rounds, AI
  render/           arena, skeleton, particles, HUD, preview
  audio/            sound effects
  screens/          start, calibration, tutorial, result
tests/
```

- Hand tracking and keyboard both produce the same `PlayerIntent` (move, jump, block, action). Game code only reads `PlayerIntent` and never touches landmarks.
- `game/` never imports from `render/` and has no DOM access, so it can be tested.
- Fixed 60 Hz game updates, with rendering on `requestAnimationFrame`. Tracking runs at its own rate, using the newest result only.
- Reuse particle objects and cap their number.

**Targets:** 60 fps rendering, 25+ tracking updates per second, and under 150 ms from gesture to visible action on an ordinary laptop. If it is slow, reduce particles and camera resolution (start at 640x480) before anything else.

## Build phases

1. **Hands:** webcam preview, hand skeleton, live gesture names. *Done when the user confirms all gestures are recognized reliably.*
2. **Powers:** fire, lightning and black hole effects in an empty arena. *Done when they look exciting.*
3. **Fighter:** silhouette, animation, movement, jump, block, strike, keyboard fallback.
4. **Fight:** AI opponent, health, energy, collisions, rounds, win and lose.
5. **Onboarding:** start screen, calibration, tutorial, error messages.
6. **Polish:** sound, hit effects, second arena, difficulty and options, performance.

Later ideas, not to be built unless asked: two players on one webcam, new elements (ice, wind), combos, character select.

## Before saying a phase is done

- `npm run build` and `npm test` pass.
- Tests cover gesture classification with sample landmarks, the fist-release rule, damage, block, energy and round results, as each is added.
- The game still plays with the keyboard alone.
