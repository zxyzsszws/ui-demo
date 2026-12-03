# 矢量设计编辑器 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在浏览器里实现一个 Figma-lite 核心矢量编辑器：创建与编辑图形、路径、文本，选中/变换/分层，撤销重做，导出干净的 SVG 与 PNG。

**Architecture:** React 19 + Vite 7 + TypeScript，图形以真实 SVG DOM 节点渲染。文档状态是扁平节点表（`nodes` + `childrenByParent`），用 Zustand + Immer 管理，快照式历史。选择与视图状态独立于文档，不进历史。

**Tech Stack:** React 19、Vite 7、TypeScript 5、Zustand 5、Immer 10、@phosphor-icons/react、Vitest 3 + Testing Library、Playwright。

**Spec:** `docs/superpowers/specs/2026-12-03-vector-editor-design.md`

## Global Constraints

- 浏览器端，无后端。只支持现代 Chromium / Firefox / Safari 最近两个大版本。
- 依赖固定为：`react@^19.0.0`、`react-dom@^19.0.0`、`zustand@^5.0.0`、`immer@^10.0.0`、`@phosphor-icons/react@^2.1.0`、`vite@^7.0.0`、`@vitejs/plugin-react@^5.0.0`、`typescript@^5.9.0`、`vitest@^3.0.0`、`jsdom@^26.0.0`、`@testing-library/react@^16.0.0`、`@testing-library/jest-dom@^6.0.0`、`@testing-library/user-event@^14.5.0`、`@playwright/test@^1.50.0`。
- 界面语言中文，文案简洁。所有结构图标用 Phosphor，**禁止 emoji 作为图标**。
- 颜色、字号、间距只用 `tokens.css` 里的 CSS 变量，组件内不写裸色值。
- 图标按钮必须是真 `<button>`，带 `aria-label` 和 `title`，有可见 focus ring；工具按钮用 `aria-pressed`。
- 数值显示一律 `font-variant-numeric: tabular-nums`。
- 尊重 `prefers-reduced-motion`，过渡降为 0。
- 缩放范围 `0.02`–`64`；拖动超过 `4px` 才开始拖；吸附阈值 `8` 屏幕像素。
- 历史栈上限 `100` 步；一次拖动/一次输入合并为一步。

## Review Focus

1. **退化几何**：零宽高图形、单击创建、拖到 0、空路径。包围盒、缩放、导出都必须给出合理结果而不是 NaN/崩溃。
2. **删除后残留引用**：删掉正在选中、正在路径编辑、所在组正在被进入的节点。选择集与编辑目标必须被清理，不能指向不存在的节点。
3. **嵌套组**：组套组时的分组、解组、删除、撤销重做。子节点顺序与父指针必须始终自洽。
4. **数值输入边界**：空字符串、`-`、`1e999`、负数宽高、Esc 还原、Enter 提交。非法值不得写进文档。
5. **缩放极限**：`0.02` 与 `64` 下，手柄尺寸与命中容差必须保持屏幕像素恒定，不能缩成不可点或大得离谱。

---

### Task 1: 项目骨架、设计令牌与三栏外壳

**Files:**
- Create: `package.json`、`tsconfig.json`、`tsconfig.node.json`、`vite.config.ts`、`index.html`、`.gitignore`
- Create: `src/main.tsx`、`src/app/App.tsx`、`src/app/styles/tokens.css`、`src/app/styles/global.css`、`src/test/setup.ts`、`src/app/App.test.tsx`

**Interfaces:**
- Produces: `App` 默认导出；CSS 变量名 `--bg-canvas`、`--bg-panel`、`--bg-panel-alt`、`--bg-input`、`--border`、`--border-strong`、`--text-primary`、`--text-secondary`、`--text-muted`、`--accent`、`--accent-hover`、`--accent-pressed`、`--danger`、`--guide`、`--selection`；DOM 测试锚点 `data-testid="toolbar"`、`data-testid="canvas"`、`data-testid="sidebar"`。

- [ ] **Step 1: 初始化仓库与依赖**

```bash
cd D:/edge/projects/project/ui-ux-pro-demo
git init
```

写 `package.json`（`"type": "module"`），scripts：`dev: vite`、`build: tsc -b && vite build`、`test: vitest`、`test:run: vitest run`、`typecheck: tsc --noEmit`、`e2e: playwright test`。dependencies 与 devDependencies 用 Global Constraints 里的版本。然后 `npm install`。若出现 peer 冲突，**停下来报告**，不要加 `--force`。

- [ ] **Step 2: 写 `src/app/App.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react'
import App from './App'

it('renders the three-region editor shell', () => {
  render(<App />)
  expect(screen.getByTestId('toolbar')).toBeInTheDocument()
  expect(screen.getByTestId('canvas')).toBeInTheDocument()
  expect(screen.getByTestId('sidebar')).toBeInTheDocument()
  expect(screen.getByTestId('canvas')).toHaveAttribute('role', 'application')
})
```

- [ ] **Step 3: 运行确认失败**

Run: `npm run test:run -- src/app/App.test.tsx`
Expected: FAIL，模块 `./App` 不存在。

- [ ] **Step 4: 实现外壳**

`vite.config.ts` 配 `@vitejs/plugin-react` 与 `test: { environment: 'jsdom', setupFiles: './src/test/setup.ts', globals: true }`。`tsconfig.json` 开 `strict`、`noUncheckedIndexedAccess`、`paths: { "@/*": ["./src/*"] }`（vite 同步配 alias）。`src/test/setup.ts` 引入 `@testing-library/jest-dom/vitest`。

`App.tsx` 布局：顶部 `TopBar` 占位（40px）、左侧 `Toolbar` 占位（48px）、中间画布区 `role="application"` `aria-label="画布"`、右侧 `sidebar`（260px）。`tokens.css` 按 Spec §7.13 原样写全部变量，`global.css` 设 `body` 背景与字体栈、`*:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px }`、`@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important } }`。

- [ ] **Step 5: 运行确认通过**

Run: `npm run test:run -- src/app/App.test.tsx` → PASS；`npm run typecheck` → 无错误。

- [ ] **Step 6: 提交**

```bash
git add -A && git commit -m "chore: scaffold vite react ts editor shell with design tokens"
```

---

### Task 2: 几何与视口数学

**Files:**
- Create: `src/editor/model/types.ts`、`src/editor/model/geometry.ts`、`src/editor/model/viewport.ts`
- Test: `src/editor/model/geometry.test.ts`、`src/editor/model/viewport.test.ts`

