# 矢量设计编辑器 — 设计文档

日期：2026-12-03
状态：待批准

## 1. 意图与为什么

做一个跑在浏览器里的矢量设计工具，定位是 **Figma-lite 核心**：能把几个形状、一条钢笔路径和一段文字摆成一张图，选中、移动、缩放、旋转、调图层、改样式，最后导出 SVG 或 PNG。

不是为了对标 Figma。是为了做出一个**真正好用**的矢量编辑器：每个交互都跟手，每个面板都能用键盘操作，导出的 SVG 干净到可以直接丢进生产代码里。后者是这个工具区别于"玩具画板"的核心价值——SVG 导出不是截图，是结构化、可读、可再编辑的产物。

使用者：做界面和插图、需要快速产出矢量素材的人。

## 2. 目标

- 图形：矩形、椭圆、直线、钢笔路径（含贝塞尔）、文本、分组
- 路径编辑模式：对已有路径增删锚点、拖动锚点、调整贝塞尔手柄、切换尖角/平滑
- 画布：无限画布，缩放平移，光标为中心的滚轮缩放
- 选择：单击、Shift 多选、框选、图层面板选择
- 变换：拖动移动、8 个手柄缩放、角外侧旋转；Shift 等比、Alt 中心缩放；方向键微调
- 样式：纯色填充、描边（颜色/宽度/虚线/端点/拐角）、透明度、圆角
- 结构：图层树、拖拽重排、重命名、显示/隐藏、锁定、分组/解组、层级置顶置底
- 辅助：对齐（6 向）、分布、拖动时的智能参考线吸附
- 历史：撤销/重做，拖动合并为一步
- 导出：SVG（结构化、干净）、PNG（2×）
- 持久化：localStorage 自动保存 + JSON 文件导入导出
- 键盘：完整快捷键覆盖，所有拖动操作都有数值输入框作为替代路径

## 3. 非目标

- 布尔运算（并/交/差）、渐变填充、蒙版、组件与实例、描边对齐方式（内/外/中）
- 多人协作、云端存储、账号体系
- 移动端/触屏手势（只做桌面鼠标 + 键盘）
- 位图导入、滤镜、混合模式
- 插件系统

## 4. 反目标（技术上做成了，也算失败）

- 拖动掉帧。任何拖拽路径都不允许出现可感知的延迟，包括 1000 个图形时。
- 导出的 SVG 里出现 `translate(...)` 包裹一切的巨型 `<g>` 或内联的编辑器元数据。导出的应该是干净的几何。
- 撤销栈把一次拖动拆成 200 步。
- 只能靠鼠标。任何一个操作如果只能拖出来，就不合格。

## 5. 约束

- 浏览器端，无后端。
- Vite 7 + React 19 + TypeScript 5，npm。
- 图标：Phosphor Icons（`@phosphor-icons/react`），不使用 emoji 作为结构图标。
- 只支持现代 Chromium / Firefox / Safari 最近两个大版本。
- 中文界面，文案简洁。

## 6. 方案选择

三个候选，核心差异在渲染层：

| 方案 | 做法 | 优点 | 代价 |
|---|---|---|---|
| **A. React + SVG DOM**（已选） | 每个图形是真实 SVG 节点 | 导出零成本、图形永远清晰、调试直观、路径编辑自然、代码量最小 | 数千图形时需裁剪与 memo；文本编辑需 HTML 叠层 |
| B. react-konva（Canvas） | Konva 管理画布，自带 Transformer | 万级图形不卡、变换手柄现成 | 多一层抽象、SVG 导出有偏差、包体大、数据模型被绑住 |
| C. 裸 Canvas 2D 自写 | 自算矩阵、自写命中检测 | 性能上限最高、完全可控 | 便利全部手写，工期约翻倍，文本测量是坑 |

选 A。核心范围是几百到几千个图形，SVG 完全撑得住；而"导出干净 SVG"和"钢笔路径编辑"是本产品的核心价值，这两件事在 SVG 模型下是顺水推舟，在 Canvas 模型下是逆流而上。性能墙如果真的撞上，换 Canvas 是渐进的，不需要推翻数据模型。

## 7. 架构

