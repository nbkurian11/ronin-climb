# How it works

> Claude Code wrote these notes, and most of the code they describe. I'm reviewing them as I study the project.

Notes on the big decisions: what was chosen, what else was considered, and why.
Each stage of the project adds a section.

## Where things are

| Folder | What's in it |
| --- | --- |
| `src/scenes` | The screens: Boot (draws the art), Menu, Game, Pause |
| `src/objects` | Things that move: the player and the oni |
| `src/levels` | The level, written as text |
| `src/art` | All the art, painted in code |
| `src/replay` | Recording a run and playing it back |
| `tests` | Automatic tests, run with `npm test` |
| `src/audio` | Sound effects, made in code |
| `src/config` | Every colour, and every number that controls how the game feels |

## Stage 1: the single player game

### Animations are named poses

- **Chose:** the player always has one pose name (`idle`, `run`, `jump`, `fall`, `land`, `slash`, `dead`), and `playPose()` draws it.
- **Considered:** letting the player code pick textures and frames directly.
- **Why:** the ghost and the online rival need to look the same without running the player's physics. With pose names, a recording only needs a position, a direction and one word.

### Smooth art, painted in code

- **Chose:** all art is painted at startup with the browser's canvas API: gradients, curves and soft light. The game is drawn at 1920 x 1080 but laid out in 960 x 540 units, so positions and speeds stay simple.
- **Considered:** pixel art, which the game used first, and downloaded sprite packs.
- **Why:** it looks richer than pixels, and painting in code means no licenses and tiny downloads. The cost is about four times as many pixels to draw as before.

### The ronin is a puppet

- **Chose:** a small skeleton. Each animation is a function that says where the feet and sword hand are at a given moment, and the code works out the knees and elbows.
- **Considered:** drawing every frame separately.
- **Why:** more frames are free, so movement is smooth, and a change to the hat updates every frame at once. All frames are the same size with the feet on the same line, so an animation can never change the hitbox.

### The oni's feet match the ground

- **Chose:** the oni is a puppet too, and its animation speed is worked out from its walking speed and stride length.
- **Considered:** picking a speed that looked about right.
- **Why:** if the two don't match, the feet seem to skate. Now, changing `oniSpeed` keeps the walk correct by itself.

### The picture of the level is separate from its collisions

- **Chose:** an invisible tile grid does the collisions, and painted images show the level.
- **Considered:** drawing the tiles directly.
- **Why:** grass and rough edges can hang over a tile without changing how the game plays. A test bot's times were the same before and after the new art.

### The waterfall is two sliding pictures

- **Chose:** one strip of streaks that repeats top to bottom, shown twice and sliding down slowly, with still mist.
- **Considered:** simulating the water, a video, or spray made of particles.
- **Why:** it costs almost nothing to draw, and it stays calmer than the player. Higher up, the moving water is swapped for a still copy.

### The player announces, the scene reacts

- **Chose:** the player emits events such as `ronin-jump`. The scene adds the sound and the dust.
- **Considered:** playing sounds inside the player class.
- **Why:** the player code stays about movement, and the ghost can reuse the art without making noise.

### Sounds made in code

- **Chose:** short tones and filtered noise from the browser's Web Audio API.
- **Considered:** free sound files.
- **Why:** nothing to download, license or credit. The cost is that they sound simple and retro, which suits the art.

### Hit stop

- **Chose:** a kill freezes the action for 45 ms, but the timer keeps running.
- **Considered:** no freeze, or pausing the timer too.
- **Why:** the short freeze makes a cut feel solid. The timer keeps running so that race time always matches real time, which online racing needs.

### Level design: one idea per section, plus shortcuts

- **Chose:** six sections that each teach or test one thing. Three have a faster, riskier route, and two of those skip a lantern.
- **Considered:** one fixed path with more enemies.
- **Why:** in a race, two players on the same path only differ in speed. Shortcuts give them a choice to make.
- **Checked:** a test bot played the whole level with key presses. It took about 40 seconds on the safe route and 35 with the shortcuts.

### Each area has its own colours

- **Chose:** a golden afternoon in the field, late sunset over the rooftops, and a pale gold morning above the clouds. Each area has its own group of colours in `palette.ts`.
- **Considered:** the earlier version, which went from sunset to violet night to a pink dawn.
- **Why:** colour shows how far you've climbed, and gold, teal and cream hold the three areas together. Bright red is kept for things that hurt you, so the gate is white and gold.