**Interfaces:**
- Produces:
  - `type Vec2 = { x: number; y: number }`、`type Rect = { x: number; y: number; width: number; height: number }`
  - `rotatePoint(p: Vec2, center: Vec2, deg: number): Vec2`
  - `bboxOf(node: SceneNode): Rect`（含旋转的轴对齐包围盒）
  - `unionRects(rects: Rect[]): Rect | null`
  - `rectsIntersect(a: Rect, b: Rect): boolean`
  - `rectContains(outer: Rect, inner: Rect): boolean`
  - `normalizeRect(a: Vec2, b: Vec2): Rect`
  - `type Viewport = { tx: number; ty: number; zoom: number }`
  - `worldToScreen(p: Vec2, v: Viewport): Vec2`、`screenToWorld(p: Vec2, v: Viewport): Vec2`
  - `zoomAt(v: Viewport, screenPoint: Vec2, nextZoom: number): Viewport`
  - `clampZoom(z: number): number`（范围 0.02–64）
  - `fitViewport(content: Rect, viewportSize: { width: number; height: number }, padding?: number): Viewport`
- 同时落地 Spec §7.1 的完整类型：`NodeId`、`NodeType`、`Paint`、`Stroke`、`PathPoint`、`BaseNode`、`RectNode`、`EllipseNode`、`LineNode`、`PathNode`、`TextNode`、`GroupNode`、`SceneNode`、`Doc`、`ROOT = 'root'`。

- [ ] **Step 1: 写失败测试**

`geometry.test.ts`：

```ts
it('returns the rotated AABB for a rotated rect', () => {
  const n = makeRect({ x: 0, y: 0, width: 100, height: 50, rotation: 90 })
  expect(bboxOf(n)).toEqual({ x: 25, y: -25, width: 50, height: 100 })
})
it('returns a zero-size rect unchanged instead of NaN', () => {
  const n = makeRect({ x: 10, y: 20, width: 0, height: 0 })
  expect(bboxOf(n)).toEqual({ x: 10, y: 20, width: 0, height: 0 })
})
it('unionRects ignores empty input and unions non-empty', () => {
  expect(unionRects([])).toBeNull()
  expect(unionRects([{ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 }]))
    .toEqual({ x: 0, y: 0, width: 15, height: 15 })
})
it('normalizes a drag from bottom-right to top-left', () => {
  expect(normalizeRect({ x: 50, y: 50 }, { x: 10, y: 20 })).toEqual({ x: 10, y: 20, width: 40, height: 30 })
})
```

`viewport.test.ts`：

```ts
it('round-trips screen and world coordinates', () => {
  const v = { tx: 120, ty: -40, zoom: 2.5 }
  const w = screenToWorld({ x: 300, y: 200 }, v)
  expect(worldToScreen(w, v)).toEqual({ x: 300, y: 200 })
})
it('keeps the cursor point fixed when zooming', () => {
  const v = { tx: 0, ty: 0, zoom: 1 }
  const p = { x: 200, y: 150 }
  const next = zoomAt(v, p, 4)
  expect(next.zoom).toBe(4)
  expect(screenToWorld(p, next)).toEqual(screenToWorld(p, v))
})
it('clamps zoom to the supported range', () => {
  expect(clampZoom(0.0001)).toBe(0.02)
  expect(clampZoom(1000)).toBe(64)
})
```

- [ ] **Step 2: 运行确认失败** — `npm run test:run -- src/editor/model` → FAIL（模块不存在）。

- [ ] **Step 3: 实现**

`bboxOf`：未旋转直接返回 `{x,y,width,height}`；有旋转时取四角 `rotatePoint` 后 min/max。旋转中心固定为 `(x + width/2, y + height/2)`。`fitViewport`：`zoom = clampZoom(min((w-2p)/content.width, (h-2p)/content.height, 1))`，`content.width/height` 为 0 时退化为 `zoom=1`。

- [ ] **Step 4: 运行确认通过** — `npm run test:run -- src/editor/model` → PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(model): geometry and viewport math"`

---

### Task 3: 文档 store 与快照历史

**Files:**
- Create: `src/editor/model/factory.ts`、`src/editor/store/documentStore.ts`
- Test: `src/editor/model/factory.test.ts`、`src/editor/store/documentStore.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `Doc`、`SceneNode`、`bboxOf`、`unionRects`。
- Produces:
  - `createRect(partial: Partial<RectNode> & { x: number; y: number }): RectNode`，同理 `createEllipse`、`createLine`、`createPath`、`createText`、`createGroup`；默认名 `矩形`/`椭圆`/`直线`/`路径`/`文本`/`组`，默认填充 `{ type: 'solid', color: '#4C8DFF', opacity: 1 }`，描边 `null`。
  - `useDocumentStore`，状态与方法：
    - `doc: Doc`
    - `begin(label: string): void` / `end(): void`（嵌套计数，仅最外层生效）
    - `mutate(fn: (draft: Doc) => void): void`
    - `addNode(node: SceneNode, parentId?: NodeId | null): void`
    - `removeNodes(ids: NodeId[]): void`（级联删除后代）
    - `undo(): void` / `redo(): void` / `canUndo(): boolean` / `canRedo(): boolean`
    - `loadDoc(doc: Doc): void`（清空历史）
  - 内部：`syncGroupBounds(doc: Doc): void` 每次 `mutate` 结束时把每个组的 `x/y/width/height` 更新为后代 `bboxOf` 的并集。

- [ ] **Step 1: 写失败测试**

```ts
it('adds a node to the root children at the end (topmost)', () => {
  const { addNode } = useDocumentStore.getState()
  const n = createRect({ x: 0, y: 0, width: 10, height: 10 })
  addNode(n)
  expect(useDocumentStore.getState().doc.childrenByParent.root).toEqual([n.id])
})

it('coalesces every mutation between begin and end into one undo step', () => {
  const s = useDocumentStore.getState()
  const n = createRect({ x: 0, y: 0, width: 10, height: 10 })
  s.addNode(n)
  s.begin('move')
  for (let i = 1; i <= 50; i++) s.mutate((d) => { d.nodes[n.id].x = i })
  s.end()
  s.undo()
  expect(useDocumentStore.getState().doc.nodes[n.id].x).toBe(0)
  expect(useDocumentStore.getState().canUndo()).toBe(false)
})

it('redo restores the undone state', () => { /* move → undo → redo → x === 50 */ })

it('cascades deletion to descendants', () => {
  // 组 g 含子 c1、c2；removeNodes([g]) 后 nodes 中三者都不存在
})

it('syncs group bounds to the union of its children', () => {
  // 两个子矩形 (0,0,10,10) 与 (20,20,10,10)，组 bbox 应为 (0,0,30,30)
})

