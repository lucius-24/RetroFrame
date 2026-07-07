# RetroFrame

> 将你的桌面、副屏或闲置显示器转化为复古风智能信息终端

RetroFrame 是一款基于 Tauri 2 + React + TypeScript 构建的复古风桌面信息与氛围展示系统，支持动态相册、智能表盘、桌面组件、系统监控、场景编排与自动化规则。

![RetroFrame](public/tauri.svg)

## ✨ 特性

### 🖼️ 场景系统
- 可视化画布编辑器，拖拽式布局组件
- 多场景管理，一键切换
- 支持导入/导出场景配置
- 多种预设尺寸（小/中/大/超大/全屏）

### 📊 40+ 桌面组件
组件分为 8 大类别：

| 类别 | 组件 |
|------|------|
| 🕐 **时间日期** | 翻页时钟、模拟时钟、数字时钟、CRT时钟、辉光管时钟、世界时钟、秒表、倒计时、番茄钟、周年纪念、农历日历、月历、日期显示 |
| 💻 **系统监控** | 系统监控（CPU/内存）、磁盘空间、网络速度、网络信息、系统运行时间 |
| 🖼️ **相册媒体** | 照片墙、GIF播放器、图片相册、视频播放器、音乐频谱、调色板 |
| 🔧 **开发者工具** | JSON格式化、二维码生成、正则测试、时间戳转换、单位换算 |
| 🎮 **娱乐像素** | 生命游戏、粒子场、贪吃蛇、像素动画 |
| 🌤️ **天气生活** | 天气组件、喝水提醒、习惯追踪 |
| ✅ **效率工具** | 计算器、快速笔记、待办清单 |
| 📈 **金融行情** | 股票行情、基金净值、加密货币、汇率、黄金价格 |

额外组件：
- 🐙 GitHub 仓库监控
- 📡 HTTP 状态监控
- 📺 RSS 订阅阅读器
- 📺 YouTube 订阅统计
- 📺 Bilibili 粉丝统计
- 🔔 订阅追踪器

### 🪟 多窗口桌面组件
- 无边框液态玻璃效果（毛玻璃/不透明双模式）
- 鼠标悬停显示控制栏，沉浸式体验
- 支持置顶、锁定、点击穿透（忽略鼠标）
- 多显示器切换
- 窗口位置记忆，开机自动恢复
- 全局快捷键 `Ctrl+Shift+M` 紧急恢复鼠标控制

### 🤖 自动化规则
- 基于时间、触发条件的自动化
- 支持切换场景、发送通知等动作
- 后台运行，每30秒自动检查

### 📡 数据源中心
- 统一管理所有外部 API 配置
- 支持连接测试
- 启用/禁用开关
- 最近错误日志显示

### 🛡️ 稳定性保障
- 崩溃恢复：异常退出后自动检测并提示恢复
- 日志脱敏：自动隐藏 API Key、用户路径等敏感信息
- 诊断页面：一键导出诊断包
- 窗口位置保护：显示器拔插后自动回到可视区域
- 无效窗口自动清理：杜绝空窗口残留

## 🚀 快速开始

### 环境要求
- Node.js >= 18
- pnpm >= 8
- Rust >= 1.75
- Windows 10/11（当前主要支持平台）

### 开发模式

```bash
# 安装依赖
pnpm install

# 启动开发模式（前端 + Tauri）
pnpm tauri dev
```

或者使用批处理脚本：
```bash
start-dev.bat
```

### 生产构建

```bash
pnpm tauri build
```

构建产物位于 `src-tauri/target/release/bundle/`。

## 📁 项目结构

