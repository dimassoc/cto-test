# 笔记服务器 - FNOS 部署指南

## 概述

这是一个运行在 Docker 容器中的笔记应用后端服务，支持：
- SQLite 数据库（启用 FTS5 全文搜索）
- 附件管理和缩略图生成
- OCR 文字识别（中文简体 + 英文）
- RESTful API 接口

## 系统要求

- FNOS（基于 PVE）
- Docker 和 Docker Compose
- 网络访问：局域网客户端通过 `http://192.168.50.29:8080` 访问

## 目录结构

```
/vol02/1000-0-338d223a/
├── notes-data/          # SQLite 数据库和索引
│   └── notes.db
└── ccc/                 # 附件存储
    ├── <附件文件>
    └── .thumbnails/     # 缩略图（自动生成）
```

## 安装步骤

### 1. 准备 NAS 目录

在 FNOS 上创建必要的目录：

```bash
mkdir -p /vol02/1000-0-338d223a/notes-data
mkdir -p /vol02/1000-0-338d223a/ccc
chmod -R 755 /vol02/1000-0-338d223a/notes-data
chmod -R 755 /vol02/1000-0-338d223a/ccc
```

### 2. 克隆代码

```bash
cd /path/to/your/workspace
git clone <repository-url>
cd <repository-name>
```

### 3. 构建 Docker 镜像

```bash
docker-compose build
```

这将：
- 使用 `node:18-slim` 作为基础镜像
- 安装 Tesseract OCR（中文简体、英文语言包）
- 安装 Poppler 工具（PDF 处理）
- 设置中文时区和语言环境
- 编译并打包应用程序

### 4. 启动服务

```bash
docker-compose up -d
```

### 5. 验证服务状态

检查容器是否运行：

```bash
docker-compose ps
```

检查健康状态：

```bash
curl http://localhost:8080/healthz
```

应该返回：
```json
{"status":"ok","timestamp":"2024-01-01T00:00:00.000Z"}
```

查看日志：

```bash
docker-compose logs -f notes-server
```

## 目录权限检查清单

### 首次运行前：

- [ ] 确认 `/vol02/1000-0-338d223a/notes-data` 目录存在并可写
- [ ] 确认 `/vol02/1000-0-338d223a/ccc` 目录存在并可写
- [ ] 检查目录所有者和权限（建议 755 或 777）

### 首次运行后：

- [ ] 检查 `/vol02/1000-0-338d223a/notes-data/notes.db` 已创建
- [ ] 检查 `/vol02/1000-0-338d223a/ccc/.thumbnails` 目录已创建
- [ ] 验证健康检查端点返回 200 状态码
- [ ] 上传测试文件，确认附件功能正常
- [ ] 上传图片或 PDF，确认缩略图生成
- [ ] 上传带文字的图片，确认 OCR 功能（中英文）

## 客户端连接

Windows 客户端通过局域网连接到服务器：

**服务器地址**: `http://192.168.50.29:8080`

### API 端点

- `GET /healthz` - 健康检查
- `GET /api/notes` - 获取所有笔记
- `GET /api/notes?q=<关键词>` - 搜索笔记（全文搜索）
- `GET /api/notes/:id` - 获取单个笔记（包含附件）
- `POST /api/notes` - 创建笔记
- `PUT /api/notes/:id` - 更新笔记
- `DELETE /api/notes/:id` - 删除笔记
- `POST /api/notes/:id/attachments` - 上传附件
- `GET /api/attachments/:filename` - 下载附件
- `GET /api/attachments/:filename/thumbnail` - 获取缩略图
- `DELETE /api/attachments/:id` - 删除附件
- `GET /api/queue/status` - 查看处理队列状态

## 配置说明

可以通过修改 `docker-compose.yml` 中的环境变量来调整配置：