it('caps history at 100 entries', () => {
  // 连续 150 次独立事务后 undoStack.length === 100
})
```

- [ ] **Step 2: 运行确认失败** — FAIL（模块不存在）。

- [ ] **Step 3: 实现**

Zustand `create` + `immer` 中间件。历史字段放在 store 外部模块级（`undoStack`/`redoStack`/`txDepth`/`txBase`），避免进 React 渲染路径。`begin` 在 `txDepth === 0` 时记录 `txBase = doc` 并清空 `redoStack`；`end` 在归零时若 `doc !== txBase` 推入 `{ doc: txBase, label }`，超出 100 丢弃最早。`undo`：把当前 `doc` 推入 `redoStack`，弹出 `undoStack` 设为 `doc`。所有写操作走 `mutate`，内部用 `produce`，结束调 `syncGroupBounds`。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(store): document store with snapshot history"`

---

### Task 4: 选择 store、UI store 与残留引用清理

**Files:**
- Create: `src/editor/store/selectionStore.ts`、`src/editor/store/uiStore.ts`、`src/editor/store/pruneStores.ts`
- Test: `src/editor/store/selectionStore.test.ts`、`src/editor/store/pruneStores.test.ts`

**Interfaces:**
- Consumes: Task 3 的 `Doc`、`NodeId`；Task 2 的 `Viewport`。
- Produces:
  - `useSelectionStore`：`selectedIds: NodeId[]`、`hoveredId: NodeId | null`、`enteredGroupId: NodeId | null`；`select(ids: NodeId[])`、`toggle(id: NodeId)`、`clear()`、`setHovered(id: NodeId | null)`、`enterGroup(id: NodeId | null)`、`prune(doc: Doc): void`。
  - `useUIStore`：`viewport: Viewport`、`activeTool: 'select'|'rect'|'ellipse'|'line'|'pen'|'text'|'hand'`、`editingTextId: NodeId | null`、`pathEditingId: NodeId | null`、`anchorSelection: number[]`、`setViewport(v: Viewport)`、`setTool(t)`、`setEditingText(id)`、`setPathEditing(id)`、`setAnchorSelection(idx: number[])`。
  - `pruneStores(doc: Doc): void`：清理选择集中不存在的 id；若 `enteredGroupId`、`pathEditingId`、`editingTextId` 已不存在或类型不符则置 null；`anchorSelection` 越界项移除。

- [ ] **Step 1: 写失败测试**

```ts
it('removes ids that no longer exist in the document', () => {
  const doc = emptyDoc() // 只有 root
  useSelectionStore.setState({ selectedIds: ['a', 'b'] })
  pruneStores(doc)
  expect(useSelectionStore.getState().selectedIds).toEqual([])
})

it('clears path editing when the edited path is deleted', () => {
  useUIStore.setState({ pathEditingId: 'p1' })
  pruneStores(emptyDoc())
  expect(useUIStore.getState().pathEditingId).toBeNull()
})

it('clears entered group when it is no longer a group', () => {
  // 文档里 'g1' 变成 rect → enteredGroupId 置 null
})

it('drops out-of-range anchor selections', () => {
  // path 有 3 个点，anchorSelection [0, 7] → [0]
})
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

三个 store 用 Zustand `create`，不加 immer（结构简单）。`prune` 保持已有顺序。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(store): selection and ui stores with reference pruning"`

---

### Task 5: SVG 画布渲染

**Files:**
- Create: `src/editor/render/Canvas.tsx`、`src/editor/render/ShapeNode.tsx`、`src/editor/render/useVisibleNodes.ts`
- Modify: `src/app/App.tsx`（画布区渲染 `<Canvas />`）
- Test: `src/editor/render/Canvas.test.tsx`、`src/editor/render/useVisibleNodes.test.ts`

**Interfaces:**
- Consumes: Task 3 的 `useDocumentStore`；Task 4 的 `useUIStore`、`useSelectionStore`；Task 2 的 `bboxOf`、`Viewport`。
- Produces:
  - `<Canvas />`：铺满父容器的 `<svg>`，`role="application"`、`aria-label="画布"`；内层 `<g transform="translate(tx,ty) scale(zoom)">`；再内层 `<g data-layer="shapes">` 按 `childrenByParent` 递归渲染；最后 `<g data-layer="overlay" pointer-events="none">`（后续任务往里加内容）。
  - `<ShapeNode node={node} />`：`React.memo`，带 `data-node-id={node.id}`；`visible === false` 时返回 null。
  - `useVisibleNodes(doc: Doc, viewport: Viewport, size: {width:number;height:number}): NodeId[]`：节点数 < 1000 时返回全部可见节点；否则只返回视口外扩 200 屏幕像素内的节点。

- [ ] **Step 1: 写失败测试**

```tsx
it('renders rect, ellipse and text nodes from the document', () => {
  seedDoc([createRect({ x: 0, y: 0, width: 10, height: 10 }),
           createEllipse({ x: 20, y: 0, width: 10, height: 10 }),
           createText({ x: 0, y: 40, text: 'Hi' })])
  render(<Canvas />)
  expect(document.querySelectorAll('[data-node-id]')).toHaveLength(3)
  expect(document.querySelector('text')).toHaveTextContent('Hi')
})

it('does not render hidden nodes', () => { /* visible:false → 0 个 data-node-id */ })

it('applies the viewport transform to the shapes group', () => {
  useUIStore.setState({ viewport: { tx: 100, ty: 50, zoom: 2 } })
  render(<Canvas />)
  expect(document.querySelector('[data-layer="shapes"]')!.parentElement)
    .toHaveAttribute('transform', 'translate(100,50) scale(2)')
})

it('culls off-screen nodes only above 1000 nodes', () => {
  // 1500 个节点、视口只看得到 3 个 → 返回 3 个；500 个节点全部返回
})
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

- `rect`：`<rect>`，`rx={cornerRadius}`；`ellipse`：`<ellipse cx=w/2 cy=h/2 rx=w/2 ry=h/2>`；`line`：`<line x1..y2>`；`path`：`<path d={pathToSvgD(...)}>`；`text`：`<text>` + 每行 `<tspan>`；`group`：`<g>` 递归子节点。
- 旋转统一用 `transform={`rotate(${rotation} ${w/2} ${h/2})`}` 包在节点自身外层。
- 无填充节点设 `fill="none"` 且 `pointer-events="all"`。
- 手柄尺寸在屏幕像素恒定：覆盖层内的元素用 `vector-effect` 或除以 `zoom` 的尺寸，Task 8 处理。
- `useVisibleNodes` 用 `bboxOf` 与视口世界矩形相交判断。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(render): svg canvas with shape nodes and culling"`

---

### Task 6: 命中测试与选择工具（单击 / Shift / 框选）

**Files:**
- Create: `src/editor/model/hit.ts`、`src/editor/tools/selectTool.ts`、`src/editor/tools/toolRegistry.ts`、`src/editor/render/SelectionOverlay.tsx`
- Modify: `src/editor/render/Canvas.tsx`（挂 pointer 事件、渲染覆盖层）
- Test: `src/editor/model/hit.test.ts`、`src/editor/tools/selectTool.test.ts`