```
RetroFrame/
├── src/                          # 前端源码
│   ├── main.tsx                  # 入口文件
│   ├── WidgetDisplay.tsx         # 桌面组件窗口
│   ├── pages/                    # 页面组件
│   │   ├── HomePage.tsx          # 主界面
│   │   ├── WidgetCenter.tsx      # 组件中心
│   │   ├── SettingsPage.tsx      # 设置
│   │   ├── DataSourcePage.tsx    # 数据源管理
│   │   ├── AutomationPage.tsx    # 自动化规则
│   │   └── DiagnosticsPage.tsx   # 诊断页面
│   ├── features/                 # 功能模块
│   │   ├── editor/               # 场景编辑器（Canvas）
│   │   ├── scene/                # 场景运行时
│   │   └── themes/               # 主题引擎
│   ├── widgets/                  # 所有桌面组件
│   │   ├── clock/                # 时钟类
│   │   ├── system/               # 系统监控
│   │   ├── album/                # 相册媒体
│   │   ├── dev/                  # 开发者工具
│   │   ├── finance/              # 金融行情
│   │   ├── social/               # 社交媒体
│   │   ├── weather/              # 天气
│   │   └── ...                   # 其他类别
│   ├── shared/                   # 共享工具
│   │   ├── windowManager.ts      # 窗口管理
│   │   ├── useScheduler.ts       # 定时器Hook（自动暂停）
│   │   ├── FitScaler.tsx         # 尺寸自适应
│   │   └── notifications.tsx     # 通知
│   └── styles/                   # 全局样式
├── src-tauri/                    # Rust 后端
│   ├── src/
│   │   ├── lib.rs                # 入口 & 窗口恢复
│   │   ├── commands/             # Tauri IPC 命令
│   │   ├── database/             # SQLite 数据层
│   │   │   ├── window_repo.rs    # 窗口状态持久化
│   │   │   ├── scene_repo.rs     # 场景存储
│   │   │   └── migrations/       # 数据库迁移
│   │   ├── system/               # 系统信息（CPU/内存/网络）
│   │   ├── datasource/           # 数据源适配器
│   │   ├── automation_runner.rs  # 自动化运行器
│   │   ├── crash_recovery.rs     # 崩溃恢复
│   │   ├── logging/              # 日志与脱敏
│   │   └── diagnostics.rs        # 诊断收集
│   └── tauri.conf.json           # Tauri 配置
└── package.json
```

## 🛠️ 技术栈

### 前端
- **React 19** - UI 框架
- **TypeScript 5.8** - 类型安全
- **Vite 7** - 构建工具
- **Zustand 5** - 状态管理
- **Konva + react-konva** - 画布编辑器
- **Vitest** - 单元测试
- **ESLint + Prettier** - 代码规范

### 后端
- **Tauri 2** - 桌面应用框架
- **Rust** - 系统级安全与性能
- **Tokio** - 异步运行时
- **Rusqlite** - SQLite 数据库
- **Reqwest** - HTTP 客户端
- **Tracing** - 结构化日志

## ⌨️ 快捷键

| 快捷键 | 功能 |
|--------|------|
| `Ctrl+Shift+M` | 恢复所有窗口鼠标控制（穿透模式紧急解锁） |

## 🎨 桌面组件操作

- **拖动**：鼠标按住组件空白区域拖动
- **控制栏**：鼠标悬停时顶部显示
  - 📌 置顶/取消置顶
  - 🔒 锁定/解锁位置
  - 🖱 点击穿透/恢复点击
  - 🖥 切换显示器
  - ⬜ 调整尺寸
  - 🔮 毛玻璃/不透明模式切换
  - ✕ 关闭
- **双击组件**：打开主界面并定位到该组件

## 🔧 开发指南

### 添加新组件

1. 在 `src/widgets/<category>/` 下创建组件文件
2. 在 `src/widgets/index.ts` 中注册组件定义
3. 后端如需 API，在 `src-tauri/src/commands/mod.rs` 添加命令
4. 如有必要，在 `src-tauri/src/datasource/` 添加数据源适配器

### 代码规范

```bash
# TypeScript 类型检查
pnpm build

# Rust 编译检查
cargo check

# 运行所有测试
cargo test --lib
pnpm test

# 代码格式化
pnpm format
```

### 性能优化原则

1. **异步化阻塞操作**：使用 `spawn_blocking` 将同步 I/O 移至阻塞线程池
2. **缓存采样数据**：系统指标每2秒后台采样，IPC 直接返回缓存
3. **并发请求**：使用 `Promise.allSettled` 替代串行 `for...await`
4. **稳定定时器**：使用 `useRef` 持有回调，避免 `useEffect` 重建 interval
5. **后台自动暂停**：窗口不可见时自动暂停无意义刷新
6. **细粒度状态更新**：避免大面积组件重渲染

## 📝 更新日志

### v0.1.0
- ✅ 完成场景编辑器基础功能
- ✅ 40+ 桌面组件
- ✅ 多窗口管理与位置记忆
- ✅ 液态玻璃效果
- ✅ 自动化规则引擎
- ✅ 数据源中心
- ✅ 崩溃恢复与日志脱敏
- ✅ 性能优化（无响应问题修复）

## 📄 许可证

Copyright © 2024 lucius-24

## 🙏 致谢

- [Tauri](https://tauri.app/) - 优秀的桌面应用框架
- [React](https://react.dev/) - UI 构建库
- 所有开源贡献者
