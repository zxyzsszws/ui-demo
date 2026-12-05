# 会话交接：矢量编辑器第二轮需求

> 写于 2026-12-05。上一会话已完成 18 个任务的初版实现并建立了 AOCI 认知。
> 本文档记录**本轮新增需求的进展、未完成项和下一步**，供新会话接手。

---

## 一、本轮需求（用户原话，四条）

1. **直线功能与需求不一致**：要的是"从一个图形能连到另一个图形"，不是自由直线。
2. **图形中应该是能添加文字的**。
3. **钢笔功能的使用体验很奇怪**。
4. **不确定是否做了图形扩展接口**，后面可能要加新图形，否则扩展会变复杂。

后续补充确认：

- 需求 3 的具体症状：**"我画的位置与实际显示的位置在距离上存在一定的偏差"**。
- 追加需求：**SVG 画板应该是无限大的画板，支持鼠标放大缩小，随意移动。**

## 二、已确认的设计决策

### 需求 1 — 图形间连线（用户选了方案 A）

**吸附连线**，不复用 `line`：

- 新增节点类型 `connector`，两端各存 `{ nodeId, side }`（side = 上/右/下/左，取边中点）或自由坐标。
- 连线几何**派生**，不直接存：图形移动/缩放/旋转后端点重算；连线不能整体拖动，只能拖端点改绑。
- 创建方式：悬停图形显示 4 个锚点，从锚点拖到另一个图形即绑定（落点取最近边）；拖到空白处则该端留空。
- 我的决定（用户未反对）：绑定的图形被删除时连线一并删除；默认无箭头，属性面板给"无/终点/两端"三档。

### 需求 2 — 图形内嵌文字（用户选了方案 A）

- 图形节点上加 `label` 字段（内容 + 字号 + 颜色），画在图形中央，默认居中。
- 双击图形进入编辑，复用现有 `TextEditor` 浮层，实时写回，一个事务一帧撤销。
- 点击图形任何位置都选中图形，文字不接收点击事件。
- 文字超出宽度时在图形内换行，图形尺寸不变；超出高度裁掉（可改）。文字颜色按与填充的对比取白/黑。

### 需求 4 — 图形类型扩展接口

四项需求里**先做这一项**，让连线（1）和内嵌文字（2）成为它的第一批使用者，避免再各写一套 switch。

### 需求 3 — 钢笔坐标偏差（**本轮实际开工的部分**）

已定位根因并修复，详见第四节。

---

## 三、当前代码状态（磁盘真实状态）

**分支**: `claude`（新会话创建，本轮所有提交都在这条分支上）

已提交：
- `e266f6d` chore(aoci) — AOCI 认知索引与 Agent 集成
- `800b1fc` fix(pen) — 钢笔坐标修复
- `245ba8e` docs — 第二轮交接文档
- `0d5855f` refactor(model) — 节点类型注册表（扩展接口）
- `80651d1` feat(model) — 连线节点与派生几何
- `f3b2716` feat(tools) — 连线工具与箭头样式

**需求 4（扩展接口）、需求 1（连线）、需求 2（内嵌文字）、追加需求（无限画板）、需求 3 的剩余部分均已完成**，见第九节。

## 四、已完成：钢笔坐标偏差修复

### 根因（已确认，非猜测）

`PathNode.points` 在整个模型里是**相对节点框左上角的局部坐标**：

- `ShapeNode.tsx` 把节点画在 `translate(node.x node.y)` 里；
- `exportSvg.ts` 导出时 `p.x + node.x` 还原世界坐标；
- `line` 节点也是这么存的（`shapeTool.ts`）。

但钢笔把**世界坐标**直接写进了 `points`，同时把 `node.x/y` 设成锚点最小值。渲染时两者相加，每个锚点多偏移一个 `(node.x, node.y)`：

```
点 (100,100) → points[0]=(100,100), node.x=100
渲染 translate(100,100) + M 100 100 → 显示在 (200,200)
偏差 = 第一次点击的位置
```

