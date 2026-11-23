import io
import json
import socket
import pytest
from api import report_conversation as chat


def test_model_can_only_select_existing_facts(monkeypatch):
    calls = []

    def model_response(keys):
        class Stub:
            def open(self, req, timeout):
                calls.append(json.loads(req.data))
                return io.BytesIO(
                    json.dumps(
                        {"choices": [{"message": {"content": json.dumps({"citations": keys})}}]}
                    ).encode()
                )

        monkeypatch.setattr(chat, "build_opener", lambda *args: Stub())

    config = {
        "CHAT_BASE_URL": "https://configured.example/v1",
        "CHAT_MODEL": "local-model",
        "CHAT_API_KEY": "",
    }
    report = {
        "verdict": "not_reproduced",
        "claim": {"report": "private raw claim"},
        "evidence": {
            "attempts": [{"status": 404, "body": "private response", "param_value": "private payload"}],
            "inspections": [{"text": "private source"}],
        },
    }
    facts = chat.report_facts(report)
    model_response(["responses"])
    answer = chat.answer_question(
        "what status?", facts, [{"question": "prior question", "citations": ["coverage"]}], "model", config
    )
    assert answer["citations"] == [{"id": "responses", "text": "Recorded HTTP statuses: 404."}]
    assert "private" not in str(calls) and "prior question" in str(calls)
    model_response(["unsupported"])
    with pytest.raises(chat.ProviderUnavailable):
        chat.answer_question("why?", facts, [], "model", config)
    model_response([])
    assert chat.answer_question("unknown?", facts, [], "model", config)["citations"] == []


def test_facts_privacy_opt_in_and_offline_topics():
    report = {
        "verdict": "verified",
        "claim": {"report": "private raw claim", "runtime": "python", "subject_type": "http_app"},
        "subject": {"repository": "owner/app", "commit": "a" * 40, "port": 5002},
        "evidence": {
            "source_hash": "b" * 64,
            "request": {"path": "/diagnose", "param_name": "host"},
            "agent_rationale": "private agent rationale",
            "attempts": [
                {
                    "path": "/diagnose",
                    "param_name": "host",
                    "param_value": "private payload",
                    "status": 200,
                    "outcome": "complete",
                    "marker_detected": True,
                    "body": "private response body",
                }
            ],
            "inspections": [{"path": "app.py", "start_line": 10, "end_line": 20, "text": "private source snippet"}],
            "independent_recheck": {"marker_detected": True},
        },
        "explanation": {
            "why": ["Marker observed in guest."],
            "remediation": ["Use argument vectors."],
            "next_action": "Patch /diagnose.",
        },
        "dependencies": {"mode": "offline", "events": []},
        "lifecycle": {"sandbox_deleted": True, "subject_manifest": {"file_count": 1, "files": ["app.py"]}},
    }

    safe_facts = chat.report_facts(report)
    assert "private" not in json.dumps(safe_facts)
    assert "owner/app" in safe_facts["revision"]
    assert "/diagnose" in safe_facts["route"]
    assert "app.py:10-20" in safe_facts["excerpts"]

    detailed_facts = chat.report_facts(report, include_details=True)
    assert "private raw claim" in detailed_facts["claim"]
    assert "private source snippet" in detailed_facts["excerpt-1"]
    assert "private response body" in detailed_facts["attempt-1"]

    offline = chat.answer_question("Which route and remediation fix apply?", safe_facts, [], "offline", {})
    ids = {c["id"] for c in offline["citations"]}
    assert {"route", "remediation"}.issubset(ids)


def test_custom_endpoint_validation_and_synthesized_summary(monkeypatch):
    with pytest.raises(chat.InvalidEndpoint):
        chat.validate_custom_endpoint("http://169.254.169.254/latest", local_access=False)
    with pytest.raises(chat.InvalidEndpoint):
        chat.validate_custom_endpoint("http://127.0.0.1:11434/v1", local_access=False)

    assert (
        chat.validate_custom_endpoint("http://127.0.0.1:11434/v1", local_access=True)
        == "http://127.0.0.1:11434/v1"
    )

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, type=0: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.5", port))],
    )
    with pytest.raises(chat.InvalidEndpoint):
        chat.validate_custom_endpoint("https://internal.example/v1", local_access=False)

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda host, port, type=0: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port))],
    )

    class Stub:
        def open(self, req, timeout):
            assert req.full_url == "https://llm.example/v1/chat/completions"
            assert req.headers.get("Authorization") == "Bearer user-secret"
            return io.BytesIO(
                json.dumps(
                    {
                        "choices": [
                            {
                                "message": {
                                    "content": '```json\n{"summary": "The /diagnose route ran safely.", "citations": ["route", "verdict"]}\n```'
                                }
                            }
                        ]
                    }
                ).encode()
            )

    monkeypatch.setattr(chat, "build_opener", lambda *args: Stub())
    facts = {"verdict": "Not reproduced.", "route": "Target route: /diagnose."}
    answer = chat.answer_question(
        "What route was tested?",
        facts,
        [],
        "custom",
        {},
        custom_endpoint={
            "base_url": "https://llm.example/v1",
            "model": "qwen2.5-coder",
            "api_key": "user-secret",
        },
        local_access=False,
    )
    assert answer["mode"] == "custom"
    assert answer["model"] == "qwen2.5-coder"
    assert answer["summary"] == "The /diagnose route ran safely."
    assert [c["id"] for c in answer["citations"]] == ["route", "verdict"]
