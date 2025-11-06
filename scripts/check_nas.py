#!/usr/bin/env python3
"""Utility script to validate NAS connectivity on Windows hosts."""
from __future__ import annotations

import argparse
import os
import sys
import tempfile
from datetime import datetime
from pathlib import Path
from typing import List


def _list_directory_safe(target: Path) -> List[str]:
    try:
        return os.listdir(target)
    except PermissionError:
        raise RuntimeError("访问目标共享时被拒绝，请检查用户是否具备读取权限。")
    except FileNotFoundError:
        raise RuntimeError("未找到目标路径，请确认已正确挂载 NAS 共享。")
    except OSError as exc:  # pragma: no cover - depends on platform
        raise RuntimeError(f"无法列举目标路径：{exc}")


def _probe_write(target: Path) -> None:
    handle = None
    try:
        handle = tempfile.NamedTemporaryFile("w", delete=False, dir=target, encoding="utf-8")
        handle.write(f"NAS connectivity test at {datetime.utcnow().isoformat()}Z\n")
        handle.flush()
    except PermissionError:
        raise RuntimeError("无法在共享目录中创建临时文件，请为运行账户授予写入权限。")
    except FileNotFoundError:
        raise RuntimeError("共享目录不存在。")
    except OSError as exc:  # pragma: no cover - depends on platform
        raise RuntimeError(f"在共享目录写入数据失败：{exc}")
    finally:
        if handle is not None:
            temp_path = Path(handle.name)
            handle.close()
            try:
                if temp_path.exists():
                    temp_path.unlink()
            except OSError:  # pragma: no cover - best effort cleanup
                pass


def main() -> int:
    parser = argparse.ArgumentParser(description="验证 NAS 共享路径是否可访问，并检查读写权限。")
    parser.add_argument("path", help="UNC 共享路径，例如 \\\
as-host\\notes-attachments")
    parser.add_argument(
        "--probe-write",
        action="store_true",
        help="额外尝试创建并移除临时文件，用于确认写入权限。",
    )

    args = parser.parse_args()
    target = Path(args.path)

    try:
        contents = _list_directory_safe(target)
        print("✅ 共享目录可访问。当前内容：")
        for entry in contents:
            print(f"  - {entry}")
        if args.probe_write:
            _probe_write(target)
            print("✅ 已成功在共享目录中创建并删除临时文件，写入权限正常。")
    except RuntimeError as exc:
        print(f"❌ {exc}")
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