**Interfaces:**
- Consumes: Task 2 几何、Task 3 store、Task 4 stores。
- Produces:
  - `type WorldEvent = { world: Vec2; screen: Vec2; shift: boolean; alt: boolean; meta: boolean; pointerId: number }`
  - `interface Tool { cursor: string; onPointerDown(e: WorldEvent): void; onPointerMove(e: WorldEvent): void; onPointerUp(e: WorldEvent): void; onKeyDown?(e: KeyboardEvent): boolean; onActivate?(): void; onDeactivate?(): void }`
  - `resolveSelectionTarget(hitId: NodeId, doc: Doc, enteredGroupId: NodeId | null): NodeId`：默认返回最外层祖先；`enteredGroupId` 存在时返回该组内的直接子节点。
  - `marqueeSelect(doc: Doc, rect: Rect, enteredGroupId: NodeId | null): NodeId[]`：返回与矩形相交的可见、未锁定顶层节点。
  - `useToolRegistry`：`getActiveTool(): Tool`，随 `activeTool` 变化。
  - `<SelectionOverlay />`：画选中矩形与多选包围盒；`pointer-events="none"`。

- [ ] **Step 1: 写失败测试**

```ts
it('selects the outermost group when clicking a child', () => {
  // g > [c1, c2]；resolveSelectionTarget('c1', doc, null) === 'g'
})
it('selects the direct child when inside an entered group', () => {
  expect(resolveSelectionTarget('c1', doc, 'g')).toBe('c1')
})
it('ignores locked nodes', () => {
  // 顶层节点 locked:true → resolveSelectionTarget 返回其父级或 null
})
it('marquee selects only intersecting top-level nodes', () => {
  // 两个顶层矩形，框住其中一个 → 只返回它；组内子节点不单独返回
})
it('shift-click toggles membership', () => {
  // select([a]) → toggle(b) → [a,b] → toggle(a) → [b]
})
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

`selectTool.onPointerDown`：`e.target.closest('[data-node-id]')` 取 id → `resolveSelectionTarget` → shift 则 `toggle`，否则 `select([id])`；空白处开始框选（记录起点，`onPointerMove` 更新 draft 矩形到 `uiStore`，`onPointerUp` 提交 `marqueeSelect`）。拖动超过 4px 才进入移动逻辑（Task 8 接上）。`onPointerUp` 结束后调用 `pruneStores(doc)`。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(tools): hit testing and selection tool"`

---

### Task 7: 形状创建工具

**Files:**
- Create: `src/editor/tools/shapeTool.ts`、`src/editor/model/shapeDraft.ts`
- Modify: `src/editor/tools/toolRegistry.ts`、`src/editor/render/Canvas.tsx`（渲染 draft 预览）
- Test: `src/editor/model/shapeDraft.test.ts`、`src/editor/tools/shapeTool.test.ts`

**Interfaces:**
- Consumes: Task 3 的 `createRect` 等、`addNode`；Task 6 的 `Tool`、`WorldEvent`。
- Produces:
  - `rectFromDrag(start: Vec2, end: Vec2, opts: { shift: boolean; alt: boolean }): Rect`：归一化；`shift` 取正方形（边长取 max）；`alt` 以 `start` 为中心。
  - `lineFromDrag(start: Vec2, end: Vec2, opts: { shift: boolean }): [number, number, number, number]`：`shift` 时吸附到 15° 的整数倍。
  - `makeShapeTool(kind: 'rect' | 'ellipse' | 'line'): Tool`：拖拽创建；单击（位移 < 4px）创建 100×100；创建后自动切回 `select` 并选中新节点。
  - `uiStore.draft: { kind: NodeType; rect: Rect } | null`，供预览渲染。

- [ ] **Step 1: 写失败测试**

```ts
it('creates a normalized rect from a bottom-right to top-left drag', () => {
  expect(rectFromDrag({ x: 100, y: 100 }, { x: 20, y: 40 }, { shift: false, alt: false }))
    .toEqual({ x: 20, y: 40, width: 80, height: 60 })
})
it('shift makes a square from the largest side', () => {
  expect(rectFromDrag({ x: 0, y: 0 }, { x: 100, y: 40 }, { shift: true, alt: false }).width).toBe(100)
})
it('alt grows from the center', () => {
  expect(rectFromDrag({ x: 0, y: 0 }, { x: 40, y: 20 }, { shift: false, alt: true }))
    .toEqual({ x: -40, y: -20, width: 80, height: 40 })
})
it('a click without drag creates a 100x100 shape and switches back to select', () => {
  // pointerdown/up 同点 → 新节点 100×100，activeTool === 'select'，selectedIds === [新 id]
})
it('shift snaps a line to the nearest 15 degrees', () => {
  // (0,0)→(100,3) shift → 角度 0
})
it('a zero-size drag does not create a degenerate node', () => {
  // 拖 2px 且未超过阈值 → 按单击处理，得到 100×100
})
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

创建时包在 `begin('create')`/`end()` 里。`draft` 只存在 `uiStore`，不进文档、不进历史；`pointerup` 时才真正 `addNode`。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(tools): rect ellipse and line creation"`

---

### Task 8: 变换 —— 移动、缩放、旋转

**Files:**
- Create: `src/editor/model/transform.ts`、`src/editor/tools/transformTool.ts`、`src/editor/render/TransformHandles.tsx`
- Modify: `src/editor/tools/selectTool.ts`（拖动 > 4px 交给变换）、`src/editor/render/SelectionOverlay.tsx`
- Test: `src/editor/model/transform.test.ts`、`src/editor/render/TransformHandles.test.tsx`

**Interfaces:**
- Consumes: Task 2 几何、Task 3 store、Task 4 stores、Task 6 的 `Tool`。
- Produces:
  - `type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'rotate-nw' | 'rotate-ne' | 'rotate-se' | 'rotate-sw'`
  - `availableHandles(selection: SceneNode[]): HandleId[]`：全部未旋转 → 8 个缩放 + 4 个旋转；任一旋转或多选 → 只 4 角缩放 + 4 旋转；含组 → 只 4 角缩放 + 4 旋转。
  - `applyResize(nodes: SceneNode[], box: Rect, handle: HandleId, delta: Vec2, opts: { shift: boolean; alt: boolean; scaleStroke: boolean }): Map<NodeId, Partial<SceneNode>>`
  - `applyRotate(nodes: SceneNode[], center: Vec2, deltaDeg: number, opts: { shift: boolean }): Map<NodeId, Partial<SceneNode>>`：`shift` 吸附 15°。
  - `applyMove(nodes: SceneNode[], delta: Vec2, opts: { snap: Vec2 | null }): Map<NodeId, Partial<SceneNode>>`
  - `<TransformHandles />`：屏幕尺寸恒定的 8px 手柄（`size / zoom`），四角外侧 24px 旋转热区；`data-handle` 属性；`aria-hidden="true"`（画布交互的键盘等价物是属性面板）。

