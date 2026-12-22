# PhotoFrame 修复候选 / Fix candidate evidence

历史候选阶段 / Historical candidate stage — base: main `1bcb61d250fc019b4a3dd1fdaa9c5c2625188321`（正式版源码不变）；本地修复候选，未签名、未发布、未安装手机。版本号保持 1.0.0，待项目所有者确定正式发版版本。

## 基础候选（没有新增取消功能）

- 原图可用 EXIF 优先；同源 LibRaw 补缺；参考 NEF 仅补允许的常用拍摄字段，不覆盖原图，ISO 别名和拍摄时间/时区避免跨来源混搭；不会由参考图补入 GPS/遥测/色彩模式。
- 最多 12 MiB 文件头两级读取，较大读取失败保留早期字段。真实 ExifReader 合成 TIFF 3 MiB 后段字段回归通过，首次读到 Zfc 和故障 Make 占位、第二次正确得到 Nikon。
- 普通图 JPEG/PNG/WebP/GIF/BMP 预检尺寸，无法确认头的格式拒绝；RAW 独立处理，保持 80 MP 源上限、半分辨率预估/实返检查。普通图/RAW 解码预算按设备提示为24/48/64MP，24MP 6000×4000 低内存预算测试通过。不承诺所有相机、畸形数据或设备压力情况下均能成功。
- 队列最多80张、总输入768MiB；RAW 192MiB/普通图120MiB 单文件上限；生成文件超过160MiB在开始写入前拒绝，无需由分块写失败后再清理。Android 分享临时缓存原生逻辑未改动，连续外部分享原生任务排队仍待专项测试。
- 颜色文档澄清 sRGB 原色/色域与 LibRaw 默认曲线 0.45/4.5 的区别，无改动 LibRaw 实现、二进制、许可证、签名或版本。

### 独立基础树验证

Linux cloud Node 24.24.0/npm 11.21.3，锁文件 `npm ci --no-audit --no-fund` 恢复依赖，Vite 5.4.21。
- `node --test metadata-policy.test.mjs resource-policy.test.mjs preview-zoom.test.mjs`：10/10 PASS（含原双指缩放测试）。
- `npm run build`：146 modules transformed，成功生成 dist。
- 原 RAW 解码器三个资产无任何字节修改；raw-core.js `671677ddab7338abcdba07f3af602d40948ade96b01e6ea675c768f14499a608`，raw-core.wasm `358272b339b5e8f65de9801f34a3668ad60d47c36c671054ff5520d71d9d8999`，worker.js `5c41ec5be8bf9ebe17f2cc3a8587fbc62a06ec64ca92acb9bdfe3f0ede3ab3ac`，与历史实测资产相同。
- 未跑 Android SDK 签名构建、未触碰手机、未重验 EXIF 输出、内存峰值、异常大图/RAW、SAF 实机、解码性能；这些不得引用历史 v1.0.0 数据当作新候选结果。

## English summary

Unreleased base fixes: bounded metadata head reads and explicit reference-fill precedence; pre-decode raster dimension checks and source/queue limits; output-size preflight and color wording correction. Node synthetic/real-ExifReader-fixture regressions passed 10/10 and Vite production frontend built (146 modules). RAW decoder files unchanged. Android/WebView/hardware, memory pressure, and SAF provider behavior remain unverified for this candidate.

## 可选第二提交（基于上面的基础候选） / Optional cancellation commit

新增导出取消控件和 AbortController。RAW Worker 请求携带取消信号；Canvas 同步工作不可瞬时中断，在异步渲染、读取及分块保存间检查。开始前取消不创建文件；beginSave 成功后的读块/写块取消或保存错误调用既有原生 cancelSave，尚未提交的文件尝试清理；finishSave 成功是提交边界，已完成图片保留，取消不会回滚此前成功文件。Safari/Android WebView、任意 SAF 提供者删除失败、异常进程退出、返回键及下一批实机状态未测试，不承诺物理事务级原子性或即时取消。原生 Java 文件没有改变。

独立基础+可选取消树运行 `node --test metadata-policy.test.mjs resource-policy.test.mjs export-cancel.test.mjs preview-zoom.test.mjs`：14/14 PASS（新增测试开始前、等待数据时、分块写入时的取消，以及 append/finish 出错清理与已提交文件保留）；Vite 146 modules 编译成功。取消测试通过模拟原生 writer 断言调用顺序，不是 SAF 真机验收。发布前建议执行设备测试：首个和后续文件生成中/写入中取消；成功文件保留、部分文档清理、正常连续导出、权限撤销及重试。

Optional cancellation is separately reviewable: cooperative asynchronous cancellation, aborting RAW worker requests and native writes before commit; committed files remain. The combined candidate passes 14/14 Node tests and frontend production build, using a simulated native writer. No mobile UI/SAF physical-device tests were run. Use the base commit alone if device cancellation acceptance is pending.

## 1.0.1 合并候选实际设备回归 / Combined-candidate device acceptance

原合并候选 71413f8740e608a6f5c2118981a426adf5618643 已完成下列追加验证；前文保留为当时的独立候选记录。可选取消改动经设备回归后纳入 1.0.1，不额外修改业务代码或 RAW 解码资源。

