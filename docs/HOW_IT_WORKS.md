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
| `src/net` | The game's side of online racing |
| `shared` | Used by both the game and the server: the messages and the snapshots |
| `server` | The race server: `rooms.ts` has the rules, `server.ts` the networking |
| `scripts` | A simulator for slow connections, a robot player, and the measuring tools |
| `tests` | Automatic tests, run with `npm test` |
| `src/audio` | Sound effects, made in code |
| `src/config` | Every colour, and every number that controls how the game feels |

## Stage 1: the single player game

### Animations are named poses

- **Chose:** the player always has one pose name (`idle`, `run`, `jump`, `fall`, `land`, `slash`, `dead`), and `playPose()` draws it.
- **Considered:** letting the player code pick textures and frames directly.
- **Why:** the ghost and the online rival need to look the same without running the player's physics. With pose names, a recording only needs a position, a direction and one word.

### Smooth art, painted in code

- **Chose:** all art is painted at startup with the browser's canvas API: gradients, curves and soft light. It's painted for 1920 x 1080 but laid out in 960 x 540 units, so positions and speeds stay simple.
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

### Harder by leaving less room, not by worse controls

- **Chose:** 22 ledges are one or two tiles narrower, two spike beds in the hall and the one at the shrine are a tile longer, and there are four lanterns instead of five. The controls didn't change.
- **Considered:** oni that charge at you, ledges that crumble, or simply weaker jumps and faster enemies.
- **Why:** it asks for more precision with rules the player already knows. The lantern that went was the one closest to its neighbour, so the other four are evenly spaced. The cost is that a fall in the Oni Hall sends you back further.
- **Kept fair:** ledges only got shorter where the gap stays within what the level already asked for.
- **Checked:** a robot finishes both routes at 30, 60 and 144 fps. It can jump 32 pixels too early on the safe route, or 24 on the shortcuts, and still land everything. The tightest jumps are ones that didn't change.
- **Old times:** `LEVEL_VERSION` went from 2 to 3, so best times and ghosts start fresh.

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

### Keys first, then movement, in steps of the same size

- **Chose:** the game reads the keys and then moves, in fixed steps of 1/120 of a second. What you see is drawn between the last two steps.
- **Considered:** Phaser's normal order, which was the first version, and one step per frame of whatever length the frame was.
- **Why:** Phaser moves everything first and calls `update()` second, so each key press waited an extra frame. It also takes 60 steps a second whatever the screen does, so at 144 Hz most frames showed no movement and some showed double. One step per frame would fix that, but then jumps get lower on slow computers, and a very long step can fall through a ledge.
- **Same jump as before:** smaller steps make a jump slightly higher, so `jumpVelocity` went from 650 to 642.5. A test checks that the curve is identical, so old best times are still fair.
- **The cost:** he's drawn up to one step (8 ms) behind where he really is.

### Text matches the screen's real pixels

- **Chose:** the canvas has exactly one pixel for each real screen pixel, and text is painted again when the window changes size. The art is still painted once, at a fixed size.
- **Considered:** always drawing at 1920 x 1080 and letting the browser stretch it, which was the first version, or always drawing at 4K.
- **Why:** stretching a finished picture blurs its letters, on every screen that isn't exactly that size. Always drawing at 4K costs four times the pixels, even where nobody can see them.
- **If the graphics chip can't keep up:** a guard counts late frames, and lowers the canvas to 2560 or 1920 pixels wide. So a slow computer with a 4K screen gets smooth and slightly soft, as before, instead of sharp and jerky.

![Before and after, zoomed in](sharp-text.png)

### The timer reads a real clock

- **Chose:** the timer remembers when the run started and subtracts. Pausing or hiding the tab stops it. The ronin and the ghost move by the same clock.
- **Considered:** adding up the length of each frame, which was the first version.
- **Why:** Phaser's frame lengths are averaged, and it ignores any over 200 ms. With one freeze a second, 40 real seconds showed as 31 on the timer, so a slower computer got better times.
- **Still true:** after a freeze he only catches up by 100 ms, but the timer counts all of it. A freeze costs you time, as it does in a race.

### No freezes the first time something happens

- **Chose:** the loading screen draws every kind of picture group once.
- **Considered:** leaving it to Phaser, which prepares each shader when it's first needed.
- **Why:** that took about 30 ms each time, so the first jump, kill and rooftop stuttered. The cost is a slightly longer loading screen.

### The timer picks pictures instead of writing text

