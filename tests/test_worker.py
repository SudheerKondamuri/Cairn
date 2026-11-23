from __future__ import annotations

import sys
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import worker  # noqa: E402


def test_worker_waits_when_queue_is_empty(monkeypatch: pytest.MonkeyPatch) -> None:
    calls = 0
    sleeps: list[float] = []

    def fake_process_once(*_args, **_kwargs) -> bool:
        nonlocal calls
        calls += 1
        if calls == 1:
            return False
        raise RuntimeError("stop test loop")

    monkeypatch.setattr(worker, "process_once", fake_process_once)

    with pytest.raises(RuntimeError, match="stop test loop"):
        worker.run_worker(
            object(),
            upload_root=ROOT / ".cairn/uploads",
            output_dir=ROOT / "reports/investigations",
            poll_seconds=2,
            sleep=sleeps.append,
        )

    assert calls == 2
    assert sleeps == [2]


def test_cleanup_retries_until_provider_confirmation(monkeypatch):
    from types import SimpleNamespace
    Computer = SimpleNamespace(get=None)
    monkeypatch.setitem(sys.modules,'celesto',SimpleNamespace(Computer=Computer))
    monkeypatch.setitem(sys.modules,'celesto.exceptions',SimpleNamespace(CloudAPIError=type('CloudAPIError',(Exception,),{})))
    confirmed=[]
    store=SimpleNamespace(pending_cleanup=lambda:('inv-1','guest-1'),
                          confirm_cleanup=lambda *ids:confirmed.append(ids))
    def failing_get(provider_id,**config):
        assert provider_id=='guest-1' and config['provider']=='cloud'
        raise TimeoutError()
    monkeypatch.setattr(Computer,'get',failing_get)
    worker.reconcile_cleanup(store)
    assert confirmed==[]
    monkeypatch.setattr(Computer,'get',lambda *args,**kwargs:SimpleNamespace(delete=lambda:None))
    worker.reconcile_cleanup(store)
    assert confirmed==[('inv-1','guest-1')]


def test_report_keeps_ambiguous_allocation_cleanup_unconfirmed(monkeypatch,tmp_path):
    import investigate
    from core.investigation import InvestigationSpec

    deleted = []
    class Guest:
        id = None
        def start(self):
            raise TimeoutError("allocation outcome unknown")
        def delete(self):
            deleted.append(True)

    monkeypatch.setattr(investigate,'LiveGuest',lambda *args,**kwargs:Guest())
    monkeypatch.setattr(investigate,'load_env',lambda:None)
    report = investigate.run_investigation(
        InvestigationSpec(subject_type='http_app',report='Check the recorded outcome',runtime='python'),
        tmp_path,investigation_id='inv-no-provider-receipt',output_dir=tmp_path)
    assert deleted==[True]
    assert report['verdict']=='inconclusive'
    assert report['lifecycle']['sandbox_deleted'] is False
    assert 'unconfirmed' in report['lifecycle']['cleanup_error']


def test_process_web_once_runs_heartbeat_and_passes_lease_token(monkeypatch, tmp_path):
    import io
    import tarfile
    import time as time_mod

    archive = tmp_path / "src.tar.gz"
    with tarfile.open(archive, "w:gz") as tar:
        data = b"print('ok')\n"
        info = tarfile.TarInfo("app.py")
        info.size = len(data)
        tar.addfile(info, io.BytesIO(data))

    calls = {"heartbeats": [], "events": [], "finishes": []}

    class FakeStore:
        def claim(self, *, worker_id=None, lease_seconds=120):
            return {
                "investigation_id": "inv-lease-1",
                "lease_token": "lease-abc",
                "source_path": archive.name,
                "manifest": {
                    "subject_type": "http_app",
                    "report": "Check command execution",
                    "runtime": "python",
                    "start_argv": ["python3", "app.py"],
                },
            }

        def heartbeat(self, job_id, *, lease_token, lease_seconds=120):
            calls["heartbeats"].append((job_id, lease_token, lease_seconds))
            return True

        def event(self, job_id, message, *, execution=False, lease_token=None):
            calls["events"].append((job_id, message, execution, lease_token))

        def finish(self, job_id, result=None, error=None, *, lease_token=None):
            calls["finishes"].append((job_id, result, error, lease_token))

        def track_guest(self, *_args):
            pass

        def confirm_cleanup(self, *_args):
            pass

    for key, val in (
        ("CELESTO_API_KEY", "live-key"),
        ("LLM_API_KEY", "live-llm"),
        ("LLM_BASE_URL", "https://llm.example/v1"),
        ("LLM_MODEL", "model-x"),
    ):
        monkeypatch.setenv(key, val)

    def fake_run(*_args, on_progress=None, **_kwargs):
        time_mod.sleep(0.06)
        if on_progress:
            on_progress("creating Celesto guest sbx-test1")
        return {"verdict": "not_reproduced", "error": None}

    monkeypatch.setattr(worker, "run_investigation", fake_run)
    processed = worker.process_web_once(
        FakeStore(),
        upload_root=tmp_path,
        worker_id="worker-test",
        lease_seconds=45,
        heartbeat_interval=0.015,
    )
    assert processed is True
    assert len(calls["heartbeats"]) >= 1
    assert calls["heartbeats"][0] == ("inv-lease-1", "lease-abc", 45)
    assert calls["events"] == [("inv-lease-1", "creating Celesto guest sbx-test1", True, "lease-abc")]
    assert calls["finishes"] == [("inv-lease-1", {"verdict": "not_reproduced", "error": None}, None, "lease-abc")]
    assert not archive.exists()
