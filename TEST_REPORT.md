# Source preview validation (2026-12-22)

> 历史记录 / Historical record: 以下是 v1.0.0 发布前的原始验收，不自动适用于后续候选修复。新增源码级回归与前端构建见 [FIX_CANDIDATE_REPORT.md](FIX_CANDIDATE_REPORT.md)。v1.0.1 真机测试见本文末节，不混用历史结果。

- Node.js syntax checks: 22 JavaScript/config modules passed.
- npm ci --offline: 14 packages restored.
- Vite 5.4.21: 143 modules transformed; production build PASS.
- Windows SDK 35 + JDK 17: Android unsigned APK generation PASS.
- aapt2 badging confirmed package io.github.skylinejoin.photoframe, label Skyline PhotoFrame, vector icon and launcher.
- Internal unsigned APK: 548,645 bytes; SHA-256 D4EAF2BAFAFE36DBBB7C723E563F46CE12392B3FBE4BB4AECA3DBE5DAD686306.
- Staged text scan: no common credential pattern or personal-local-path matches. This is not a security certification.
Source only; no APK published. Android physical-device behavior, visual rendering, RAW compatibility, low-memory/batch handling, and binary distribution license compliance remain pending. Source preview uses system or user-imported fonts rather than redistributing font binaries.

## Independent 1.0.0 candidate physical-device checks
- Xiaomi renoir, Android 15, 1080 × 2400: original layout clipped horizontally; responsive correction verified visually on device.
- Test JPEG (1200 × 800) imported; rounded frame, shadow, blurred background rendered; exported JPEG decoded on PC at 1344 × 896, 182823 bytes, SHA-256 8A1484C8839583364868EFE57BB3CA0802D24DC52048EB9C159E9AEB6E4486D3.
- Pinch/drag focal anchor, click suppression, reset and clamp passed deterministic JavaScript tests. Owner confirmed physical-device multi-touch: image-only zoom and drag work; preview/crop controls do not scale. PNG and WebP actual exports also decoded successfully at 1344 × 896 (219157 and 130592 bytes). RAW, low-memory and batch remain pending.
- Test-signed packages remain local. Public binary distribution remains pending corresponding-source and license review.

- 1.0.0 Android versionCode 2, 144 Vite modules; test-signed candidate installed and cold launched in 901 ms, SHA-256 B4DC7B381B088BE088F9BE7C8F5DCF2C59156E96A466F407AE342FCF1DB8BB1B.

- Reproducible preview gesture test: node android/web/preview-zoom.test.mjs (PASS). Final source-only scan excluded APK, WASM, keystores, fonts, private image data and local paths; no common credential patterns detected. This is not a guarantee that all secrets are absent.


## RAW migration candidate — 2026-12-22
- Rebuilt independent LibRaw 0.22.1/WASM worker (Emscripten 4.0.10, single thread). 7 test fixtures × full and half: synthetic DNG, Canon EOS 40D sRAW CR2, Canon R6 C-RAW CR3, Nikon D70s NEF, Sony A7S ARW, Fujifilm S5000 RAF, Adobe DNG from Canon 5D III. All 14 passed. Malformed input rejected and reset/reload succeeded. ORF/RW2/NRW and other camera modes not yet qualified.
- Five shared fixtures, same classic Node Worker shim and parameters, 3 full decodes per backend and fixture (30 results): output RGB bytes exactly equal to old decoder, including dimensions. Test fixtures CC0 or synthetic; no image files or logs with private image data distributed.
- Same-machine cloud VM (Node v24.24; visible Xeon Platinum 8573C, 9 logical CPUs; actual quota/frequency unknown). Median load+process, ms; peak whole-process RSS in MiB. Triple samples are descriptive, not a general performance guarantee.

| Sample | Old total | New total | Old → new peak RSS |
|---|---:|---:|---:|
| Synthetic DNG | 97 | 84 | 93 → 81 |
| CR2 | 715 | 587 | 180 → 159 |
| CR3 | 2285 | 2260 | 326 → 267 |
| NEF | 2172 | 1976 | 293 → 233 |
| ARW | 1200 | 1440 | 275 → 206 |

- Do not compare load and process in isolation: old load includes part of decode. New ARW slower in this small trial; not all device/format performance established.
- Windows Vite 144 modules built, standalone worker JS/WASM assets verified present; preview zoom regression passed. Android SDK35/JDK17 test-signed migration APK built and installed, 1.0.0/versionCode 2, SHA-256 7CF14A8201F24355C0E5F085EEA9E5C8D04653D1B516A83E2469E5F5500585E5. Not a public signing artifact. Android 15 synthetic DNG preview and full decode + WebP export PASS: output 746×560 RGB, 50,300 bytes, SHA256 7c933d9c19e4086123f7b7b84e27392024eb5fe787ea852b425e4ee600c4edb0. LibRaw corresponding-source rebuild 80/80 objects and 3/3 assets byte-identical. Higher-resolution real samples and final APK licensing assets subsequently passed, see below.

## Android high-resolution RAW acceptance — 2026-12-22
- Android 15 physical device: Canon R6 CR3 single export, Nikon D70s NEF and Sony A7S ARW batch export both completed. Actual files pulled from the gallery and decoded on PC using Pillow; all are WebP RGB and have EXIF (not proof of complete original EXIF preservation).