```
src/
  app/           App.tsx、布局外壳、主题
  editor/
    model/       types.ts、geometry.ts、matrix.ts、ids.ts、snap.ts
    store/       documentStore.ts、uiStore.ts、history.ts
    render/      Canvas.tsx、ShapeNode.tsx、Overlay.tsx、TextEditor.tsx
    tools/       select.ts、shape.ts、pen.ts、text.ts、pan.ts、toolRegistry.ts
    panels/      Toolbar、TopBar、LayersPanel、PropertiesPanel、AlignBar
    io/          exportSvg.ts、exportPng.ts、persist.ts
    keyboard/    shortcuts.ts、useKeyboard.ts
```

### 7.1 数据模型

扁平节点表 + 父指针 + 显式子序列，不做嵌套变换树。

```ts
type NodeId = string;
type Paint = { type: 'solid'; color: string; opacity: number };
type Stroke = {
  color: string; width: number; opacity: number;
  dash: number[] | null; cap: 'butt' | 'round' | 'square';
  join: 'miter' | 'round' | 'bevel';
};

interface BaseNode {
  id: NodeId;
  type: 'rect' | 'ellipse' | 'line' | 'path' | 'text' | 'group';
  parentId: NodeId | null;
  name: string;
  x: number; y: number;        // 世界坐标，节点局部原点的位置
  width: number; height: number; // 局部包围盒尺寸
  rotation: number;            // 度，绕包围盒中心
  opacity: number;
  visible: boolean;
  locked: boolean;
  fill: Paint | null;
  stroke: Stroke | null;
}
```

各类型的额外字段：

- `rect`: `cornerRadius: number`（四角统一）
- `ellipse`: 无（在 `0..w × 0..h` 内内切）
- `line`: `points: [x1,y1,x2,y2]`，局部坐标
- `path`: `points: PathPoint[]`，局部坐标；`closed: boolean`
- `text`: `text: string`、`fontSize`、`fontFamily`、`fontWeight`、`align`、`lineHeight`、`autoWidth: boolean`
- `group`: 无填充描边，`x/y/width/height` 是子节点包围盒的缓存

```ts
interface PathPoint {
  x: number; y: number;
  // 进入/离开该点的贝塞尔控制柄，相对该点的偏移；null 表示尖角
  handleIn: { x: number; y: number } | null;
  handleOut: { x: number; y: number } | null;
}
```

**组的不变量：**

- `group.rotation` 永远为 0。旋转组 = 把旋转逐个烘焙进子节点（绕组包围盒中心旋转每个子节点的位置和角度）。
- `group.x/y/width/height` 是子节点轴对齐包围盒的缓存值，任何子节点变更后重算。它们不是独立的变换来源。
- 组的缩放只支持等比。理由见 §7.7。
- 组不参与命中检测本身，只在"点击时选中最外层组"这一步被用到（§7.5）。

**关键决定：子节点坐标存世界坐标，不是相对父组。** 组是逻辑容器（选择、排序、显隐、锁定），不是变换上下文。移动组 = 遍历子节点各自平移。这样省掉了嵌套变换矩阵的求逆、旋转组后的坐标换算、以及图层面板里的坐标系歧义——代价是组不能被非等比缩放（等比缩放可以，靠逐个缩放子节点）。这个交换在本范围内明确划算。

文档结构：

```ts
interface Doc {
  nodes: Record<NodeId, BaseNode>;
  childrenByParent: Record<NodeId | 'root', NodeId[]>; // 数组末尾 = 最上层
  pageBounds?: { width: number; height: number };       // 可选画板边界，用于导出
}
```

### 7.2 状态分层

三个独立 store，只有第一个进历史：

| Store | 内容 | 进历史 |
|---|---|---|
| `documentStore` | `Doc`（nodes + childrenByParent） | 是 |
| `selectionStore` | `selectedIds: NodeId[]`、`hoveredId` | 否 |
| `uiStore` | `viewport{tx,ty,zoom}`、`activeTool`、`draft`、`editingTextId`、面板开合 | 否 |

选择不进历史是刻意的：撤销应该撤"图形变了"，不是"光标挪了"。撤销后如果选中的节点已不存在，选择集在订阅里自动清理。

### 7.3 历史

**快照式，不是命令逆操作式。** 文档用 Immer 做不可变更新，未改动的节点对象在快照之间共享引用，所以一次快照的实际内存开销只是变化的节点加一层索引表。几千节点的文档，100 步历史是几百 KB 量级。

```ts
interface HistoryEntry { doc: Doc; label: string; }
// undoStack: HistoryEntry[]，redoStack: HistoryEntry[]，上限 100
```

事务边界：

- `begin(label)` 在 pointerdown / 输入框 focus 时开事务
- `end()` 在 pointerup / blur / 防抖 300ms 后落一次快照
- 事务内所有变更合并为一步

