<div align="center">
  <img src="src/assets/retroframe-logo.png" width="112" alt="RetroFrame Logo" />
  <h1>RetroFrame</h1>
  <p><strong>桌面信息场景系统</strong></p>
  <p>将桌面、副屏或闲置显示器，重构为可编排的个人信息终端。</p>
  <p><code>Windows 10/11 x64</code> · <code>Tauri 2</code> · <code>React 19</code> · <code>Rust</code> · <code>v1.0.0</code></p>
</div>

## RetroFrame 是什么

RetroFrame 是一款 Windows 桌面信息与氛围展示应用。它把天气、时钟、系统状态、行情、效率工具和媒体内容组织成可切换的场景，也可以将任意组件作为独立桌面窗口运行。

项目采用复古未来主义视觉语言，但并不局限于单一的 CRT 风格：当前内置 10 套主题，并提供不透明、毛玻璃和液态玻璃三种桌面组件外观。布局、主题、组件窗口位置及显示状态均保存在本地。

## 当前能力

### 场景编排

- 4×3 栅格场景画布，支持 `1×1`、`2×1`、`2×2`、`4×1` 和 `1×2` 五种组件尺寸。
- 新建、编辑、重命名、删除和切换自定义场景。
- 内置场景可以保留用户布局覆盖，不会修改代码中的原始模板。
- 每个场景独立记忆主题，刷新或重启后保持上次选择。
- 组件在主场景、独立窗口和组件中心预览中共用同一套响应式渲染逻辑。

### 独立桌面组件

- 从组件中心将组件添加为无边框桌面窗口；重复添加时会给出明确提示。
- 记忆用户打开的组件、窗口位置、尺寸、显示器及外观，下次启动自动恢复。
- 支持置顶、位置锁定、点击穿透、跨显示器移动、尺寸切换和关闭。
- 控制栏默认隐藏，悬停或键盘聚焦时显示，减少对内容的干扰。
- 支持不透明、毛玻璃和液态玻璃外观；当前 31 个信息类与时间类组件支持液态玻璃。
- Windows 会话恢复后重新校正无边框与透明窗口状态。
- 点击穿透无法操作时，可通过托盘菜单或 `Ctrl + Shift + M` 恢复鼠标控制。

### 信息与数据

- 天气与 24 小时分时天气：支持位置/IP 自动定位和城市搜索，数据来自 Open-Meteo。
- Codex 用量：读取本机 Codex CLI 会话，展示 5 小时额度、周额度和重置卡信息。
- 系统监控：CPU、内存、磁盘、网络信息和系统运行时间。
- 股票：通过 Yahoo Finance 获取实时行情；其他汇率、基金、加密货币和贵金属组件当前为明确标注的演示数据。
- GitHub、YouTube 和 Bilibili 使用公开接口或公开页面；Bilibili 公共模式展示粉丝数、关注数和投稿数等可稳定获取指标。
- 音乐频谱支持系统扬声器、麦克风和演示动画，实时采集由 Rust 音频服务完成。

### 自动化与维护

- 创建按时间和星期运行的规则，支持切换场景与发送系统通知。
- 规则可启用、停用、编辑、删除、立即执行，并显示下次运行时间和上次结果。
- 设置页统一管理数据源、外观、开机启动、托盘行为、配置导入导出和更新检查。
- 诊断页面可复制运行信息或导出经过脱敏处理的诊断包。
- 崩溃检测、日志脱敏、窗口可视区域校正和通知降噪共同保护长期运行体验。

## 组件目录

当前组件中心包含 38 个经过保留和适配的组件：

| 分类 | 组件 |
| --- | --- |
| 时间日期 | 数字时钟、翻页时钟、模拟时钟、数码管时钟、CRT 时钟、世界时钟、农历、日期、倒计时、纪念日、番茄钟、秒表 |
| 相册媒体 | 图片相册、GIF 播放、视频播放、照片墙 |
| 天气生活 | 天气、分时天气、月历、待办清单 |
| 效率工具 | 订阅管理 |
| 金融行情 | 股票行情、汇率、加密货币、基金净值、贵金属 |
| 系统监控 | CPU、内存、磁盘空间、网络信息、运行时间 |
| 开发者工具 | GitHub、Codex 用量、服务监测 |
| 社交媒体 | YouTube 订阅、B站粉丝 |
| 娱乐与像素 | 像素画廊、音乐频谱 |

## 内置主题

`Retro 70` · `CRT Terminal` · `Pixel Arcade` · `Space Console` · `Minimal Glass` · `Industrial Panel` · `Macintosh Classic` · `Windows 95` · `Cyberpunk` · `Flip Clock`

## 安装与运行

