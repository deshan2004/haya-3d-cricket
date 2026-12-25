# Haya: 3D cricket

"Haya" is Sinhala for six.

Open `index.html` in a browser. Nothing to install, and it works offline.

To change the game, edit `src/`, then run `npm install` once and `npm run build`.
Player heads come from the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT, licence in `src/assets/ROCKETBOX-LICENSE.txt`); `tools/heads.mjs` packs them for the game.

Sixes, fours and wickets are replayed in slow motion (`src/replay.js`); turn this off in the pause menu.

Player names come from the 2026 T20 World Cup squads. This is an unofficial fan game: faces are generic. Equipment carries makers' names in lettering drawn for the game, not their logos; it is not endorsed by them. Names, numbers and kit can be changed under Edit squads.

`npm test` plays computer matches to check the rules and balance.