- Windows Node 24.21.0：14/14 PASS；Windows 宿主进程 spawn EPERM，使用 --test-isolation=none 执行同一测试。Vite 146 modules PASS。
- 云端 Android SDK Platform 35 r02 与 Build Tools 35.0.0 Linux 下载校验官方 SHA-1（分别 0bb560a90a7a2cbd0dd8348224d518b638fe7949、2cfaa0bbb2336e9ec18ed3ecea84fa2e2af607bc）。OpenJDK 21.0.13.1 javac module 使用项目脚本等价 source 8 / target 8 / Android API 35 bootclasspath，aapt2、d8、zipalign 与 apksigner 通过。
- Android 15 独立测试 APK（非生产发布）：567252 bytes；SHA-256 1d4983490d1682a81d923d60b65f7f4e62a1c35ee2f18128b780580772be505c。候选 manifest 仅将包名改为 io.github.skylinejoin.photoframe.candidate、Activity 写为完全限定名、设 debuggable=true；独立临时 v3 签名，不涉及正式签名密钥。
- 在实际安装应用的 WebView DOM 上选择测试输入、点击 UI 按钮。普通 1600×1000 JPEG 单张和含 24 MP JPEG 的正常批量两张完成；在后续两张批量的“正在写入 2/2”阶段取消。第一张 C1 已提交、保留完整，SHA-256 与同一输入正常导出一致，第二张 C2 不存在于测试输出目录或 MediaStore。后续 Nikon D70s NEF 单张及 Canon R6 CR3 + Sony A7S ARW 批量 2/2 成功。七个输出均拉回用 Pillow 解码 RGB 且含 EXIF；MediaStore 测试前缀 PFV101C- 仅七行且全部 is_pending=0。

| 样本 / Output | 像素 / Pixels | 字节 / Bytes | SHA-256 |
|---|---:|---:|---|
| S1 | 1904×1190 | 380693 | 06c9ff3a8add23638a2140d982e33c5a9771c4ffb311d623e4cd32c757516a60 |
| B1 | 1904×1190 | 380693 | 06c9ff3a8add23638a2140d982e33c5a9771c4ffb311d623e4cd32c757516a60 |
| B2 (24 MP input) | 7152×4768 | 2338786 | 1b7a7198303206311f7204a7d8274abeb824e03e64be670ffdb2e5fed7171581 |
| C1 (committed before cancellation) | 1904×1190 | 380693 | 06c9ff3a8add23638a2140d982e33c5a9771c4ffb311d623e4cd32c757516a60 |
| Nikon D70s NEF | 2048×1357 | 2529551 | 71b13da4d7eac508a96688f820039a4edfe03bd362ffbd0f2c38979d9499da4c |
| Canon R6 CR3 | 4036×2691 | 6971162 | 96ede7165c3f67b7b6603a7772275d2a1d4563a38a61f98bd12eaf402d1ad29d |
| Sony A7S ARW | 3314×2229 | 5789550 | ef76e2120683871d2805a125f0985f67514ec27863b7d2d5fd82d38c78b484e4 |

本次不保证物理 SAF 文件选择器、任意 SAF provider 文件删除、真实手势、真机参考 NEF 覆盖、极端内存压力或全部 EXIF 字段；不能宣称所有 RAW 格式。元数据优先级已通过 Node 合成/ExifReader fixture 回归。最终版本变更仅限公开版本字段/历史日志及文档；再次 Node 24.24.0/npm 11.21.3 运行14/14，Vite 5.4.21 146 modules build PASS；与实际测试 APK 对比，最终业务 JS bundle 仅 1.0.0→1.0.1 字面值变化，RAW 三资产与 CSS 保持相同。生产包采用原正式包名和 1.0.1/code3，未使用 debuggable；生产签名、正式包校验以对应发布资产记录为准。

The actual Android 15 WebView UI was automated using its DOM, not a physical SAF picker. Seven gallery outputs decoded RGB and contained EXIF; one 24MP JPEG was processed. Cancellation while writing item 2/2 retained the committed first output byte-identically and left no second output in the test directory or MediaStore; subsequent RAW export succeeded. This establishes that specific MediaStore scenario, not arbitrary provider deletion, physical gestures, memory pressure, all camera formats or complete EXIF. The production package uses the original package name and must be independently verified after signing.

### 最终正式包核验 / Production artifact verification
- 未签名正式构建 555297 bytes，SHA-256 437817287747debb44057cf8d27559818a79ef8904f2e8fb45c52c4d325334e1；构建源码 tree 2555547999c6fa7f7481c1fdcc0e9a52221cd0ac，后续仅更新本节、TEST_REPORT.md 及 SHA256SUMS.txt。
- 由项目所有者在本机签署、独立复验正式 APK Skyline-PhotoFrame-v1.0.1.apk：567252 bytes，SHA-256 dfb009cd24407ea69bed4a9668ea15a934543151f669b8d6e9c837841b5c48cc；apksigner APK v3 PASS、唯一签名证书 SHA-256 c991b6e71eb09382eb9223d46b93edbe53c390de7091de87acc61a21b77b635a 与 v1.0.0 正式证书一致；zipalign PASS。正式包 io.github.skylinejoin.photoframe，versionName 1.0.1 / versionCode 3，无 debuggable 标志；23 个非签名 ZIP 成员与已核验未签名 APK 字节完全一致。根 SHA256SUMS.txt 核验通过，不包含私钥或签名材料。
- Production v1.0.1 signing and exact unsigned-content verification passed. Production upgrade has not been exercised on this device; the physical-device acceptance above used the distinct test-signed candidate. Do not conflate these two facts.
