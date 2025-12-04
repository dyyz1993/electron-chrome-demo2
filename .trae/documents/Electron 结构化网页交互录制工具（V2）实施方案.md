## 概述与目标
- 目标：基于 Electron 构建结构化网页交互录制工具，输出可被大模型稳定消费的标准化 JSON；以精准选择器与 CDP 原生元数据提升流程识别准确度。
- 范围：
  - 仅 V2：系统级框选 + 网页交互录制 + 精准 DOM 选择（快捷键/按钮）+ 批量选择（含自动滚动加载）+ 可视区判断；统一 `selectedElements` 结构。
  - 输出策略：仅生成 V2 标准化 JSON（不含 V1 降级/兼容路径）。


## 系统架构
- 主进程：窗口与 `webContents.debugger`（CDP）管理；`globalShortcut`；数据归档与导出；故障恢复。
- 渲染进程（面板）：录制控制、选择器输入与验证（V2）、批量选择控制（V2）、系统框选覆盖层、元素列表与预览。
- 预加载脚本：页面内 outline 注入、点击/键盘桥接、`ipc` 通道协同。
- CDP 域：`Page`/`DOM`/`Input`/`Runtime`/`Overlay`；采集导航/点击/输入/滚动、解析 DOM、可视区度量与截图。

## 数据模型与导出
- 会话：`RecordingMeta(sessionId, startTimestamp, endTimestamp, electronWebContentsId, browserContextId, exportTimestamp)`。
- 页面：`PageRecord(pageId, pageUrl, navigationHistory[], interactions[], selectedElements[])`。
- 交互：`Interaction(interactionId, cdpEventType, timestamp, targetElement{selector, elementId, boundingBox, attributes}, operationParams)`。
- 选择（V2 统一）：`Selection(selectionId, selectionType, systemSelectionBox?, domSelectTrigger?, batchSelectRule?, elementsInSelection[], elementSortRule, duplicateRule)`；元素含 `elementVisibility` 与截图。
- 导出：原样输出 V2 标准结构（含 `selectionType/domSelectTrigger/batchSelectRule/elementsInSelection/elementVisibility`）。

## 交互采集与选择流程
- 录制控制：启动时附加 CDP，记录 `recordingMeta`；顶部红框/徽标提示；停止时汇总并导出。
- 网页交互：订阅导航、点击、输入、滚动；填充 `interactions` 与 `operationParams`；`targetElement` 附精准选择器与原生属性。
- 系统级框选：`Command+Shift+S` 进入框选；绘制矩形；屏幕→页面坐标映射；筛选“完整包含”的元素；展示 `outline`。
- 精准 DOM 选择（V2）：
  - 快捷键：`Command+Click` 选中任意元素（必要时滚动到可视区）。
  - 面板按钮：输入选择器执行 `DOM.querySelector`；验证唯一性（计数=1）。
- 批量选择（V2）：
  - 选择器验证：显示匹配计数与候选 `data-*` 建议。
  - 自动滚动加载：500ms/屏节流；元素数量无增长达 3 次则停止；`querySelectorAll` 获取完整节点；过滤空项。
  - 去重：父元素优先（`parentFirst`）；排序：勾选超 10 条按时间倒序，批量按 DOM 顺序。
- 可视区判断（V2）：`DOM.getLayoutMetrics` + `DOM.getBoxModel` 比较，标记 `visible|invisible`。
- 截图：对不可视元素先 `Page.scrollIntoViewIfNeeded` 后 `Page.captureScreenshot({clip})`；仅本地保存；导出数据不含敏感信息。

## 精准选择器生成
- 优先级：`data-* > id > class`；必要时拼接父级关键特征（父级 `data-*`/`id`）。
- 禁止：易变 DOM Path（如 `nth-child`）与动态 class。
- 唯一性校验：`querySelectorAll` 计数为 1 即通过；否则逐层向上拼接并重试。

## 性能与稳定性
- 录制过程 CPU ≤ 30%；滚动/点击事件节流与合并。
- 批量选择 100+ 元素 CPU ≤ 40%；截图并发队列限流；滚动加载节流。
- 会话断开：自动缓存 + 指数退避重连；恢复订阅域与状态；导出前做一致性校验。
- 导航错误：如页面返回 404（活动失效），记录导航错误并保留已采集数据。

## 安全与隐私
- 截图仅本地保存；导出不含 Cookie/Token；过滤敏感属性。
- 进程通信最小化字段；文件导出加权限提示与路径选择。