比命令模式少写一半代码，而且不会出现"逆操作算错了导致状态漂移"这类最难查的 bug。

### 7.4 视口与坐标

```
screen = world * zoom + translate
world  = (screen - translate) / zoom
```

- 外层 `<svg>` 铺满容器，内层 `<g transform="translate(tx,ty) scale(zoom)">` 承载所有图形
- 以光标为中心缩放：`t' = p - (p - t) * (z'/z)`
- 滚轮：`ctrl/meta + wheel` 缩放（触控板双指捏合也走这条）；`wheel` 垂直平移；`shift + wheel` 水平平移
- 空格拖拽 / 中键拖拽 平移
- 缩放范围 0.02 – 64
- 所有指针坐标在进入工具逻辑前统一转成世界坐标，工具内部只处理世界坐标

### 7.5 渲染与命中

- 图形层：`<g>` 下按 `childrenByParent` 顺序渲染，`<ShapeNode>` 用 `React.memo`，props 只传节点对象 + 是否选中
- 覆盖层：独立 `<g>`，画选中框、手柄、框选矩形、参考线。不拦截指针事件（`pointer-events: none`），手柄单独开启
- 命中：图形带 `data-node-id`，`pointerdown` 时 `target.closest('[data-node-id]')` 取 id。组节点本身不带 `data-node-id`，避免误命中。
- 选择语义（点击一个子图形时选中谁）：
  - 默认选中它所属的**最外层组**（Figma 行为）
  - 双击进入组：`selectionStore.enteredGroupId` 记录当前进入的组，此后点击选中该组内的子节点
  - 双击组外空白或按 Esc 退出一层
  - 双击文本 = 编辑文本；双击路径 = 进入路径编辑模式。文本和路径是叶子节点，不与"双击进组"冲突
  - 双击图层面板里的名字 = 重命名，与画布上的双击互不干扰
  - 图层面板点选不受"最外层组"规则限制，点哪个选哪个
- 无填充图形需要 `pointer-events="all"`，否则内部点不中
- 视口裁剪：只渲染视口外扩 200px 内的节点（`uiStore.viewport` 变化时计算可见集合），1000 节点以上才启用，避免小文档白算
- 旋转图形的轴对齐包围盒：`bboxOf(node)` 用四角旋转后取 min/max，用于框选和导出

### 7.6 工具

工具实现统一接口，注册表驱动，快捷键切换：

```ts
interface Tool {
  cursor: string;
  onPointerDown(e: WorldEvent): void;
  onPointerMove(e: WorldEvent): void;
  onPointerUp(e: WorldEvent): void;
  onKeyDown?(e: KeyboardEvent): void;
  onActivate?(): void;
  onDeactivate?(): void;
}
```

| 工具 | 快捷键 | 行为 |
|---|---|---|
| 选择 | V | 单击选中；Shift 切换；空白拖拽框选；拖图形移动；拖手柄缩放；角外旋转 |
| 矩形 | R | 拖拽创建；Shift 正方形；Alt 从中心；单击创建 100×100 |
| 椭圆 | O | 同上，Shift 正圆 |
| 直线 | L | 拖拽创建；Shift 吸附 15° |
| 钢笔 | P | 单击加尖角点；按下拖拽拉出贝塞尔柄；点首点闭合；Enter/Esc 完成；Backspace 删末点 |
| 文本 | T | 单击放置，进入 HTML 叠层编辑 |
| 手型 | H / 空格 | 平移 |

创建后自动切回选择工具并选中新图形（Figma 行为），按住空格再画可以连续创建。

### 7.6.1 路径编辑模式

双击路径（或选中路径后按 Enter）进入，`uiStore.pathEditingId` 记录编辑对象。退出：Esc 或双击空白。

- **锚点**：画成 6px 方块，选中的填充为强调色。单击选中，Shift 多选，框选可选多个
- **手柄**：选中锚点后显示它的 `handleIn` / `handleOut`，画成 5px 圆点 + 连线
- **拖动锚点**：移动锚点本身，手柄跟着走
- **拖动锚点手柄**：调整贝塞尔曲率。默认对侧手柄镜像（保持平滑）；按住 Alt 断开对称，变成尖角
- **双击路径段**：在该位置插入锚点（用 de Casteljau 分割曲线，插入后曲线形状不变）
- **Delete / Backspace**：删除选中锚点；剩少于 2 个点时整个路径删除
- **双击已有锚点**：在尖角/平滑之间切换
- **键盘等价物**：选中的锚点可以在属性面板里输入 X/Y 精确移动；手柄的数值输入不做，用 Alt 断开对称代替精确调整。这一点明确记为与"所有拖动都有数值替代"的例外，理由是贝塞尔手柄的数值调整超出本范围
- **钢笔工具在编辑模式内**：在路径末端点击可以继续延长

