# Elemental Shadow Arena

A fighting game you play with your bare hands in front of a webcam. One hand moves the fighter, the other casts fire, lightning and black holes. It runs in the browser and needs no extra hardware.

![A fight in the Colosseum](docs/colosseum.jpg)

| Moon Temple | Volcano Forge |
| --- | --- |
| ![Moon Temple](docs/temple.jpg) | ![Volcano Forge](docs/forge.jpg) |

## Run it

You need [Node.js](https://nodejs.org) 24 or newer, and a webcam. The keyboard works too.

```
git clone https://github.com/snishqtumram1234/HandArena.git
cd HandArena
npm ci
npm run dev
```

Open http://localhost:5173, press **Start camera**, then **Training**. It teaches every move and ends with a sample match.

## Controls

| Left hand | Key | Right hand | Key |
| --- | --- | --- | --- |
| Index: walk right | D | Index: Strike | J |
| Index + middle: walk left | A | Open palm: Fire | K |
| Three fingers: jump | W | Index + middle: Lightning | L |
| Fist: block | S | Hold a fist, then open: Black hole | hold I |
| Open palm: stand still | | | |

An attack repeats for as long as you show its gesture. **X** swaps the hands. For the fastest detection, use a bright room and plug in the charger.

## Privacy and security

Video never leaves your computer. See [SECURITY.md](SECURITY.md) for how that is enforced.

## How it works

- TypeScript, Vite and Canvas 2D. All art is drawn in code.
- [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) finds the hands, in a worker so that it never delays the game.
- `src/input` turns hands and keys into intents, `src/game` holds the rules, `src/render` draws, and `src/screens` holds training and the hand check.

```
npm test        # rules, gestures and security tests
npm run build   # type check and production build
```

MediaPipe's files in `public/` are by Google, under the [Apache License 2.0](docs/mediapipe/LICENSE).