- [ ] **Step 1: 写失败测试**

```ts
it('resizing a corner with shift keeps the aspect ratio', () => { /* 100×50 → 拖到 200 宽时高为 100 */ })
it('alt resizes around the center', () => { /* 中心点保持不变 */ })
it('clamps the minimum size to 1px instead of flipping negative', () => {
  const r = applyResize([rect], box, 'e', { x: -500, y: 0 }, { shift: false, alt: false, scaleStroke: false })
  expect(r.get(rect.id)!.width).toBe(1)
})
it('scaleStroke scales stroke width, corner radius and font size together', () => {
  // scaleStroke:true 时 stroke.width 2 → 4（2×）
})
it('hides side handles when any selected node is rotated', () => {
  expect(availableHandles([rotatedRect])).toEqual(['nw', 'ne', 'se', 'sw', 'rotate-nw', 'rotate-ne', 'rotate-se', 'rotate-sw'])
})
it('rotates around the group bbox center and bakes into children', () => {
  // 组旋转 90° 后 group.rotation === 0，子节点 rotation 增加 90
})
it('snaps rotation to 15 degrees with shift', () => { /* 7° → 0°, 8° → 15° */ })
it('keeps handles at constant screen size at zoom 0.02 and 64', () => {
  // 渲染后在 zoom 0.02 下 handle 的 width 属性约为 8 / 0.02
})
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

拖动过程只更新节点属性，包在一个 `begin('transform')`/`end()` 里（pointerdown 开、pointerup 关）。缩放基准点由 handle 决定；`alt` 时以中心为基准。多选/组缩放：按包围盒比例换算每个子节点的 `x/y/width/height`。组旋转：绕组包围盒中心旋转每个子节点（`rotatePoint` 位置 + `rotation += delta`）。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(transform): move resize and rotate with handles"`

---

### Task 9: 属性面板与数值输入

**Files:**
- Create: `src/editor/panels/PropertiesPanel.tsx`、`src/editor/panels/NumberInput.tsx`、`src/editor/panels/ColorField.tsx`、`src/editor/panels/Section.tsx`
- Modify: `src/app/App.tsx`（sidebar 渲染面板）
- Test: `src/editor/panels/NumberInput.test.tsx`、`src/editor/panels/PropertiesPanel.test.tsx`

**Interfaces:**
- Consumes: Task 3 store、Task 4 selection store。
- Produces:
  - `<NumberInput value: number | null; label: string; min?: number; step?: number; onCommit(v: number): void; disabled?: boolean />`：`value === null` 显示 `混合`；Enter 提交、Esc 还原、↑↓ 步进、blur 提交；非法输入（空、`-`、非有限数）不提交并还原。
  - `<ColorField value: string | null; onChange(hex: string): void />`：色块 + `#RRGGBB` 输入 + 原生 `<input type="color">`。
  - `<PropertiesPanel />`：X/Y/W/H/旋转；矩形显示圆角；填充、描边（颜色、宽度、虚线、端点、拐角）、整体不透明度；选中文本时显示字体、字号、字重、行高、对齐（`autoWidth` 时对齐禁用）。
  - 所有改动走 `begin('property')` / 防抖 300ms 后 `end()`。

- [ ] **Step 1: 写失败测试**

```tsx
it('shows 混合 when selected nodes disagree', () => { /* 两个不同宽度的矩形 → W 输入框显示 混合 */ })
it('commits on Enter and creates a single history entry', () => {
  // 输入 200 → Enter → 节点 width 200 → undo → 回到原值
})
it('reverts on Escape without touching the document', () => { /* 输入 999 → Esc → width 不变 */ })
it('rejects empty, lone minus and non-finite values', () => {
  // '', '-', '1e999', 'abc' → 不提交，输入框还原
})
it('steps with arrow keys by the given step', () => { /* ↑ → +1；Shift+↑ → +10 */ })
it('only shows corner radius for rects', () => { /* 选中 ellipse → 无 圆角 字段 */ })
it('shows text controls only for text nodes', () => { /* 选中 text → 有 字号；选中 rect → 无 */ })
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

`NumberInput` 用受控字符串草稿 + 提交时 `Number.isFinite` 校验。面板按选择集计算共同值，`null` 表示混合。所有写操作走 `mutate`。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(panels): properties panel with numeric and color inputs"`

---

### Task 10: 图层面板

**Files:**
- Create: `src/editor/panels/LayersPanel.tsx`、`src/editor/panels/LayerRow.tsx`
- Modify: `src/app/App.tsx`
- Test: `src/editor/panels/LayersPanel.test.tsx`

**Interfaces:**
- Consumes: Task 3 store、Task 4 stores。
- Produces:
  - `<LayersPanel />`：树形列表，按 `childrenByParent` **反向**渲染（最上层在最上面），缩进 12px/层。
  - `<LayerRow node: SceneNode; depth: number />`：名称、眼睛按钮（`aria-label="隐藏 名称"`/`"显示 名称"`）、锁按钮（`aria-label="锁定 名称"`/`"解锁 名称"`）。
  - 交互：单击选中（不受最外层组规则限制）、双击名称进入重命名（Enter 提交 / Esc 取消）、上下方向键移动焦点、Enter 重命名、`aria-selected` 反映选中态。

- [ ] **Step 1: 写失败测试**

```tsx
it('renders topmost node first', () => { /* 添加 a 再添加 b → 列表第一项是 b */ })
it('toggles visibility without changing selection', () => { /* 点眼睛 → visible:false，selectedIds 不变 */ })
it('renaming commits on Enter and creates one history entry', () => { /* ... */ })
it('locked nodes are not selectable from the canvas but are from the panel', () => { /* ... */ })
it('keyboard arrows move the focused row', () => { /* ↓ → 焦点到下一行 */ })
it('panel selection is not promoted to the outermost group', () => { /* 点组内子节点 → selectedIds === [子节点] */ })
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

列表容器 `role="tree"`，行 `role="treeitem"` + `aria-level` + `aria-selected`。拖拽重排留给 Task 11 的 `reorderNodes`。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(panels): layers panel with visibility lock and rename"`

---

### Task 11: 结构操作 —— 层级、分组、复制、对齐分布

**Files:**
- Create: `src/editor/ops/structure.ts`、`src/editor/ops/align.ts`、`src/editor/panels/AlignBar.tsx`
- Modify: `src/editor/panels/LayersPanel.tsx`（拖拽重排、右键菜单）
- Test: `src/editor/ops/structure.test.ts`、`src/editor/ops/align.test.ts`