路径编辑的每次拖动同样合并为一个历史步骤。

### 7.7 变换

- 单选：手柄框跟随节点旋转角，8 个手柄都在节点局部坐标系里工作。因为模型存的是 `x/y/w/h/rotation`，沿局部轴的非等比缩放是可表达的，单节点不做限制
- 多选：轴对齐包围盒
  - 选中的节点全部未旋转：8 个手柄可用
  - 任一节点带旋转角：只保留 4 个角手柄（等比缩放）。侧边手柄在轴对齐框里做非等比缩放会对旋转节点产生剪切，模型表达不了，所以隐藏而不是给出近似结果
- 组：只有 4 个角手柄，等比缩放。缩放时逐个缩放子节点的位置与尺寸，并把组的旋转烘焙进子节点（`group.rotation` 恒为 0）
- 8 个缩放手柄 + 四角外侧 24px 旋转热区
- Shift 锁等比，Alt 以中心为基准
- 缩放的最小尺寸 1px，禁止翻转到负值（到 0 就停）
- 旋转按 15° 吸附（按住 Shift）
- 方向键微调 1px，Shift + 方向键 10px
- 拖动超过 4px 才算开始拖，避免误触

**缩放时什么跟着变（我的判断，可推翻）：**

- 普通缩放是纯几何的：`stroke.width`、`dash`、`cornerRadius`、`fontSize` 保持原值。1px 描边缩放后还是 1px，这是 Figma 的默认行为
- 按住 Cmd/Ctrl 拖动缩放 = 视觉缩放：上述属性按比例一起变。组和多选的缩放也是纯几何，不隐式放大描边
- 文本：角手柄缩放字号；固定宽度文本的侧边手柄只改框宽并重排，不改字号

### 7.8 智能参考线

拖动单个节点时，把它和所有可见同级节点的 6 条边/中线两两比较，距离小于 8px（屏幕像素，除以 zoom 换算）就吸附并画出粉色参考线。同一轴最多取一条最优吸附。

### 7.9 文本编辑

**尺寸模型（我的判断，可推翻）：**

- 单击创建 = 自动宽度文本，`width/height` 由内容测量得出，随输入实时更新
- 拖拽创建 = 固定宽度文本框，`width` 固定，`height` 随内容自动增高
- `autoWidth: boolean` 是节点上的显式字段，决定上面两种行为；`height` 始终是测量值，不手工编辑
- 自动宽度文本的 `align` 无效（框宽等于内容宽），属性面板里禁用对齐按钮
- 角手柄缩放字号并保持 `autoWidth`；固定宽度文本的侧边手柄改框宽并重排

渲染用 `<text>`，只负责显示。双击或点文本工具放置后，在画布对应位置叠一个透明 `<textarea>`，样式与 SVG 文本一致（同字体、同字号、同行高、同宽度），实时同步回节点。Esc / 点外部提交，Enter 换行。尺寸用 `getBBox()` 测量。

**多行导出**：每行一个 `<tspan x=... dy="1em">`，`text-anchor` 对应 `align`。

**文本格式控件（在属性面板，选中文本时出现）：**

- 字体：下拉，内置 8 个常用无衬线 + 等宽字体（Inter、Helvetica/Arial、Segoe UI、Roboto、Georgia、Times New Roman、Menlo、JetBrains Mono），不做自由输入
- 字号、字重（400/500/600/700）、行高、对齐（左/中/右）
- 多选文本时显示共同值，不一致显示"混合"

### 7.10 图层与属性面板

**图层**：树形，`childrenByParent` 反向渲染（最上层在最上面）。支持拖拽重排（同层排序 + 跨组移动，落点高亮）、双击重命名、眼睛/锁图标切换、右键菜单（置顶/置底/上移/下移/分组/解组/删除/复制）。

**属性**：X/Y/W/H 数值输入（支持拖拽标签调值）、旋转、圆角（仅矩形）、填充（色板 + 十六进制输入 + 不透明度）、描边（同上 + 宽度 + 虚线 + 端点 + 拐角）、整体不透明度。多选时显示共同值，不一致的显示 `混合`。数值输入框按 Enter 提交、Esc 还原、↑↓ 步进。

