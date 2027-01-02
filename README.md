# SpaceX Launch Control — Orbital Telemetry & Flight Simulator

A flagship, aerospace-grade **Flight Director Telemetry Console & Launch Simulator** inspired by **Crew Dragon's ceramic-white touchscreen displays** (`#f1f5fa` / `#2b629e` Orbital Cobalt / `#2a857a` Recovery Teal). Built with zero runtime dependencies using a physics-driven 2-stage ascent & booster landing engine, high-DPI HTML5 `<canvas>` rendering, clickable 9-engine Octaweb fault testing, Web Audio telemetry synthesis, timeline scrubbing, and full CSV/JSON Flight Data Recorder export.

[![Live Console](https://img.shields.io/badge/Live%20Console-GitHub%20Pages-2b629e?style=flat-square&logo=github)](https://asmitaipper.github.io/spacex-launch-telemetry-ui/)
[![CI](https://img.shields.io/badge/Tests-Node%20Physics%20Suite-2a857a?style=flat-square)]()
[![License: MIT](https://img.shields.io/badge/License-MIT-6959a6?style=flat-square)](LICENSE)

---

## Live Demo

**[Launch SpaceX Flight Control Console →](https://asmitaipper.github.io/spacex-launch-telemetry-ui/)**

---

## Flagship Features

### 1. Physics-Driven 2-Stage Ascent & Booster Recovery Engine (`js/physics.js`)
- Simulates **`T-00:15` terminal countdown through `T+09:20` (560s)** across 3 selectable mission profiles (`Starlink Group 9-14`, `Crew Dragon ISS Transfer`, `HelioSync Earth Observation`).
- Exponential atmospheric density model: $\rho(h) = \rho_0 e^{-h/8500}$
- Live **Dynamic Pressure (`Max-Q` in kPa)**: $q = \frac{1}{2}\rho v^2$ with realistic throttle bucket around `T+56..86s`
- Gravity-turn pitch program (`90°` vertical liftoff → `~1.5°` orbital insertion), Mach number, accelerating G-load, chamber pressure, and Stage 1 / Stage 2 LOX & RP-1 propellant fraction
- **Dual-Track Split at `MECO`:** Stage 2 burns to target LEO/SSO orbit (`SECO`) while **Booster Stage 1** performs Flip Maneuver → Entry Burn → Hover-Slam Landing Burn onto the **ASDS Droneship** or **Landing Zone 1 (RTLS)**!

### 2. Animated High-DPI Orbital Trajectory Canvas (`js/renderer.js`)
- Curved Earth/ocean horizon, **100 km Kármán Line**, launch pad, and downrange droneship / LZ-1 markers
- Planned dashed trajectories vs. live elapsed **Cobalt (Stage 2)** and **Teal (Stage 1 Recovery)** flight trails
- Animated vehicle sprites with **flickering engine plume**, **Max-Q pressure halo**, and **payload fairing separation**

### 3. Five Interactive Flight Director Stations
| Station | What You Can Do |
| --- | --- |
| **Flight Deck** | Live telemetry strip, animated trajectory canvas, **Artificial Horizon Attitude SVG**, **clickable 9-engine Merlin Octaweb cluster** (click any engine to inject an Engine-Out fault!), propellant bars, and live callout feed |
| **Telemetry Plots** | 4 high-DPI real-time charts: **Altitude (S2 vs. Booster)**, **Velocity**, **Dynamic Pressure (`Max-Q`)**, and **G-Load / Propellant %** with synchronized playhead cursor |
| **Go / No-Go Poll** | Interactive 9-station readiness poll (`BOOSTER`, `RETRO`, `FIDO`, `GUIDO`, `PROP`, `GNC`, `RANGE`, `WX`, `LD`); setting any station **`NO-GO`** automatically inhibits launch commit at `T-1s` |
| **Missions** | Switch between `SL-G9-14`, `CD-ISS-8` (Crew Dragon RTLS), and `SSO-V07` (Vandenberg Polar SSO) with payload, booster ID, orbit, and launch weather briefings |
| **Recorder** | Full tabular flight data recorder, live anomaly injection (`Wind Shear`, `Sensor Drift`, engine restore), and **one-click CSV & JSON export** for Python/Jupyter/Excel analysis |

### 4. Interactive Playback & Optional Synthesized Audio
- **Sticky Bottom Timeline Bar:** `Start / Hold / Resume`, `Reset`, `Abort`, playback speed (`1×`, `5×`, `15×`, `40×`), full **`T-15s` → `T+560s` scrubber**, and instant jump buttons (`T-15`, `Liftoff`, `Max-Q`, `MECO`, `Landing`, `SECO`).
- **Optional Web Audio Synthesizer (`js/audio.js`)** — Off by default; toggle **`Audio: ON`** for synthesized countdown pings, liftoff low-pass rumble swell, milestone chimes, and alert tones (zero external audio files).

---

## Architecture

```text
spacex-launch-telemetry-ui/
├── index.html                  # 5-station Mission Control shell & timeline bar
├── assets/
│   └── favicon.svg             # Orbital trajectory icon
├── css/
│   └── styles.css              # Crew Dragon Ceramic-White & Orbital Cobalt tokens
├── js/
│   ├── missions.js             # 3 mission profiles, 9 FD poll stations & milestones
│   ├── physics.js              # 2-stage gravity-turn, Max-Q, Mach & booster landing physics
│   ├── audio.js                # Optional Web Audio API telemetry synthesizer
│   ├── renderer.js             # Trajectory canvas, 4 live charts, attitude & Octaweb SVGs
│   └── app.js                  # Playback loop, scrubber, fault injection & CSV/JSON export
├── tests/
│   └── physics.test.js         # Automated physics invariants & milestone assertions
├── .github/workflows/ci.yml    # GitHub Actions CI (syntax + physics tests)
├── LICENSE                     # MIT License
└── README.md
```

---

## Running Locally & Running Tests

```bash
git clone https://github.com/asmitaipper/spacex-launch-telemetry-ui.git
cd spacex-launch-telemetry-ui

# Run automated physics & mission tests
node tests/physics.test.js

# Serve locally
python3 -m http.server 8000
# Open http://localhost:8000
```

---

## Disclaimer

This is a **SpaceX-inspired educational telemetry simulation** built for portfolio and engineering demonstration. It is not affiliated with Space Exploration Technologies Corp. and uses synthetic physics models rather than live vehicle downlinks.

---

## License

Released under the [MIT License](LICENSE) © [Asmita Ipper](https://github.com/asmitaipper).