**Interfaces:**
- Consumes: Task 3 store、Task 2 几何。
- Produces:
  - `bringToFront(ids)`、`sendToBack(ids)`、`bringForward(ids)`、`sendBackward(ids)`：在同层内重排 `childrenByParent` 数组。
  - `groupNodes(ids: NodeId[]): NodeId | null`：新建组，插到最高层选中节点的位置，把选中节点按原相对顺序挂进去，返回组 id。
  - `ungroupNodes(ids: NodeId[]): NodeId[]`：解散组，子节点按原顺序插回组的位置，返回被解散的组 id 列表。
  - `duplicateNodes(ids: NodeId[]): NodeId[]`：深拷贝（含后代），偏移 10px，插入到原节点之后。
  - `reorderNodes(dragId: NodeId, targetId: NodeId, position: 'before' | 'after' | 'inside'): void`。
  - `alignNodes(ids, edge: 'left'|'hcenter'|'right'|'top'|'vcenter'|'bottom'): void`
  - `distributeNodes(ids, axis: 'h'|'v'): void`（等间距，最少 3 个节点）
  - `<AlignBar />`：6 个对齐按钮 + 2 个分布按钮，`aria-label` 中文，少于 2 个选中时禁用。

- [ ] **Step 1: 写失败测试**

```ts
it('groups selected nodes in original relative order', () => { /* [a,b,c] 选 a,c → 组子节点 [a,c] */ })
it('ungroup restores children at the group position', () => { /* 解组后数组顺序正确 */ })
it('nests groups and ungroups one level at a time', () => { /* g1 > g2 > [a,b]；解组 g1 → g2 变顶层 */ })
it('undoing a group operation restores parent pointers', () => { /* 分组 → undo → 子节点 parentId 恢复 null */ })
it('duplicate deep-copies descendants with new ids', () => { /* 组 + 2 子节点 → 复制后 6 个节点，无共享 id */ })
it('align left sets every node x to the selection min x', () => { /* ... */ })
it('distribute makes equal gaps', () => { /* 三个不同宽度的矩形 → 间隙相等 */ })
it('reorder inside moves a node into a group at the given index', () => { /* ... */ })
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

分组/解组/复制必须在 `begin`/`end` 内完成。`ungroup` 后调用 `pruneStores` 的清理逻辑（若被解散的组是 `enteredGroupId`）。所有操作结束调 `syncGroupBounds`。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(ops): z-order group ungroup duplicate align distribute"`

---

### Task 12: 智能参考线吸附

**Files:**
- Create: `src/editor/model/snap.ts`、`src/editor/render/Guides.tsx`
- Modify: `src/editor/tools/transformTool.ts`（移动时应用吸附）
- Test: `src/editor/model/snap.test.ts`

**Interfaces:**
- Consumes: Task 2 几何、Task 3 store。
- Produces:
  - `type Guide = { axis: 'x' | 'y'; position: number; from: number; to: number }`
  - `computeSnap(moving: Rect, candidates: Rect[], zoom: number): { delta: Vec2; guides: Guide[] }`：阈值 `8 / zoom` 世界单位；每轴只取最优一条；6 条线（左/中/右 × 上/中/下）。
  - `useUIStore.guides: Guide[]`、`setGuides(g)`。
  - `<Guides />`：在覆盖层画 1px（`1/zoom`）粉色参考线，`pointer-events="none"`。

- [ ] **Step 1: 写失败测试**

```ts
it('snaps the left edge to a candidate left edge within the threshold', () => { /* 差 3px @zoom1 → 吸附，delta.x 使左对齐 */ })
it('does not snap beyond 8 screen pixels', () => { /* 差 9px @zoom1 → 不吸附 */ })
it('scales the threshold with zoom', () => { /* @zoom 4，差 20 世界单位 = 5 屏幕像素 → 吸附 */ })
it('picks at most one guide per axis, the nearest', () => { /* 两个候选 2px 与 6px → 取 2px */ })
it('returns no guides when there are no candidates', () => { /* 空数组 → delta 0, guides [] */ })
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

线性扫描（Spec §9 允许）。候选 = 可见、未锁定、与移动节点同层的节点包围盒。移动结束时清空 `guides`。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(snap): smart guides with zoom-aware threshold"`

---

### Task 13: 文本工具与内联编辑

**Files:**
- Create: `src/editor/model/text.ts`、`src/editor/tools/textTool.ts`、`src/editor/render/TextEditor.tsx`
- Modify: `src/editor/render/ShapeNode.tsx`（文本渲染用测量值）
- Test: `src/editor/model/text.test.ts`、`src/editor/render/TextEditor.test.tsx`

**Interfaces:**
- Consumes: Task 3 store、Task 4 stores。
- Produces:
  - `type TextMeasurer = (lines: string[], style: { fontSize: number; fontFamily: string; fontWeight: number; lineHeight: number; maxWidth?: number }): { width: number; height: number }`
  - `defaultMeasurer: TextMeasurer`（canvas 2d `measureText`，按 `maxWidth` 折行）
  - `measureNode(node: TextNode, measurer?: TextMeasurer): { width: number; height: number }`
  - `<TextEditor />`：当 `uiStore.editingTextId` 非空时，在画布对应位置渲染透明 `<textarea>`，样式与 SVG 文本一致；Enter 换行、Esc 提交、blur 提交。
  - `makeTextTool(measurer?: TextMeasurer): Tool`：单击创建 `autoWidth: true` 文本；拖拽创建 `autoWidth: false` 固定宽度。

- [ ] **Step 1: 写失败测试**

```ts
it('auto-width text grows with content', () => { /* 注入假 measurer：每字符 10px → "abc" 宽 30 */ })
it('fixed-width text wraps at maxWidth and grows in height', () => { /* ... */ })
it('height is the line count times line height', () => { /* 3 行 × 24 = 72 */ })
it('empty text keeps a caret-sized box instead of zero', () => { /* width >= fontSize * 0.5 */ })
```

```tsx
it('opens a textarea on double click and commits on Escape', () => { /* 双击文本 → textarea 存在 → 输入 → Esc → 节点 text 更新 */ })
it('does not leak keystrokes to the canvas shortcuts while editing', () => { /* 输入 "v" 不切换工具 */ })
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

`measureNode` 在每次文本内容/样式变更后调用，写回 `width/height`（同一事务内）。jsdom 没有 canvas，`defaultMeasurer` 在 `getContext('2d')` 返回 null 时退化为字符宽度估算（`fontSize * 0.6`），保证测试与 SSR 不崩。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(text): text tool with inline editing and measurement"`

---

### Task 14: 钢笔工具与路径编辑模式

