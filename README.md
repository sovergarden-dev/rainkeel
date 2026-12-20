# rainkeel

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/sovergarden-dev/rainkeel/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/sovergarden-dev/rainkeel/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Douse 3 Fires With 1 Scoop.** Rainkeel is an amphibious firefighting flight game. Skim the buoy lane, take on three tonnes of water, and divide the load between Pine Reserve, Beacon Point and Rail Crossing. Each of the three strips on the drop instrument shows water on the ground in solid fill and incoming water in hatching. When all three have enough, **CLOSE VALVE** lights. The litres marked **FALLING** are on course for that front. Release the control and watch them land. Only ground contact puts a fire out.

## Run it

````sh
node serve.ts
````

Open http://localhost:8080 in desktop Chrome. Node 22.18 or newer serves the static game. The flight starts immediately. Three.js, scenery and instruments are included locally. Audio starts on the first control input.

| Control | Action |
| --- | --- |
| Left / right arrow | Bank left or right |
| Up / down arrow | Raise or lower the nose |
| Left mouse drag | Bank and pitch, release to center |
| W / S or mouse wheel | Increase or decrease throttle |
| Hold Shift | Extend intake in the buoy lane at 68–84 kt, with level wings and gear up |
| Hold Space or right mouse button | Release water, then close the valve on release |
| G / B | Toggle landing gear / hold wheel brakes |
| C / M | Switch chase camera / mute or enable audio |
| P or Esc / R | Pause or resume / retry after landing or a crash |

In **Fire Run**, each fire front has three contiguous strips. Each strip needs 200 litres at ground contact. A second lake visit is allowed. Extinguish all three fronts and slow to taxi speed on runway 27. A single continuous fill earns One Scoop. In **Water Lift**, cross the dam ring northbound with at least 2,400 litres and land with the load. Dropping below the minimum cancels the crossing. Select the mission in the pause menu.

During intake, keep the speed pointer between 68 and 84 kt. The load mark is the 2,400 L delivery minimum. Follow the dashed sight toward the dam, then fly through the striped ring itself. On runway contact, read the wheel descent rate and brake to taxi speed to finish.

## Verify the photographs

The two input tapes in `replays/` start at dispatch. The pause menu accepts either tape through **Load input replay**. Each change records its simulation tick, roll, pitch, throttle change, intake, valve, brake, gear toggle and camera toggle. The simulation runs at 60 ticks per second. Both the drop and landing photographs come from the same unbroken Fire Run tape.

````powershell
node tests/flight-recorder.mjs
node tests/physics.mjs
node tests/browser.mjs game screenshots ..\rainkeel-browser-work
````

The recorder flies both missions through the regular control interface and checks their landing results. The browser test starts a local server and an isolated desktop Chrome profile, checks keyboard and mouse input, plays each tape from tick zero, captures JPEGs at the event ticks in `shots.json`, and continues both flights to their result. Set `CHROME_PATH` to select a different Chrome executable.

On flat ground at 40 m/s, a stream released 12 m above the surface flies for 0.948 s. Holding for 1.75 s delivers 240, 240 and 220 litres to the three strips. Closing at 1.60 s leaves the last strip burning at 160 litres. The focused physics checks also exercise missed drops, repeated intake, load, stalls, glide, landing failures and playback at different render rates.

## Export

````powershell
$env:MAKEFUN_OUTPUT_DIR = Join-Path $PWD 'out'
node main.ts
````

Use an empty output directory. The exporter verifies the three JPEGs and copies the game and photographs before writing the official dossier. The submission program resolves its input relative to its own module and only writes to the chosen output directory.

Rainkeel uses Three.js r160 under the MIT license. Its notice is included in `game/vendor/THREE-LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