| 环境变量 | 默认值 | 说明 |
|---------|--------|------|
| `BIND_ADDRESS` | `0.0.0.0` | 监听地址 |
| `PORT` | `8080` | 监听端口 |
| `ATTACHMENTS_ROOT` | `/app/attachments` | 附件存储路径 |
| `DB_PATH` | `/app/data/notes.db` | 数据库文件路径 |
| `MAX_ATTACHMENT_MB` | `50` | 最大附件大小（MB）|
| `OCR_LANGS` | `chi_sim+eng` | OCR 语言（中文简体+英文）|
| `QUEUE_CONCURRENCY` | `2` | 处理队列并发数 |
| `TZ` | `Asia/Shanghai` | 时区 |

## 常见操作

### 停止服务

```bash
docker-compose stop
```

### 重启服务

```bash
docker-compose restart
```

### 停止并删除容器

```bash
docker-compose down
```

### 查看实时日志

```bash
docker-compose logs -f notes-server
```

### 更新服务

```bash
git pull
docker-compose build
docker-compose up -d
```

## 数据持久化

以下数据持久化存储在 NAS 本地文件系统：

- **数据库**: `/vol02/1000-0-338d223a/notes-data/notes.db`
- **附件**: `/vol02/1000-0-338d223a/ccc/`
- **缩略图**: `/vol02/1000-0-338d223a/ccc/.thumbnails/`

容器重启、重建或删除都不会影响这些数据。

## 备份建议

定期备份以下目录：

```bash
# 备份数据库
cp /vol02/1000-0-338d223a/notes-data/notes.db /path/to/backup/

# 备份附件（如果需要）
tar -czf attachments_backup_$(date +%Y%m%d).tar.gz /vol02/1000-0-338d223a/ccc/
```

## 故障排查

### 容器无法启动

1. 检查日志：`docker-compose logs notes-server`
2. 检查目录权限：`ls -la /vol02/1000-0-338d223a/`
3. 检查端口占用：`netstat -tlnp | grep 8080`

### 健康检查失败

1. 进入容器：`docker-compose exec notes-server bash`
2. 手动测试：`curl http://localhost:8080/healthz`
3. 检查应用日志

### 附件上传失败

1. 检查附件目录权限
2. 检查磁盘空间：`df -h /vol02`
3. 检查最大附件大小配置

### OCR 不工作

1. 检查 Tesseract 安装：`docker-compose exec notes-server tesseract --version`
2. 检查语言包：`docker-compose exec notes-server tesseract --list-langs`
3. 查看处理队列状态：`curl http://192.168.50.29:8080/api/queue/status`

### 缩略图未生成

1. 检查 `.thumbnails` 目录权限
2. 检查 Poppler 工具：`docker-compose exec notes-server pdftoppm -v`
3. 查看队列处理日志

## 安全建议

1. **网络隔离**: 确保服务只在局域网内可访问
2. **防火墙**: 配置 FNOS 防火墙规则，仅允许局域网访问 8080 端口
3. **定期更新**: 定期更新 Docker 镜像和系统依赖
4. **备份策略**: 设置定期自动备份

## 支持的文件格式

### 附件上传
- 所有常见文件类型

### 缩略图生成
- 图片：JPEG, PNG, TIFF, BMP, WebP
- 文档：PDF（首页）

### OCR 识别
- 图片：JPEG, PNG, TIFF, BMP, WebP
- 文档：PDF
- 语言：中文简体、英文

## 性能优化

- `QUEUE_CONCURRENCY`: 根据 NAS CPU 性能调整并发处理数（1-4）
- `MAX_ATTACHMENT_MB`: 根据需求和存储空间调整
- 对于大量附件，考虑定期清理不需要的文件

## 技术栈

- **运行时**: Node.js 18
- **数据库**: SQLite 3 with FTS5
- **OCR 引擎**: Tesseract 4+
- **PDF 处理**: Poppler Utils
- **图片处理**: Sharp
- **Web 框架**: Express
- **容器化**: Docker + Docker Compose

## 许可证

请参阅项目根目录的 LICENSE 文件。