**Files:**
- Create: `src/editor/model/bezier.ts`、`src/editor/tools/penTool.ts`、`src/editor/tools/pathEdit.ts`、`src/editor/render/PathEditOverlay.tsx`
- Modify: `src/editor/render/ShapeNode.tsx`（`d` 由 `bezier.ts` 生成）、`src/editor/model/geometry.ts`（`pathToSvgD` 移到 `bezier.ts` 或复用）
- Test: `src/editor/model/bezier.test.ts`、`src/editor/tools/pathEdit.test.ts`

**Interfaces:**
- Consumes: Task 3 store、Task 4 stores、Task 6 `Tool`。
- Produces:
  - `pathToSvgD(points: PathPoint[], closed: boolean): string`：`M`/`C`/`L`/`Z`。
  - `splitCubic(p0, c0, c1, p1, t): [PathPoint, PathPoint]`（de Casteljau 分割，形状不变）
  - `nearestOnPath(points, closed, p, zoom): { segment: number; t: number; distance: number }`
  - `insertAnchor(points: PathPoint[], segment: number, t: number): PathPoint[]`
  - `deleteAnchors(points: PathPoint[], indices: number[]): PathPoint[]`
  - `toggleSmooth(points: PathPoint[], index: number): PathPoint[]`
  - `mirrorHandle(points, index, which: 'in' | 'out', next: Vec2): PathPoint[]`
  - `makePenTool(): Tool`：单击加尖角点、按下拖拽拉对称手柄、点首点闭合、Enter/Esc 结束、Backspace 删末点。
  - `<PathEditOverlay />`：锚点 6px 方块（`6/zoom`）、手柄 5px 圆点 + 连线；`data-anchor-index`；`pointer-events` 仅锚点与手柄开启。

- [ ] **Step 1: 写失败测试**

```ts
it('emits M C L Z for a mixed path', () => {
  expect(pathToSvgD([{ x: 0, y: 0, handleIn: null, handleOut: { x: 10, y: 0 } },
                     { x: 50, y: 50, handleIn: null, handleOut: null }], true))
    .toBe('M 0 0 C 10 0 50 50 50 50 Z')
})
it('splitting a cubic preserves the curve shape', () => {
  // 取 t=0.5 分割，采样 20 个点比较分割前后坐标差 < 1e-6
})
it('inserting an anchor at t keeps the path unchanged', () => { /* 同上，采样比较 */ })
it('deleting down to one point removes the whole path', () => { /* deleteAnchors 后 <2 点 → 节点被删除 */ })
it('toggleSmooth adds mirrored handles', () => { /* 尖角 → handleIn/Out 互为相反数 */ })
it('mirrorHandle keeps the opposite handle collinear unless alt is held', () => { /* alt → 断开对称 */ })
it('a closed path cannot be closed twice', () => { /* 点首点两次 → 仍是一条路径 */ })
it('pen clicks produce corner points, drags produce symmetric handles', () => { /* ... */ })
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

进入/退出编辑模式：双击路径或选中后 Enter → `setPathEditing(id)`；Esc 或双击空白 → `null`。锚点拖拽与手柄拖拽各自包一个事务。插入锚点用 `nearestOnPath` 找段与 `t`。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(path): pen tool and path editing mode"`

---

### Task 15: 键盘快捷键

**Files:**
- Create: `src/editor/keyboard/shortcuts.ts`、`src/editor/keyboard/useKeyboard.ts`
- Modify: `src/app/App.tsx`
- Test: `src/editor/keyboard/shortcuts.test.ts`、`src/editor/keyboard/useKeyboard.test.tsx`

**Interfaces:**
- Consumes: 全部 store 与 ops。
- Produces:
  - `type Command = 'tool.select' | 'tool.rect' | 'tool.ellipse' | 'tool.line' | 'tool.pen' | 'tool.text' | 'tool.hand' | 'edit.undo' | 'edit.redo' | 'edit.duplicate' | 'edit.delete' | 'edit.group' | 'edit.ungroup' | 'order.front' | 'order.back' | 'order.forward' | 'order.backward' | 'view.fit' | 'view.zoom100' | 'view.zoomIn' | 'view.zoomOut' | 'edit.enterPath' | 'edit.escape'`
  - `resolveCommand(e: KeyboardEvent, ctx: { targetIsEditable: boolean }): Command | null`：可编辑元素内只放行 Esc；`meta`/`ctrl` 归一。
  - `runCommand(cmd: Command): void`
  - `useKeyboard()`：挂 `keydown` 到 `window`；空格按下/抬起切换临时手型。

- [ ] **Step 1: 写失败测试**

```ts
it('maps V R O L P T H to tools', () => { /* ... */ })
it('ignores shortcuts inside inputs and textareas except Escape', () => { /* targetIsEditable:true → 'v' 返回 null，Escape 返回 'edit.escape' */ })
it('maps cmd/ctrl+z and shift+z', () => { /* ... */ })
it('maps cmd+] and shift+cmd+] to order commands', () => { /* ... */ })
it('does not fire when a modifier-only key is pressed', () => { /* Shift → null */ })
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

`runCommand` 只调 store 方法，不含逻辑。删除走 `removeNodes` + `pruneStores`。空格临时手型：记住切换前的工具，抬起时恢复。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(keyboard): shortcut map and global handler"`

---

### Task 16: SVG 导出

**Files:**
- Create: `src/editor/io/exportSvg.ts`、`src/editor/io/download.ts`
- Test: `src/editor/io/exportSvg.test.ts`

**Interfaces:**
- Consumes: Task 3 `Doc`、Task 2 `bboxOf`/`unionRects`、Task 14 `pathToSvgD`。
- Produces:
  - `buildSvg(doc: Doc, opts: { ids?: NodeId[]; padding?: number }): string`：只含可见节点；`viewBox` 取选择包围盒或全部内容包围盒（含 padding，默认 0）；样式内联为属性；组导出为 `<g>`；旋转导出为 `transform="rotate(a cx cy)"`；文本每行一个 `<tspan x dy="1em">` + `text-anchor`；**不输出** `data-node-id`、`data-layer` 或任何编辑器字段。
  - `downloadText(filename: string, content: string, mime: string): void`

- [ ] **Step 1: 写失败测试**

```ts
it('exports a rect with inlined fill and stroke', () => {
  expect(buildSvg(docWithRect)).toContain('<rect x="0" y="0" width="100" height="50" rx="0" fill="#4C8DFF"')
})
it('exports rotation as a rotate transform around the center', () => {
  expect(buildSvg(docWithRotatedRect)).toContain('transform="rotate(45 50 25)"')
})
it('exports groups as g and skips hidden nodes', () => { /* ... */ })
it('exports multi-line text as tspans with dy', () => {
  expect(buildSvg(docWithTwoLineText)).toContain('<tspan x="0" dy="1em">B</tspan>')
})
it('uses the selection bbox for the viewBox', () => { /* ids:[a] → viewBox 等于 a 的 bbox */ })
it('never emits editor metadata', () => { /* 不含 data-node-id / data-layer / translate(-... */ })
it('handles zero-size content without NaN in viewBox', () => { /* 0×0 → viewBox 宽度至少 1 */ })
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

字符串拼装，不碰 DOM。属性顺序固定：几何 → 变换 → 样式。颜色保持 `#RRGGBB`，不透明度为 1 时省略属性。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(io): clean structured svg export"`