## UI/UX（ASCII 布局）
```
+----------------------------------------------------------------------------------+
| [REC ●] Session: cdp-session-xxxx  | Start | Stop | Schema: v2 | ⌘Shift+S |
+----------------------+-----------------------------------------------------------+
| 侧边面板             |                                                           |
| +------------------+ |  网页视图（webContents）                                 |
| | 录制              | |  -----------------------------------------------------  |
| | 选择              | |  | overlay: 框选矩形 / 元素 outline                  |  |
| | 导出              | |  |                                                   |  |
| +------------------+ |  |                                                   |  |
| | 选择器验证       | |  |                                                   |  |
| | [input: CSS/QS ] | |  -----------------------------------------------------  |
| | [验证] [精准选择] | |                                                           |
| | 批量选择         | |                                                           |
| | [selector input] | |                                                           |
| | [自动滚动加载 □] | |                                                           |
| | [执行批量选择]   | |                                                           |
| +------------------+ |                                                           |
| | 元素列表         | |                                                           |
| | [缩略图][选择器] | |                                                           |
| | [可视区标识] [✓] | |                                                           |
| | ...              | |                                                           |
| +------------------+ |                                                           |
+----------------------+-----------------------------------------------------------+
| Hint: ⌘Click 精准选择  |  勾选超10条按时间倒序  |  批量选择按 DOM 顺序           |
+----------------------------------------------------------------------------------+
```
- 交互说明：
  - 顶部栏显示会话与快捷键；显示导出 Schema：V2。
  - 侧边面板分区：录制控制、选择器验证/精准选择、批量选择、元素列表（缩略图/选择器/可视区/勾选）。
  - 网页视图展示覆盖层（框选矩形与 outline）。

## 行为按钮与通信流程（V2 全量）
- 通信通道：
  - 渲染→主进程：`ipcRenderer.invoke(channel, payload)` 或 `ipcRenderer.send(channel, payload)`；主进程接收 `ipcMain.handle/on`。
  - 主进程→渲染：`webContents.send(channel, payload)`。
  - 主进程→CDP：`webContents.debugger.sendCommand(domain.method, params)`。
  - 渲染→页面：预加载脚本通过 `contextBridge.exposeInMainWorld('recorder', ...)` 提供 API；页面使用 `window.recorder.*` 与渲染交互；必要时使用 `Overlay` 域高亮。

- 录制按钮（Start/Stop）
  - Start 触发：渲染点击“Start”或快捷键；`ipcRenderer.invoke('recording:start')`。
  - 主进程动作：附加 `debugger`，订阅 `Page/DOM/Input/Runtime/Overlay`；记录 `recordingMeta.startTimestamp`；创建页面缓存。
  - 主→渲染：`webContents.send('recording:started', recordingMeta)`；顶部红框状态更新。
  - 产物：`recordingMeta` 初始化、`pages[]` 创建当前页面条目。
  - Stop 触发：`ipcRenderer.invoke('recording:stop')`。
  - 主进程动作：记录 `endTimestamp`，停止事件采集；做缓存落盘前校验。
  - 主→渲染：`webContents.send('recording:stopped', {endTimestamp})`。
  - 产物：完整的会话与页面缓存，待导出。

- 系统框选（进入/绘制/完成）
  - 进入框选：渲染点击“系统框选”或 `⌘Shift+S`；`ipcRenderer.send('selection:systemBox:start')`。
  - 渲染动作：在网页视图上方启用透明覆盖层，十字光标；`webview.setIgnoreMouseEvents(true, {forward:false})` 禁止页面原生交互，仅接收覆盖层的鼠标事件。
  - 绘制矩形：覆盖层记录起止坐标（屏幕坐标），结束后发送 `ipcRenderer.invoke('selection:systemBox:finish', {box})`。
  - 主进程动作：将屏幕坐标映射为页面坐标；通过 CDP 获取候选元素（限定容器后 `DOM.querySelectorAll`），筛选 `boundingBox` 被矩形“完整包含”的元素；生成精准选择器；计算 `elementVisibility`；必要时调用 `Page.captureScreenshot` 裁剪。
  - 主→渲染：`webContents.send('selection:update', selectionRecord)`；渲染列表更新并在页面中用 `Overlay.highlightNode` 展示 outline。
  - 产物：`Selection{selectionType:'systemBox', systemSelectionBox, elementsInSelection[], elementSortRule:'timeDesc', duplicateRule:'parentFirst'}`。

