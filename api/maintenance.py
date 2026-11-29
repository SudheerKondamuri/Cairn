"""Expire private report data even on installations without a cloud worker."""
import logging
import os
from pathlib import Path
import time

import psycopg

from .workspace_store import WorkspaceStore


def main():
    store = WorkspaceStore(os.environ['DATABASE_URL'])
    uploads = Path(os.getenv('CAIRN_UPLOAD_ROOT', '/var/lib/cairn/uploads'))
    while True:
        try:
            store.purge(uploads)
        except (OSError, psycopg.Error) as exc:
            logging.error('Report maintenance failed (%s)', type(exc).__name__)
        time.sleep(60)


if __name__ == '__main__':
    main()
