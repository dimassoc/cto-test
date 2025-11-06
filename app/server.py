"""Convenience module to launch the attachment service using configured bind address."""
from __future__ import annotations

import uvicorn

from .config import settings


def main() -> None:
    host, port = settings.bind_host_port
    uvicorn.run("app.main:app", host=host, port=port)


if __name__ == "__main__":
    main()