- 精准 DOM 选择（快捷键/按钮）
  - 快捷键：用户在页面按 `⌘Click`；预加载脚本监听 `mousedown`（`metaKey` 为真），定位目标元素句柄；`window.recorder.domPick({backendNodeId|selectors})` → 渲染。
  - 渲染→主：`ipcRenderer.invoke('selection:domSelect:pick', {hint})`。
  - 主进程动作：`DOM.resolveNode` 获得 `nodeId`；可选 `Page.scrollIntoViewIfNeeded`；生成精准选择器与 `elementVisibility`；截图裁剪；保存选择记录。
  - 面板按钮：输入选择器后点击“精准选择”；渲染发送 `ipcRenderer.invoke('selection:domSelect:execute', {selector})`；主进程使用 `DOM.querySelector` 定位元素并走同流程。
  - 主→渲染：`webContents.send('selection:update', selectionRecord)`。
  - 产物：`Selection{selectionType:'domSelect', domSelectTrigger{triggerType,shortcutKey,targetElementPosition}, elementsInSelection:[...]}。

- 选择器验证（计数与建议）
  - 渲染→主：`ipcRenderer.invoke('selector:validate', {selector, scope})`。
  - 主进程动作：`DOM.querySelectorAll` 计数；抽取样本节点的 `data-*`/`id`；生成建议（提高唯一性）。
  - 主→渲染：`webContents.send('selector:validate:result', {count, examples, suggestedAttributes})`。
  - 产物：验证结果对象，用于面板提示与引导修正。

- 批量选择（含自动滚动加载）
  - 渲染→主：`ipcRenderer.invoke('selection:batchSelect:start', {batchSelector, selectAll, scrollToLoad})`。
  - 主进程动作：
    - 如需滚动加载：以 500ms/屏触发滚动（`Input.synthesizeScrollGesture` 或执行页面脚本），监测元素数量增长，最多 3 次无增长即停止。
    - 执行 `DOM.querySelectorAll(batchSelector)` 获取完整节点；过滤未加载/空元素；父元素优先去重；按 DOM 顺序排列。
    - 生成 `Selection` 与截图（限流队列）。
  - 主→渲染：`webContents.send('selection:update', selectionRecord)`。
  - 产物：`Selection{selectionType:'batchSelect', batchSelectRule, elementsInSelection[], duplicateRule:'parentFirst'}`。

- 元素勾选/取消（列表项）
  - 渲染动作：点击列表项切换勾选；`ipcRenderer.send('selection:toggle', {selectionId, elementId, isSelected})`。
  - 主进程动作：更新选择缓存；调用 `Overlay` 或页面脚本更新 outline（选中显示，取消移除）。
  - 主→渲染：同步状态 `webContents.send('selection:toggled', {selectionId, elementId, isSelected})`。
  - 产物：更新后的 `elementsInSelection[].isSelected` 状态与可视化反馈。

- 数据导出（JSON）
  - 渲染→主：`ipcRenderer.invoke('export:json', {filePath?})`。
  - 主进程动作：汇总 `recordingMeta/pages[]`，输出 V2 Schema；写入磁盘文件 `recording_${sessionId}_${exportTimestamp}.json`。
  - 主→渲染：`webContents.send('export:done', {filePath, bytes})`。
  - 产物：V2 标准化 JSON 文件；不含敏感信息。

- 页面导航与错误处理（非按钮但重要）
  - 主进程订阅 `Page.frameNavigated` 等事件，发送 `webContents.send('page:navigation', nav)`；在 404 或错误页时追加状态字段。
  - 产物：`navigationHistory[]` 与错误标记，确保流程完整可回放。

## 测试与验收（真实场景）
- 场景：唯品会“连衣裙”搜索。
  - 步骤：访问首页→输入关键词→搜索→滚动列表→（V2）批量选择 `[data-container='goods-list'] > .goods-card`（勾选自动滚动加载）→进入详情页→`⌘Click` 精准选择图片→停止录制→导出。
- 断言：
    - 导航/输入/滚动事件完整记录（含 `operationParams`）。
    - 批量选择元素含 `elementVisibility` 与 DOM 顺序；父元素优先去重；截图裁剪正常。
    - 导出 JSON 满足 V2 Schema，字段与示例一致；404 时保留错误记录与有效数据。

## 里程碑
- P1：录制控制/交互采集/系统框选/导出与性能优化（纳入 V2 基线）。
- P2：精准 DOM 选择与选择器验证；可视化增强。
- P3：批量选择与自动滚动加载；可视区判断、去重与排序细化。
- P4：稳定性与错误处理完善；验收用例与使用文档（函数级注释覆盖）。
