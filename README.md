# A R K — a neon brick-breaker tribute

A love letter to Taito's **Arkanoid** (1986), built as a static web app with
zero dependencies and zero build steps. Vanilla JS + Canvas + WebAudio.

**Play it:** https://jeffehobbs.github.io/ark/

## The story

The starship *ARKANOID* has fallen to the shapeless horror **DÖOH**. You pilot
the last escape pod — the *VAUS* — a ship shaped like a paddle. Smash the
crystal grid, catch the capsules, beat back the void… and when you finally
break DÖOH's cores, time flows backwards and the journey has only begun.

## Features

- 8 hand-designed levels + a **DOH boss fight** (swaying core grid, energy
  orbs, steel pillars)
- Beat the boss and the game loops — every loop DOH's cores get +1 HP,
  balls get faster, orbs fire more often
- 7 power-up capsules: **E**xpand, **L**aser, **M**ultiball, **S**low,
  **C**atch, **D**estroy, **1**UP
- Floating raider ships worth 500 points (they drop capsules too)
- Combo scoring — chain bricks without touching the paddle for up to an x8
  multiplier
- All sound is synthesized live with WebAudio: SFX + a mellow 84 BPM
  chiptune loop (Am7 – Fmaj7 – Cmaj7 – G7 with soft sine pads)
- High score saved in `localStorage`

## Controls

| Input | Action |
|---|---|
| `←` `→` or `A` `D` | Move paddle |
| `Space` | Launch ball |
| `P` | Pause |
| `M` | Mute |
| Mouse move | Move paddle |
| Mouse click | Launch ball |
| Touch drag | Move paddle |
| Quick tap | Launch ball |

## Run locally

Any static file server works:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deploy

Pushed to `main`, GitHub Pages serves it from the repo root. Already live at
the URL above.

## Credits

Game design inspiration: *Arkanoid* (Taito, 1986). Everything here — code,
levels, music — is original. Type: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P).