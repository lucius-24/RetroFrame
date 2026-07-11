# RetroFrame — 发布文档

## 版本信息

- **当前版本**: 0.1.0 (MVP)
- **目标平台**: Windows 10/11 x64
- **技术栈**: Tauri 2 + React + TypeScript + Rust

## 构建要求

### 开发环境

- Node.js >= 18
- pnpm >= 8
- Rust >= 1.70 (stable)
- Visual Studio Build Tools (C++ workload)
- WebView2 Runtime (Windows 10 22H2+ 自带)

### 安装依赖

```bash
pnpm install
```

### 开发模式

```bash
pnpm tauri dev
```

### 生产构建

```bash
pnpm tauri build
```

构建产物位于 `src-tauri/target/release/bundle/`:
- `nsis/` — NSIS 安装包 (.exe)
- `msi/` — MSI 安装包 (.msi)

## 项目结构

```
RetroFrame/
├── src/                    # React 前端
│   ├── app/                # 应用入口
│   ├── features/           # 功能模块
│   │   ├── editor/         # 场景编辑器
│   │   └── scene/          # 场景运行时
│   ├── widgets/            # 组件实现
│   │   ├── clock/          # 时钟组件
│   │   ├── date/           # 日期组件
│   │   ├── album/          # 相册组件
│   │   └── system/         # 系统监控组件
│   ├── shared/             # 共享模块
│   │   ├── api/            # Tauri IPC 封装
│   │   └── ...
│   └── styles/             # 全局样式
├── src-tauri/              # Rust 后端
│   ├── src/
│   │   ├── commands/       # Tauri IPC 命令
│   │   ├── database/       # SQLite 数据库
│   │   ├── datasource/     # 数据源适配器
│   │   ├── windows/        # 窗口管理
│   │   ├── system/         # 系统指标
│   │   ├── media/          # 媒体扫描
│   │   ├── widget/         # 组件协议
│   │   ├── scene/          # 场景运行时
│   │   ├── error/          # 错误模型
│   │   ├── logging/        # 日志系统
│   │   ├── crash_recovery/ # 崩溃恢复
│   │   └── diagnostics/    # 诊断
│   └── migrations/         # 数据库迁移
└── docs/                   # 文档
```

## 数据库

- **引擎**: SQLite (rusqlite bundled)
- **位置**: `%APPDATA%/RetroFrame/retroframe.db`
- **迁移**: 通过 Rust migration runner 自动执行

### 迁移列表

| ID | 名称 | 说明 |
|----|------|------|
| 1 | initial_schema | 核心表 (scenes, widgets, data_sources, etc.) |
| 2 | window_states | 窗口状态持久化 |
| 3 | seed_widgets | 内置组件定义种子数据 |

## 配置

### 应用设置

存储在 `app_settings` 表，JSON 格式：

```json
{
  "schemaVersion": "3",
  "app_version": "\"0.1.0\"",
  "theme": "\"retro-70\"",
  "language": "\"zh-CN\""
}
```

### 数据源配置

```json
{
  "url": "https://api.example.com/data",
  "method": "GET",
  "timeout_ms": 10000,
  "cache_ttl_ms": 60000,
  "retry_count": 3
}
```

## 安全

- 当前版本不保存 API Key；需要凭据的数据源须在引入系统凭据库后再启用
- Token 不写入日志
- 诊断导出自动脱敏
- CSP 限制外部资源
- 主窗口与独立组件窗口使用分离的最小权限 capability
- 本地媒体默认无访问权限，仅对用户选择或相册扫描到的媒体逐文件授权
- 外部 URL 仅允许 HTTP(S)，拒绝内嵌用户名和密码
- 配置导入导出由 Rust 原生文件对话框处理，导入包含版本、大小和结构校验

## 日志

- **位置**: `%APPDATA%/RetroFrame/logs/`
- **格式**: 每日滚动文件
- **级别**: ERROR, WARN, INFO, DEBUG, TRACE
- **生产默认**: INFO

## 已知限制 (MVP)

- 仅支持 Windows
- 无云同步
- 无插件市场
- 无移动端遥控
- CPU 使用率需要采样间隔
- 自动更新源尚未配置
- 安装器尚未使用 Authenticode 代码签名，公开发布前必须配置签名证书

## 下一步 (V0.5 → V1.0)

- V0.5: 稳定性回归、配置迁移、性能预算和安装器签名
- V1.0: 系统凭据库、插件市场、签名自动更新和跨版本迁移验证