`pathEdit.ts` 的 `moveAnchor` / `moveHandle` / `insertAnchorAt` 有同一个错误。

### 修复方式

新增 [src/editor/model/pathBox.ts](src/editor/model/pathBox.ts)：

- `fitPathBox(box, worldPoints, rotation)` —— 输入世界坐标锚点，返回收紧后的节点框 + 框相对坐标的锚点。
- 关键约束：节点变换是 `translate(x y) rotate(θ, w/2, h/2)`，**旋转支点是框中心**。收紧框会移动中心，所以必须在节点自身的未旋转局部坐标系里收紧，再反解新原点。θ=0 时退化为普通平移。
- 旋转路径若用世界坐标收紧，整条路径会在画布上转走——已由测试覆盖。

两个调用点都改为"内部用世界坐标、写回时经 `fitPathBox` 换算"：

- [src/editor/tools/penTool.ts](src/editor/tools/penTool.ts)：`points()` 读世界坐标，`writePoints()` 写回时换算。
- [src/editor/tools/pathEdit.ts](src/editor/tools/pathEdit.ts)：`edit()` 进入时把锚点（含旋转）转世界坐标，返回后换算；`insertAnchorAt` 的最近点搜索也在世界空间。

### 测试（33 个全部通过，typecheck 干净）

- 新增 [src/editor/model/pathBox.test.ts](src/editor/model/pathBox.test.ts) —— 4 个用例。
- 新增 [src/editor/render/Canvas.pen.test.tsx](src/editor/render/Canvas.pen.test.tsx) —— 4 个用例，**真实画布 + 真实 pointer 事件**，断言渲染出的 `d` 与 `transform`，含平移缩放场景。
- 扩充 [src/editor/tools/penTool.test.ts](src/editor/tools/penTool.test.ts) —— 新增 3 个用例（点哪画哪、框贴紧锚点、手柄相对锚点）。
- 扩充 [src/editor/tools/pathEdit.test.ts](src/editor/tools/pathEdit.test.ts) —— 新增 4 个用例，含**旋转路径**用例。

**踩过的坑**：`Canvas.pen.test.tsx` 里直接 `dispatchEvent` 不包 `act()` 会读到未刷新的 DOM，表现为"the pen drew no path"。用 `act()` 包裹后即通过——这是脚手架问题，不是产品 bug。

### 尚未完成

- **全量测试已确认通过**：`npx vitest run` → 43 个文件 / 432 个测试全绿，两次独立运行结果一致。
- `npx tsc -b` 类型检查干净。
- 本次修复**未提交**（建议单独提交为 `fix(pen): anchors land where the pointer clicked`）。

## 五、其余三项需求（已完成）

### 1. 图形间连线 `connector` — 已完成

- `model/types.ts`：`ConnectorNode`、`ConnectorEnd`、`ArrowHead`。
- `model/connector.ts`：端点求解（绑定边中点，跟随图形旋转）、最近边、箭头几何。
- `model/nodeKinds.ts`：kind 注册表，`connector` 是其中一项。
- `render/nodeRenderers.tsx` / `ShapeNode.tsx`：`ConnectorShape` + `ConnectorNodeView`（唯一需要 document 的叶子）。
- `tools/connectorTool.ts`：从图形拖到图形，落点取最近边；同一图形不建线。
- `store/documentStore.ts`：`syncConnectorBounds` 每次 mutate 同步派生包围盒。
- `io/exportSvg.ts`：导出连线与箭头。
- 删除绑定图形时连线级联删除。

### 2. 图形内嵌文字 `label` — 已完成

