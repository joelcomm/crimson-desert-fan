# Bad Dog

A third-person, open-world animal crime caper starring Rufus, a 13 lb Yorkie-poo. Runs in the browser with Three.js.

## Run it on a Mac

Needs [Node.js](https://nodejs.org) 20.19 or newer (`node -v` to check).

```bash
cd ~/Projects
git clone -b claude/practical-brahmagupta-9tglzx https://github.com/joelcomm/crimson-desert-fan.git
cd crimson-desert-fan/bad-dog
npm install
npm run dev
```

The game opens in your browser. Saving any file in `src/` reloads it. `npm run build` writes a shareable copy to `dist/`.

## Controls

| Key | On foot | In a car |
|---|---|---|
| WASD or arrows | move | drive |
| Mouse | look | look |
| E | steal the nearest car | get out (under 20 mph) |
| Space | jump | handbrake |
| Shift | run | |
| F | bark | horn |
| R / M | mute (M) | change station / mute |

Phones get an on-screen stick and buttons. Add `?q=low` or `?q=high` to the address to force a quality level.

## Where things are

| File | What it does |
|---|---|
| `src/layout.js` | the spec: every street, building name and mission spot |
| `src/rufus.js`, `src/hair.js` | Rufus: sculpt, coat map, strand hair, eyes, collar, ears |
| `src/world.js`, `src/sky.js` | the city, beach, wet road and sunset |
| `src/cars.js`, `src/traffic.js` | car models, handling, traffic lanes, police routes |
| `src/main.js` | game loop, crime, mission, camera |
| `src/audio.js` | all sound, synthesised live |

`npm run dev` then `/rufus.html?a=40&dist=2.4` shows Rufus alone for checking his looks.

## Credits

Animal models and dog animations by [Quaternius](https://quaternius.com), CC0 1.0. Everything else is made in code.
