# Vector Editor（ui-demo）

一个基于 **React + TypeScript + Vite** 的浏览器端矢量图形编辑器 Demo。画布使用 SVG 渲染，支持图形绘制、钢笔路径、连线、图形内文字、无限画布，并可导出为 SVG / PNG。

## 功能

- **绘图工具**：矩形、椭圆、文字、钢笔（贝塞尔路径，支持锚点与控制柄编辑）、连接线
- **连接线**：两端可绑定到图形的四条边（上/右/下/左），图形移动、缩放、旋转时连线自动跟随；支持直线 / 曲线，箭头可选「无 / 终点 / 两端」
- **图形内文字**：双击图形（或选中后按 `Enter` / `F2`）就地编辑，文字居中、按图形宽度自动换行，颜色按填充色自动取黑 / 白
- **无限画布**：滚轮以光标为中心缩放，按住 `Space` 或鼠标中键拖动平移，画布无边界
- **编辑操作**：移动 / 缩放 / 旋转、图层面板（显示、锁定、重命名）、属性面板（数值与颜色输入）、层级调整、编组 / 取消编组、复制、对齐与分布、智能参考线（吸附）
- **撤销 / 重做**：基于快照的历史记录
- **导入导出**：结构清晰的 SVG 导出、PNG 导出、JSON 文件保存 / 打开、自动保存

## 快速开始

需要 Node.js 18+（推荐 20+）。

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 构建生产版本
npm run build
```

## 常用脚本

| 命令 | 说明 |
|---|---|
| `npm run dev` | 启动 Vite 开发服务器 |
| `npm run build` | 类型检查并构建（`tsc -b && vite build`） |
| `npm run typecheck` | 仅做 TypeScript 类型检查 |
| `npm test` | 以监听模式运行单元 / 组件测试（Vitest） |
| `npm run test:run` | 单次运行全部单元 / 组件测试 |
| `npm run e2e` | 运行 Playwright 端到端测试 |

首次运行 e2e 前，可能需要先执行 `npx playwright install` 安装浏览器。

## 技术栈

- [React 19](https://react.dev/) + TypeScript
- [Vite 7](https://vite.dev/)
- [Zustand](https://zustand.docs.pmnd.rs/) + [Immer](https://immerjs.github.io/immer/)：状态管理与不可变更新
- [Phosphor Icons](https://phosphoricons.com/)：图标
- [Vitest](https://vitest.dev/) + Testing Library：单元与组件测试
- [Playwright](https://playwright.dev/)：端到端测试

## 项目结构

```
.
├── src/
│   ├── main.tsx          # 入口
│   ├── app/              # 应用外壳：工具栏、顶栏、导出菜单、响应式布局
│   ├── editor/
│   │   ├── model/        # 纯数据模型：几何、视口、节点类型、标签布局等
│   │   ├── store/        # 文档 / 选择 / UI 状态（Zustand）
│   │   ├── render/       # SVG 画布与节点渲染
│   │   ├── tools/        # 各绘图工具与命中测试
│   │   ├── ops/          # 层级、编组、复制、对齐、分布等操作
│   │   ├── panels/       # 属性面板、图层面板
│   │   ├── keyboard/     # 快捷键映射与全局处理
│   │   ├── io/           # SVG / PNG 导出、JSON 读写、自动保存
│   │   └── kinds.tsx     # 节点类型注册表（新增图形类型的唯一扩展点）
│   └── test/             # 测试公共设置
├── e2e/                  # Playwright 端到端测试
├── docs/                 # 设计文档与计划
├── AGENTS.md             # AI 协作约定（AOCI 仓库认知索引的使用方式）
└── aoci*.txt, .aoci/     # AOCI 仓库认知索引
```

## 架构要点

- **节点类型注册表**：`src/editor/kinds.tsx` 为每种节点类型集中定义工厂、渲染、SVG 导出、缩放规则，对 `NodeType` 穷尽检查，漏写条目会在编译期报错。新增一种图形只需新增一个注册条目。
- **派生几何不落盘**：连接线的端点位置由所绑定的图形实时推导，文档里只保存绑定关系（图形 ID + 边），因此图形变换后连线自然保持连接。
- **路径锚点使用相对坐标**：路径锚点相对节点包围盒存储；工具内部在世界坐标下计算，写回时统一转换。
- **按位置命中测试**：拖动期间指针被画布捕获，事件目标会被重定向到 `<svg>`，因此命中测试基于坐标而非事件目标。

## 测试

```bash
npm run test:run   # 单元 / 组件测试
npm run e2e        # 端到端测试
```

## 关于 AOCI 与 AGENTS.md

仓库中的 `AGENTS.md`、`aoci*.txt` 与 `.aoci/` 是 AOCI 仓库认知索引及 AI 协作约定，用于让 AI 助手在多次会话之间快速理解并维护代码结构。普通开发者可以忽略；使用 AI 助手参与开发时，请参阅 `AGENTS.md`。
