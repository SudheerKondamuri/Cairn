from __future__ import annotations

from pathlib import Path

from core.report_contract import validate_submission_reports


def test_submission_report_contract() -> None:
    root = Path(__file__).resolve().parents[1]
    validate_submission_reports(root, require_live=True)


def test_evidence_summary_handles_missing_proof_and_mixed_statuses():
    from core.investigation_report import build_investigation_report

    def report(verdict, attempts, **fields):
        return build_investigation_report(investigation_id='inv-review',spec={},
            finding={'verdict':verdict,'attempts':attempts,**fields})

    assert report('verified',[{'marker_detected':True}])['verdict']=='inconclusive'
    assert report('not_reproduced',[])['verdict']=='inconclusive'
    negative = report('not_reproduced',[{'status':404},{'status':200}])
    assert negative['verdict']=='not_reproduced'
    assert '1 of 2' in negative['explanation']['why'][1]
    assert '404' not in negative['summary']


def test_report_includes_git_provenance_when_present():
    from core.investigation import InvestigationSpec, InvestigationSpecError
    from core.investigation_report import build_investigation_report, render_markdown
    import pytest

    spec = InvestigationSpec.from_mapping({
        "subject_type": "http_app",
        "report": "Check /diagnose",
        "runtime": "python",
        "start_argv": ["python3", "app.py"],
        "repository": "acme/service",
        "commit": "a" * 40,
        "ref": "main",
    })
    report = build_investigation_report(
        investigation_id="inv-git",
        spec=spec.as_dict(),
        finding={"verdict": "not_reproduced", "attempts": [{"status": 200}]},
        lifecycle={"sandbox_deleted": True},
    )
    assert report["subject"]["repository"] == "acme/service"
    assert report["subject"]["commit"] == "a" * 40
    md = render_markdown(report)
    assert "acme/service" in md and ("a" * 40) in md

    with pytest.raises(InvestigationSpecError):
        InvestigationSpec.from_mapping({
            "subject_type": "http_app",
            "report": "Bad commit",
            "runtime": "python",
            "start_argv": ["python3", "app.py"],
            "commit": "not-a-sha",
        })
