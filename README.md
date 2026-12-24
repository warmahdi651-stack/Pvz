# Plants vs. Zombies — Lawn Defense 🌻🧟

A faithful, playable recreation of the screenshot: the exact starting board
(sunflowers, peashooters, snow peas, wall-nuts, potato mines), **325 sun**,
vertical seed packets on the left with the same costs
(100 / 50 / 150 / 50 / 25 / 175), shovel slot, lawnmowers, progress bar with
brain markers, and the **MENU** button.

## How to play

- Click falling / sunflower **sun** ☀️ to collect it (+25).
- Pick a seed packet (or press **1–6**), then click a lawn cell to plant.
- **Right-click / Esc** cancels. **Shovel** (top bar or `S`) digs a plant up.
- Peashooters shoot peas, Snow Peas chill zombies blue and halve their speed,
  Wall-nuts block, Potato Mines arm then explode (`SPUDOW!!`), Cherry Bombs
  wipe a 3×3 area (`POW!!`).
- Lawnmowers save each row once. Don't let a zombie reach the house:
  *"THE ZOMBIES ATE YOUR BRAINS!"*
- Two huge waves are announced on the progress bar. Clear all zombies to win.

## Run

Open `index.html` in a browser, or serve it:

```bash
python3 -m http.server 8000 --bind 0.0.0.0
# then visit http://localhost:8000
```

Everything (art, animation, sound effects) is drawn procedurally on a single
`<canvas>` — no assets required. Touch input works too.
