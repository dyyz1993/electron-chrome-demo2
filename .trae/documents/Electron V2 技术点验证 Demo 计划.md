## 目标
- 基于现有 Electron + TS 项目，按《V2 实施方案》逐项拆解技术点，为每个技术点提供一个可运行的 Demo，用真实网页作为数据源进行端到端验证。
- 每个 Demo 均包含函数级注释、运行脚本、验收标准与输出产物；最终形成验证报告文档。

## 目录结构
- `demo/`
  - `01-cdp-attach/`
  - `02-preload-bridge/`
  - `03-system-selection-overlay/`
  - `04-dom-pick-shortcut/`
  - `05-dom-select-input/`
  - `06-selector-strategy-validate/`
  - `07-batch-select-scroll-load/`
  - `08-viewport-visibility/`
  - `09-screenshot-capture-clip/`
  - `10-recording-start-stop-ipc/`
  - `11-navigation-error-handling/`
  - `12-performance-throttle/`
  - `13-stability-reconnect/`
  - `14-export-json-v2/`
- `documents/`
  - `V2 技术点验证报告.md`

## Demo 列表与验收标准
1. CDP 附加与域订阅（01-cdp-attach）
- 目标：通过 `webContents.debugger` 附加并订阅 `Page/DOM/Input/Runtime/Overlay` 关键事件。
- 关键 API：`debugger.attach('1.3')`、`debugger.sendCommand`、`debugger.on('message')`。
- 数据 case：访问 `https://www.wikipedia.org`，捕获 `Page.frameNavigated`、`Runtime.consoleAPICalled`。
- 验收：能稳定收到导航与控制台事件，断开后可重新 attach。
- 产物：事件日志 JSON 文件（本地）。

2. 预加载桥接与键鼠监听（02-preload-bridge）
- 目标：在 `preload` 通过 `contextBridge` 暴露安全 API，并监听 `mousedown/keydown`。
- 关键 API：`contextBridge.exposeInMainWorld`、`ipcRenderer.invoke/send`。
- 数据 case：在 `https://news.ycombinator.com` 页面监听 `metaKey` 点击事件并回传坐标。
- 验收：点击事件被渲染进程接收并透传到主进程；安全上下文不泄露 Node。

3. 系统级框选覆盖层（03-system-selection-overlay）
- 目标：渲染层开启透明覆盖层，绘制矩形，禁止原页面交互，主进程进行元素筛选。
- 关键 API：渲染 `canvas`/`div overlay`、`webview.setIgnoreMouseEvents`、CDP `DOM.querySelectorAll`。
- 数据 case：在 `https://news.ycombinator.com` 框选一块区域，筛选完全包含的 `a.titlelink`。
- 验收：框选坐标映射正确，得到元素列表与 outline 高亮。

4. 精准 DOM 选择（快捷键 ⌘Click）（04-dom-pick-shortcut）
- 目标：预加载检测 `⌘Click`，主进程 `DOM.resolveNode` 获取节点，生成选择器与可视区。
- 关键 API：`DOM.resolveNode`、`Page.scrollIntoViewIfNeeded`。
- 数据 case：在维基首页点击语言卡片，生成稳定选择器（优先 `data-*`/`id`）。
- 验收：能生成唯一选择器并通过校验计数=1。

5. 精准 DOM 选择（面板输入）（05-dom-select-input）
- 目标：渲染面板输入选择器，经主进程执行 `DOM.querySelector` 定位单一元素。
- 关键 API：`DOM.querySelector`、唯一性校验。
- 数据 case：`https://developer.mozilla.org/zh-CN/` 搜索栏选择器验证。
- 验收：输入选择器后返回匹配计数=1，否则给出建议。

6. 选择器生成策略与验证（06-selector-strategy-validate）
- 目标：实现 `data-* > id > class` 的优先级策略，必要时拼接父级关键特征。
- 关键 API：页面采样 `attributes`，自定义策略函数。
- 数据 case：唯品会搜索结果页商品卡片，优先使用 `data-*`。
- 验收：生成的选择器在页面中唯一，通过 `querySelectorAll`=1。

