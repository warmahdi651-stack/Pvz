# Plants vs. Zombies — Remake 🌻🧟

A full PvZ1-style remake in a single `index.html` — authentic flow and
mechanics, all art/animation/sound drawn & synthesized procedurally on one
`<canvas>` (no game assets required).

## What's inside

- **Title screen** → **Almanac** (11 plants + 9 zombies, Persian descriptions)
  → **seed chooser** (pick up to 8 seeds) → **Ready… Set… PLANT!** intro.
- **11 plants:** Sunflower, Peashooter, Snow Pea ❄️, Repeater, Wall-nut 🥜,
  Potato Mine 🥔, Cherry Bomb 🍒 (3×3, `POW!!`), Chomper 🌺, Torchwood 🔥,
  Cabbage-pult, Squash.
- **9 zombies:** basic, flag, conehead, newspaper (enrages when the paper
  rips — `RAAAH!`), pole-vaulter (vaults your first plant), buckethead,
  football zombie, and the **Gargantuar** 🚧 — smashes plants with a telephone
  pole and throws an **Imp** at half health.
- **PvZ1 leveling:** 50 starting sun, sky sun from the heavens, seed-packet
  cooldowns, horizontal seed bar + shovel, bottom **progress bar** with flag
  markers, 3 huge waves with the classic banner *"A HUGE WAVE OF ZOMBIES IS
  APPROACHING!"*, lawnmowers as last defense, win/lose screens
  (*"THE ZOMBIES ATE YOUR BRAINS!"*).
- **Persian help** panel (MENU → Help) and on-screen hint bar.

## How to play

- Click **sun** ☀️ (sky or Sunflowers) to collect it (+25).
- Pick a seed packet (or press **1–8**), then click a lawn cell to plant.
  **Right-click / Esc** cancels. **Shovel** (top bar or `S`) digs a plant up.
- **Space** opens the menu (resume / restart / help / sound / quit).
- Snow Pea chills zombies blue and halves their speed; peas passing a
  Torchwood ignite 🔥 (double damage); Chomper swallows a zombie whole then
  chews (vulnerable!); Potato Mines arm in 14s then go `SPUDOW!!`.
- Don't let a zombie reach the house. Clear all three huge waves to win.
- Touch input works too.

## Run

Open `index.html` in a browser, or serve it:

```bash
python3 -m http.server 8000 --bind 0.0.0.0
# then visit http://localhost:8000
```

(Font links to Google Fonts are the only external request; the game still
runs offline with fallback fonts.)

## Android APK 📱

The `android/` folder is a minimal WebView wrapper around the same
`index.html` (landscape, immersive fullscreen, keep-screen-on). Every push
triggers **`.github/workflows/build-apk.yml`**, which builds a debug-signed
APK (`app-debug.apk`) and uploads it as the `PvZ-Remake-APK` artifact —
download it from the workflow run and sideload it on your phone.

To build locally you need JDK 17 + Android SDK 34:

```bash
cp index.html android/app/src/main/assets/index.html
cd android && ./gradlew :app:assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```