- **Chose:** each digit is painted once, and the timer shows the right ones.
- **Considered:** normal text, which was the first version.
- **Why:** changing text means painting it again and sending it to the graphics chip. That was about a quarter of all the game's work in each frame.

Measured before and after, on a laptop with a 60 Hz screen:

| | Average fps | Slowest 1% of frames | Key press to movement | Frames that moved him the wrong distance |
| --- | --- | --- | --- | --- |
| Garden | 59.5 → 60.0 | 33 → 58 fps | 2 → 1 frames | 2.1% → 0% |
| Spike pit | 59.9 → 60.0 | 50 → 59 fps | 2 → 1 frames | 0% → 0% |
| Race | 59.9 → 60.0 | 50 → 59 fps | 2 → 1 frames | 0.8% → 0% |

At 144 fps, which was simulated, the wrong distances went from about 78% to 0%.

## Stage 2: the ghost

### The ghost doesn't know where its data comes from

```
your best run (browser storage) --> Recording --\
                                                 >-- SnapshotSource.at(time) --> OtherRonin
the other player (network) --------> LiveSource -/
```

- **Chose:** the ghost only asks one question: "where were you at this time?" Anything that can answer it is a `SnapshotSource`.
- **Considered:** letting the ghost read the saved run directly.
- **Why:** online racing could add a network source and reuse the ghost. It also means the replay code can be tested without starting the game.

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
- **Why:** saves can be cut short, edited, or left over from an older version, and a bad one shouldn't crash the game. The race server has the same habit.

### Tests decide whether the game is published

- **Chose:** every push runs the tests and the build. Publishing waits for both, and only happens on `main`.
- **Considered:** running tests only on one computer.
- **Why:** it's easy to forget. This way a broken version can't replace the live game.

## Stage 3: online racing

```
player A's game  --position, 20 times a second-->  server  -->  player B's game
(own physics,                                (checks it,        (draws A as a
 own oni)                                     passes it on)      second ronin)
```

### Each player runs their own game

- **Chose:** each player has their own physics and their own oni. The other player is only a picture, and the server passes positions along.
- **Considered:** running the whole game on the server, which is how many shooters work.
- **Why:** your own ronin reacts at once, however slow the connection is. Players can't touch each other, so there's nothing to argue about. The cost is that the server can't prove nobody cheats.

### One small Node server and WebSockets

- **Chose:** plain Node with the `ws` library. Rooms live in memory.
- **Considered:** Socket.IO, a game server framework, and connecting the browsers directly with WebRTC.
- **Why:** it's a few hundred lines that can be read in one sitting and moved to any host. WebRTC still needs a server to introduce the players. The cost of memory is that restarting the server ends every race.

### The room rules don't know about the network

- **Chose:** `rooms.ts` gets a clock and something it can send to. `server.ts` does the sockets, limits and timeouts.
- **Considered:** one file with everything.
- **Why:** the tests can run a race that lasts 45 seconds, or a 15 second dropout, in under a millisecond.

### The server picks the start time, and the clocks are matched

- **Chose:** the server says "go is at this time on my clock". Each game sends pings to work out how far its own clock is from the server's, and trusts the quickest reply most.
- **Considered:** sending a "go!" message.
- **Why:** a message arrives later for the player with the slower connection. Two windows on one computer started 1 ms apart.
- **Weak spot:** if a connection is slower in one direction than the other, the match is off by half the difference. Nothing can measure that from a round trip.

### The friend is shown slightly in the past

- **Chose:** wait for the slowest recent snapshot plus a little, then slide between snapshots as the ghost does. The wait is measured all the time and changes gently.
- **Considered:** a fixed 100 ms, which was the plan, and guessing where the friend will be next.
- **Why:** 100 ms isn't enough for a slow connection, and is more than a fast one needs. Guessing goes wrong at every jump and turn.
- **Measured**, with a player climbing for 9 seconds in one window and the friend watched in another:

| Added delay, each way | Ping | Friend shown late by | Path error (middle value) | Frozen frames | Jumps |
| --- | --- | --- | --- | --- | --- |
| 0 ms | 5 ms | 85 ms | 0.8 px | 0 | 0 |
| 100 ms | 210 ms | 285 ms | 1.1 px | 0 | 0 |
| 250 ms | 514 ms | 590 ms | 1.8 px | 0 | 0 |
| 100 ms, plus up to 60 ms at random | 279 ms | 395 ms | 1.5 px | 0 | 0 |

At 250 ms the friend is more than half a second behind, so someone who looks level with you may really be ahead.

### The friend is a second ronin, not a ghost

