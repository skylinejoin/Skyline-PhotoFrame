# Skyline PhotoFrame RAW decoder corresponding source preparation

Corresponding-source and rebuild evidence, 2026-12-22. This directory contains the exact decoder sources for Skyline PhotoFrame. It prepares the exact independent decoder component corresponding source, not the complete Android application source bundle. The application owner must keep the application's complete GPLv3 source, build/sign/reinstall instructions applicable under GPLv3, and all other third-party notices and fulfilled source obligations available at publication.

## Source/license provenance

- LibRaw official 0.22.1 release tar: https://www.libraw.org/data/LibRaw-0.22.1.tar.gz ; SHA256 recorded in source-hashes.txt and prepare-gpl.py. Upstream licensing overview: https://www.libraw.org/about .
- LGPL version 2.1 Section 3 allows the distributor to elect ordinary GPL terms (version 2 or a newer version) for a particular copy and requires altering notices referring to that license. https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html#SEC3
- This LibRaw copy makes the GPL version 3 election, instead of relying on CDDL compatibility. GNU GPLv3 full text is the included LICENSE.GPL (copied verbatim from Debian common license file); official text https://www.gnu.org/licenses/gpl-3.0.txt . This is a redistribution plan, not legal advice.
- The original .tar.gz, LICENSE.LGPL, LICENSE.CDDL, Changelog and third-party notices are preserved. All 110 code/h file modifications are confined to the opening license comments, and their noncomment bytes and line counts remain identical. Three current license references in COPYRIGHT/README.md/doc/index.html are updated; Makefile.am/Makefile.in only add the GPL license/election to the source documentation manifest.
- GPL-ELECTION-VERIFICATION.json records original/new SHA of every changed file, original/new file counts, all residual LGPL mentions, and unchanged license/history hashes. PHOTOFRAME-GPL-ELECTION.md in the elected tree explains original upstream dual-license context and irreversible selection for this copy.
- The selected code is a copy, not a statement that LibRaw upstream has changed license. Preserve independent third-party licenses (Dave Coffin, DCB/FBDD, X3F, Adobe DNG pieces) and original author notices.
- zlib 1.3.1 and IJG JPEG 9f original source archives, exact Emscripten port recipes and replacement configuration headers included. Their licenses and required binary/source acknowledgments must be retained in app notices. Emscripten 4.0.10 compiler MIT/NCSA text included; generated JS runtime notices must remain in the distributed source/license documentation.
- No old rawconvert-wasm binary or its source is included.

## Recreate and inspect the elected source

```bash
python3 prepare-gpl.py sources/LibRaw-0.22.1.tar.gz LICENSE.GPL prepared-fresh
```
This rejects an unexpected source SHA and pre-existing destination. It extracts the archive safely, byte-checks the opening comment conversions, preserves original files and verifies the exact residual LGPL-list. The included elected source tar is separately materialized from the same verified script; its generated verification JSON is available for comparison.

## Rebuild decoder

Pinned Emscripten 4.0.10 (emscripten releases build 8103ffedfb0c42d231c6af6859a5a1a832260b43, bundled Node 22.16.0; tests Node 24.24.0).
Install portable toolchain in a dedicated directory (not the user's global system):
```bash
git clone --branch 4.0.10 --depth 1 https://github.com/emscripten-core/emsdk.git
cd emsdk
./emsdk install 4.0.10
./emsdk activate 4.0.10
source ./emsdk_env.sh
cd /path/to/corresponding-source
# optional offline port cache, after the SDK binary toolchain is available:
python3 seed-ports.py sources "$PWD/offline-em-cache"
export EM_CACHE="$PWD/offline-em-cache"
# compile complete selected source and bridge
python3 build-elected.py prepared-fresh/LibRaw-0.22.1 bridge rebuild-output --jobs 4
sha256sum rebuild-output/dist/*
```
Use a fresh output directory/cache. Source archives/port recipes are exact version and hashes; the separately installed general-purpose SDK toolchain is intentionally not bundled (~300 MB). Current standalone decoder build uses no pthread/OpenMP/SAB, JPEG and zlib ports enabled, sRGB color space with LibRaw default gamma for parity, 8-bit RGB. Actual files listed in Makefile.am are compiled. The alternate build-elected.py preserves linker object ordering from the internal tested prototype to allow byte comparison; bridge/build.sh is the ordinary source-based build route.

## Handoff and activation

The application repository includes the bridge, instructions and corresponding source. The exact generated files are in ../../web/raw-decoder/dist/. Do not publish the original legacy npm binary, provisional APK, private test fixtures/logs or signing keys. Confirm on Android, especially RAW decoding and EXIF preservation, and use final release APK signer and file SHA. Verify the decoder asset SHA in the final APK. This package intentionally includes only decoder source/verification assets, not the entire application or its final binary.

## Verified rebuild evidence

Two independent clean archive extractions, GPL notice conversions and deterministic source archive constructions are byte-identical. SHA256: 0f8655a1f5ada95aedc39476e538ba6d21ec52bb0431aa52593c4e3e1b5d2668.
The elected-source rebuild produced 80 object files (79 upstream C++ and one bridge), 80 exactly identical to the reference build objects.

| Asset | Elected-source rebuild SHA256 | Reference identical? |
|---|---|---|
| raw-core.js | 671677ddab7338abcdba07f3af602d40948ade96b01e6ea675c768f14499a608 | True |
| raw-core.wasm | 358272b339b5e8f65de9801f34a3668ad60d47c36c671054ff5520d71d9d8999 | True |
| worker.js | 5c41ec5be8bf9ebe17f2cc3a8587fbc62a06ec64ca92acb9bdfe3f0ede3ab3ac | True |

The independently smoke-tested offline port seeding helper produced exact SHA512-verified port cache markers; current full elected-source rebuild reused the pinned existing Emscripten port build cache from the original compile, not a second fully cold SDK/port build.
