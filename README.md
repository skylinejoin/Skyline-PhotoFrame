# Skyline PhotoFrame

> **Android 1.0.0 独立正式版 / Android 1.0.0 independent release** · GPL-3.0 · Android 10+
> 本项目为独立维护的非官方开源移植衍生版，不是官方壹印移动应用。正式签名 APK 与校验信息见 [GitHub Releases](https://github.com/skylinejoin/Skyline-PhotoFrame/releases)。

Skyline PhotoFrame 是面向摄影爱好者的 Android 本地照片印框与拍摄参数水印工具。用户可以选择相机照片，在手机上完成预览、印框设计、EXIF 参数排版、裁剪和批量输出，不需要使用桌面软件完成每一步。项目支持多品牌 RAW 的本地导入与解码，包括 Nikon NEF、Canon CR2/CR3、Sony ARW、Fujifilm RAF 与 DNG（支持范围以实测与 LibRaw 能力为准），以及 Android 原生相册、文件与分享工作流。

Skyline PhotoFrame is an independently maintained, unofficial Android port and derivative of the GPL-3.0 desktop project [ggchivalrous/yiyin](https://github.com/ggchivalrous/yiyin). Original project by ggchivalrous and contributors; Android port and mobile RAW workflow integration by skylinejoin. It is not affiliated with or endorsed by the official mobile app.

## 项目状态 / Status

| Project item | Status |
|---|---|
| 公开源码 / Source | 1.0.0 independent release |
| Android 原生及前端构建 | Windows 本机离线构建通过 |
| 独立 Android 应用标识 | io.github.skylinejoin.photoframe |
| 签名 APK、应用商店 | 独立正式签名，见 Releases；未上架应用商店 |
| 独立版真机测试 | Android 15：安装启动、布局、双指缩放、JPG/PNG/WebP 及 DNG、NEF、CR3、ARW 导出通过；详细范围见测试记录 |
| 上游与许可证 | GPL-3.0，保留署名 |
| 目标 Android | Android 10 (API 29) 及以上；构建目标 API 35 |

## 功能 / Features

- **本地导入**：支持系统文件选择器，JPEG、PNG、WebP 与多品牌 RAW；相机及 RAW 压缩格式支持情况取决于 LibRaw。
- **RAW 工作流**：优先利用原 RAW 中内嵌 JPEG 做预览；必要时半分辨率解码；正式渲染使用 LibRaw WASM 全分辨率解码、相机白平衡、sRGB 转换。
- **印框与水印**：通过 Canvas 合成照片、背景、相机型号、镜头、焦距、光圈、快门、ISO 等可用 EXIF 字段；支持文字模板、签名、日期、胶片风格和裁剪。
- **批量处理**：照片分别保存设置，提供批量渲染和导出队列，记录进度；连续 RAW 处理可复用已启动的解码 worker。
- **图片预览缩放**：1–5 倍双指定位放大，放大后拖动和 1× 复位，不改变输出像素和编辑参数。
- **输出**：JPEG、PNG、WebP；可选择高画质及分享尺寸。PNG 保存已渲染像素而不是相机 RAW 数据。
- **Android 原生适配**：Java WebView 桥接，MediaStore 相册写入、系统文件选择器、目录选择与系统分享。
- **字体与 Logo**：使用系统字体或用户自行导入有合法使用权的字体和图像；公开源码不打包相机品牌标志、上游应用图标和旧字体二进制。

## 快速开始 / Quick start

源码与签名 APK 通过 GitHub Releases 对应版本提供。当前候选已迁移为基于 LibRaw 0.22.1 的可重建单线程 WASM；已完成 LibRaw 对应源码的逐对象、三资产哈希重建验证及 RAW 真机验收；正式 APK 使用本项目独立 RSA 签名，校验信息见 TEST_REPORT.md。如果只想检查项目，先查看 [测试记录](TEST_REPORT.md)、[来源与版权](COPYRIGHT.md) 和 [第三方许可](THIRD_PARTY_NOTICES.md)。若具备 Android SDK，可以在 Windows 构建独立未签名 APK。

### 安装与构建 / Installation

要求：
- Windows PowerShell、Node.js 20+；
- JDK 17；
- Android SDK Platform 35，包含 aapt2、d8、zipalign 的 Build Tools 35.0.0 或相容版本。
- Git（获取源码），首次恢复 npm 依赖需要网络或已准备缓存。

    git clone https://github.com/skylinejoin/Skyline-PhotoFrame.git
    cd Skyline-PhotoFrame
    cd android/web
    npm ci --no-audit --no-fund
    npm run build
    cd ../..
    .\android\build.ps1 -SdkPath $env:ANDROID_HOME -JavaHome $env:JAVA_HOME

输出：android/.build/skyline-photoframe-review-unsigned.apk。该构建脚本有意不创建或读取签名密钥。此未签名构建产物不能直接安装；开发人员需使用自己的独立测试签名，再进行真机测试。不建议用任何原有商业应用或旧版签名密钥进行签名。

### 使用流程

1. 选择一张授权照片或 RAW 文件。
2. 选择印框样式、背景、拍摄信息模板和签名，预览结果。
3. 根据用途选择输出格式、输出质量、尺寸以及是否保留可读 EXIF。
4. 单张保存或多张批量导出到 Android 相册/指定目录。
5. 检查输出实际像素、方向、元数据与画质；保留原始照片。

## 技术原理 / How it works

~~~mermaid
flowchart TD
  A["系统文件选择器 / Android 分享"] --> B["Java WebView 原生桥接"]
  B --> C{"JPEG 或 RAW"}
  C -->|JPEG| D["图片预览"]
  C -->|RAW| E["NEF/NRW 内嵌预览或 LibRaw WASM Worker"]
  E --> F["最终渲染：全分辨率解码 / sRGB"]
  D --> G["Canvas 印框合成与 EXIF 参数排版"]
  F --> G
  G --> H["JPEG / PNG / WebP 编码"]
  H --> I["MediaStore 相册 / SAF 目录 / 系统分享"]
~~~

### 1. Android 原生层
MainActivity 管理 WebView 和原生桥接；GalleryWriter、OutputDirectory、PresetFileWriter、ShareCache、SharedPhotos 各自对应相册写入、目录管理、预设数据、分享缓存与共享照片接收。移动端原生代码与前端协作，不依赖原桌面 Electron 应用。

### 2. RAW 解码与预览
raw.js 使用独立 C++/JavaScript 封装的 LibRaw 0.22.1 WASM（Emscripten 4.0.10、单线程 Worker），旧版 rawconvert-wasm 已移除。NEF/NRW 预览优先利用内嵌 JPEG，其他 RAW 或无预览图时使用半分辨率解码；正式渲染为全尺寸 8-bit RGB。每次加载重建 LibRaw 实例以隔离状态。最终处理是渲染工作流，不是直接对 RAW 传感器数据加水印，也不是相机专用 RAW 写入器。全分辨率解码随后仍会受输出尺寸上限及色彩转换限制。

### 3. EXIF 与印框渲染
ExifReader 和上游共享 EXIF 格式化/默认模板/文字绘制模块负责参数提取和排版，Android 新增相机信息映射、裁剪、状态和交互逻辑。Canvas 合成输出的照片及印框。

### 4. 输出格式与质量

| 格式 | 特点 | 注意 |
|---|---|---|
| JPEG | 常用有损照片格式 | 质量参数不能保证无损 |
| PNG | 渲染后像素的无损编码 | 文件可能较大，不保留 RAW 传感器数据 |
| WebP | 支持的照片输出格式 | 这里使用浏览器 Canvas 编码与质量参数，未承诺无损 WebP |
| NEF / DNG | RAW 输入与独立原片 | 不提供原生 RAW 输出 |

高画质档设定长边最大 9,000 像素、总面积最多 36,000,000 像素；分享档长边最大 2,048 像素。实际结果受原图、印框、裁剪和设备可用资源影响。

## 项目导航 / Repository layout

| Path | Purpose |
|---|---|
| android/src/ | Android Java 与平台接口 |
| android/web/ | 移动端 UI、RAW、照片处理、EXIF 与导出 |
| android/web/raw-decoder/ | 可重建的 LibRaw Worker、C++ 封装、构建及测试材料 |
| android/res/ | 独立应用图标 |
| android/build.ps1 | 本机未签名 APK 构建 |
| common/ | 上游共享模板与 EXIF 格式化 |
| web/modules/、web/util/ | 上游共享文字渲染及移动端适配部分 |
| LICENSE | 原 GPL-3.0 许可 |
| COPYRIGHT.md | 代码来源、贡献和修改声明 |
| THIRD_PARTY_NOTICES.md | 依赖、来源及分发边界 |
| android/third-party/raw-corresponding-source/ | LibRaw 原始及 GPLv3 副本、完整重建脚本及复核证据 |
| DISCLAIMER.md | 非官方声明、数据与安全说明 |
| TEST_REPORT.md | 实际测试证据 |

## 来源与贡献 / Origin and attribution

本项目基于公开桌面项目 [ggchivalrous/yiyin](https://github.com/ggchivalrous/yiyin) 的 [02fdef0](https://github.com/ggchivalrous/yiyin/commit/02fdef01d198354a72897d7693b24269a9428b24) 提交。保留其 GPL-3.0、上游作者及贡献者版权。Android 移植、原生桥接、RAW 工作流集成及移动端处理适配由 skylinejoin 维护。上游已有的算法、默认模板及第三方 LibRaw 不被声明为原创。

这个独立项目仅使用公开桌面代码以及相应 Android 适配成果；不是上游商业移动应用的破解或复制，不包含其闭源移动端代码或商标图标。采用独立品牌、包名和图标，保留贡献和来源说明。

## 测试 / Verification

2026-12-22 公开候选版实测：22 项 Node 语法检查通过、离线 npm 恢复 14 个依赖包、Vite 144 模块编译通过、JDK17/SDK35 本机生成未签名 APK 并用 aapt2 核对新包名。见 [TEST_REPORT.md](TEST_REPORT.md)。

**实际真机验证：** Android 15 副机安装、启动、窄屏布局修复、图片定位双指缩放与拖动、JPG/PNG/WebP 导出及输出文件解码通过。上一候选版三种普通照片输出为 1344×896 像素。新版 RAW 真机验证：合成 DNG、Canon R6 CR3、Nikon D70s NEF、Sony A7S ARW 均成功导出 WebP；NEF 和 ARW 批量导出成功，三张实拍样本输出均包含 EXIF。

**新版解码器对比（云端 Node Worker，非手机性能）：** 7 个样本各全/半分辨率解码成功；合成 DNG、Canon CR2/CR3、Nikon NEF、Sony ARW 全分辨率输出与旧版逐字节一致。同条件各 3 次对照中，4/5 样本中位总耗时下降（ARW 上升约 20%），进程峰值 RSS 均下降约 12–25%。见 [测试记录](TEST_REPORT.md)，不代表所有相机或设备。

**没有将未验证功能写成通过。** 下列项仍待专项测试：
- 更广泛 Android 机型、屏幕尺寸和视觉回归；
- 其他未验证相机型号和 RAW 压缩方式、EXIF 方向以及完整字段；
- 大文件、损坏 RAW、内存压力、导出中断和取消；
- 多照片队列、保存目录权限撤销、相册及系统分享；
- 更广泛的安装升级和不同设备签名安装回归。

## 常见问题与限制 / Troubleshooting

- 不能安装未签名 APK：这是构建验证用产物，需独立测试签名。
- RAW 无法读取：检查相机型号、RAW 压缩方式和 LibRaw 支持；不是所有 RAW 都已实测。
- 大图处理失败：降低输出尺寸，避免同一时间过多高分辨率图像；目前不保证所有设备都能处理最大尺寸。
- 元数据缺失：文件原本缺少字段或解析失败时应如实检查；印框文字不能证明原始 EXIF 完整。
- 不要覆盖原始照片、使用未授权图标或把本项目当作官方壹印应用。

## 路线 / Roadmap

1. 完成 Android 原生独立包回归。
2. 补齐合成图片与授权 RAW 测试夹具、方向与批量回归。
3. 审核第三方对应源码及重建材料，再决定正式签名 APK 的发布。
4. 以准确的画质、内存、兼容性实测记录推动版本更新，不宣称尚未验证的功能或性能。

## 许可与免责声明 / License and disclaimer

GPL-3.0，原上游作者版权保留，移动端贡献按同一许可证公开。第三方组件遵循各自许可，详情见 [COPYRIGHT.md](COPYRIGHT.md)、[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)、[LICENSE](LICENSE) 和 [DISCLAIMER.md](DISCLAIMER.md)。本项目与相机厂家、原作者的官方移动产品或应用商店没有合作或背书关系。