| Sample | Output dimensions | Bytes | SHA-256 |
|---|---|---:|---|
| canon-eos-r6 | 4036×2691 | 7550218 | 80629854876000fd6fd83d59182dd07f8bc576cb6e8ce79e0628662f889c4b85 |
| nikon-d70s | 3606×2390 | 6521498 | 13ccacaee9b4604a51a56e6c3373c26715580ef9363d93c3edc8dcc978847205 |
| sony-ilce-7s | 3314×2229 | 6095188 | 667d0aef20e03c7684783dc7af7d9481b267db4fc3f81fa51ae62e038cbfc759 |

- Nikon and Sony two-image batch files appeared in approximately 25 s and 37 s respectively after batch initiated (coarse 4-second polling, includes render/encoding/storage; not decoder benchmark).
- Final unsigned APK generated with same JS/WASM/Worker SHA as the tested build, 13 embedded license/notice files, no legacy rawconvert assets. Unsigned SHA-256 0209cddd77ae2938081c49fcc8ae421900ad0ae3b7dbb7a76b137393be5e2d36. Changes from tested APK were about-page attribution and license assets only.
- Wider device coverage, other camera variants, all EXIF fields and extreme memory pressure remain unqualified; no universal claim.

## Final package
- Final candidate installed with local test signer and cold-launched in 865 ms. Same version 1.0.0/versionCode 2; the production signer is deliberately separate.
- Production-signed APK: Skyline-PhotoFrame-v1.0.0.apk, 562,957 bytes, SHA-256 d319b363be58a08561e2afa878b8aefbca2100aab6adce44452a6ac05e3cafc5. Android APK signature verified v3 (minimum Android 10). Certificate SHA-256 c991b6e71eb09382eb9223d46b93edbe53c390de7091de87acc61a21b77b635a. All 23 archive file contents match the validated unsigned candidate exactly. Production signing key remains local and is not included in source or APK release assets. Test-signed and production-signed APKs cannot update each other in-place.

- Production-signed v1.0.0 installed after owner-authorized removal of the local test package. Readback of installed APK matched d319b363be58a08561e2afa878b8aefbca2100aab6adce44452a6ac05e3cafc5 byte-for-byte; physical Android 15 cold launch 1117 ms. The signed package is the exact APK sent to the owner.

## 1.0.1 scoped acceptance — 2026-12-22
- Combined candidate 71413f8740e608a6f5c2118981a426adf5618643: 14/14 Windows Node 24.21.0 tests (--test-isolation=none because the host blocked child process spawn), Vite 146 modules; cloud final source Node 24.24.0 14/14, Vite 146 modules.
- Cloud Android SDK35/JDK21 (source8/target8, Android bootclasspath) independent test APK SHA-256 1d4983490d1682a81d923d60b65f7f4e62a1c35ee2f18128b780580772be505c; 567252 bytes, package io.github.skylinejoin.photoframe.candidate (debuggable overlay, temporary v3 signer). This is not a production-signed package.
- Android 15 physical device / actual WebView DOM-driven UI: single and two-item JPEG exports including 24 MP input, cancel during writing second item while preserving completed first byte-identically, subsequent Nikon D70s NEF single and Canon R6 CR3 + Sony A7S ARW batch PASS. Seven real output files pulled and decoded RGB with EXIF; exact test-prefix MediaStore query returned seven rows with is_pending=0. No C2 cancelled output in test folder or MediaStore.
- Exact measurements, three unchanged RAW SHA-256 hashes, test APK install identity and scope: [FIX_CANDIDATE_REPORT.md](FIX_CANDIDATE_REPORT.md).
- Not newly tested: physical SAF picker or provider deletion, real reference-NEF precedence, physical gestures, extreme memory pressure, complete EXIF fields, all RAW variants or production-signed update. Historical v1.0.0 results remain above. Official v1.0.1 APK checksum/certificate and final signature check belong with its final signed release assets, not the test APK.

### v1.0.1 production artifact verification
- Final unsigned APK: 555,297 bytes; SHA-256 437817287747debb44057cf8d27559818a79ef8904f2e8fb45c52c4d325334e1. Generated from versioned source tree 2555547999c6fa7f7481c1fdcc0e9a52221cd0ac; subsequent changes are limited to this evidence, the fix report and the checksum file.
- Production-signed APK: Skyline-PhotoFrame-v1.0.1.apk, 567,252 bytes; SHA-256 dfb009cd24407ea69bed4a9668ea15a934543151f669b8d6e9c837841b5c48cc. Owner signed locally; independent verification confirmed APK signature scheme v3, exactly one signer, certificate SHA-256 c991b6e71eb09382eb9223d46b93edbe53c390de7091de87acc61a21b77b635a (same as v1.0.0); zipalign PASS.
- Android badging: official application ID io.github.skylinejoin.photoframe, versionName 1.0.1/versionCode 3, API 29 minimum/API 35 target, not debuggable. All 23 non-signature archive members match the verified unsigned APK byte-for-byte; root SHA256SUMS.txt matches the signed artifact. No signing secret is included in source or release assets.
- The production-signed v1.0.1 package has not been installed over the previous production release on the test device. The scoped physical-device evidence above concerns the isolated independently test-signed candidate, not production upgrade or the full release artifact.
