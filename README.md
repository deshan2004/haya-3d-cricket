# Haya: 3D Cricket

**"Haya"** is Sinhala for *six*.

A 3D browser cricket game built with **Three.js** and bundled into a single, self-contained `index.html` file — nothing to install, and it works completely offline.

## Play

Open `index.html` directly in any modern web browser.

## Features

- **Offline Single-File Build:** Everything (code, styles, and fonts) is bundled into `index.html`.
- **Slow-Motion Replays:** Sixes, fours, and wickets are replayed in slow motion (`src/replay.js`), which can be toggled off in the pause menu.
- **Custom Squads:** Includes 2026 T20 World Cup squads; player names, numbers, and kits can be customized under **Edit squads**.
- **Headless Simulation Tests:** Automated computer-vs-computer matches verify rules and game balance.

## Development

### Prerequisites

- [Node.js](https://nodejs.org/)

### Setup & Build

1. Install dependencies:
   ```bash
   npm install
   ```
2. Edit files in `src/`, then build the standalone `index.html`:
   ```bash
   npm run build
   ```
   This runs `node build.mjs` using `esbuild` to bundle `src/game.js`, `src/style.css`, and local fonts into `index.html`.

### Run Tests

Run the headless simulation and body tests:
```bash
npm test
```
Or run the match simulation test individually:
```bash
node src/sim.test.mjs
```

## Project Structure

- `src/` — Game source code (`game.js`, `sim.js`, `match.js`, `world.js`, `player.js`, `replay.js`, etc.) and tests (`sim.test.mjs`, `body.test.mjs`)
- `tools/heads.mjs` — Packs player heads for the game
- `build.mjs` — Bundles the project into a single `index.html`
- `index.html` — Ready-to-play standalone build

## Credits & Disclaimer

- Player heads come from the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT License — see `src/assets/ROCKETBOX-LICENSE.txt`).
- Player names come from the 2026 T20 World Cup squads. This is an unofficial fan game: faces are generic, and equipment carries makers' names in lettering drawn for the game (not official logos) and is not endorsed by them.
