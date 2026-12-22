# Changelog

## 1.0.1 — Metadata, resource guards and cooperative cancellation / 元数据、资源保护与协作式取消
- 原图 EXIF 优先，同文件 LibRaw 补缺；显式参考 NEF 仅填补允许的缺失拍摄参数，避免跨来源组合；文件头读取有界。
- 启用普通图像尺寸预检、输入文件/队列上限、解码像素预算及输出大小预检；不承诺硬内存隔离。
- 支持导出协作式取消：已提交照片不回滚、尚未提交的输出尝试清理。Android 15 真机验证第二张写入时取消及后续 JPEG/RAW 流程；不保证所有 SAF provider 的删除行为。
- 保持 LibRaw 0.22.1 三个 RAW 解码资源及 GPL 对应源码不变，明确 sRGB 原色和默认 gamma 曲线区别。
- Original-image metadata takes priority; bounded input/decode/output guards and cooperative export cancellation protect processing while retaining committed outputs. Scope and limits: TEST_REPORT.md.


## 1.0.0 — Independent Android release line / 独立发布线
- 以此前 Android 1.0.1 移植为基线，独立名称、图标、应用标识与版本线；保留上游 GPL-3.0 署名与许可证。
- 修复窄屏下长标题造成的内容裁切，预览、编辑及保存按钮自适应屏宽。
- 新增图片预览 1–5 倍双指定位缩放、拖动和 1× 复位；不改变原图、裁切参数或导出像素。
- 替换来源不可恢复的旧 RAW WASM 为基于 LibRaw 0.22.1 的可重建单线程 Worker；扩展多品牌 RAW 验证，保留 NEF 预览优化与旧版色调。Android 15 真机 DNG、CR3、NEF、ARW 渲染输出通过，NEF+ARW 批量输出通过。
- 真机 JPG 导入、印框预览、双指定位缩放与拖动、JPG/PNG/WebP 相册保存及输出解码已验证；详细状态见 TEST_REPORT.md。

## 历史开发里程碑（不属于独立版本号）
- C · 批量处理与稳定性（原移植 1.0.0–1.0.1）：逐张编辑、批量导出、复用 RAW 解码器及已编码文件、合并重复刷新、进度反馈。
- B · 专业水印与移动端体验（原移植 1.6.0-android.8–.19）：预设、PNG/WebP、水印、主题/横屏、照片独立样式、批量选择与分享修复。
- A · Android 与 RAW 基础（原移植 1.6.0-android.1–.7）：Android 选图/保存、NEF 直接解码、EXIF 补回、ISO、分享、裁切、全屏预览。
- 完整逐版本记录保存在 [Android 历史开发日志](android/CHANGELOG.md)。

## 0.1.0 internal source preview (pre-1.0) — 2026-12-22
- 独立应用名称、包名、图标、GPL 署名及统一文档。
- 排除整套上游桌面工程、旧品牌 Logo、字体二进制及预编译归档；保留必要的上游共享模块和 Android 移植实现。
- Windows 离线构建通过，Android 独立版真机验收仍待完成。
历史 Android 移植变更见 android/CHANGELOG.md；不代表当前版本的正式实机验收结论。