- `model/types.ts`：`BaseNode.label?: TextLabel`（内容 + 字号 + 颜色，`color: 'auto'` 按填充取黑/白）。
- `model/label.ts`：`labelLines`（按空格换行，超长单词按字符断开）、`labelBox`、`labelLayout`（画布/编辑器/导出共用）、`labelColorFor`（亮度对比）。
- `model/nodeKinds.ts`：`labelable` 标志，`isLabelable()`；text 和 connector 为 false。
- `render/nodeRenderers.tsx`：`NodeLabel` 在节点本地坐标系居中绘制，`pointerEvents="none"`，继承的 stroke 被清成 none。
- `render/TextEditor.tsx`：同一个编辑器同时编辑 text 节点和图形 label；编辑 label 时不改图形尺寸。
- `render/Canvas.tsx`：双击任意可承载文字的图形进入 label 编辑。
- `panels/PropertiesPanel.tsx`：「内嵌文字」区块：文字、字号、颜色、自动配色。
- `io/exportSvg.ts` + `nodeKinds.nodeLabelSvg`：导出 `<text>`，带与图形相同的 rotate 变换，转义文本。
- `store/pruneStores.ts`：editingTextId 对可编辑文字的图形保持有效。

### 3. 图形类型扩展接口 — 已完成

`model/nodeKinds.ts` 的 `NODE_KINDS` 是唯一注册表：`create` / `element` / `labelable` / `geometryAttrs` / `content` / `scaleExtras`。
`render/nodeRenderers.tsx` 的 `RENDERERS: Record<Exclude<LeafType,'connector'>, ...>` 用类型强制新 kind 必须有渲染器。

### 4. 无限画板：缩放与平移 — 已完成

- **滚轮缩放**：`render/wheelZoom.ts`，以光标为锚点，普通滚轮与触控板捏合（ctrl+wheel）两档速率，仅垂直 delta 触发缩放，钳制 0.02–64。
- **平移**：新增 `tools/handTool.ts` 并在 `Canvas.tsx` 注册；空格（`useKeyboard` 已切 hand）+ 左键拖拽可平移。
- **中键拖拽平移**：任意工具下都可，不切换工具、不改选择。
- **无限画布视觉**：新增 `render/Grid.tsx` 点阵背景，随视口平移、随缩放阶梯加密，永不截断内容；`--grid-dot` 令牌。
- **页面不跟着滚**：宿主 div 上挂非被动 `wheel` 监听器阻止默认行为（React 的 onWheel 是被动的）。

---

## 六、交接前的核对清单

1. **全量测试**：已通过（43 文件 / 432 测试），无需重跑，除非又改了代码。
2. **类型检查**：`npx tsc -b` 当前干净。
3. **AOCI**：本会话经历过 context compaction，新会话若继续业务工作，按 `AGENTS.md` 必须先做一次完整 `aoci_overview`（带 `refresh_reasons=["context_compaction"]` 和新的 `refresh_event_id`），完成 Attestation 后再开工。
4. **提交策略**：按需求拆分提交（见第十节）。
5. **实现顺序**：已按 扩展接口（需求 4）→ 连线（需求 1）→ 内嵌文字（需求 2）→ 无限画板（追加需求）→ 钢笔体验优化（需求 3 剩余部分）全部完成。

## 七、需求 3 的剩余部分（体验，非坐标）

坐标偏差已修。用户说"体验很奇怪"，还提到过：没有预览线、画完自动切回选择工具、画完不能再接着画。**这三项已全部处理**：

- **预览线**：`uiStore.penPreview` 记录"最后一个锚点 → 光标"的橡皮筋线段，`Canvas.tsx` 的 `PenPreview` 用虚线画出，并在光标处画一个圆点。拖手柄时不显示。
- **画完留在钢笔**：`finish()` 不再切回选择工具，画完一条路径后可以直接接着画下一条。测试覆盖了连续画两条。
- **键盘不生效（真实 bug）**：`useKeyboard` 之前只把按键解析成命令，**从没把按键交给当前工具的 `onKeyDown`**，所以钢笔的 Enter / Esc / Backspace 在真实应用里全部失效。已修复：工具先看按键，未消费才走命令解析。`useKeyboard.test.tsx` 有回归测试。
- **画完不能再接着画**：同上，`finish()` 不再切换工具。

