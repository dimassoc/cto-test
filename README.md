# 附件存储服务

该项目提供针对笔记附件的独立存储服务，实现如下能力：

- 启动时读取并校验 JSON 配置，定义 NAS 根目录、缩略图子目录、允许的最大附件体积、服务监听地址及 CORS 来源。
- 提供支持 `multipart/form-data` 与分块（chunked）上传的流式接口，自动生成稳定文件名并将文件保存到 NAS 中的“笔记本/笔记”子目录。
- 使用 SQLite 保存每个附件的元数据，成功写入文件后才提交事务，并在写入失败时自动回滚。
- 提供下载接口验证笔记归属并流式返回附件内容，同时公开元数据查询接口。
- 附带可在 Windows 服务器上运行的 NAS 连接检查脚本，以及配置 UNC 权限的操作指引。

## 1. 配置文件

服务启动时会尝试读取位于项目根目录的 `config.json`（或通过环境变量 `ATTACHMENTS_CONFIG_PATH` 指定的路径）。配置文件示例如下：

```json
{
  "nas_path": "\\\\NAS\\notes-attachments",
  "thumbnail_subdir": "thumbnails",
  "max_attachment_size_mb": 50,
  "bind_address": "0.0.0.0:8000",
  "cors_origins": ["http://localhost:3000"]
}
```

字段说明：

| 字段 | 说明 | 默认值 |
| --- | --- | --- |
| `nas_path` | NAS 共享根目录（UNC 路径） | `\\NAS\\notes-attachments` |
| `thumbnail_subdir` | 缩略图子目录名称（仅目录名，不包含路径分隔符） | `thumbnails` |
| `max_attachment_size_mb` | 单个附件最大体积（MB），超过会返回 413 | `50` |
| `bind_address` | 服务监听地址，格式 `host:port` | `0.0.0.0:8000` |
| `cors_origins` | 允许的 CORS 来源列表 | `[]` |

> **提示**：如未提供配置文件，服务会使用默认值运行。

## 2. 快速启动

1. 安装依赖

   ```bash
   python -m venv .venv
   source .venv/bin/activate  # Windows 使用 .venv\Scripts\activate
   pip install -r requirements.txt
   ```

2. 根据实际环境复制并修改配置：

   ```bash
   cp config.example.json config.json
   # 编辑 config.json，设定 NAS UNC 路径等参数
   ```

3. 启动服务

   ```bash
   python -m app.server
   ```

   `app.server` 会自动读取配置中的 `bind_address`，等价于执行：

   ```bash
   uvicorn app.main:app --host <host> --port <port>
   ```

## 3. API 说明

### 3.1 上传附件

- **URL**：`POST /api/attachments/{notebook_id}/{note_id}`
- **权限**：匿名访问
- **限制**：文件大小不超过配置的 `max_attachment_size_mb`（默认 50 MB），超出返回 `413`，消息为 `Attachment exceeds maximum allowed size of <N> MB`。

#### 方式一：`multipart/form-data`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `file` | 文件 | 必填，上传的附件内容 |
| `attachment_type` | 文本 | 选填，默认为 `attachment` |

示例（使用 `curl`）：

```bash
curl -X POST "http://localhost:8000/api/attachments/demoNotebook/demoNote" \
     -F "file=@/path/to/demo.pdf" \
     -F "attachment_type=document"
```

#### 方式二：分块/原始流上传

- 请求头需携带：
  - `X-Original-Filename`: 原始文件名（必填）
  - `X-Attachment-Type`: 自定义附件类型（选填，默认 `attachment`）
  - `Content-Type`: 正确的 MIME 类型

示例：

```bash
curl -X POST "http://localhost:8000/api/attachments/demoNotebook/demoNote" \
     -H "X-Original-Filename: demo.pdf" \
     -H "X-Attachment-Type: document" \
     -H "Content-Type: application/pdf" \
     --data-binary @demo.pdf
```

成功时返回 JSON，包括数据库生成的 `id` 及完整元数据信息。

### 3.2 下载附件

- **URL**：`GET /api/attachments/{attachment_id}`
- **查询参数**：`notebook_id`、`note_id`
- **行为**：验证 `attachment_id` 与请求的 `notebook_id`/`note_id` 是否匹配，再流式返回文件内容，附带原始文件名和 MIME 类型。

```bash
curl -X GET "http://localhost:8000/api/attachments/1?notebook_id=demoNotebook&note_id=demoNote" -OJ
```

若 NAS 上文件缺失，将返回 `404` 并提示 `Attachment file is missing from NAS storage`。

### 3.3 查询元数据

- **URL**：`GET /api/attachments/{attachment_id}/metadata`
- **返回**：附件的完整元数据记录，包含类型、原始文件名、存储路径、大小、占位的宽高/页数字段等。

## 4. NAS UNC 权限配置（Windows）

1. **创建共享目录**：在文件服务器上创建例如 `D:\notes-attachments` 的目录。
2. **设置 NTFS 权限**：右键目录 → “属性” → “安全” → “编辑”，为运行附件服务的域账号或本地账号授予“读取/写入”权限。
3. **配置共享权限**：切换到“共享”选项卡，点击“高级共享”，勾选“共享此文件夹”，并在“权限”中授予相同账号“读取/更改”权限。
4. **使用 UNC 路径测试**：确保通过 `\SERVER-NAME\notes-attachments` 能够访问目录；如需在服务所在机器上持久挂载，可使用 `net use` 命令：

   ```powershell
   net use \\SERVER-NAME\notes-attachments /user:DOMAIN\UserName
   ```

5. **服务账户验证**：若服务以 Windows 服务方式运行，请确认该服务的“登录身份”即具备上述权限的账号。

> 建议将附件服务所在机器的防火墙放行与 NAS 之间的 SMB 端口（TCP 445）。

## 5. NAS 连接检查脚本

项目提供 `scripts/check_nas.py` 用于快速验证 UNC 路径：

```powershell
# Windows PowerShell 示例
python scripts/check_nas.py \\SERVER-NAME\notes-attachments --probe-write
```

脚本会尝试列举目录内容，并在指定 `--probe-write` 时创建/删除一个临时文件，以确认写权限。若出现错误信息，请根据提示检查共享与 NTFS 权限配置。

## 6. SQLite 数据库

- 默认数据库文件位于项目根目录的 `attachments.db`，可通过环境变量 `ATTACHMENTS_DB_PATH` 指向其他位置。
- 表结构：`attachments`（包含 `notebook_id`、`note_id`、`attachment_type`、文件名、MIME、大小、宽/高/页数占位、创建时间等字段）。
- 上传过程使用事务，文件写入失败会触发数据库回滚并清理残留文件。

## 7. 常见问题

- **提示 MIME 类型不匹配**：请确保上传时提供的 `Content-Type` 与文件扩展名一致，例如 `.pdf` 对应 `application/pdf`。
- **超过大小限制**：可在 `config.json` 中调大 `max_attachment_size_mb`，调整后重启服务生效。
- **NAS 超时或权限错误**：使用 `scripts/check_nas.py` 或 Windows 资源管理器验证路径是否可访问，并检查服务账号权限。
