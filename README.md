# Notes Server - Docker Deployment for FNOS

[中文文档](./README_CN.md)

## Overview

A containerized notes application backend service with:
- SQLite database (with FTS5 full-text search)
- Attachment management and thumbnail generation
- OCR text recognition (Chinese Simplified + English)
- RESTful API

## Quick Start

### Prerequisites

- FNOS (based on PVE) with Docker and Docker Compose
- Network access to `http://192.168.50.29:8080`

### Build and Run

```bash
# Create directories
mkdir -p /vol02/1000-0-338d223a/notes-data
mkdir -p /vol02/1000-0-338d223a/ccc
chmod -R 755 /vol02/1000-0-338d223a/notes-data
chmod -R 755 /vol02/1000-0-338d223a/ccc

# Build and start
docker-compose up -d

# Check health
curl http://localhost:8080/healthz
```

## Architecture

```
┌─────────────────┐
│ Windows Clients │
│   (LAN)         │
└────────┬────────┘
         │ HTTP
         ▼
┌─────────────────────────┐
│  FNOS (192.168.50.29)  │
│  ┌──────────────────┐  │
│  │  Docker Container │  │
│  │  notes-server     │  │
│  │  Port: 8080       │  │
│  └────────┬─────────┘  │
│           │             │
│  ┌────────▼─────────┐  │
│  │ SQLite + Files   │  │
│  │ /vol02/...       │  │
│  └──────────────────┘  │
└─────────────────────────┘
```

## API Endpoints

- `GET /healthz` - Health check
- `GET /api/notes` - List all notes
- `GET /api/notes?q=keyword` - Full-text search
- `POST /api/notes` - Create note
- `PUT /api/notes/:id` - Update note
- `DELETE /api/notes/:id` - Delete note
- `POST /api/notes/:id/attachments` - Upload attachment
- `GET /api/attachments/:filename` - Download attachment
- `GET /api/attachments/:filename/thumbnail` - Get thumbnail

For detailed Chinese documentation, see [README_CN.md](./README_CN.md).

## Configuration

Environment variables in `docker-compose.yml`:

| Variable | Default | Description |
|----------|---------|-------------|
| `BIND_ADDRESS` | `0.0.0.0` | Bind address |
| `PORT` | `8080` | Port |
| `ATTACHMENTS_ROOT` | `/app/attachments` | Attachments path |
| `DB_PATH` | `/app/data/notes.db` | Database path |
| `MAX_ATTACHMENT_MB` | `50` | Max attachment size (MB) |
| `OCR_LANGS` | `chi_sim+eng` | OCR languages |
| `QUEUE_CONCURRENCY` | `2` | Queue concurrency |

## Data Persistence

All data is stored on NAS local filesystem:
- Database: `/vol02/1000-0-338d223a/notes-data/notes.db`
- Attachments: `/vol02/1000-0-338d223a/ccc/`
- Thumbnails: `/vol02/1000-0-338d223a/ccc/.thumbnails/`

## License

See LICENSE file.