当前主要支持 Windows 10/11 x64。正式构建会同时生成 NSIS `.exe` 与 WiX `.msi` 安装包。

### 开发环境要求

- Node.js `^20.19.0` 或 `>=22.12.0`
- pnpm（仓库使用 lockfile v9）
- Rust stable 与 Cargo
- Visual Studio Build Tools，安装“使用 C++ 的桌面开发”工作负载
- Microsoft Edge WebView2 Runtime

### 启动开发环境

```powershell
pnpm install
pnpm tauri dev
```

也可以在 Windows 中运行：

```powershell
.\start-dev.bat
```

### 生成正式安装包

```powershell
pnpm tauri build
```

或运行：

```powershell
.\build-release.bat
```

构建产物位于：

```text
src-tauri/target/release/bundle/nsis/RetroFrame_1.0.0_x64-setup.exe
src-tauri/target/release/bundle/msi/RetroFrame_1.0.0_x64_en-US.msi
```

## 开发与验证

```powershell
# 前端代码规范
pnpm lint

# 前端类型检查与生产构建
pnpm build

# 前端测试
pnpm test

# Rust 测试
cargo test --manifest-path src-tauri/Cargo.toml

# Rust 静态检查
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
```

新增组件时，通常需要完成以下工作：

1. 在 `src/widgets/<category>/` 中实现组件和必要测试。
2. 在 `src/widgets/catalog.ts` 注册组件元数据。
3. 在 `src/widgets/WidgetRenderer.tsx` 接入渲染入口。
4. 如需系统能力或网络访问，在 `src-tauri/src/` 添加命令与最小权限配置。
5. 同时验证场景、独立窗口和组件中心预览三种渲染环境。

## 项目结构

```text
RetroFrame/
├─ src/
│  ├─ assets/                 # Logo 与前端资源
│  ├─ features/
│  │  ├─ scene/               # 场景存储、创建器与运行时
│  │  └─ themes/              # 主题定义与应用引擎
│  ├─ pages/                  # 主界面、设置、规则、诊断与组件中心
│  ├─ shared/                 # 窗口、调度、缩放、通知等共享能力
│  ├─ styles/                 # 全局设计系统与页面样式
│  ├─ widgets/                # 组件目录与实现
│  ├─ WidgetDisplay.tsx       # 独立桌面组件窗口
│  └─ main.tsx                # 前端入口
├─ src-tauri/
│  ├─ capabilities/           # 主窗口与组件窗口权限
│  ├─ icons/                  # 应用及安装器图标
│  ├─ src/
│  │  ├─ automation/          # 自动化规则执行器
│  │  ├─ commands/            # Tauri IPC 命令
│  │  ├─ database/            # SQLite、迁移与数据仓库
│  │  ├─ datasource/          # 天气、Codex、HTTP 等数据适配器
│  │  ├─ system/              # Windows 系统指标
│  │  ├─ windows/             # 窗口管理与恢复
│  │  └─ lib.rs               # 应用初始化与命令注册
│  ├─ Cargo.toml
│  └─ tauri.conf.json
├─ build-release.bat
├─ start-dev.bat
└─ package.json
```

## 本地数据与隐私

- SQLite 数据库：`%APPDATA%\RetroFrame\retroframe.db`
- 日志目录：`%APPDATA%\RetroFrame\logs\`
- 配置、场景、待办、订阅和窗口状态默认仅保存在本机。
- 升级安装会保留用户数据；卸载程序不会主动清除 `%APPDATA%\RetroFrame`。
- 诊断导出会对用户路径、令牌和其他敏感字段进行脱敏。
- 本地媒体仅通过用户选择的目录读取，不上传到 RetroFrame 服务。

## 当前限制

- 目前仅针对 Windows 10/11 x64 开发和验证。
- 自动更新端点与签名公钥尚未配置，因此当前版本通过安装包升级。
- 安装器尚未进行 Authenticode 代码签名。
- 暂无云同步、插件市场或移动端遥控。
- 第三方公开接口可能受地区、频率限制或上游页面变化影响。
- 汇率、基金、加密货币和贵金属仍为演示数据，不应用于投资决策。

## 作者与版权

作者：**lucius-24**

Copyright © 2026 lucius-24.

应用内当前标注为 MIT。正式使用源码授权时应以仓库根目录的 `LICENSE` 文件为准；该文件尚待补充。

## 致谢

- [Tauri](https://tauri.app/) — 轻量、安全的桌面应用框架
- [React](https://react.dev/) — UI 构建库
- [Open-Meteo](https://open-meteo.com/) — 天气与地理编码数据
- [Yahoo Finance](https://finance.yahoo.com/) — 股票行情数据
