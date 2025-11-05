# Monorepo 脚手架项目

这是一个使用 Yarn Workspaces 管理的 monorepo 项目，包含桌面应用和服务器端。

## 项目结构

```
monorepo-scaffold/
├── apps/
│   └── desktop/                 # Electron + React 桌面应用
│       ├── src/
│       │   ├── electron/        # Electron 主进程和预加载脚本
│       │   └── renderer/        # React 渲染进程
│       ├── package.json
│       └── vite.config.ts
├── packages/
│   ├── server/                  # Express 服务器
│   │   ├── src/
│   │   │   ├── routes/          # API 路由
│   │   │   └── services/        # 业务逻辑服务
│   │   └── package.json
│   └── shared/                  # 共享工具和类型
│       ├── src/
│       └── package.json
├── package.json                 # 根 package.json (工作区配置)
├── tsconfig.json               # TypeScript 根配置
├── .eslintrc.js                # ESLint 配置
├── .prettierrc                 # Prettier 配置
└── README.md                   # 本文件
```

## 技术栈

### 桌面应用 (apps/desktop)

- **Electron** - 跨平台桌面应用框架
- **React 18** - 用户界面库
- **TypeScript** - 类型安全的 JavaScript
- **Vite** - 快速构建工具
- **CSS3** - 样式和布局

### 服务器 (packages/server)

- **Express** - Node.js Web 框架
- **TypeScript** - 类型安全的 JavaScript
- **Nodemon** - 开发时自动重启
- **Helmet** - 安全中间件
- **CORS** - 跨域资源共享

### 开发工具

- **Yarn Workspaces** - Monorepo 包管理
- **ESLint** - 代码质量检查
- **Prettier** - 代码格式化
- **TypeScript** - 静态类型检查

## 开发环境要求

### 系统要求

- **Node.js** >= 18.0.0
- **Yarn** >= 1.22.0
- **Git** >= 2.0.0

### Windows 前置条件

1. 安装 [Node.js](https://nodejs.org/) LTS 版本
2. 安装 [Yarn](https://classic.yarnpkg.com/en/docs/install)
3. 安装 [Git](https://git-scm.com/download/win)
4. 安装 [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (用于编译原生模块)

## 快速开始

### 1. 安装依赖

```bash
yarn install
```

### 2. 启动开发服务器

#### 启动服务器

```bash
yarn server:dev
```

服务器将在 http://localhost:3001 启动，健康检查端点：http://localhost:3001/healthz

#### 启动桌面应用

```bash
yarn desktop:dev
```

这将启动 Vite 开发服务器和 Electron 应用

#### 同时启动两个服务

```bash
yarn dev
```

### 3. 验证安装

1. **服务器验证**

   ```bash
   curl http://localhost:3001/healthz
   ```

   应该返回 200 状态码和健康信息

2. **桌面应用验证**
   - 应用窗口应该自动打开
   - 显示三栏布局（侧边栏/笔记列表/编辑器）
   - 界面使用中文标签

## 开发脚本

### 根级别脚本

```bash
yarn dev              # 同时启动桌面应用和服务器
yarn server:dev        # 仅启动服务器开发模式
yarn desktop:dev       # 仅启动桌面应用开发模式
yarn build            # 构建所有包
yarn lint             # 运行 ESLint 检查
yarn lint:fix         # 自动修复 ESLint 问题
yarn format           # 使用 Prettier 格式化代码
yarn format:check     # 检查代码格式
yarn type-check       # 运行 TypeScript 类型检查
yarn clean            # 清理所有构建产物和 node_modules
```

### 桌面应用脚本 (apps/desktop)

```bash
yarn workspace @monorepo/desktop dev        # 开发模式
yarn workspace @monorepo/desktop build     # 构建应用
yarn workspace @monorepo/desktop preview   # 预览构建结果
```

### 服务器脚本 (packages/server)

```bash
yarn workspace @monorepo/server dev         # 开发模式 (使用 nodemon)
yarn workspace @monorepo/server build      # 构建 TypeScript
yarn workspace @monorepo/server start      # 生产模式启动
```

## 环境变量

### 服务器环境变量

复制 `packages/server/.env.example` 到 `packages/server/.env` 并配置：

```env
# 服务器配置
PORT=3001
NODE_ENV=development

# 数据库配置
DB_HOST=localhost
DB_PORT=5432
DB_NAME=monorepo_db
DB_USER=postgres
DB_PASSWORD=password

# API 配置
API_VERSION=v1
CORS_ORIGIN=http://localhost:3000

# 日志配置
LOG_LEVEL=info
```

## 项目特性

### 桌面应用

- ✅ 三栏布局设计（类似 Evernote）
- ✅ 中文界面支持
- ✅ Electron + React + TypeScript
- ✅ IPC 通信基础架构
- ✅ 本地化支持占位符
- ✅ 响应式设计

### 服务器

- ✅ Express + TypeScript 基础架构
- ✅ 健康检查端点 (`/healthz`)
- ✅ 环境变量配置
- ✅ 基础项目结构（路由、服务、数据库占位符）
- ✅ 开发时热重载
- ✅ 安全中间件

### 开发体验

- ✅ TypeScript 路径别名
- ✅ 统一的代码风格 (ESLint + Prettier)
- ✅ 共享类型和工具
- ✅ 工作区依赖管理
- ✅ 类型安全的 IPC 通信

## 部署

### 桌面应用打包

```bash
cd apps/desktop
yarn build
```

### 服务器部署

```bash
cd packages/server
yarn build
yarn start
```

## 故障排除

### 常见问题

1. **模块找不到错误**

   ```bash
   yarn install
   ```

2. **TypeScript 编译错误**

   ```bash
   yarn type-check
   ```

3. **Electron 启动失败**
   - 确保 Node.js 版本 >= 18.0.0
   - 检查是否安装了 Visual Studio Build Tools (Windows)

4. **端口冲突**
   - 修改 `packages/server/.env` 中的 `PORT` 配置
   - 或修改 `apps/desktop/vite.config.ts` 中的端口配置

## 贡献指南

1. Fork 项目
2. 创建功能分支
3. 提交更改
4. 推送到分支
5. 创建 Pull Request

## 许可证

MIT License
