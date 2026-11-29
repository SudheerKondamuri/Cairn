"""Account boundaries and public trial behavior against isolated PostgreSQL."""
import io
import json
import os
from pathlib import Path
import pytest
from api.app import create_app
from api.workspace_store import WorkspaceStore
from api.allowances import AdmissionDenied

DSN=os.getenv('CAIRN_TEST_DATABASE_URL')
pytestmark=pytest.mark.skipif(not DSN,reason='requires disposable PostgreSQL')

@pytest.fixture
def store():
    import psycopg
    with psycopg.connect(DSN) as db:
        db.execute('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
    return WorkspaceStore(DSN)


def test_identity_ownership_quota_sharing_and_deletion(store):
    token=store.login('github','123')
    owner=store.identity(token)['account_id']
    assert store.identity(store.login('github','123'))['account_id']==owner
    stranger=store.identity(store.login('google','456'))['account_id']
    job,created=store.submit(owner,'request-000000001','a'*64,'claim',{},'source.tar.gz')
    assert created
    assert store.submit(owner,'request-000000001','a'*64,'claim',{},'source.tar.gz')==(job,False)
    assert store.get(stranger,job) is None
    assert store.history(stranger)['items']==[]
    with pytest.raises(AdmissionDenied,match='not_found'):store.action(stranger,job,'cancel')
    claimed=store.claim(); assert claimed['investigation_id']==job
    store.event(job,'creating guest',execution=True)
    store.finish(job,result={'verdict':'verified'})
    shared=store.action(owner,job,'share')['token']
    assert store.shared(shared)=={'verdict':'verified'}
    store.action(owner,job,'revoke');assert store.shared(shared) is None
    shared=store.action(owner,job,'share')['token']
    store.action(owner,job,'delete');assert store.get(owner,job) is None
    assert store.shared(shared) is None
    assert store.allowance(owner)['used']==1
    store.logout(token);assert store.identity(token) is None


def test_cancel_before_and_after_start_and_pause(store):
    owner=store.identity(store.login('github','123'))['account_id']
    one,_=store.submit(owner,'request-000000001','a'*64,'claim',{},'a.tar.gz')
    store.action(owner,one,'cancel');assert store.allowance(owner)['used']==0
    two,_=store.submit(owner,'request-000000002','a'*64,'claim',{},'b.tar.gz')
    store.claim();store.event(two,'creating',execution=True);store.action(owner,two,'cancel')
    with pytest.raises(AdmissionDenied,match='cancelled'):store.event(two,'next tool')
    store.finish(two);assert store.get(owner,two)['status']=='cancelled'
    assert store.allowance(owner)['used']==1
    store.admin_update(owner,dict(action='trial',paused=True))
    with pytest.raises(AdmissionDenied,match='trial_paused'):store.submit(owner,'request-000000003','a'*64,'claim',{},'c.tar.gz')


def test_api_session_and_admin_boundaries(store,tmp_path):
    app=create_app({'TESTING':True,'DATABASE_URL':DSN,'API_KEY':'test-service-secret','API_RATE_LIMIT':1000,'UPLOAD_ROOT':str(tmp_path),'ADMIN_IDENTITIES':'github:999'})
    app.extensions['workspace_store']=store
    client=app.test_client()
    assert client.post('/api/web/sessions',json={'provider':'github','subject':'999'}).status_code==401
    service={'X-Cairn-API-Key':'test-service-secret'}
    token=client.post('/api/web/sessions',headers=service,json={'provider':'github','subject':'123'}).json['token']
    user={**service,'X-Cairn-Session':token}
    assert client.get('/api/web/me',headers=user).json['allowance']['remaining']==3
    assert client.get('/api/web/admin',headers=user).status_code==403
    admin_token=client.post('/api/web/sessions',headers=service,json={'provider':'github','subject':'999'}).json['token']
    assert client.get('/api/web/admin',headers={**service,'X-Cairn-Session':admin_token}).status_code==200
    manifest={'subject_type':'http_app','runtime':'python','start_argv':['python3','app.py'],'port':5002}
    archive=Path('frontend/public/examples/northstar.tar.gz').read_bytes()
    def submit():return client.post('/api/web/investigations',headers={**user,'Idempotency-Key':'submission-key-00000001'},data={'source':(io.BytesIO(archive),'source.tar.gz'),'report':'Test owned source','manifest':json.dumps(manifest)})
    first=submit();assert first.status_code==202,first.json
    second=submit();assert first.json==second.json
    assert client.get('/api/web/me',headers=user).json['allowance']['remaining']==2
    assert len(list(tmp_path.glob('*.tar.gz')))==1
    client.delete('/api/web/sessions',headers=user)
    assert client.get('/api/web/me',headers=user).status_code==401


def test_public_github_import_strips_wrapper_and_preserves_quota(store,tmp_path,monkeypatch):
    import tarfile
    import api.workspace_api as workspace_api
    def download(url,path,**kwargs):
        assert url=='https://github.com/owner/project'
        assert kwargs['max_bytes']==10*1024*1024
        with tarfile.open(path,'w:gz') as tar:
            data=b'print("owned fixture")'
            info=tarfile.TarInfo('project-main/app.py');info.size=len(data)
            tar.addfile(info,io.BytesIO(data))
    monkeypatch.setattr(workspace_api,'download_archive',download)
    app=create_app({'TESTING':True,'DATABASE_URL':DSN,'API_KEY':'test-service-secret','API_RATE_LIMIT':1000,'UPLOAD_ROOT':str(tmp_path)})
    client=app.test_client();headers={'X-Cairn-API-Key':'test-service-secret'}
    token=client.post('/api/web/sessions',headers=headers,json={'provider':'github','subject':'importer'}).json['token']
    headers.update({'X-Cairn-Session':token,'Idempotency-Key':'github-import-000001'})
    result=client.post('/api/web/investigations',headers=headers,data={'github_url':'https://github.com/owner/project','github_ref':'main','report':'Owned fixture','manifest':json.dumps({'subject_type':'http_app','runtime':'python','start_argv':['python3','app.py'],'port':5002})})
    assert result.status_code==202,result.json
    with tarfile.open(next(tmp_path.glob('*.tar.gz'))) as tar:
        assert tar.getnames()==['app.py']
    assert client.get('/api/web/me',headers=headers).json['allowance']['remaining']==2


def test_linked_accounts_invites_and_collisions(store):
    with pytest.raises(AdmissionDenied,match='account_unavailable'):
        store.login('google','unknown',allowed={'github:invited'})
    a=store.identity(store.login('github','invited',allowed={'github:invited'}))['account_id']
    store.link_identity(a,'google','second')
    assert store.identity(store.login('google','second',allowed={'github:invited'}))['account_id']==a
    b=store.identity(store.login('github','another'))['account_id']
    with pytest.raises(AdmissionDenied,match='identity_already_linked'):
        store.link_identity(b,'google','second')


def test_private_review_persistence_retries_and_expiry(store):
    app=create_app({'TESTING':True,'DATABASE_URL':DSN,'API_KEY':'test-service','LOCAL_ACCESS':False})
    client=app.test_client()
    headers={'X-Cairn-API-Key':'test-service','X-Cairn-Session':store.login('github','alice'),
             'Idempotency-Key':'d38ac379-635c-4aa0-b2de-e383df01dcc3'}
    review={'claim':'Review dependency checks','commit':'c'*40,'repository':'example/repo',
            'total_checks':1,'checks':[{'id':91,'name':'Build','outcome':'success'}]}
    endpoint='/api/web/revision-reviews'
    first=client.post(endpoint,json=review,headers=headers)
    assert first.status_code==201
    job=first.json['investigation_id']
    assert client.post(endpoint,json=review,headers=headers).json==first.json
    url='/api/web/investigations/'+job+'/conversation'
    q={'mode':'offline','question':'What checks are covered?'}
    answer=client.post(url,json=q,headers=headers)
    assert answer.status_code==201 and answer.json['citations'][0]['id']=='coverage'
    assert client.post(url,json=q,headers=headers).json==answer.json
    assert client.post(url,json={**q,'question':'Changed'},headers=headers).status_code==409
    assert len(client.get(url,headers=headers).json['turns'])==1
    outsider={**headers,'X-Cairn-Session':store.login('google','other')}
    assert client.get(url,headers=outsider).status_code==404
    assert client.post(url,json=q,headers=outsider).status_code==404
    owner=store.identity(headers['X-Cairn-Session'])['account_id']
    shared=store.shared(store.action(owner,job,'share')['token'])
    assert shared['commit']==review['commit'] and 'turns' not in shared
    with store.connect() as db:
        db.execute("UPDATE cairn_web_jobs SET expires_at=now() WHERE investigation_id=%s",(job,))
    assert client.get(url,headers=headers).status_code==404
    store.purge(Path('/tmp'))
    with store.connect() as db:
        assert db.execute('SELECT count(*) FROM cairn_report_turns WHERE investigation_id=%s',(job,)).fetchone()==(0,)


def test_interrupted_worker_is_terminal_and_late_results_discarded(store,tmp_path):
    owner=store.identity(store.login('google','alice'))['account_id']
    job,_=store.submit(owner,'request-000000010','a'*64,'claim',{},'old.tar.gz')
    store.claim()
    with store.connect() as db:
        db.execute("UPDATE cairn_web_jobs SET updated_at=now()-interval '1 hour' WHERE investigation_id=%s",(job,))
    store.purge(tmp_path)
    assert store.get(owner,job)['status']=='failed' and store.allowance(owner)['used']==0
    store.finish(job,result={'verdict':'verified'})
    assert store.get(owner,job)['result'] is None
    with pytest.raises(AdmissionDenied,match='cancelled'):
        store.event(job,'late event')
    store.action(owner,job,'delete')
    store.finish(job,result={'verdict':'verified'})
    assert store.get(owner,job) is None


def test_cleanup_receipt_survives_deletion_and_redelivery(store):
    owner = store.identity(store.login('github','owner'))['account_id']
    job,_ = store.submit(owner,'cleanup-request-001','c'*64,'claim',{},'c.tar.gz')
    store.claim()
    store.track_guest(job,'guest-created-by-worker')
    assert store.pending_cleanup() is None
    store.action(owner,job,'cancel')
    store.action(owner,job,'delete')
    assert store.pending_cleanup()==(job,'guest-created-by-worker')
    assert store.pending_cleanup() is None
    store.confirm_cleanup(job,'guest-created-by-worker')
    with store.connect() as db:
        assert db.execute('SELECT count(*) FROM cairn_guest_cleanup').fetchone()==(0,)


def test_worker_lease_fencing_and_expired_reclaim(store):
    owner = store.identity(store.login('github', 'lease-owner'))['account_id']
    one, _ = store.submit(owner, 'lease-req-000000001', 'a' * 64, 'claim 1', {}, 'a.tar.gz')
    two, _ = store.submit(owner, 'lease-req-000000002', 'b' * 64, 'claim 2', {}, 'b.tar.gz')
    claimed = store.claim(worker_id='worker-1', lease_seconds=60)
    assert claimed['investigation_id'] == one and claimed['lease_token']
    token = claimed['lease_token']
    assert store.heartbeat(one, lease_token=token, lease_seconds=60) is True
    assert store.heartbeat(one, lease_token='stale-token', lease_seconds=60) is False
    with pytest.raises(AdmissionDenied, match='cancelled'):
        store.event(one, 'stale worker progress', lease_token='stale-token')
    store.finish(one, result={'verdict': 'verified'}, lease_token='stale-token')
    assert store.get(owner, one)['status'] == 'running'
    with store.connect() as db:
        db.execute("UPDATE cairn_web_jobs SET lease_expires_at = now() - interval '5 seconds' WHERE investigation_id = %s", (one,))
    next_job = store.claim(worker_id='worker-2', lease_seconds=60)
    assert next_job['investigation_id'] == two
    assert store.get(owner, one)['status'] == 'failed'
    store.finish(two, result={'verdict': 'not_reproduced'}, lease_token=next_job['lease_token'])
    assert store.get(owner, two)['status'] == 'completed'


def test_authorized_github_tarball_submission_and_custom_chat(store, tmp_path, monkeypatch):
    import tarfile
    from api import report_conversation as chat

    tar_buf = io.BytesIO()
    with tarfile.open(fileobj=tar_buf, mode='w:gz') as tar:
        data = b'print("private repo")\n'
        info = tarfile.TarInfo('acme-app-deadbeef/app.py')
        info.size = len(data)
        tar.addfile(info, io.BytesIO(data))

    app = create_app({'TESTING': True, 'DATABASE_URL': DSN, 'API_KEY': 'test-service', 'API_RATE_LIMIT': 1000, 'UPLOAD_ROOT': str(tmp_path), 'LOCAL_ACCESS': False})
    client = app.test_client()
    headers = {'X-Cairn-API-Key': 'test-service'}
    session = client.post('/api/web/sessions', headers=headers, json={'provider': 'github', 'subject': 'gh-user'}).json['token']
    headers.update({'X-Cairn-Session': session, 'Idempotency-Key': 'authorized-gh-0001'})
    manifest = {'subject_type': 'http_app', 'runtime': 'python', 'start_argv': ['python3', 'app.py']}
    res = client.post(
        '/api/web/investigations',
        headers=headers,
        data={
            'source': (io.BytesIO(tar_buf.getvalue()), 'app.tar.gz'),
            'report': 'Check command execution',
            'manifest': json.dumps(manifest),
            'source_repository': 'acme/app',
            'source_commit': 'd' * 40,
            'source_ref': 'main',
            'strip_archive_root': '1',
        },
    )
    assert res.status_code == 202, res.json
    job_id = res.json['investigation_id']
    with tarfile.open(next(tmp_path.glob('*.tar.gz'))) as tar:
        assert tar.getnames() == ['app.py']
    listed = client.get('/api/web/investigations', headers=headers).json['items'][0]
    assert listed['repository'] == 'acme/app' and listed['commit'] == 'd' * 40

    claimed = store.claim()
    store.event(job_id, 'running', execution=True, lease_token=claimed['lease_token'])
    store.finish(job_id, result={'verdict': 'not_reproduced', 'subject': {'repository': 'acme/app', 'commit': 'd' * 40}, 'evidence': {'attempts': [{'status': 200}]}}, lease_token=claimed['lease_token'])

    bad = client.post(
        f'/api/web/investigations/{job_id}/conversation',
        headers={**headers, 'Idempotency-Key': '11111111-1111-4111-8111-111111111111'},
        json={'mode': 'custom', 'question': 'Any findings?', 'endpoint': {'base_url': 'http://127.0.0.1:11434/v1', 'model': 'qwen'}},
    )
    assert bad.status_code == 400

    monkeypatch.setattr(chat, 'answer_question', lambda *a, **kw: {'mode': 'custom', 'model': 'qwen', 'citations': [{'id': 'verdict', 'text': 'Not reproduced'}], 'summary': 'No injection reproduced.'})
    ok = client.post(
        f'/api/web/investigations/{job_id}/conversation',
        headers={**headers, 'Idempotency-Key': '22222222-2222-4222-8222-222222222222'},
        json={'mode': 'custom', 'question': 'What happened?', 'endpoint': {'base_url': 'https://llm.example/v1', 'model': 'qwen', 'api_key': 'secret-do-not-store'}},
    )
    assert ok.status_code == 201
    turns = client.get(f'/api/web/investigations/{job_id}/conversation', headers=headers).json['turns']
    assert turns[0]['answer']['model'] == 'qwen'
    assert 'secret-do-not-store' not in json.dumps(turns)

    caps = client.get('/api/web/capabilities', headers={'X-Cairn-API-Key': 'test-service'})
    assert caps.status_code == 200
    assert caps.json['features']['application_audit'] is False
    assert caps.json['features']['legacy_verification'] is True
    assert caps.json['dependencies']['local_lookup'] == 'available'
    me = client.get('/api/web/me', headers=headers)
    assert me.status_code == 200
    assert me.json['capabilities']['mode'] == 'hosted'
