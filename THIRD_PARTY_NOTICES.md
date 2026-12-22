# THIRD_PARTY_NOTICES

## 上游 / Upstream
- ggchivalrous/yiyin, GPL-3.0, commit 02fdef01d198354a72897d7693b24269a9428b24. 原作者版权保留，详见 COPYRIGHT.md。

## 依赖 / Dependencies
| Component | Version | License | Source |
|---|---|---|---|
| ExifReader | 4.57.0 | MPL-2.0 | https://github.com/mattiasw/ExifReader/tree/v4.57.0 |
| LibRaw | 0.22.1 | 上游 LGPL-2.1 or CDDL-1.0；本发行副本依 LGPL-2.1 §3 采用 GPLv3 | https://www.libraw.org/about |
| IJG JPEG | 9f | IJG license | https://www.ijg.org/ |
| zlib | 1.3.1 | zlib license | https://zlib.net/ |
| Emscripten | 4.0.10 | MIT/NCSA | https://github.com/emscripten-core/emsdk/tree/4.0.10 |
| Vite（构建） | 5.4.21 | MIT | https://github.com/vitejs/vite |

This software is based in part on the work of the Independent JPEG Group.

原作者署名、完整许可及重建材料见 [Android 第三方通知](android/third-party/NOTICES.md)、[对应源码说明](android/third-party/raw-corresponding-source/CORRESPONDING-SOURCE.md) 及 raw-licenses/。历史 rawconvert-wasm 0.1.1 因对应源码仓库无法访问而移除；仅保留其历史 MIT 声明，不分发旧二进制。新版解码器的 GPLv3 对应源码重编译，80 个对象与 JS/WASM/Worker 三个资产哈希全部一致。LibRaw 上游原始许可和历史归档均保留，选择仅适用于本发行副本。其他组件保留独立许可。公发 APK 时一并提供完整应用对应源码与构建说明；签名密钥、个人照片及测试图片不纳入公开源码。