7. 批量选择 + 自动滚动加载（07-batch-select-scroll-load）
- 目标：循环滚动加载（500ms/屏节流），直到元素数量 3 次不增长，收集完整节点。
- 关键 API：`Input.synthesizeScrollGesture` 或注入脚本滚动、`DOM.querySelectorAll`。
- 数据 case：唯品会“连衣裙”搜索列表批量抓取 `.goods-card`。
- 验收：元素列表完整、父元素优先去重、按 DOM 顺序排序。

8. 可视区判断（08-viewport-visibility）
- 目标：使用 `DOM.getLayoutMetrics` + `DOM.getBoxModel` 标记 `visible|invisible`。
- 关键 API：上述两个 CDP 方法。
- 数据 case：维基或 MDN 长页面下方元素的可视状态判断。
- 验收：上/下屏元素状态判断与滚动后状态变化一致。

9. 截图裁剪（09-screenshot-capture-clip）
- 目标：对不可视元素先滚动到可视区后截取 `clip` 并本地保存。
- 关键 API：`Page.scrollIntoViewIfNeeded`、`Page.captureScreenshot({clip})`。
- 数据 case：唯品会商品缩略图裁剪保存为本地 PNG；导出不含敏感信息。
- 验收：生成清晰裁剪图，文件存在且大小合理（非 0 字节）。

10. 录制控制与 IPC（10-recording-start-stop-ipc）
- 目标：Start/Stop 控制录制，元数据初始化与结束时汇总缓存。
- 关键 API：`ipcRenderer.invoke('recording:start'|'recording:stop')`、主进程 `webContents.send`。
- 数据 case：在任一目标页开始录制、滚动/点击、停止后看到完整 `recordingMeta/pages[]`。
- 验收：事件完整记录且导出前缓存一致性校验通过。

11. 导航与错误处理（11-navigation-error-handling）
- 目标：订阅导航事件，在 404 或错误页时记录错误并保留已有数据。
- 关键 API：`Page.frameNavigated`、状态字段标记。
- 数据 case：访问一个故意返回 404 的 URL。
- 验收：`navigationHistory[]` 含错误标记，已采集数据不丢失。

12. 性能与节流（12-performance-throttle）
- 目标：滚动/点击节流与合并，录制 CPU ≤ 30%，批量选择 100+ 元素 CPU ≤ 40%。
- 关键 API：自定义节流、`process.getCPUUsage()` 采样或统计窗口（替代方案）。
- 数据 case：批量选择流程下记录 CPU 采样曲线。
- 验收：指标满足阈值并形成图表（以真实采样数据）。

13. 稳定性与断线恢复（13-stability-reconnect）
- 目标：会话断开缓存 + 指数退避重连，恢复订阅域与状态。
- 关键 API：`debugger.detach()` → 重连 + 状态重建。
- 数据 case：人为触发 detach，观察自动重连与继续采集。
- 验收：缓存未丢失，重连后能继续接收事件。

14. 数据导出（14-export-json-v2）
- 目标：按 V2 Schema 输出 `RecordingMeta/PageRecord/Interaction/Selection`，过滤敏感属性。
- 关键 API：文件写入、字段校验、大小与字段数统计。
- 数据 case：唯品会用例完整录制并导出。
- 验收：JSON 字段与示例一致、可回放性满足要求。

## 运行与脚本
- 每个 Demo 提供：`npm run demo:<id>` 启动命令；必要的 `.env`（不含敏感信息）。
- 统一脚本：`npm run demos:list`、`npm run demos:all`（顺序执行并生成报告）。

## 输出文档
- `documents/V2 技术点验证报告.md`
  - 每个 Demo：目标、步骤、真实网页与选择器、运行截图/CPU 采样图、成功/失败结论与原因。
  - 汇总结论：覆盖率与风险项。

## 风险与准备
- 目标站点可能改版导致选择器变化：提供快速修复入口与建议生成器。
- 网络波动：准备重试逻辑与站点备选（维基/MDN/新闻站）。
- 截图与导出：仅本地保存；敏感信息过滤。

## 开发约定
- 代码全部包含函数级注释；Mac 环境优化快捷键；不使用模拟数据；使用真实页面进行验证。

请确认以上计划，我将据此创建 `demo/` 目录与所有 Demo 代码、脚本，并生成验证报告文档。