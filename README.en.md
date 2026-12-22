# Skyline PhotoFrame

[简体中文](README.md) | **English**

> **Android 1.0.1 independent release line** · GPL-3.0 · Android 10+
> This is an independently maintained, unofficial open-source port and derivative, not the official Yiyin mobile app. Production-signed APK and checksums are version-specific on [GitHub Releases](https://github.com/skylinejoin/Skyline-PhotoFrame/releases). v1.0.1 introduces metadata precedence, resource guards and cooperative export cancellation; core device acceptance is documented in TEST_REPORT.md.

Skyline PhotoFrame is a local Android photo-framing and camera-metadata watermarking tool for photographers. Select camera photos and preview, design frames, lay out EXIF metadata, crop and batch-export on your phone without needing desktop software for every step. It supports local importing and decoding of multiple camera RAW families, including Nikon NEF, Canon CR2/CR3, Sony ARW, Fujifilm RAF and DNG (subject to LibRaw capabilities and actual verification), as well as Android's native gallery, files and sharing workflow.

Skyline PhotoFrame is an independently maintained, unofficial Android port and derivative of the GPL-3.0 desktop project [ggchivalrous/yiyin](https://github.com/ggchivalrous/yiyin). Original project by ggchivalrous and contributors; Android port and mobile RAW workflow integration by skylinejoin. It is not affiliated with or endorsed by the official mobile app.

## Status

| Project item | Status |
|---|---|
| Public source | 1.0.1 independent release line |
| Android native and frontend build | v1.0.1 cloud Android SDK 35 / JDK21 / Vite build passed; Windows Node regressions and frontend build passed |
| Independent Android application ID | io.github.skylinejoin.photoframe |
| Signed APK and app stores | See matching release assets for production signature and checksum. No app-store listing. |
| Physical-device tests | Android 15: v1.0.1 isolated test candidate passed JPG batches, cancellation retaining completed output, NEF/CR3/ARW exports; layout, pinch zoom, PNG/WebP and DNG are historical v1.0.0 evidence. |
| Upstream and license | GPL-3.0, original attribution retained |
| Target Android | Android 10 (API 29) and later; build target API 35 |

## Features

- **Local import:** Android system file picker; JPEG, PNG, WebP and multiple RAW families. Camera and RAW compression compatibility depends on LibRaw.
- **RAW workflow:** prefers embedded JPEG for RAW preview; half-resolution decoding when necessary. Final rendering uses full-resolution LibRaw WASM decoding, camera white balance, sRGB output primaries/gamut, and LibRaw’s default tone curve (not a strict IEC sRGB transfer function or full ICC color management).
- **Frames and watermarks:** Canvas composites the photo, background and available EXIF fields (camera, lens, focal length, aperture, shutter speed, ISO). Supports text templates, signatures, dates, film-style presentation and cropping.
- **Batch processing:** saves settings per photo, provides batch rendering/export queues and progress. Sequential RAW processing can reuse an initialized decoder Worker.
- **Image preview zoom:** focal pinch zoom from 1× to 5×, pan while zoomed, and 1× reset. Output pixels and editing parameters do not change.
- **Output:** JPEG, PNG, WebP; high-quality and sharing-size options. PNG stores developed rendered pixels, not camera RAW data.
- **Android integration:** Java WebView bridge, MediaStore gallery writing, system file and directory pickers, and system sharing.
- **Fonts and logos:** system fonts or user-imported fonts/images that users are authorized to use. No camera-brand logos, upstream app icons or old font binaries are bundled in public source.

## Quick start

Source and signed APKs are available for matching versions on GitHub Releases. The current release has migrated to a rebuildable single-threaded WASM implementation based on LibRaw 0.22.1. Corresponding-source rebuild verification compared individual objects and hashes of all three decoder assets; physical RAW acceptance was completed. [v1.0.1 production release](https://github.com/skylinejoin/Skyline-PhotoFrame/releases/tag/v1.0.1) includes the APK signed with the same production certificate as v1.0.0 and its SHA-256 checksum. Both assets were verified; an in-place upgrade has not been tested. Start with [test evidence](TEST_REPORT.md), [origin and copyright](COPYRIGHT.md) and [third-party notices](THIRD_PARTY_NOTICES.md). With the Android SDK you can build an independent unsigned APK on Windows.

### Installation and build

Requirements:

- Windows PowerShell and Node.js 20+;
- JDK 17;
- Android SDK Platform 35 with Build Tools 35.0.0 or compatible versions of aapt2, d8 and zipalign;
- Git to fetch source; restoring npm dependencies for the first time requires network access or a prepared cache.

```powershell
git clone https://github.com/skylinejoin/Skyline-PhotoFrame.git
cd Skyline-PhotoFrame
cd android/web
npm ci --no-audit --no-fund
npm run build
cd ../..
.\android\build.ps1 -SdkPath $env:ANDROID_HOME -JavaHome $env:JAVA_HOME
```

Output: `android/.build/skyline-photoframe-review-unsigned.apk`. The build script intentionally neither creates nor reads signing keys. The unsigned artifact cannot be installed directly; developers should use their own independent test signature before testing on hardware. Do not use existing commercial application or legacy signing keys.

### Usage

1. Select an authorized photo or RAW file.
2. Choose the frame style, background, metadata template and signature; preview the result.
3. Select output format, quality, dimensions and whether to retain common readable EXIF according to your use. A reference NEF fills missing camera fields only, never overwriting existing JPG values or injecting reference location data.
4. Save one photo or batch-export multiple photos to the Android gallery or chosen directory.
5. Inspect actual pixel dimensions, orientation, metadata and quality; keep the originals.

## How it works

```mermaid
flowchart TD
  A["System file picker / Android sharing"] --> B["Java WebView native bridge"]
  B --> C{"JPEG or RAW"}
  C -->|JPEG| D["Image preview"]
  C -->|RAW| E["NEF/NRW embedded preview or LibRaw WASM Worker"]
  E --> F["Final render: full-resolution decode / sRGB primaries + LibRaw tone curve"]
  D --> G["Canvas framing and EXIF layout"]
  F --> G
  G --> H["JPEG / PNG / WebP encoding"]
  H --> I["MediaStore gallery / SAF directory / system share"]
```

### 1. Android native layer

MainActivity manages WebView and the native bridge. GalleryWriter, OutputDirectory, PresetFileWriter, ShareCache and SharedPhotos manage gallery writes, directories, presets, sharing cache and incoming shared photos, respectively. Native mobile code cooperates with the frontend and does not require the original desktop Electron application.

### 2. RAW decode and preview

raw.js uses LibRaw 0.22.1 WASM (Emscripten 4.0.10, single-threaded Worker) via an independent C++/JavaScript wrapper; the older rawconvert-wasm has been removed. NEF/NRW preview prefers embedded JPEG; other RAW files or those without previews use half-resolution decoding. Final rendering decodes full-size 8-bit RGB. Each file load constructs a fresh LibRaw instance to isolate state. This is a developed-image rendering workflow, not watermarking camera sensor RAW data or a camera-specific RAW writer. Full-resolution decoding remains subject to output-size caps and color transformation. v1.0.1 preserves LibRaw’s default gamma parameters 0.45/4.5 for the original pixel appearance; this is not a claim of strict sRGB transfer.

### 3. EXIF and frame rendering

ExifReader and upstream shared EXIF formatting, default templates and text-rendering modules handle metadata extraction and layout. Android adds camera-information mapping, cropping, state and interaction logic. Canvas composites the resulting photo and frame. v1.0.1 reads at most the first 12 MiB (tries 2 MiB and then a larger bounded read, retaining earlier fields if the later parse fails), not the entire metadata file. Original-image fields take priority, same-file LibRaw metadata fills missing values, and an explicitly matched NEF fills only allowed missing camera fields. Reference GPS, telemetry and color-profile data are not imported. Export EXIF is a rewritten whitelist of common fields, not preservation of complete original EXIF, MakerNote, location, ICC, thumbnails or every timestamp field.

### 4. Output formats and quality

| Format | Characteristics | Note |
|---|---|---|
| JPEG | Common lossy photo format | Quality setting does not guarantee lossless output |
| PNG | Lossless encoding of rendered pixels | May be large; does not preserve RAW sensor data |
| WebP | Supported photo output format | Uses browser Canvas encoding and quality settings; lossless WebP is not promised |
| NEF / DNG | RAW input and separate originals | No native RAW output |

High-quality mode caps the long edge at 9,000 pixels and total area at 36,000,000 pixels; sharing mode caps the long edge at 2,048 pixels. Actual results depend on the original, framing, cropping and available device resources.

### 5. v1.0.1 resource and cancellation guards

- Per-source input limit: RAW 192 MiB, raster 120 MiB; queue limit 80 images and 768 MiB. Excess files are not admitted, previously accepted files remain. Android’s temporary share cache has separate existing limits.
- Before browser decoding, check dimensions in JPEG, PNG, WebP and recognized GIF/BMP headers within at most 4 MiB. Reject unrecognized/malformed headers; convert other raster formats such as HEIF/AVIF/TIFF to JPG/PNG/WebP first. GIF/BMP decoding still depends on WebView support. Camera RAW does not use the raster header guard.
- Decoded pixel budget: 24 MP when reported device memory is at most 2 GB (6000×4000 camera photos fit), 64 MP for at least 8 GB, 48 MP otherwise or when unknown. The existing 80 MP RAW source hard cap remains; half-resolution previews check estimated pixels and then actual decoded output. Full-resolution rendering of very large sources may reject instead of silently reducing quality. Reducing export dimensions alone cannot prevent earlier source decoding memory use; resize a raster source first or use a device with more memory. Budgets are heuristic safeguards, not a guaranteed memory limit or exhaustive malformed-image defense.
- Export cancellation is cooperative: abort RAW Worker requests or stop at asynchronous render/write boundaries. Committed files remain; native cancellation attempts to clean the pending incomplete file. Arbitrary SAF providers can refuse deletion and abrupt process termination can leave incomplete files; no all-or-nothing batch rollback or instant interruption of synchronous Canvas is promised.

## Repository layout

| Path | Purpose |
|---|---|
| android/src/ | Android Java and platform interfaces |
| android/web/ | Mobile UI, RAW, photo processing, EXIF and export |
| android/web/raw-decoder/ | Rebuildable LibRaw Worker, C++ wrapper, build and test materials |
| android/res/ | Independent application icon |
| android/build.ps1 | Local unsigned APK build |
| common/ | Upstream shared templates and EXIF formatting |
| web/modules/, web/util/ | Upstream shared text rendering and mobile adaptations |
| LICENSE | Original GPL-3.0 license |
| COPYRIGHT.md | Code origin, contributions and modification notices |
| THIRD_PARTY_NOTICES.md | Dependencies, sources and redistribution boundaries |
| android/third-party/raw-corresponding-source/ | Original and GPLv3 LibRaw source copies, complete rebuild scripts and verification evidence |
| DISCLAIMER.md | Unofficial status, data and safety notes |
| TEST_REPORT.md | Actual test evidence |

## Origin and attribution

Based on the public desktop project [ggchivalrous/yiyin](https://github.com/ggchivalrous/yiyin) at commit [02fdef0](https://github.com/ggchivalrous/yiyin/commit/02fdef01d198354a72897d7693b24269a9428b24). The GPL-3.0 license and copyrights of upstream authors and contributors are retained. The Android port, native bridge, RAW workflow integration and mobile processing adaptations are maintained by skylinejoin. Upstream algorithms, default templates and third-party LibRaw are not claimed as original.

This independent project uses only public desktop code and the corresponding Android adaptations; it is not a crack or copy of the upstream commercial mobile application and contains neither its closed mobile source nor its trademark icons. Independent branding, package name and icon are used while retaining attribution and source notices.

## Verification

**Historical v1.0.0 release-candidate tests (December 22, 2026):** 22 Node syntax checks passed, 14 npm packages restored offline, 144 Vite modules built, and JDK17/SDK35 generated an unsigned APK locally; the package ID was verified with aapt2. See [TEST_REPORT.md](TEST_REPORT.md).

**Historical v1.0.0 physical-device verification:** installation and startup on an Android 15 spare device, narrow-screen layout fix, focal pinch zoom and panning, JPG/PNG/WebP output and decoding of exported files. Ordinary-photo tests from the previous candidate produced 1344×896 pixels for each format. RAW hardware tests for that release exported synthetic DNG, Canon R6 CR3, Nikon D70s NEF and Sony A7S ARW to WebP successfully; NEF and ARW batch export succeeded; all three real-camera outputs included EXIF.

**New decoder comparison (cloud Node Worker, not phone performance):** seven inputs decoded successfully at both full and half resolution. Full-resolution RGB outputs for synthetic DNG, Canon CR2/CR3, Nikon NEF and Sony ARW were byte-identical to the old decoder. Across three repeats per condition, 4/5 samples had lower median total time (ARW increased approximately 20%); peak process RSS fell approximately 12–25% across all five. See [test evidence](TEST_REPORT.md); this does not generalize to every camera or device.

**Current v1.0.1 acceptance:** Windows Node 24.21.0 regressions 14/14 and Vite 146 modules; Android 15 isolated test candidate passed single JPEG and 24 MP JPEG batch export, cancellation while writing item 2/2 (first committed file SHA-256 identical to normal output; second absent from test directory and media library), subsequent single Nikon NEF and Canon CR3 + Sony ARW batch export. All seven pulled outputs decoded as RGB and contained EXIF. Physical SAF picker/provider deletion, real reference-NEF precedence, extreme memory pressure and complete EXIF fields were not verified. See [candidate fix report](FIX_CANDIDATE_REPORT.md).

**Unverified capabilities are not reported as passed.** Further tests remain:

- wider Android device, screen-size and visual-regression coverage;
- other camera models and RAW compression modes, EXIF orientation and complete field preservation;
- large files, corrupted RAW, extreme memory pressure, other cancellation stages and SAF provider cleanup;
- longer multi-photo queues, revoked directory permissions, physical chooser and system sharing;
- broader installation, upgrade and signing compatibility across devices.

## Troubleshooting

- Unsigned APK cannot be installed: it is a build-verification artifact and requires independent test signing.
- RAW cannot be opened: check camera model, compression and LibRaw support. Not every RAW format has been physically tested.
- Large-image processing fails: reduce source pixel dimensions or use a device with more memory. Reducing export dimensions only reduces output canvas/encoding memory and does not necessarily reduce source decode memory. Avoid excessive queued high-resolution files and other app usage.
- Missing metadata: inspect the original for missing or unparseable fields. Frame text does not prove complete original EXIF.
- Do not overwrite original photos, use unauthorized logos or treat this project as the official Yiyin application.

## Roadmap

1. v1.0.0 has completed independent production APK, corresponding-source rebuild verification and listed physical-device acceptance.
2. v1.0.1 adds metadata precedence, resource preflight and cooperative cancellation with scoped core acceptance. Expand camera formats, Android devices, EXIF orientation and batch regression scenarios.
3. Guide future versions with measured quality, memory and compatibility evidence; do not claim unverified capabilities or performance.

## License and disclaimer

GPL-3.0; upstream authors' copyrights are retained and mobile contributions are released under the same license. Third-party components follow their own licenses. See [COPYRIGHT.md](COPYRIGHT.md), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), [LICENSE](LICENSE) and [DISCLAIMER.md](DISCLAIMER.md). This project has no partnership with or endorsement by camera manufacturers, the upstream author's official mobile application or app stores.