### The background is a few big pictures

- **Chose:** two or three still pictures per area. Anything that moves together is painted into one picture, and parts hidden behind another picture aren't drawn.
- **Considered:** the earlier version, with a separate layer for each sky, mountain range, cloud and star.
- **Why:** every layer makes the graphics chip fill the screen again, and two windows on one laptop nearly used it up.
- **Between areas:** the near picture fades in first, then the sky changes behind it. The old area stays solid underneath, so there's no dark gap, and less is drawn twice.
- **Checked:** with two windows open, graphics time per frame went from about 6.4 to 1.9 ms in the field. The slowest moment, while a sky is changing, is about 3.1 ms.

### Checkpoints only move up

- **Chose:** a lantern only becomes the respawn point if it's higher than the current one.
- **Considered:** always using the last lantern touched, which is how it worked before.
- **Why:** after skipping a lantern and falling back to it, lighting it would have cost you a higher checkpoint.

### Best times belong to a level version

- **Chose:** `LEVEL_VERSION` is part of the name the best time is saved under.
- **Considered:** keeping old times, or deleting them.
- **Why:** times from a different level can't be compared fairly. Raising one number gives everyone a fresh start, and ghosts will use the same number.

### Phones get a message, not touch controls

- **Chose:** a "best on a computer with a keyboard" screen, shown before the game loads.
- **Considered:** on-screen buttons.
- **Why:** the jumps need precise timing, which is poor on glass. The check looks at the device's main pointer, so touchscreen laptops aren't blocked, and a button lets tablets with keyboards continue.

## Stage 2: the ghost

### The ghost doesn't know where its data comes from

```
your best run (browser storage) --> Recording --\
                                                 >-- SnapshotSource.at(time) --> Ghost
the other player (network, stage 3) ------------/
```

- **Chose:** the ghost only asks one question: "where were you at this time?" Anything that can answer it is a `SnapshotSource`.
- **Considered:** letting the ghost read the saved run directly.
- **Why:** stage 3 can add a network source without changing the ghost. It also means the replay code can be tested without starting the game.

### Record positions, not key presses

- **Chose:** 20 snapshots a second of time, position, direction and pose.
- **Considered:** saving the key presses and playing them back through the real game, which takes less space.
- **Why:** key presses only work if the game runs exactly the same way every time. Frame rates differ, so a tiny difference early on could send the ghost into a wall. Positions are always right, and online racing needs them anyway.

### Slide between snapshots, except after a death

- **Chose:** the ghost's position is worked out between the two nearest snapshots. If they're more than 150 pixels apart, it waits and then jumps.
- **Considered:** showing the latest snapshot only, or always sliding.
- **Why:** 20 updates a second looks choppy by itself. But always sliding would make the ghost fly across the map when it respawns. The fastest possible fall is about 45 pixels per snapshot, so 150 can only be a respawn.

### Keep snapshot times on a fixed grid

- **Chose:** the recorder aims for every multiple of 50 ms.
- **Considered:** waiting 50 ms after the last snapshot, which was the first version.
- **Why:** snapshots can only happen on a frame, so each one is a little late. The first version added up that lateness and got 15 a second at 60 fps. A stricter test now checks for 20.

### The ghost is the fastest run recorded, not the best time

- **Chose:** a finished run is saved if it beats the saved run, or if there isn't one yet.
- **Considered:** saving only when you set a new best time, which was the first version.
- **Why:** players with a best time from before ghosts existed finished runs and never saw a ghost. A real player ran into this, not a test.

### Don't trust saved data

- **Chose:** a saved run is checked number by number when it's loaded. Anything odd means no ghost.
- **Considered:** trusting it, because the game wrote it.
- **Why:** saves can be cut short, edited, or left over from an older version, and a bad one shouldn't crash the game. The server will need the same habit in stage 3.

### Tests decide whether the game is published

- **Chose:** every push runs the tests and the build. Publishing waits for both, and only happens on `main`.
- **Considered:** running tests only on one computer.
- **Why:** it's easy to forget. This way a broken version can't replace the live game.