- **Chose:** the friend is painted again in other clothes, using the same puppet, and is solid. Only your own best run is see-through.
- **Considered:** tinting the ghost another colour, which is what it did at first.
- **Why:** see-through says "this isn't really here", which is true of an old run and wrong for a real person. A tint also colours the skin, hat and sword, so it never looks like clothes.

### Times decide the winner, not arrival order

- **Chose:** each finish message carries its race time, and the server compares times. It waits for both players, up to 3 minutes after the first one.
- **Considered:** the first finish message to arrive wins.
- **Why:** otherwise the player with the faster connection would win close races.

### A refused finish still ends the race

- **Chose:** if the server can't believe a finish, it waits 4 seconds for a better one. Once the other player is done too, both are told there's no winner, and the server's log says why.
- **Considered:** ignoring it, as before, or giving the win to the other player.
- **Why:** in a real race, someone leapt into the gate. The game reports a finish as standing on the ground, so the server saw a sudden drop, took it for teleporting, and said nothing. Both players waited for a winner that never came. Now the server only asks whether they could have reached the gate's opening. Giving the win to the other player would have named the wrong one.
- **Weak spot:** a cheat can spoil a race by sending a bad finish. They get "no winner", never a win.
- **Why the tests missed it:** the test bot always ran in along the ground.

### A dropped player keeps their seat for 15 seconds

- **Chose:** each player gets a secret token. The game reconnects with it by itself, and refreshing the page works too. You keep playing while it reconnects. After 15 seconds the other player can finish alone.
- **Considered:** ending the race when someone drops.
- **Why:** most drops are short. The race timer never stops, so dropping out can't be used as a pause.
- **Measured:** after a clean drop, the player was back within about a second of the network returning. If the connection goes silent without closing, it took 4 to 5 seconds to notice.
- **Weak spot:** refreshing puts you back at the start of the level, because the server doesn't store checkpoints.

### The game and the race server live in different places

- **Chose:** GitHub Pages serves the game, and a free Render service runs the race server. The published game gets the server's address when it's built. The server has a list of the websites that may connect.
- **Considered:** putting both on Render.
- **Why:** GitHub Pages can only serve files, so it can't run a server. Keeping the game there means it loads at once and works alone, even when the race server is asleep or down.
- **Weak spot:** a restart of the free server ends every race in progress.

### Wait for a sleeping server

- **Chose:** the race screen keeps trying for two and a half minutes. After 3 seconds it says "Waking up the server". If that fails, it says so, and you can try again or go back to the menu.
- **Considered:** giving up after 10 seconds, as before, or paying for a server that never sleeps.
- **Why:** the free server sleeps after 15 quiet minutes and takes about a minute to wake up. The connection may hang or be refused while it wakes, so the game handles both.
- **Weak spot:** the game can't tell a sleeping server from a broken one, so a broken one also takes two and a half minutes to report.

### Don't trust messages

- **Chose:** the server checks the type and range of every field and builds a clean copy. Messages are limited to 1 KB and about 40 a second. Only the game's own website may connect. Movements that are faster than possible (see below), from the future, or that finish away from the gate are dropped.
- **Considered:** trusting the game, since it's our own code.
- **Why:** anyone can connect with their own program and send anything.
- **Still possible:** a program that moves at a believable speed, but through walls or oni, would be accepted.

### The speed check has a budget, not just a limit

- **Chose:** running, rising and falling each have their own top speed, taken from the game's own numbers. A player may go 10 pixels over, once per second and not once per message. After 20 impossible moves, their finish doesn't count.
- **Considered:** one top speed for every direction plus 40 spare pixels per message, which was the first version.
- **Why:** the spare pixels came with all 20 messages a second, so they added up to almost another top speed. And the one limit was his falling speed, so someone running could go three times too fast without using any of them.
- **Where 10 comes from:** robots raced in real browsers with freezes, deaths and a dropped, laggy connection. The most any run needed was 1 pixel. The worst possible case, from rounding and from touching the gate just before it's drawn, is about 9.
- **Measured:** those races pass with nothing refused. The same races sped up to 1.05x or more never get a finish time.
- **Lanterns:** saying "I died" used to let you appear at any lantern. Now it has to be one you could have reached.
- **Still possible:** cheating by less than about 3%, or walking through walls and oni at a normal speed.

### Single player never needs the server

- **Chose:** only the race screen connects. If no server address is set, the race option isn't shown at all.
- **Considered:** connecting when the game loads.
- **Why:** the free server may be asleep or gone, and that shouldn't affect someone playing alone.
