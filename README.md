<img src="docs/khas.png" width="80" alt="KHAS logo">

# KHAS Browser

[![Source checks](https://github.com/cenktuna09/KHAS-Browser/actions/workflows/checks.yml/badge.svg)](https://github.com/cenktuna09/KHAS-Browser/actions/workflows/checks.yml)
[![License](https://img.shields.io/badge/license-MPL--2.0-blue)](LICENSE)

An experimental Windows x64 browser that generates intermediate frames for video and interactive Three.js content. A native Brave Core patch connects the Leo side panel to FlyHigh through Mojo. No browser extension is required.

**[Download the Windows x64 preview](https://github.com/cenktuna09/KHAS-Browser/releases/tag/v0.1.1-alpha)** · [Build on Windows](BUILD.md) · [Research notes](docs/RESEARCH.md) · [Licenses](NOTICE.md)

This independent research project targets one pinned browser revision. Use an isolated test profile. It does not receive automatic browser security updates.

## Run on Windows

Download **KHAS-Browser-0.1.1-Windows-x64.zip** from Releases. Verify it against SHA256SUMS.txt, extract the whole folder and run **KHAS Browser.exe**. No Node.js, Python, browser extensions or compiler are needed to run the ZIP. Windows 10/11 x64, .NET Framework 4.8 and the [Visual C++ x64 runtime](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist) are required.

The unsigned launcher offers a one-time download from FlyHigh. Choose **Yes** only for eligible noncommercial use. Choose **No** to browse without the engine. You can retry with **Enable Engine.cmd** after closing KHAS. The launcher uses a dedicated profile under %LOCALAPPDATA%\KHAS Browser\Preview. The preview disables Widevine and proprietary codecs. Some videos will not play. Keep Windows security protections enabled.

Use the welcome page to open the YouTube sample. The standalone local test lab is available from source. See [Windows packaging](distribution/BUILD.md) and [library source availability](distribution/SOURCES.txt).

## What you can try

- Compare fixed 2× interpolation, a 30 FPS target for low-rate animation, and a motion and GPU-time heuristic.
- Inspect source changes, generation rate, compositor feedback, GPU time and frame age.
- Steer a ball through collisions while the original simulation keeps running.
- Return to the original image by turning the engine off. Changing tabs also stops processing.

Play a supported video and press **Ctrl+Shift+K**. Expand **KHAS Engine**. Choose **2×**, **Anime 30 FPS** or **Adaptif**. Press **Performans** for measurements and **Kapat** to stop. For the [developer build](BUILD.md), start **KHAS.cmd** to open the local clip.

The current panel is in Turkish. Its local input recognizes two exact commands, “Bu sekmede 30 FPS anime modunu aç” and “Bu sekmedeki oynatma performansını açıkla”. They set the mode and explain current performance respectively. They use deterministic local handlers and require no model key. Normal Leo conversations remain a separate feature.

## Early measurements

![Compositor feedback rates on the local video and Three.js scene](docs/rates.svg)

The 14 FPS clip reached 27.9 successful compositor notifications per second at 2× and 29.7 at the 30 FPS target on an RTX 5070 Ti. Median frame age was about 98 ms. These short checks do not measure physical display timing. The separate 60-run WebGPU study found **no improvement in frame regularity** from the adaptive policy. See [methods, limitations and data](docs/RESEARCH.md).

<details><summary>Three.js laboratory screenshot</summary>

![Interactive ball and collision grid in the standalone lab](docs/lab.png)

</details>

## Source map

| Path | Purpose |
|---|---|
| [khas.patch](khas.patch) | Complete Brave Core changes including the trusted panel and Windows icon |
| [native](native) | C++ worker, frame scheduling, presentation and tests |
| [integrate.py](integrate.py) | Rebuild the patch from the local fork and native files |
| [panel-test.mjs](panel-test.mjs) | Isolated browser integration tests |
| [study.mjs](study.mjs) | Standalone WebGPU experiment |

Planned work includes English controls, video-region capture, lower copy overhead, audio synchronization tests and independent replication. See [contributing](CONTRIBUTING.md) and [security](SECURITY.md).

## Licensing

Original KHAS sources are available under [MPL 2.0](LICENSE). The FlyHigh C header has its own Apache 2.0 terms. **Pretrained weights are excluded** and have separate noncommercial terms. Read [third-party notices](NOTICE.md) before building or redistributing.