## 八、关键文件索引

| 关注点 | 文件 |
|---|---|
| 文档模型 | `src/editor/model/types.ts` |
| **节点 kind 注册表（扩展接口）** | `src/editor/model/nodeKinds.ts` |
| 路径几何 | `src/editor/model/bezier.ts` |
| 路径坐标换算 | `src/editor/model/pathBox.ts` |
| **内嵌文字几何/换行/配色** | `src/editor/model/label.ts` |
| 连线几何 | `src/editor/model/connector.ts` |
| 钢笔 | `src/editor/tools/penTool.ts` |
| 连线工具 | `src/editor/tools/connectorTool.ts` |
| **平移工具** | `src/editor/tools/handTool.ts` |
| 路径编辑操作 | `src/editor/tools/pathEdit.ts` |
| 画布与事件分发 | `src/editor/render/Canvas.tsx` |
| **节点渲染注册表** | `src/editor/render/nodeRenderers.tsx` |
| 节点渲染 | `src/editor/render/ShapeNode.tsx` |
| **滚轮缩放** | `src/editor/render/wheelZoom.ts` |
| **无限画布网格** | `src/editor/render/Grid.tsx` |
| 变换 | `src/editor/model/transform.ts` |
| 视口 | `src/editor/model/viewport.ts` |
| 快捷键 | `src/editor/keyboard/shortcuts.ts`、`useKeyboard.ts` |
| 导入校验 | `src/editor/io/fileIO.ts` |
| 导出 | `src/editor/io/exportSvg.ts` |
| 计划与规格 | `docs/superpowers/plans/`, `docs/superpowers/specs/` |
| 执行账本 | `.superpowers/sdd/2026-12-03-vector-editor/progress.md` |

## 九、本轮完成的验证

- `npx tsc -b` 干净。
- 全量 `npx vitest run` 通过（含新增的 label / connector / hand / wheel / grid / pen-preview 测试）。
- 新增测试文件：`model/label.test.ts`、`render/ShapeLabel.test.tsx`、`render/wheelZoom.test.ts`、`render/Grid.test.tsx`、`tools/handTool.test.ts`。
- 扩充测试：`TextEditor`（label 编辑）、`PropertiesPanel`（内嵌文字区块）、`Canvas`（滚轮/中键/手型）、`Canvas.pen`（预览线）、`penTool`（预览/留在钢笔）、`useKeyboard`（工具优先看按键）、`pruneStores`（label 编辑态保持）。

## 十、提交拆分建议

1. `feat(model): labels inside shapes` — types/label/nodeKinds/renderers/export/prune。
2. `feat(ui): edit shape labels in place` — TextEditor/Canvas 双击/PropertiesPanel。
3. `feat(canvas): infinite canvas with wheel zoom and panning` — handTool/wheelZoom/Grid/Canvas 中键/tokens。
4. `fix(pen): tool keys reach the pen, and it keeps drawing` — useKeyboard/penTool/penPreview。

## 十一、已知边界（未做，非缺陷）

- 中键拖拽时鼠标指针不变成抓手（需 pointer capture 状态进 React state；视觉小、非必需）。
- 连线只能拖端点改绑，不能整条拖动（设计如此）。

## 十二、提交记录（本轮实际提交）

1. `85d2a5c feat(model): draw a centred label inside a shape`
2. `87688d6 feat(ui): edit shape labels in place`
3. `9de7588 feat(canvas): an unbounded canvas with wheel zoom and panning`
4. `94351d0 fix(pen): reach the pen from the keyboard and keep drawing`
5. `6d027c4 docs: record the round-2 completion`
6. `59afd1f chore(aoci): index the connector, label, canvas and pen work`

label 超出图形高度的行现在会被裁掉（`visibleLabelLines`：只画中心落在框内的行），画布与导出行为一致。