**对齐**：左/水平居中/右/上/垂直居中/下 六个按钮，按选择包围盒对齐；分布按钮在两个及以上节点时可用。

### 7.11 导出

**SVG**：不序列化 DOM，从文档重新构建一个干净的 `<svg>`：

- 只导出可见节点，`viewBox` 取选择包围盒或全部内容包围盒
- 样式内联成属性，不留编辑器字段
- 组导出为 `<g>`，旋转导出为 `transform="rotate(a cx cy)"`
- 路径导出为 `<path d="...">`，直线导出为 `<line>`
- 文本导出为 `<text>` + `font-family`（不嵌入字体，这是已知取舍，导出面板里说明）

**PNG**：SVG 字符串 → Blob → `Image` → canvas 按 2× 绘制 → `toBlob` → 下载。因为 SVG 由我们生成、不含外部引用，不会污染 canvas。

**文件**：JSON 导出/导入整个 `Doc`；localStorage 每 1 秒防抖自动保存，启动时恢复。

### 7.12 键盘与无障碍

- 工具：V R O L P T H
- 编辑：Cmd/Ctrl+Z 撤销、Shift+Z 重做、Cmd+D 复制、Cmd+G 分组、Shift+Cmd+G 解组、Delete/Backspace 删除、Esc 取消/取消选择、Enter 进入路径编辑
- 层级：Cmd+] 上移、Cmd+[ 下移、Shift+Cmd+] 置顶、Shift+Cmd+[ 置底
- 视图：Cmd+0 适应窗口、Cmd+1 100%、Cmd+± 缩放、空格平移
- 所有图标按钮：真 `<button>` + `aria-label` + 原生 title 提示 + 可见 focus ring；工具按钮用 `aria-pressed` 表达状态
- 画布容器 `role="application"` + `aria-label`
- 图层面板是可键盘操作的节点列表：Tab 进入，上下选择，Enter 重命名。这同时是所有拖拽操作的无障碍替代路径
- X/Y/W/H 数值输入是拖动/缩放的键盘等价物
- 尊重 `prefers-reduced-motion`：面板与覆盖层过渡降为 0
- 文本对比度 ≥ 4.5:1，图标/边框非文本对比 ≥ 3:1

### 7.13 设计系统（深色）

跟专业设计工具走深色，减少画布与界面的视觉干扰。

```css
--bg-canvas:    #1E1E1E;
--bg-panel:     #2C2C2C;
--bg-panel-alt: #252525;
--bg-input:     #383838;
--border:       #3D3D3D;
--border-strong:#4A4A4A;
--text-primary: #E6E6E6;
--text-secondary:#9E9E9E;
--text-muted:   #6E6E6E;
--accent:       #4C8DFF;
--accent-hover: #6BA1FF;
--accent-pressed:#3B78E0;
--danger:       #F24822;
--guide:        #F24822;
--selection:    #4C8DFF;
```

- 字体：Inter，回退 `-apple-system, "Segoe UI", system-ui`；数值统一 `font-variant-numeric: tabular-nums`
- 字号：11 / 12 / 13 / 14（界面），16（无正文段落需求）
- 间距：4 的倍数，面板内边距 8–12
- 圆角：控件 6px，小控件 4px
- 层级：画布 0 / 覆盖层 10 / 面板 20 / 浮层菜单 40 / 对话框 100
- 图标：Phosphor，统一 16px，线框风格，同一层级不混用填充与线框
- 动效：120ms 用于悬停/按下，180ms 用于面板展开；只用 `transform` 与 `opacity`

## 8. 质量门槛

- 纯逻辑（几何、矩阵、包围盒、吸附、历史、序列化）用 Vitest 覆盖，实现前先写测试
- 面板交互用 React Testing Library
- 一条 Playwright 冒烟：画矩形 → 选中 → 改色 → 导出 SVG → 校验产物含预期元素
- 交付前在 1440 / 1024 / 375 宽度下检查布局（窄屏收起左右面板），并检查键盘走查与 reduced-motion

## 9. 交给实现者的部分

- 具体文件拆分与组件边界
- 手柄的视觉细节（尺寸、颜色、悬停反馈）
- 面板内控件的具体排布
- 吸附算法的数据结构（小规模直接线性扫，超过 500 节点再上空间索引）
- 测试用例的具体切分
