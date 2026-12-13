# Frame generation and motion accuracy

Can a motion and GPU-aware scheduler reduce irregular frame delivery without increasing latency or position error around collisions?

## Native smoke measurements

Windows x64, RTX 5070 Ti, driver 621.47, 1920×1080 desktop at 144 Hz. The active content area measured 630×631 CSS pixels with device scale 1. One 6-second source check and one 12-second check per enabled mode followed panel opening. The engine initializes and warms up before counters start. These checks used a local development build. The final window-title change was checked separately.

| Scene | Mode | Source changes/s | Generated/s | Feedback/s | GPU mean ms | Interval p50/p95 ms | Age p50/p95 ms |
|---|---|---:|---:|---:|---:|---:|---:|
| Video | 2× | 14.1 | 14.0 | 27.9 | 1.04 | 34.7 / 62.4 | 97.5 / 115.0 |
| Video | Anime 30 | 14.0 | 29.7 | 29.7 | 0.97 | 34.7 / 55.6 | 98.9 / 112.8 |
| Video | Adaptive | 14.1 | 14.0 | 27.7 | 1.08 | 34.7 / 55.8 | 97.3 / 114.3 |
| Three.js | 2× | 14.0 | 14.0 | 27.7 | 1.05 | 34.7 / 55.6 | 97.1 / 115.2 |
| Three.js | Anime 30 | 14.1 | 29.8 | 29.2 | 0.97 | 34.7 / 55.6 | 98.6 / 115.2 |
| Three.js | Adaptive | 14.1 | 14.0 | 27.8 | 1.04 | 34.7 / 62.4 | 97.1 / 115.4 |
| YouTube | 2× | 32.0 | 31.8 | 49.0 | 0.96 | 20.8 / 34.8 | 59.1 / 74.6 |

With processing off, source rates were 13.8 FPS for video and 14.0 FPS for the scene. Source changes include player controls and other page updates. Anime mode samples a 30 Hz grid between completed frames. Nearly every resampled point can require interpolation. GPU measurements exclude CPU copying. Successful presentation feedback is deduplicated by compositor timestamp. Multiple requests can be merged. Age estimates the interval from interpolated capture time to compositor feedback. Physical display latency remains unknown.

[Video](data/panel.json) · [Scene](data/panel-game.json) · [YouTube](data/youtube.json) · [Missing library](data/fallback.json) · [Origin guard](data/guard.json)

The YouTube check used a muted non-DRM video and exercised pause, seeking, fullscreen and tab switching. Audio decoded. Across 240 source frames the median media clock offset was 17.6 ms. Audible synchronization with the final overlay remains unverified. The overlay can introduce visible delay and artifacts around text.

## Separate WebGPU study

[Summary of 60 runs](data/report.json). Headless Chrome, 640×360, seeded order, 10 repeats for each of three modes under two loads. Each run used 10 seconds of warm-up and 60 seconds of recording. High load added 96 compute passes per source frame. The outcome was the 95th percentile of absolute canvas interval deviation from 35.714 ms.

Adaptive scheduling increased that deviation relative to 2× by 36.56 ms at low load and 34.44 ms at high load on average. Skipping generation during low motion is penalized by this fixed target. A concurrent Chromium build overlapped 45 runs. Repeat on an idle system before generalizing. In a separate offline check, the fixed-mode median position error was 0.219 px across 84 held-out frames and 3.699 px across four collisions.

Run node lab.mjs --study followed by python study_summary.py. For the offline holdout test, run node lab.mjs --reference followed by python quality.py. Keep port 8765 free for the reference test. Generated data stays in the ignored results folder.