---

### Task 17: PNG 导出、JSON 文件与自动保存

**Files:**
- Create: `src/editor/io/exportPng.ts`、`src/editor/io/persist.ts`、`src/editor/io/fileIO.ts`
- Test: `src/editor/io/persist.test.ts`、`src/editor/io/fileIO.test.ts`

**Interfaces:**
- Consumes: Task 16 `buildSvg`、Task 3 store。
- Produces:
  - `exportPng(doc: Doc, opts: { scale?: number; ids?: NodeId[] }): Promise<Blob>`：`scale` 默认 2；SVG → `Blob` → `Image` → canvas → `toBlob`。
  - `saveToStorage(doc: Doc): void`、`loadFromStorage(): Doc | null`：key `vector-editor.doc.v1`，存 `{ version: 1, doc }`。
  - `startAutosave(): () => void`：订阅 `useDocumentStore`，防抖 1000ms，返回取消订阅函数。
  - `exportJson(doc: Doc): string`、`importJson(raw: string): Doc`：校验 `version === 1` 且 `nodes`/`childrenByParent` 存在，非法抛 `Error('文件格式不正确')`。

- [ ] **Step 1: 写失败测试**

```ts
it('round-trips a document through JSON', () => { expect(importJson(exportJson(doc))).toEqual(doc) })
it('rejects corrupt json without throwing away the current doc', () => {
  expect(() => importJson('{"version":2}')).toThrow('文件格式不正确')
})
it('rejects a payload whose node ids and children are inconsistent', () => { /* children 引用不存在的 id → 抛错 */ })
it('writes and reads back from storage', () => { /* saveToStorage → loadFromStorage 相等 */ })
it('returns null for missing or malformed storage', () => { /* localStorage 为空 → null；坏 JSON → null */ })
it('autosave debounces to a single write', () => {
  // 连续 5 次 mutate，快进 1000ms → localStorage.setItem 只调用一次
})
```

- [ ] **Step 2: 运行确认失败** — FAIL。

- [ ] **Step 3: 实现**

`startAutosave` 用 `setTimeout` 防抖，卸载时 `clearTimeout`。`exportPng` 用 `createImageBitmap` 优先，失败回退 `new Image()` + `URL.createObjectURL`，用完 `revokeObjectURL`。

- [ ] **Step 4: 运行确认通过** — PASS。

- [ ] **Step 5: 提交** — `git commit -m "feat(io): png export json files and autosave"`

---

### Task 18: 顶栏、导出菜单、响应式布局与端到端冒烟

**Files:**
- Create: `src/editor/panels/TopBar.tsx`、`src/editor/panels/ExportMenu.tsx`、`src/editor/panels/Toolbar.tsx`（从占位替换为真实工具按钮）
- Modify: `src/app/App.tsx`、`src/app/styles/global.css`
- Create: `playwright.config.ts`、`e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: 全部前面的模块。
- Produces:
  - `<Toolbar />`：7 个工具按钮，`aria-pressed` 反映 `activeTool`，`aria-label` 中文，Phosphor 图标。
  - `<TopBar />`：撤销/重做按钮（`disabled` 跟随 `canUndo`/`canRedo`）、缩放百分比显示、`<ExportMenu />`（导出 SVG / 导出 PNG / 导出 JSON / 导入 JSON）。
  - `<ExportMenu />`：`role="menu"`，键盘可操作，Esc 关闭。

- [ ] **Step 1: 写端到端冒烟测试**

```ts
test('draw select recolor export', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '矩形' }).click()
  const canvas = page.getByRole('application', { name: '画布' })
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + 300, box.y + 250, { steps: 8 })
  await page.mouse.up()
  await page.getByRole('button', { name: '选择' }).click()
  await page.mouse.click(box.x + 200, box.y + 175)
  const fill = page.getByLabel('填充颜色')
  await fill.fill('#FF0000')
  await fill.press('Enter')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出' }).click()
  await page.getByRole('menuitem', { name: '导出 SVG' }).click()
  const file = await (await download).path()
  const svg = fs.readFileSync(file!, 'utf8')
  expect(svg).toContain('<rect')
  expect(svg).toContain('#FF0000')
})
```

- [ ] **Step 2: 运行确认失败** — `npx playwright install --with-deps chromium` 后 `npm run e2e` → FAIL（按钮不存在）。

- [ ] **Step 3: 实现**

响应式：`@media (max-width: 1024px)` 收起右侧属性面板为可切换抽屉；`@media (max-width: 640px)` 收起图层面板并显示提示"建议在桌面端使用"。顶栏按钮全部 `aria-label`。`playwright.config.ts` 配 `webServer: { command: 'npm run dev', port: 5173 }`。

- [ ] **Step 4: 运行确认通过** — `npm run e2e` → PASS；`npm run test:run` → 全绿；`npm run typecheck` → 无错误。

- [ ] **Step 5: 无障碍与响应式走查**

键盘 Tab 走一遍：工具栏 → 画布 → 图层面板 → 属性面板，焦点环可见；`prefers-reduced-motion: reduce` 下无过渡；1440 / 1024 / 375 宽度下无横向滚动。

- [ ] **Step 6: 提交** — `git commit -m "feat(app): toolbar topbar export menu responsive layout and e2e smoke"`

---

## 自审记录

- **Spec 覆盖**：§2 目标逐条对应 Task 2–17；§7.6.1 路径编辑 → Task 14；§7.9 文本尺寸模型 → Task 13；§7.12 键盘 → Task 15；§7.13 设计令牌 → Task 1；§8 质量门槛 → 各任务的 Vitest + Task 18 的 Playwright。
- **补齐的缺口**：Task 4 增加 `pruneStores`，覆盖 Spec §7.2 提到但原文没有落点的"撤销后清理选择集"；Task 10 明确图层面板点选不受"最外层组"规则限制（Spec §7.5 末条）；Task 18 增加窄屏布局与 reduced-motion 走查（Spec §8 末条）。
- **类型一致性**：`WorldEvent` 在 Task 6 定义，Task 7/8/14 消费；`HandleId` 只在 Task 8 内部使用；`TextMeasurer` 在 Task 13 定义并在测试注入。
- **Review Focus 落点**：退化几何 → Task 2/7/16；删除残留 → Task 3/4；嵌套组 → Task 11；数值输入边界 → Task 9；缩放极限 → Task 5/8。
