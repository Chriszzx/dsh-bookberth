# dsh-bookberth

A local PDF and EPUB bookshelf and reader for the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Web GUI. It integrates reading, annotations, speech synthesis, and page-level AI discussions into a native sidebar workspace.

DeepSeek Harness Web GUI 的本地 PDF / EPUB 书架与阅读器，将阅读、标注、语音合成与页面级 AI 讨论整合在原生的侧栏工作区中。

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Windows-lightgrey)
![DSH](https://img.shields.io/badge/DSH-%3E%3D0.2.0--rc.2%20%3C0.4.0--0-4f46e5)
![Node](https://img.shields.io/badge/node-%5E22.19%20%7C%7C%20%3E%3D24.0-339933)

![0.6.4 cover view showing unread, in-progress and finished books / 0.6.4 书架与阅读状态](docs/images/shelf.png)

## Overview / 概览

- **Speech Synthesis & Audiobooks**: Live read-aloud with sentence highlighting and auto-pagination, plus background whole-book rendering with upfront DeepSeek cost estimates. Download MOSS for offline reading or connect your own speech server.
  **语音朗读与整书合成**：支持逐句高亮与自动翻页的实时朗读，以及带 DeepSeek 费用预估的后台整书音频生成；可一键下载 MOSS 离线朗读，也可接入已有语音服务。
- **Page-Level AI Discussion**: Snapshot visible page text into any workspace to start a native DSH conversation with an `@file` reference.
  **页面级 AI 讨论**：将当前可见页面快照保存至工作区，并附带 `@file` 引用直接发起原生对话。
- **Non-Destructive Library**: Import files, link local folders, or link macOS Apple Books libraries without altering original files.
  **无损书库管理**：支持文件导入、文件夹链接及 macOS Apple Books 书库链接，绝不修改原始文件。
- **Native Reading Experience**: Adapts to DSH light, dark, and custom themes with paginated EPUBs and single-page or continuous PDF views, TOC, bookmarks, and per-book highlight/underline styles.
  **原生阅读体验**：自适应 DSH 浅色、深色与自定义主题，提供 EPUB 分页、PDF 单页与连续视图、目录、书签及按书记忆的高亮与下划线样式。
- **Guided Onboarding**: A six-section getting-started guide opens after the first successful shelf load, and the header info button reopens it at any time; the DSH Plugins page previews the plugin with a built-in illustration.
  **上手引导**：书架首次成功加载后会弹出六段使用指南，之后可随时点标题栏的信息按钮重开；DSH Plugins 页的插件详情使用自带插图预览。

## Screenshots / 截图

| | |
|---|---|
| [![Read aloud with a local system voice](docs/images/read-aloud.png)](docs/GALLERY.md) | [![Whole-book audiobook estimate](docs/images/audiobook.png)](docs/GALLERY.md) |
| [![Discuss this page](docs/images/discussion.png)](docs/GALLERY.md) | [![Apple Books import](docs/images/apple-books.png)](docs/GALLERY.md) |

See the [gallery](docs/GALLERY.md) for more screenshots.

更多截图见[图集](docs/GALLERY.md)。

## Install / 安装

Requires DSH `>=0.2.0-rc.2 <0.4.0-0` and Node `^22.19.0 || >=24.0.0` on macOS or Windows. DSH 0.3.x runs client plugins on React 19 and admits HTTP routes before plugin handlers; 0.7.4 supports both the 0.2.x and 0.3.x lines, and DSH 0.3.x itself requires Node `>=24.22.3`.

需要 DSH `>=0.2.0-rc.2 <0.4.0-0` 与 Node `^22.19.0 || >=24.0.0`，支持 macOS 与 Windows。DSH 0.3.x 的客户端插件运行在 React 19 上，并在插件处理器之前完成 HTTP 路由准入；0.7.4 同时支持 0.2.x 与 0.3.x 两条线，而 DSH 0.3.x 本身要求 Node `>=24.22.3`。

```sh
dsh plugin --profile web add github:Chriszzx/dsh-bookberth#v0.7.4
```

DSH installs the plugin directly from GitHub. Restart the profile to open Bookshelf in the sidebar. Append the release tag to install a specific version, such as the pinned version above.

DSH 直接从 GitHub 安装插件。重启该 profile 后，从侧栏打开书架。要安装指定版本，可在仓库地址后加标签，如上方命令所示。

Releases also provide a `.tgz` and SHA-256 checksum. Install a downloaded package with `dsh plugin --profile web add ./dsh-bookberth-X.Y.Z.tgz`. [Releases](https://github.com/Chriszzx/dsh-bookberth/releases) · [Changelog](CHANGELOG.md)

也可下载 Release 中的 `.tgz` 和 SHA-256 校验文件，使用 `dsh plugin --profile web add ./dsh-bookberth-X.Y.Z.tgz` 安装下载的包。[版本发布](https://github.com/Chriszzx/dsh-bookberth/releases) · [变更记录](CHANGELOG.md)

Already on v0.7.1 or earlier? See [Upgrade from the old package](https://github.com/Chriszzx/dsh-bookberth/blob/v0.7.4/docs/MIGRATION.md) before installing. Do not install the bare npm name `dsh-bookshelf`: it names a different plugin.

已安装 v0.7.1 或更早版本？请先看[旧版本迁移说明](https://github.com/Chriszzx/dsh-bookberth/blob/v0.7.4/docs/MIGRATION.md)。不要用 npm 的裸包名 `dsh-bookshelf` 安装，那是另一个插件。

## Core Capabilities / 核心功能

**Appearance.** Open **Shelf settings → Appearance** to preview and choose separate themes for the shelf and reader. Both follow DSH by default. Choose White, Parchment, Sage, Graphite or Midnight to keep a fixed palette. The reading theme applies to every book on this device. You can also change it in Reading settings while a book is open. For color illustrations and scans, select **Keep original PDF colors** in the PDF reader. These preferences are stored in local storage.

**外观。** 在「书架设置 → 外观」中分别预览和选择书架主题、阅读主题。两者默认跟随 DSH，也可固定为纯白、暖纸、青瓷、石墨或午夜。阅读主题适用于本机所有书籍，打开书后也可以在「阅读设置」中切换。查看彩色插图或扫描件时，可在 PDF 阅读设置中勾选「保留 PDF 原色」。这些偏好保存在当前客户端的本地存储中。

**Shelf & Organization.** Import via file picker, drag-and-drop, or folder links. Manage titles with search, sorting, custom tags, and reading statuses (`Unread`, `Reading`, `Finished`), in either cover or list view. Each entry shows the title, author and status, with a percentage while reading. Both views use the filename for a missing title and “Unnamed author” for a missing author.

**书架与整理。** 支持文件选择、拖拽或文件夹链接导入。提供搜索、排序、自定义标签与阅读状态（未读 / 正在阅读 / 已读完），可在封面与列表间切换。两种视图均显示书名、作者和阅读状态，在读时显示百分比。书架以文件名补全缺失的书名，以「未命名作者」补全缺失的作者。

**Tags.** Select **Manage tags** to search, create, rename or delete a tag. With more than three tags or on a narrow shelf, use **Filter by tag**. In **More → Tags**, choose **Selected** to review assignments. The library supports 100 tags, up to 30 per book.

**标签。** 在「管理标签」中搜索、新建、改名或删除标签。标签超过 3 个或书架较窄时，点「筛选标签」查找。打开单本书的「更多 → 标签」，点「已选」查看已勾选的标签。书库最多 100 个标签，每本书最多选 30 个。

**Menus.** In either view, open **More** to rename a book, change its tags, create an audiobook or remove it with confirmation. In the Import and More menus, use ↑ and ↓ to move, Enter to choose, or Esc to close and restore focus.

**菜单操作。** 在封面或列表中打开「更多」，可以重命名、设置标签、生成整书语音或删除书籍。删除前仍需确认。「导入书籍」和「更多」菜单支持 ↑ 和 ↓ 选择、回车执行、Esc 关闭并返回原按钮。

**Page navigation.** Move the pointer to the top to reveal the toolbar. Click the bottom page number to jump or drag the progress bar and release to seek. During EPUB pagination the jump field uses chapter pages. Once the book is measured it uses whole-book pages. Search the table of contents and press Enter to open the first match.

**翻页与定位。** 鼠标移到顶部即可唤出工具栏。点击底部页码输入目标页，或拖动进度条预览百分比，松开后跳转。EPUB 在全书分页完成前使用本章页码，完成后使用全书页码。在目录中搜索后按回车可打开第一项。本机会记住手动展开或收起目录的选择。

Use ← / →, Page Up / Page Down or Shift + Space / Space to go back and forward. In an EPUB or a single-page PDF, swipe horizontally or click the left or right margin. When a PDF is wider than the viewport, swipe to pan. Fit Width and Fit Page are in PDF reading settings.

可用 ← / →、Page Up / Page Down 或 Shift + 空格 / 空格向前后翻页。阅读 EPUB 或单页 PDF 时也可横向轻扫或点击左右页边。PDF 放大到超出可视宽度后，横滑用于平移。「适应宽度」和「适应页面」在 PDF 阅读设置中。

**Reader & Annotations.** EPUBs open in paginated single-page or adaptive spreads with a table of contents. EPUB typography follows the publication, including unencrypted, unobfuscated regular, bold and italic faces. Missing faces fall back automatically. Changing the text size preserves heading and quotation hierarchy. Choose a reading font or switch back to the publisher’s font in reading settings. PDFs support zoom and single-page or continuous views. A failed state load offers a retry that restores the saved position and bookmarks. Separate windows can add or remove bookmarks and annotations independently. Select text to copy with citation, read aloud, or apply custom highlights and underlines; bookmarks and annotations share a searchable, sortable sidebar.

**阅读与标注。** EPUB 支持单页或自适应跨页阅读和目录跳转，默认采用原书字体与排版层级，支持原书中未经加密或混淆的常规、粗体和斜体字面。缺失字面时自动回退，调字号后仍保留标题与引文层级，可在阅读设置中更换正文字体或恢复原书字体。PDF 支持缩放、单页和连续视图。读取记录失败时可重试找回进度与书签。在两个窗口中分别增删书签和标注，也会保留各自的修改。选中文本即可带出处复制、朗读或添加高亮与下划线；所有标注与书签统一汇总在可搜索、可排序的侧栏中。

In an EPUB, open **Aa → Reading settings**. Expand Typeface to search and preview fonts, detect system fonts, or choose a weight and style. Drag the sliders or use the buttons at either end to adjust text size (12–30 px), line spacing (1.20–2.50×) and side margins (8–72 px). Changes are saved for this book. **Reset layout** restores the current shelf defaults, including page layout, while keeping the reading theme and annotations.

在 EPUB 工具栏点击 **Aa** 打开「阅读设置」。展开「字体」可搜索和预览字体、检测系统字体、选择字重和字形。拖动滑块或点击两端按钮可调整字号（12–30 px）、行距（1.20–2.50 倍）和左右页边距（8–72 px）。调整会按书保存。「还原排版」会恢复当前书架默认的排版和分页布局，保留阅读主题与标注。

From 0.6.6, EPUB reading progress and new bookmarks follow the passage across font changes, window resizes, and single-page or spread layouts. Existing bookmarks still open at their saved chapter anchor or approximate position. The sidebar's position sort interleaves bookmarks and annotations in reading order.

从 0.6.6 起，EPUB 阅读进度和新建书签会跟随原文，换字体、调整窗口或切换单双页后仍能回到原处。旧书签继续按已有章节锚点或大致位置跳转。侧栏的「按位置」会把书签和标注按正文顺序混排。

**Live Read-Aloud.** Floating frosted-glass controls for play/pause, sentence stepping, speed, and voice selection. Supports offline system voices (`say` on macOS, SAPI on Windows), Edge TTS (keyless), DeepSeek TTS, OpenAI-compatible endpoints, and a local OpenAI-compatible service on your own machine, with automatic language matching by default.

**实时朗读。** 底部毛玻璃控制栏提供播放/暂停、上下句切换、语速与音色选择。支持离线系统音色（macOS `say`、Windows SAPI）、Edge 语音（免 Key）、DeepSeek 语音、OpenAI 兼容接口，以及本机自建的 OpenAI 兼容语音服务，默认按书籍语言自动匹配音色。

**Whole-Book Audio.** Render an entire book into a single audio file (`WAV` or `MP3`) in the background via the book's `More` menu. Review the character count, duration and file size before confirming. DeepSeek also shows estimated cost. Repeating the same confirmed request reuses the existing task.

**整书语音合成。** 通过书籍「更多」菜单在后台将整书合成为单个音频文件（`WAV` 或 `MP3`）。确认前可预览字数、时长与体积，选择 DeepSeek 时还会显示预计费用。重复启动同一次已确认的估算会复用已有任务。

**MOSS offline.** On macOS or Windows (x64 or ARM64), go to **Shelf settings → Read aloud → MOSS offline**. Choose ModelScope or Hugging Face, select a voice and click **Download and enable**. The download includes [MOSS-TTS-Nano](https://github.com/OpenMOSS/MOSS-TTS-Nano), the audio decoder and ONNX Runtime for CPU (about 815 MB total). The runtime comes from npmmirror for ModelScope or npm for Hugging Face. After verification and a successful test, the voice is ready for reading, selections and audiobooks. No Python, server or key required.

**MOSS 离线朗读。** 在 macOS 或 Windows（x64、ARM64）打开「书架设置 → 朗读 → MOSS 离线朗读」，选择 ModelScope 或 Hugging Face 和音色，点「下载并启用」。约 815 MB，含模型、解码器和 CPU 运行库。选择 ModelScope 时从 npmmirror 获取运行库，选择 Hugging Face 时从 npm 获取。校验和试读成功后自动启用，可离线朗读选文、正文或生成整书音频，无需 Python、服务地址或密钥。

Pause before switching sources. Completed files are verified and reused. Removing MOSS clears its files under `tts-models/` and keeps existing audiobooks. Clearing the speech cache keeps MOSS installed.

下载中可暂停换源，已通过校验的文件会复用。移除 MOSS 会清理 `tts-models/` 下的模型和运行库，保留已有有声书。清空朗读缓存不会移除模型。

**Local Speech Service.** Read aloud can call an OpenAI-compatible speech service on your own machine. Pick the Kokoro-FastAPI (`http://127.0.0.1:8880/v1`), vLLM-Omni · Qwen3-TTS (`http://127.0.0.1:8091/v1`) or Xinference · CosyVoice2 (`http://127.0.0.1:9997/v1`) preset — the addresses are examples, not fixed defaults — or choose a custom OpenAI-compatible endpoint and enter its base URL (ending in `/v1`), model and voice. Audio is cached and played as WAV or MP3, and an engine that streams raw PCM is wrapped into WAV automatically. Kokoro defaults to the Mandarin voice `zf_xiaobei`. Use Qwen3 CustomVoice for preset speakers or Base for cloning. Base needs a reference URL or an absolute path on the server under `--allowed-local-media-path`. The transcript is optional. For Kokoro and Qwen3, leave language blank to follow the book. The form reports whether the service answers, refreshes the engine’s voice list, and sends one test sentence; configure it in Read-aloud settings or on the `ui-bookshelf` row’s Configure page in DSH Plugins. Engines are yours to start: the plugin never launches or manages engine processes. The first request after an engine starts may take 10–60 seconds to load weights, so it has its own longer timeout and a timed-out first request is not retried. The cache key covers the preset, language, model and reference audio, so changing them never replays old audio.

**本地语音服务。** 朗读也可以调用你本机的 OpenAI 兼容语音服务。可选择 Kokoro-FastAPI（`http://127.0.0.1:8880/v1`）、vLLM-Omni · Qwen3-TTS（`http://127.0.0.1:8091/v1`）或 Xinference · CosyVoice2（`http://127.0.0.1:9997/v1`）预设——这些地址只是示例，不是固定默认值——也可以选择「自定义 OpenAI 兼容端点」，填写以 `/v1` 结尾的服务地址、模型与音色。音频按 WAV 或 MP3 缓存和播放，引擎若只输出裸 PCM 会自动补上 WAV 头。Kokoro 默认使用普通话音色 `zf_xiaobei`。Qwen3 的预设音色选 CustomVoice，克隆声音选 Base。Base 需填写参考音频网址或服务端绝对路径，本地文件须位于 `--allowed-local-media-path` 指定目录内，参考文本可选。Kokoro 和 Qwen3 的语言留空时跟随书籍。配置页会显示服务是否可达、可刷新引擎的音色列表，并可发送一句测试；可在书架「朗读」设置或 DSH Plugins 页 `ui-bookshelf` 行的 Configure 页配置。引擎需要自行启动：插件不会拉起或管理引擎进程。引擎启动后的首次请求可能要花 10–60 秒加载权重，因此有单独的更长超时，首次请求超时后不会自动重试。缓存按预设、语言、模型与参考音频区分，更换后不会重放旧音频。

**Page discussion.** In an EPUB, select a passage or click “Discuss this page” directly. The visible text is saved in the chosen workspace and attached to a new DSH draft as an `@file` reference. You send the question yourself. The discussion page follows DSH’s appearance and keeps the text fixed as you turn pages. Use **Aa** to adjust the text and **…** to copy it or see the source. Opening this tab yourself adds a shortcut to the conversation header.

The draft asks for an answer based on this page alone by default. You can also allow the full book, background knowledge or web search. These choices are instructions in the page file. With a preset workspace, the preview is skipped and you can set its scope under Shelf settings → General.

**页面讨论。** 在 EPUB 中点击「讨论此页」，也可以先选中一段文字。可见原文会存入工作区，以 `@file` 引用放入新对话草稿，由你输入问题并发送。讨论页跟随 DSH 外观，保留发起时的原文和高亮选区。点 **Aa** 调整排版，点 **…** 复制原文或查看来源。手动打开过讨论页后，对话右上角会出现快捷入口。

默认只依据本页回答。可按需勾选查阅全书、补充背景知识或联网查询，选择会写入页面文件作为回答指引。指定默认工作区后会跳过预览，可在「书架设置 → 通用」中调整该工作区的回答范围。

**Apple Books.** On macOS, Apple Books links local EPUB and PDF files directly to the shelf.\
在 macOS 上，可通过 Apple Books 将本地 EPUB 和 PDF 链接至书架。

## Data & Privacy / 数据与隐私

Since 0.6.4, bookshelf HTTP routes require DSH Connection to admit the caller before any operation. This protects book files, reading state, and configured speech services with DSH's Host/Origin and authentication checks.

从 0.6.4 起，书架的 HTTP 路由在处理请求前统一通过 DSH Connection 准入，使用 DSH 的 Host、Origin 和身份检查保护书籍文件、阅读状态与已配置的语音服务。

The shelf stores its data in `$DSH_HOME/bookshelf`. From 0.7.0, each book’s progress, bookmarks, annotations and reading settings live in `states/<book-id>.json`. Existing books read their record from `state.json` until the next successful save for that book. Include both `states/` and `state.json` when backing up an upgraded library.

书架数据位于 `$DSH_HOME/bookshelf`。从 0.7.0 起，每本书的进度、书签、标注和阅读设置保存在 `states/<书籍 ID>.json`。升级后，已有书籍继续从 `state.json` 读取记录，直到该书首次成功保存。备份升级后的书库时，请同时保留 `states/` 和 `state.json`。

`library.json` contains the book index and `tags.json` contains the tags. Speech settings live in `tts.json`, and keys in `tts-secrets.json` (mode `0600`, write-only in the UI). You can also supply keys through `DEEPSEEK_API_KEY` or `BOOKSHELF_TTS_OPENAI_KEY`. `tts-cache/` holds up to 512 MB of sentence audio. Temporary audio in `tts-scratch/` expires after ten minutes.

`library.json` 保存书籍目录，`tags.json` 保存标签。语音设置保存在 `tts.json`，密钥保存在 `tts-secrets.json`（权限 `0600`，界面仅支持写入）。也可通过 `DEEPSEEK_API_KEY` 或 `BOOKSHELF_TTS_OPENAI_KEY` 提供密钥。`tts-cache/` 最多缓存 512 MB 的逐句音频，`tts-scratch/` 中的临时音频在十分钟后过期。

On macOS and Windows, use Shelf settings → Read Aloud to choose separate folders for whole-book audio and the sentence cache. The shelf creates `BookBerth Audiobooks` and `BookBerth Cache` inside the selected locations. Changes apply immediately to new jobs. Existing files stay in place. Keep the original drive connected to play older books. Clearing the cache only removes cached sentences from the current location.

在 macOS 和 Windows 上，打开「书架设置 → 朗读」，分别为有声书和逐句缓存选择文件夹。书架会在所选位置创建 `BookBerth Audiobooks` 和 `BookBerth Cache` 子目录。更改立即生效，已有文件和正在生成的有声书保留在原位置。播放原有有声书时请连接对应磁盘。「清空缓存」只清理当前目录中的逐句缓存。

Reading, annotations, Apple Books indexing, and system voices run completely offline. Cloud TTS providers receive text only when invoked. A local speech service stays on your machine: it receives the sentence being read and the reference audio path you configured, and the plugin never uploads your library. Deleting a book from the shelf never touches original source files.

阅读、标注、Apple Books 索引与系统音色完全离线运行；云端语音服务仅在调用时接收对应文本。本地语音服务完全在你自己的机器上运行：它只接收正在朗读的句子和你填写的参考音频路径，插件不会上传书库。从书架删除书籍绝不会影响原始文件。

## Development / 开发

```sh
node scripts/run-checks.mjs all          # syntax + unit/API + browser regressions
node tests/run-browser.mjs tts-playback  # one suite
node tests/run-browser.mjs --group a     # one suite group (a, b or c)
node tests/run-browser.mjs --list-groups # group names and their suites
```

Requires Chrome and local React UMD fixtures; automated tests never contact external TTS endpoints. CI keeps the syntax and unit gate in `test.yml` and runs the browser suites in the separate `browser.yml` workflow, where each group can be re-run on its own. See the [development guide](docs/DEVELOPMENT.md) for local installation, validation, and releases.

测试需 Chrome 与本地 React UMD 依赖，自动化测试不请求外部语音服务。CI 在 `test.yml` 中运行语法与单元门禁，浏览器套件由独立的 `browser.yml` 按套件组执行、可单独重跑。本地安装、验收和发布流程见[开发文档](docs/DEVELOPMENT.md)。

## License / 许可

MIT.
