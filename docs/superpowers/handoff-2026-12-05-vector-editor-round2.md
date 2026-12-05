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

**HEAD**: `50d3403`（上一会话最后一个提交，本轮改动**全部未提交**）

```
 M .gitignore
 M src/editor/tools/pathEdit.test.ts
 M src/editor/tools/pathEdit.ts
 M src/editor/tools/penTool.test.ts
 M src/editor/tools/penTool.ts
?? .aoci/
?? .gitattributes
?? AGENTS.md
?? aoci.code.txt
?? aoci.meta.txt
?? aoci.txt
?? src/editor/model/pathBox.test.ts
?? src/editor/model/pathBox.ts
?? src/editor/render/Canvas.pen.test.tsx
```

`?? .aoci/ *.txt AGENTS.md .gitattributes` 是上一会话 AOCI 认知建立的产物，与本轮功能无关，但属于仓库管理资产。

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

## 五、未开工：其余三项需求

### 1. 图形间连线 `connector`

需要改的文件（预判）：

- `model/types.ts` — 加 `ConnectorNode`，`NodeType` 加 `'connector'`。
- `model/factory.ts` — `createConnector`。
- `model/connector.ts`（新）— 端点求解：`{nodeId, side}` → 世界坐标；图形旋转后仍取旋转后的边中点。
- `render/ShapeNode.tsx` — 渲染 connector（线 + 可选箭头）。
- `io/exportSvg.ts` — 导出。
- `io/fileIO.ts` — `NODE_TYPES` 白名单加 `'connector'`（**容易漏**）。
- `tools/` 新工具 + `Canvas.tsx` 悬停锚点。
- 删除节点时级联删除连线（`documentStore.removeNodes`）。

### 2. 图形内嵌文字 `label`

- `model/types.ts` — `BaseNode` 加 `label?: TextLabel`。
- `render/ShapeNode.tsx` — 图形中央绘制文字（`pointerEvents="none"`）。
- `render/TextEditor.tsx` — 支持编辑 label（当前只认 `TextNode`）。
- `Canvas.tsx` — 双击图形进入 label 编辑。
- `io/exportSvg.ts` — 导出文字。
- `panels/PropertiesPanel.tsx` — label 字段。

### 3. 图形类型扩展接口

目标：新增一种图形不再需要改 5 处 switch。当前散落的 switch：

- `render/ShapeNode.tsx` 的 `shapeFor()`
- `io/exportSvg.ts` 的 `nodeSvg()`
- `io/fileIO.ts` 的 `NODE_TYPES`
- `model/factory.ts` 各 `createX`
- `model/transform.ts` 的 `scaleExtras`

建议做一个 node-kind 注册表（kind → 渲染函数 / 导出函数 / 工厂 / 缩放规则），`NodeType` 从注册表推导。

### 4. 无限画板：缩放与平移

追加需求，完全未开工。现状：

- 缩放有 `viewport.ts` 的 `zoomAt`/`clampZoom`（0.02–64），快捷键 `view.zoomIn/Out/fit/zoom100` 已接。
- **平移完全没有**：`shortcuts.ts` 有 `tool.hand`，`useKeyboard.ts` 空格切 hand，但 **`Canvas.tsx` 没有注册 `hand` 工具**，空格拖拽无效（账本里已记为 gap）。
- 没有 `onWheel`，鼠标滚轮不能缩放。
- 缺：滚轮缩放（以光标为中心）、空格/中键拖拽平移、无限画布视觉（无边界）。

建议新文件 `tools/handTool.ts`，在 `Canvas.tsx` 注册，并加 `onWheel`。

---

## 六、交接前的核对清单

1. **全量测试**：已通过（43 文件 / 432 测试），无需重跑，除非又改了代码。
2. **类型检查**：`npx tsc -b` 当前干净。
3. **AOCI**：本会话经历过 context compaction，新会话若继续业务工作，按 `AGENTS.md` 必须先做一次完整 `aoci_overview`（带 `refresh_reasons=["context_compaction"]` 和新的 `refresh_event_id`），完成 Attestation 后再开工。
4. **提交策略**：钢笔修复可以单独提交（`fix(pen): anchors land where the pointer clicked`）。
5. **建议实现顺序**：扩展接口（需求 4）→ 连线（需求 1）→ 内嵌文字（需求 2）→ 无限画板（追加需求）→ 钢笔体验优化（需求 3 剩余部分）。

## 七、需求 3 的剩余部分（体验，非坐标）

坐标偏差已修。用户说"体验很奇怪"，还提到过：没有预览线、画完自动切回选择工具、画完不能再接着画。这些**尚未处理**，属于体验优化，需要再和用户确认优先级。

## 八、关键文件索引

| 关注点 | 文件 |
|---|---|
| 文档模型 | `src/editor/model/types.ts` |
| 路径几何 | `src/editor/model/bezier.ts` |
| **路径坐标换算（本轮新增）** | `src/editor/model/pathBox.ts` |
| 钢笔 | `src/editor/tools/penTool.ts` |
| 路径编辑操作 | `src/editor/tools/pathEdit.ts` |
| 画布与事件分发 | `src/editor/render/Canvas.tsx` |
| 节点渲染 | `src/editor/render/ShapeNode.tsx` |
| 变换 | `src/editor/model/transform.ts` |
| 视口 | `src/editor/model/viewport.ts` |
| 快捷键 | `src/editor/keyboard/shortcuts.ts` |
| 导入校验 | `src/editor/io/fileIO.ts` |
| 导出 | `src/editor/io/exportSvg.ts` |
| 计划与规格 | `docs/superpowers/plans/`, `docs/superpowers/specs/` |
| 执行账本 | `.superpowers/sdd/2026-12-03-vector-editor/progress.md` |
