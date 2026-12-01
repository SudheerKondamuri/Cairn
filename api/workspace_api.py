"""Private account gateway; trusted web server supplies the service key."""
from __future__ import annotations
from uuid import UUID
from . import report_conversation as chat
import hashlib
import json
import re
import secrets
import tarfile
import copy
from datetime import datetime
from pathlib import Path
from flask import Blueprint, current_app, g, request
import psycopg
from .allowances import AdmissionDenied
from .workspace_store import WorkspaceStore
from .investigation_validation import validate_investigation_form
from core.auth_security import (
    derive_mfa_key,
    is_valid_email,
    normalize_email,
    validate_password_strength,
)
from core.bundles import (
    ArchiveTooLargeError,
    BundleValidationError,
    MAX_ARCHIVE_COMPRESSED_BYTES,
    archive_file_sha256,
    stream_bounded_to_file,
    validate_source_archive,
)
from core.claim_review import (
    ClaimValidationError,
    MAX_CLAIM_CHARS,
    evaluate_claim_from_audit,
    evaluate_github_checks_claim,
    validate_predicate,
    validate_report_input,
)
from core.github import download_archive, repository_parts, GitHubSourceError
from core.investigation import InvestigationSpec
from core.mailer import (
    build_mailer,
    build_password_reset_email,
    build_verification_email,
    mailer_capability_status,
)
from core.static_analyzer import V1_RULES


def _strip_archive_root(path: Path) -> None:
    """Strip the single top-level wrapper directory created by GitHub tarballs."""
    members = validate_source_archive(path)
    roots = {m.name.split('/')[0] for m in members}
    if len(roots) != 1:
        raise ValueError('Unexpected GitHub archive layout.')
    normalized = path.with_suffix('.normalized')
    try:
        with tarfile.open(path, 'r:*') as incoming, tarfile.open(normalized, 'w:gz') as outgoing:
            for member in members:
                relative = member.name.partition('/')[2]
                if not relative:
                    continue
                info = copy.copy(member)
                info.name = relative
                outgoing.addfile(info, incoming.extractfile(member) if member.isfile() else None)
        normalized.replace(path)
    finally:
        normalized.unlink(missing_ok=True)
    validate_source_archive(path)


def serialize(value):
    if isinstance(value,datetime): return value.isoformat()
    if isinstance(value,dict): return {k:serialize(v) for k,v in value.items()}
    if isinstance(value,list): return [serialize(v) for v in value]
    return value


def register_workspace_api(app):
    bp = Blueprint('accounts',__name__,url_prefix='/api/web')
    store = WorkspaceStore(app.config['DATABASE_URL'])
    app.extensions['workspace_store'] = store

    def _request_id():
        rid = getattr(g, 'request_id', None)
        if not rid:
            raw = request.headers.get('X-Request-Id', '').strip()
            rid = raw[:64] if raw and re.fullmatch(r'[A-Za-z0-9._-]+', raw) else f'req-{secrets.token_hex(8)}'
            g.request_id = rid
        return rid

    def _err(code, message, status, *, retryable=False, fields=None):
        body = {
            'code': code,
            'error': message,
            'message': message,
            'retryable': retryable,
            'request_id': _request_id(),
        }
        if fields:
            body['fields'] = fields
        return body, status

    @bp.before_request
    def require_service():
        _request_id()
        key = current_app.config['API_KEY']
        if not key or not secrets.compare_digest(request.headers.get('X-Cairn-API-Key',''),key):
            return _err('service_auth_required', 'Service authentication required.', 401)

    @bp.after_request
    def attach_headers(response):
        response.headers.setdefault('X-Request-Id', _request_id())
        if not request.path.endswith('/capabilities'):
            response.headers.setdefault('Cache-Control', 'no-store')
        return response

    def identity():
        if app.config['LOCAL_ACCESS'] and request.headers.get('X-Cairn-Local') == 'true':
            return store.local_account()
        user = store.identity(request.headers.get('X-Cairn-Session',''))
        if not user: raise AdmissionDenied('sign_in_required')
        return user

    def is_admin(user):
        if app.config['LOCAL_ACCESS'] and user['account_id'] == 'acct-local': return True
        allowed = {value.strip() for value in app.config['ADMIN_IDENTITIES'].split(',')}
        verified = {value for value in user['identities'] if value.startswith(('github:', 'google:'))}
        return bool(allowed.intersection(verified))

    @bp.errorhandler(AdmissionDenied)
    def denied(exc):
        code=exc.code
        status=(
            401 if code in ('sign_in_required','invalid_credentials','invalid_current_password','invalid_mfa_code')
            else 400 if code in ('invalid_or_expired_token','mfa_confirmation_required','email_required','mfa_not_started')
            else 404 if code=='not_found'
            else 403 if code in ('admin_required','account_unavailable','email_not_verified')
            else 429 if code in ('account_allowance_exhausted','trial_allowance_exhausted','trial_paused','mfa_challenge_locked')
            else 409
        )
        messages = {
            'invalid_credentials': 'Email or password did not match an active workspace account.',
            'email_registered': 'An account with that email address already exists.',
            'email_not_verified': 'Verify your email address before signing in to this workspace.',
            'invalid_current_password': 'Your current password did not match.',
            'invalid_mfa_code': 'That verification or recovery code was not valid.',
            'mfa_challenge_locked': 'Too many invalid verification attempts. Sign in again to start a new challenge.',
            'invalid_or_expired_token': 'This link or verification token is invalid or has expired.',
            'mfa_already_enabled': 'Two-factor authentication is already enabled on this account.',
            'mfa_not_enabled': 'Two-factor authentication is not enabled on this account.',
            'mfa_not_started': 'Start two-factor setup before confirming a verification code.',
            'mfa_confirmation_required': 'Confirm with your current password or an active verification code.',
            'email_required': 'Enter an email address to attach a workspace password.',
        }
        msg = messages.get(code, code.replace('_', ' '))
        return _err(code, msg, status, retryable=(code == 'trial_paused'))

    @bp.errorhandler(psycopg.Error)
    def unavailable(exc):
        app.logger.error('Account database operation failed [%s]: %s', _request_id(), type(exc).__name__)
        return _err('ledger_unavailable', 'Account service temporarily unavailable.', 503, retryable=True)

    @bp.get('/sessions')
    def list_sessions():
        user = identity()
        if app.config['LOCAL_ACCESS'] and user['account_id'] == 'acct-local':
            return {'sessions': []}
        return serialize({'sessions': store.list_sessions(user['account_id'], current_token=request.headers.get('X-Cairn-Session', ''))})

    @bp.post('/sessions/revoke-others')
    def revoke_other_sessions():
        user = identity()
        revoked = store.revoke_other_sessions(user['account_id'], request.headers.get('X-Cairn-Session', ''))
        return {'revoked': revoked}

    @bp.delete('/sessions/<session_id>')
    def revoke_one_session(session_id):
        user = identity()
        if not re.fullmatch(r'[A-Za-z0-9._-]{4,64}', session_id):
            return _err('invalid_session_id', 'Invalid session identifier.', 400)
        if not store.revoke_session(user['account_id'], session_id):
            raise AdmissionDenied('not_found')
        return {'ok': True}

    @bp.post('/sessions')
    def login():
        body=request.get_json(silent=True) or {}
        provider,subject=body.get('provider'),body.get('subject')
        if provider not in ('google','github') or not isinstance(subject,str) or not 1<=len(subject)<=255:
            return {'error':'Invalid identity.'},400
        allowed = {p.strip() for p in app.config['INVITED_IDENTITIES'].split(',') if p.strip()}
        return {'token':store.login(provider,subject, allowed=allowed)},201

    def _mfa_key() -> bytes:
        return derive_mfa_key(
            str(app.config.get('MFA_ENCRYPTION_KEY') or ''),
            str(app.config.get('API_KEY') or ''),
        )

    def _deliver_verification_email(account_id: str, email: str):
        mailer = build_mailer(app.config)
        if not mailer.is_configured():
            return False, False
        raw_token = store.create_auth_token(account_id, email, 'email_verify', ttl_seconds=24 * 60 * 60)
        payload = build_verification_email(
            email,
            raw_token=raw_token,
            app_origin=str(app.config.get('APP_ORIGIN') or 'http://localhost:3000'),
        )
        res = mailer.send(payload)
        return res.delivered, res.configured

    @bp.post('/auth/register')
    def register_credentials():
        if not app.config.get('PASSWORD_AUTH', True):
            return _err('password_auth_disabled', 'Password authentication is disabled on this deployment.', 403)
        if any(value.strip() for value in app.config['INVITED_IDENTITIES'].split(',')):
            return _err('account_unavailable', 'Use your invited GitHub or Google identity to create an account.', 403)
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _err('invalid_json', 'Invalid authentication payload.', 400)
        email = normalize_email(body.get('email') or '')
        password = body.get('password')
        display_name = str(body.get('display_name') or '').strip()
        if not is_valid_email(email):
            return _err('invalid_email', 'Enter a valid email address.', 422, fields={'email': 'Invalid email format.'})
        pw_issue = validate_password_strength(password)
        if pw_issue:
            return _err('invalid_password', pw_issue, 422, fields={'password': pw_issue})
        if len(display_name) > 80:
            return _err('invalid_name', 'Display name must be 80 characters or fewer.', 422)
        token, account_id = store.register_credentials(email, password, display_name=display_name)
        sent, configured = _deliver_verification_email(account_id, email)
        return {
            'token': token,
            'account_id': account_id,
            'email': email,
            'email_verified': False,
            'verification_email_sent': sent,
            'email_delivery_configured': configured,
        }, 201

    @bp.post('/auth/login')
    def login_credentials():
        if not app.config.get('PASSWORD_AUTH', True):
            return _err('password_auth_disabled', 'Password authentication is disabled on this deployment.', 403)
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _err('invalid_json', 'Invalid authentication payload.', 400)
        email = normalize_email(body.get('email') or '')
        password = body.get('password')
        if not is_valid_email(email) or not isinstance(password, str) or not 1 <= len(password) <= 128:
            return _err('invalid_credentials', 'Enter your email address and password.', 401)
        outcome = store.login_credentials(
            email,
            password,
            require_verified=bool(app.config.get('REQUIRE_EMAIL_VERIFICATION', False)),
        )
        return outcome, 200

    @bp.post('/auth/mfa/verify')
    def verify_mfa_login():
        if not app.config.get('PASSWORD_AUTH', True):
            return _err('password_auth_disabled', 'Password authentication is disabled on this deployment.', 403)
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _err('invalid_json', 'Invalid verification payload.', 400)
        challenge_token = str(body.get('challenge_token') or '').strip()
        code = str(body.get('code') or '').strip()
        if not challenge_token or not code or len(code) > 32:
            return _err('invalid_mfa_code', 'Enter your 6-digit authenticator code or a recovery code.', 422)
        result = store.verify_mfa_challenge(challenge_token, code, mfa_key=_mfa_key())
        return result, 200

    @bp.post('/auth/verify-email')
    def confirm_email_verification():
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _err('invalid_json', 'Invalid verification payload.', 400)
        raw_token = str(body.get('token') or '').strip()
        if not raw_token:
            return _err('invalid_or_expired_token', 'A verification token is required.', 400)
        result = store.verify_email_token(raw_token)
        return {'ok': True, **result}, 200

    @bp.post('/account/verify-email/resend')
    def resend_email_verification():
        user = identity()
        if app.config['LOCAL_ACCESS'] and user['account_id'] == 'acct-local':
            return _err('local_mode', 'Local single-owner mode does not use email verification.', 409)
        email = user.get('email') or ''
        if not email:
            return _err('email_required', 'Add an email credential before requesting email verification.', 409)
        if user.get('email_verified'):
            return {'ok': True, 'already_verified': True, 'sent': False}, 200
        mailer = build_mailer(app.config)
        if not mailer.is_configured():
            return _err(
                'email_not_configured',
                'Outbound email delivery is not configured on this deployment. Ask your administrator to configure CAIRN_EMAIL_PROVIDER.',
                503,
            )
        sent, _ = _deliver_verification_email(user['account_id'], email)
        if not sent:
            return _err('email_delivery_failed', 'Unable to deliver verification email right now. Retry shortly.', 503, retryable=True)
        return {'ok': True, 'already_verified': False, 'sent': True}, 200

    @bp.post('/auth/password-reset/request')
    def request_password_reset():
        if not app.config.get('PASSWORD_AUTH', True):
            return _err('password_auth_disabled', 'Password authentication is disabled on this deployment.', 403)
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _err('invalid_json', 'Invalid password reset request.', 400)
        email = normalize_email(body.get('email') or '')
        if not is_valid_email(email):
            return _err('invalid_email', 'Enter a valid email address.', 422, fields={'email': 'Invalid email format.'})
        mailer = build_mailer(app.config)
        if not mailer.is_configured():
            return _err(
                'email_not_configured',
                'Password reset emails are unavailable because outbound email delivery is not configured on this deployment.',
                503,
            )
        # Uniform response regardless of whether the email exists (anti-enumeration).
        cred = store.find_credential_by_email(email)
        if cred and not cred['suspended']:
            raw_token = store.create_auth_token(cred['account_id'], cred['email'], 'password_reset', ttl_seconds=60 * 60)
            payload = build_password_reset_email(
                cred['email'],
                raw_token=raw_token,
                app_origin=str(app.config.get('APP_ORIGIN') or 'http://localhost:3000'),
            )
            mailer.send(payload)
        return {
            'ok': True,
            'message': 'If an active workspace account matches that email address, a password reset link has been sent.',
        }, 200

    @bp.post('/auth/password-reset/confirm')
    def confirm_password_reset():
        if not app.config.get('PASSWORD_AUTH', True):
            return _err('password_auth_disabled', 'Password authentication is disabled on this deployment.', 403)
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _err('invalid_json', 'Invalid password reset payload.', 400)
        raw_token = str(body.get('token') or '').strip()
        new_password = body.get('password')
        if not raw_token:
            return _err('invalid_or_expired_token', 'A password reset token is required.', 400)
        pw_issue = validate_password_strength(new_password)
        if pw_issue:
            return _err('invalid_password', pw_issue, 422, fields={'password': pw_issue})
        outcome = store.reset_password_with_token(raw_token, new_password)
        return {'ok': True, 'sessions_revoked': outcome['sessions_revoked']}, 200

    @bp.post('/account/password')
    def change_account_password():
        user = identity()
        if app.config['LOCAL_ACCESS'] and user['account_id'] == 'acct-local':
            return _err('local_mode', 'Local single-owner mode does not use workspace passwords.', 409)
        if not app.config.get('PASSWORD_AUTH', True):
            return _err('password_auth_disabled', 'Password authentication is disabled on this deployment.', 403)
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _err('invalid_json', 'Invalid password update payload.', 400)
        current_password = str(body.get('current_password') or '')
        new_password = body.get('new_password')
        email = normalize_email(body.get('email') or '')
        revoke_others = bool(body.get('revoke_other_sessions', False))
        pw_issue = validate_password_strength(new_password)
        if pw_issue:
            return _err('invalid_password', pw_issue, 422, fields={'new_password': pw_issue})
        if not user.get('has_password'):
            if not is_valid_email(email):
                return _err('invalid_email', 'Enter a valid email address for your workspace password.', 422, fields={'email': 'Invalid email format.'})
        elif not current_password:
            return _err('invalid_current_password', 'Enter your current password to confirm this change.', 422, fields={'current_password': 'Current password is required.'})
        result = store.change_password(
            user['account_id'],
            current_password=current_password,
            new_password=new_password,
            email=email,
            display_name=user.get('display_name') or '',
            revoke_other_sessions=revoke_others,
            current_session_token=request.headers.get('X-Cairn-Session', ''),
        )
        verification_sent = False
        if result.get('created_credential'):
            verification_sent, _ = _deliver_verification_email(user['account_id'], result['email'])
        return {'ok': True, **result, 'verification_email_sent': verification_sent}, 200

    @bp.post('/account/mfa/enroll')
    def enroll_mfa():
        user = identity()
        if app.config['LOCAL_ACCESS'] and user['account_id'] == 'acct-local':
            return _err('local_mode', 'Local single-owner mode does not use two-factor authentication.', 409)
        label = user.get('email') or (user['identities'][0] if user.get('identities') else user['account_id'])
        result = store.begin_mfa_enrollment(user['account_id'], account_label=label, mfa_key=_mfa_key())
        return result, 200

    @bp.post('/account/mfa/confirm')
    def confirm_mfa():
        user = identity()
        if app.config['LOCAL_ACCESS'] and user['account_id'] == 'acct-local':
            return _err('local_mode', 'Local single-owner mode does not use two-factor authentication.', 409)
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _err('invalid_json', 'Invalid confirmation payload.', 400)
        code = str(body.get('code') or '').strip()
        if not code or len(code) > 16:
            return _err('invalid_mfa_code', 'Enter the 6-digit code from your authenticator app.', 422)
        result = store.confirm_mfa_enrollment(user['account_id'], code, mfa_key=_mfa_key())
        return {'ok': True, **result}, 200

    @bp.post('/account/mfa/disable')
    def disable_mfa():
        user = identity()
        if app.config['LOCAL_ACCESS'] and user['account_id'] == 'acct-local':
            return _err('local_mode', 'Local single-owner mode does not use two-factor authentication.', 409)
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _err('invalid_json', 'Invalid payload.', 400)
        result = store.disable_mfa(
            user['account_id'],
            password=str(body.get('password') or ''),
            code=str(body.get('code') or '').strip(),
            mfa_key=_mfa_key(),
        )
        return {'ok': True, **result}, 200

    @bp.post('/account/mfa/recovery-codes')
    def rotate_mfa_recovery_codes():
        user = identity()
        if app.config['LOCAL_ACCESS'] and user['account_id'] == 'acct-local':
            return _err('local_mode', 'Local single-owner mode does not use two-factor authentication.', 409)
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            return _err('invalid_json', 'Invalid payload.', 400)
        result = store.regenerate_mfa_recovery_codes(
            user['account_id'],
            password=str(body.get('password') or ''),
            code=str(body.get('code') or '').strip(),
            mfa_key=_mfa_key(),
        )
        return {'ok': True, **result}, 200

    @bp.post('/identities')
    def link():
        account = identity()
        data = request.get_json(silent=True) or {}
        provider, subject = data.get('provider'), data.get('subject')
        if provider not in ('github','google') or not isinstance(subject,str) or not 1 <= len(subject) <= 255:
            return {'error':'Invalid identity.'},400
        store.link_identity(account['account_id'], provider, subject)
        return {'ok': True}

    @bp.delete('/sessions')
    def logout():
        store.logout(request.headers.get('X-Cairn-Session',''))
        return {'ok':True}

    def capabilities_payload():
        hosted = not app.config['LOCAL_ACCESS']
        return {
            'mode': 'hosted' if hosted else 'local',
            'features': {
                'application_audit': bool(app.config.get('FEATURE_APPLICATION_AUDIT', False)),
                'claim_review': bool(app.config.get('FEATURE_CLAIM_REVIEW', False)),
                'legacy_verification': True,
                'password_auth': bool(app.config.get('PASSWORD_AUTH', True)),
                'mfa_totp': hosted,
            },
            'dependencies': {
                'local_scanner': (
                    'available'
                    if app.config.get('CAPABILITY_LOCAL_SCANNER')
                    else ('disabled_by_policy' if hosted else 'unavailable')
                ),
                'cloud_isolation': (
                    'available'
                    if app.config.get('CAPABILITY_CLOUD_ISOLATION')
                    else 'unavailable'
                ),
                'configured_model': (
                    'available'
                    if (app.config.get('CHAT_BASE_URL') and app.config.get('CHAT_MODEL'))
                    else 'unavailable'
                ),
                'github_app': (
                    'available'
                    if app.config.get('CAPABILITY_GITHUB_APP')
                    else 'unavailable'
                ),
                'email_delivery': mailer_capability_status(app.config),
                'local_lookup': 'available',
            },
        }

    @bp.get('/capabilities')
    def capabilities():
        return capabilities_payload()

    @bp.get('/me')
    @bp.get('/account')
    def current_account():
        user=identity()
        return {
            'account_id': user['account_id'],
            'admin': is_admin(user),
            'local': user['account_id'] == 'acct-local',
            'display_name': user.get('display_name', ''),
            'email': user.get('email', ''),
            'email_verified': bool(user.get('email_verified', False)),
            'has_password': bool(user.get('has_password', False)),
            'mfa_enabled': bool(user.get('mfa_enabled', False)),
            'recovery_codes_remaining': int(user.get('recovery_codes_remaining', 0)),
            'identities': user['identities'],
            'allowance': store.allowance(user['account_id']),
            'capabilities': capabilities_payload(),
        }

    @bp.post('/allowance-request')
    @bp.post('/account/allowance-requests')
    def request_more():
        store.request_allowance(identity()['account_id'])
        return {'ok':True}

    @bp.get('/investigations')
    @bp.get('/activity')
    def history():
        user=identity()
        workflow = request.args.get('workflow', '')[:20]
        if workflow not in ('', 'verification', 'audit'):
            workflow = ''
        return serialize(store.history(user['account_id'],request.args.get('q','')[:100],request.args.get('status','')[:20],request.args.get('cursor','')[:100],workflow=workflow))

    @bp.post('/revision-reviews')
    def submit_revision_review():
        from .review import revision_report
        owner = identity()['account_id']
        try:
            result = revision_report(request.get_json(silent=True))
        except ValueError as exc:
            return {'error':str(exc)},400
        key = request.headers.get('Idempotency-Key','')
        data = request.get_json()
        # An HTTP retry can see a later check conclusion or branch head. Bind the key to the operator's input.
        intent = {'kind':result['kind'],'claim':result['claim'],'repository':data.get('repository_id',result['repository']),
                  'ref':data.get('requested_ref',result['commit'])}
        digest = hashlib.sha256(json.dumps(intent,sort_keys=True).encode()).hexdigest()
        job, created = store.save_review(owner,key,digest,result)
        return {'investigation_id':job}, 201 if created else 200

    @bp.post('/investigations')
    def submit():
        user=identity()
        key=request.headers.get('Idempotency-Key','')
        if not 16<=len(key)<=128: return {'error':'A valid submission identifier is required.'},400
        if request.content_length and request.content_length>11*1024*1024: return {'error':'Upload limit is 10 MiB.'},413
        source=request.files.get('source')
        url=request.form.get('github_url','')
        if bool(source)==bool(url): return {'error':'Choose an archive or a public GitHub repository.'},400
        try:
            spec=validate_investigation_form(request.form.get('report'),request.form.get('manifest'))
            if url:
                owner, repo_name = repository_parts(url)
                ref = request.form.get('github_ref', '').strip() or None
                commit = ref if ref and re.fullmatch(r'[0-9a-f]{40}', ref) else None
                spec = InvestigationSpec.from_mapping({
                    **spec.as_dict(),
                    'repository': f'{owner}/{repo_name}',
                    **({'ref': ref} if ref else {}),
                    **({'commit': commit} if commit else {}),
                })
            elif any(request.form.get(k) for k in ('source_repository', 'source_commit', 'source_ref')):
                extra = {
                    'repository': request.form.get('source_repository', '').strip() or None,
                    'commit': request.form.get('source_commit', '').strip() or None,
                    'ref': request.form.get('source_ref', '').strip() or None,
                }
                spec = InvestigationSpec.from_mapping({**spec.as_dict(), **{k: v for k, v in extra.items() if v is not None}})
            root=Path(app.config['UPLOAD_ROOT']); root.mkdir(parents=True,exist_ok=True)
            path=root/('src-'+secrets.token_hex(16)+'.tar.gz')
            try:
                if source:
                    stream_bounded_to_file(
                        source.stream,
                        path,
                        max_bytes=MAX_ARCHIVE_COMPRESSED_BYTES,
                    )
                else:
                    download_archive(url,path,ref=request.form.get('github_ref','').strip() or 'HEAD',max_bytes=MAX_ARCHIVE_COMPRESSED_BYTES)
                if path.stat().st_size>MAX_ARCHIVE_COMPRESSED_BYTES:
                    raise ArchiveTooLargeError('Source exceeds 10 MiB.')
                if url or request.form.get('strip_archive_root') in ('1', 'true'):
                    _strip_archive_root(path)
                else:
                    validate_source_archive(path)
                archive_sha = archive_file_sha256(path)
                digest=hashlib.sha256(path.read_bytes()+json.dumps(spec.as_dict(),sort_keys=True).encode()).hexdigest()
                source_rev = None
                if spec.repository:
                    source_rev = {
                        'source_kind': 'github_commit' if spec.commit else 'archive',
                        'project_key': f'gh_name:{spec.repository}',
                        'display_name': spec.repository,
                        'submitted_ref': spec.ref,
                        'resolved_sha': spec.commit,
                        'archive_sha256': archive_sha,
                    }
                job_id,created=store.submit(
                    user['account_id'],
                    key,
                    digest,
                    spec.report,
                    spec.as_dict(),
                    path.name,
                    job_kind='legacy_verification',
                    workflow='verification',
                    request_id=_request_id(),
                    archive_sha256=archive_sha,
                    source_revision=source_rev,
                )
                if not created: path.unlink(missing_ok=True)
                return {'investigation_id':job_id,'status':'queued'},202
            except BaseException:
                path.unlink(missing_ok=True)
                raise
        except ArchiveTooLargeError as exc:
            return _err('archive_too_large', str(exc)[:300], 413)
        except (ValueError,BundleValidationError,GitHubSourceError) as exc:
            if isinstance(exc,AdmissionDenied): raise
            return _err('invalid_submission', str(exc)[:300], 400)
        except OSError:
            return _err('storage_unavailable', 'Source storage is unavailable.', 503, retryable=True)

    @bp.route('/projects', methods=['GET', 'POST'])
    def projects_collection():
        user = identity()
        account = user['account_id']
        if request.method == 'GET':
            include_archived = request.args.get('include_archived', '') in ('1', 'true', 'yes')
            return serialize({'items': store.list_projects(account, include_archived=include_archived)})
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return _err('invalid_request', 'Expected a JSON project payload.', 400)
        name = str(payload.get('name') or '').strip()
        if not 1 <= len(name) <= 120:
            return _err('invalid_project', 'Enter a project name between 1 and 120 characters.', 422)
        description = str(payload.get('description') or '').strip()[:500]
        source_kind = str(payload.get('source_kind') or 'archive').strip()
        if source_kind not in ('archive', 'github_repository', 'mixed'):
            return _err('invalid_project', 'Unsupported project source kind.', 422)
        repo_full = str(payload.get('repository_full_name') or '').strip() or None
        if repo_full and (not re.fullmatch(r'[\w.-]+/[\w.-]+', repo_full) or len(repo_full) > 200):
            return _err('invalid_repository', 'Enter a valid GitHub repository in owner/name format.', 422)
        default_ref = str(payload.get('default_ref') or '').strip()[:200] or None
        settings = payload.get('settings') if isinstance(payload.get('settings'), dict) else {}
        try:
            proj, created = store.create_project(
                account,
                name=name,
                description=description,
                source_kind=source_kind,
                repository_full_name=repo_full,
                default_ref=default_ref,
                settings=settings,
            )
        except ValueError as exc:
            return _err('invalid_project', str(exc), 422)
        return serialize({'project': proj, 'created': created}), (201 if created else 200)

    @bp.route('/projects/<project_id>', methods=['GET', 'PATCH'])
    def project_detail(project_id):
        account = identity()['account_id']
        if not re.fullmatch(r'prj-[a-zA-Z0-9-]{4,64}', project_id):
            raise AdmissionDenied('not_found')
        if request.method == 'GET':
            proj = store.get_project(account, project_id)
            if not proj:
                raise AdmissionDenied('not_found')
            return serialize({'project': proj})
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return _err('invalid_request', 'Expected a JSON project update payload.', 400)
        archived = payload.get('archived')
        if archived is not None and type(archived) is not bool:
            return _err('invalid_project', 'Archived flag must be a boolean.', 422)
        settings = payload.get('settings')
        if settings is not None and not isinstance(settings, dict):
            return _err('invalid_project', 'Project settings must be a JSON object.', 422)
        try:
            updated = store.update_project(
                account,
                project_id,
                name=payload.get('name') if 'name' in payload else None,
                description=payload.get('description') if 'description' in payload else None,
                default_ref=payload.get('default_ref') if 'default_ref' in payload else None,
                settings=settings,
                archived=archived,
            )
        except AdmissionDenied:
            raise
        except ValueError as exc:
            return _err('invalid_project', str(exc), 422)
        return serialize({'project': updated})

    @bp.post('/audits')
    def submit_audit():
        user = identity()
        if not app.config.get('FEATURE_APPLICATION_AUDIT'):
            return _err('audit_unavailable', 'Application audit execution is currently disabled.', 503)
        key = request.headers.get('Idempotency-Key', '')
        if not 16 <= len(key) <= 128:
            return _err('invalid_idempotency_key', 'A valid submission identifier is required.', 400)
        if request.content_length and request.content_length > 11 * 1024 * 1024:
            return _err('archive_too_large', 'Upload limit is 10 MiB.', 413)
        source = request.files.get('source')
        if not source:
            return _err('missing_source', 'Upload a .tar.gz source archive or import an authorized GitHub snapshot.', 400)

        requested_project_id = request.form.get('project_id', '').strip()
        linked_project = None
        if requested_project_id:
            if not re.fullmatch(r'prj-[a-zA-Z0-9-]{4,64}', requested_project_id):
                return _err('invalid_project', 'Invalid project identifier.', 400)
            linked_project = store.get_project(user['account_id'], requested_project_id)
            if not linked_project:
                raise AdmissionDenied('not_found')

        archive_project = request.form.get('archive_project', '').strip()
        if archive_project and not re.fullmatch(r'[A-Za-z0-9._/-]{1,120}', archive_project):
            return _err('invalid_project', 'Invalid archive project name.', 400)

        src_repo = request.form.get('source_repository', '').strip() or None
        if src_repo and (not re.fullmatch(r'[\w.-]+/[\w.-]+', src_repo) or len(src_repo) > 200):
            return _err('invalid_repository', 'Invalid repository identifier.', 400)

        src_commit = request.form.get('source_commit', '').strip() or None
        if src_commit and not re.fullmatch(r'[0-9a-f]{40}', src_commit):
            return _err('invalid_commit', 'Commit must be a 40-character SHA.', 400)

        src_repo_id_raw = request.form.get('source_repository_id', '').strip()
        src_repo_id = None
        if src_repo_id_raw:
            try:
                src_repo_id = int(src_repo_id_raw)
                if src_repo_id <= 0:
                    raise ValueError()
            except ValueError:
                return _err('invalid_repository_id', 'Invalid numeric repository identifier.', 400)

        src_ref = request.form.get('source_ref', '').strip()[:200] or None
        rule_profile = request.form.get('rule_profile', 'v1').strip()
        if rule_profile != 'v1':
            return _err('unsupported_profile', 'Only rule profile v1 is supported.', 422)
        osv_consent = request.form.get('osv_consent', '') in ('1', 'true', 'yes')

        root = Path(app.config['UPLOAD_ROOT'])
        root.mkdir(parents=True, exist_ok=True)
        path = root / ('audit-' + secrets.token_hex(16) + '.tar.gz')
        try:
            stream_bounded_to_file(
                source.stream,
                path,
                max_bytes=MAX_ARCHIVE_COMPRESSED_BYTES,
            )
            if request.form.get('strip_archive_root') in ('1', 'true'):
                _strip_archive_root(path)
            else:
                validate_source_archive(path)
            archive_sha = archive_file_sha256(path)
            if linked_project is not None:
                project_id = linked_project['project_id']
                project_key = linked_project['project_key']
                display_name = linked_project['name']
            elif src_repo_id or src_repo or archive_project:
                project_key = (
                    f'gh:{src_repo_id}'
                    if src_repo_id
                    else (f'gh_name:{src_repo}' if src_repo else f'arc:{archive_project}')
                )
                display_name = src_repo or archive_project
                ensured = store.ensure_project(
                    user['account_id'],
                    project_key=project_key,
                    name=display_name,
                    source_kind='github_repository' if (src_repo_id or src_repo) else 'archive',
                    repository_id=src_repo_id,
                    repository_full_name=src_repo,
                    default_ref=src_ref,
                )
                project_id = ensured['project_id'] if ensured else None
            else:
                project_id = None
                project_key = f'arc_unscoped:{archive_sha[:16]}'
                display_name = 'Uploaded source archive'

            manifest = {
                'kind': 'application_audit',
                'schema_version': 1,
                'source_kind': 'github_commit' if src_repo and src_commit else 'archive',
                'project_key': project_key,
                'project_id': project_id,
                'display_name': display_name,
                'repository_id': src_repo_id,
                'repository': src_repo,
                'submitted_ref': src_ref,
                'resolved_sha': src_commit,
                'rule_profile': rule_profile,
                'enabled_rules': list(V1_RULES),
                'osv_consent': osv_consent,
                'subject_type': 'application_audit',
                'runtime': 'audit',
            }
            digest_payload = json.dumps(
                {
                    'archive_sha256': archive_sha,
                    'project_key': project_key,
                    'project_id': project_id,
                    'resolved_sha': src_commit,
                    'rule_profile': rule_profile,
                    'osv_consent': osv_consent,
                },
                sort_keys=True,
            ).encode()
            digest = hashlib.sha256(digest_payload).hexdigest()
            title = f"Application audit: {display_name}"
            source_rev = {
                'source_kind': manifest['source_kind'],
                'project_key': project_key,
                'project_id': project_id,
                'repository_id': src_repo_id,
                'display_name': display_name,
                'submitted_ref': src_ref,
                'resolved_sha': src_commit,
                'archive_sha256': archive_sha,
            }
            job_id, created = store.submit(
                user['account_id'],
                key,
                digest,
                title,
                manifest,
                path.name,
                job_kind='application_audit',
                workflow='audit',
                request_id=_request_id(),
                archive_sha256=archive_sha,
                source_revision=source_rev,
                project_id=project_id,
                initial_event='Audit accepted and queued for isolated analysis.',
            )
            if not created:
                path.unlink(missing_ok=True)
            return {
                'investigation_id': job_id,
                'audit_id': job_id,
                'project_id': project_id,
                'status': 'queued',
                'detail_url': f'/workspace/audits/{job_id}',
            }, 202
        except ArchiveTooLargeError as exc:
            path.unlink(missing_ok=True)
            return _err('archive_too_large', str(exc)[:300], 413)
        except (ValueError, BundleValidationError) as exc:
            path.unlink(missing_ok=True)
            if isinstance(exc, AdmissionDenied):
                raise
            return _err('invalid_submission', str(exc)[:300], 400)
        except OSError:
            path.unlink(missing_ok=True)
            return _err('storage_unavailable', 'Source storage is unavailable.', 503, retryable=True)

    @bp.get('/audits/<job_id>')
    def audit_detail(job_id):
        account = identity()['account_id']
        job = store.get(account, job_id)
        if not job or job.get('job_kind') != 'application_audit':
            raise AdmissionDenied('not_found')
        job['findings_state'] = store.get_findings(account, job_id)
        job['triage_events'] = store.list_triage_events(account, job_id)
        job['comparable_baselines'] = store.list_comparable_audits(account, job_id)
        if job.get('project_id'):
            proj = store.get_project(account, job['project_id'])
            if proj:
                job['project'] = {
                    'project_id': proj['project_id'],
                    'name': proj['name'],
                    'slug': proj['slug'],
                    'project_key': proj['project_key'],
                }
        job['capabilities'] = capabilities_payload()
        job['detail_url'] = f'/workspace/audits/{job_id}'
        return serialize(job)

    @bp.patch('/audits/<job_id>/findings/<finding_id>')
    def triage_audit_finding(job_id, finding_id):
        user = identity()
        if not re.fullmatch(r'f-[0-9]{2,6}', finding_id):
            raise AdmissionDenied('not_found')
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return _err('invalid_request', 'Expected a JSON triage disposition payload.', 400)
        new_state = payload.get('triage_state')
        expected_version = payload.get('expected_version')
        reason = payload.get('reason')
        actor = ','.join(user.get('identities') or []) or user['account_id']
        try:
            ok, row = store.triage_finding(
                user['account_id'],
                job_id,
                finding_id,
                new_state=new_state,
                expected_version=expected_version,
                reason=reason,
                actor=actor,
            )
        except AdmissionDenied:
            raise
        except ValueError as exc:
            return _err('invalid_triage', str(exc), 422)
        if not ok:
            return {
                'code': 'triage_conflict',
                'error': 'This finding was updated elsewhere. Reload the latest disposition before saving.',
                'message': 'This finding was updated elsewhere. Reload the latest disposition before saving.',
                'retryable': True,
                'request_id': _request_id(),
                'finding': serialize(row),
            }, 409
        return serialize({'finding': row, 'events': store.list_triage_events(user['account_id'], job_id, finding_id)})

    @bp.get('/audits/<job_id>/compare')
    def compare_audit_revisions(job_id):
        account = identity()['account_id']
        baseline_id = str(request.args.get('baseline') or '').strip()
        if not re.fullmatch(r'inv-[a-zA-Z0-9-]{1,100}', baseline_id):
            return _err('invalid_baseline', 'Select a valid baseline audit ID to compare.', 400)
        try:
            diff = store.compare_audits(account, job_id, baseline_id)
        except AdmissionDenied:
            raise
        except ValueError as exc:
            return _err('invalid_comparison', str(exc), 422)
        return serialize(diff)

    @bp.post('/chat/test-endpoint')
    def test_chat_endpoint():
        identity()
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return _err('invalid_request', 'Expected custom endpoint settings.', 400)
        try:
            return chat.test_custom_endpoint(
                payload.get('endpoint'),
                local_access=app.config['LOCAL_ACCESS'],
            )
        except chat.InvalidEndpoint as exc:
            return _err('invalid_endpoint', str(exc), 400)
        except chat.ProviderUnavailable:
            return _err('provider_unavailable', 'Custom endpoint is unreachable or rejected the test prompt.', 503, retryable=True)

    @bp.post('/claim-reviews')
    def submit_claim_review():
        from .review import revision_report

        user = identity()
        if not app.config.get('FEATURE_CLAIM_REVIEW', True):
            return _err('claim_review_unavailable', 'Claim verification is currently disabled.', 503)
        key = request.headers.get('Idempotency-Key', '')
        if not 16 <= len(key) <= 128:
            return _err('invalid_idempotency_key', 'A valid submission identifier is required.', 400)

        is_multipart = (request.content_type or '').startswith('multipart/form-data')
        payload = request.form if is_multipart else (request.get_json(silent=True) or {})
        if not isinstance(payload, dict) and not is_multipart:
            return _err('invalid_request', 'Expected a JSON or multipart claim submission.', 400)

        raw_claim = str(payload.get('claim') or '').strip()
        if not 1 <= len(raw_claim) <= MAX_CLAIM_CHARS:
            return _err('invalid_claim', f'Enter a single assertion between 1 and {MAX_CLAIM_CHARS} characters.', 422)

        report_file = request.files.get('report_file') if is_multipart else None
        raw_report_bytes = report_file.read(80004) if report_file and report_file.filename else None
        try:
            report_text = validate_report_input(
                raw_report_bytes,
                payload.get('report_text'),
                filename=report_file.filename if report_file else None,
            )
        except ClaimValidationError as exc:
            return _err('invalid_report_input', str(exc), 422)

        mode = str(payload.get('evidence_mode') or 'source_check').strip()
        if mode not in ('source_check', 'saved_finding', 'github_checks'):
            return _err('unsupported_evidence_mode', 'Choose a supported evidence source mode.', 422)

        if mode == 'github_checks':
            checks_payload = payload if not is_multipart else json.loads(payload.get('checks_json') or '{}')
            try:
                rev = revision_report({
                    'claim': raw_claim,
                    'repository': checks_payload.get('repository'),
                    'commit': checks_payload.get('commit'),
                    'checks': checks_payload.get('checks', []),
                    'total_checks': checks_payload.get('total_checks', len(checks_payload.get('checks', []) or [])),
                })
            except (ValueError, TypeError) as exc:
                return _err('invalid_checks', str(exc), 400)
            result = evaluate_github_checks_claim(
                assertion=raw_claim,
                private_report=report_text,
                repository=rev['repository'],
                commit=rev['commit'],
                checks=rev['checks'],
                total_checks=rev['total_checks'],
                provenance='user_supplied',
            )
            digest = hashlib.sha256(
                json.dumps({'kind': 'claim_review', 'mode': mode, 'claim': raw_claim, 'report_text': report_text, 'repository': rev['repository'], 'commit': rev['commit']}, sort_keys=True).encode()
            ).hexdigest()
            job_id, created = store.save_review(user['account_id'], key, digest, result)
            return {'investigation_id': job_id, 'status': 'completed', 'detail_url': f'/workspace/verifications/{job_id}'}, (201 if created else 200)

        if mode == 'saved_finding':
            audit_id = str(payload.get('originating_audit_id') or '').strip()
            finding_id = str(payload.get('finding_id') or '').strip()
            audit_job = store.get(user['account_id'], audit_id) if audit_id else None
            if not audit_job or audit_job.get('job_kind') != 'application_audit' or not isinstance(audit_job.get('result'), dict):
                raise AdmissionDenied('not_found')
            audit_res = audit_job['result']
            finding = next((f for f in (audit_res.get('findings') or []) if isinstance(f, dict) and f.get('id') == finding_id), None)
            if not finding:
                raise AdmissionDenied('not_found')
            pred_input = {
                'rule_id': finding.get('rule_id'),
                'path': finding.get('path'),
                'condition': (
                    payload.get('condition')
                    or ('httponly_false' if 'HTTPONLY' in str(finding.get('observation', '')).upper() else None)
                    or ('cookie_httponly_false' if 'httpOnly' in str(finding.get('observation', '')) else None)
                ),
            }
            try:
                predicate = validate_predicate({k: v for k, v in pred_input.items() if v})
            except ClaimValidationError as exc:
                return _err('unsupported_predicate', str(exc), 422)
            result = evaluate_claim_from_audit(
                {'claim': raw_claim, 'report_text': report_text, 'predicate': predicate},
                audit_res,
                originating_finding={
                    'audit_id': audit_id,
                    'finding_id': finding_id,
                    'rule_id': finding.get('rule_id'),
                    'path': finding.get('path'),
                },
            )
            digest = hashlib.sha256(
                json.dumps({'kind': 'claim_review', 'mode': mode, 'claim': raw_claim, 'report_text': report_text, 'audit_id': audit_id, 'finding_id': finding_id}, sort_keys=True).encode()
            ).hexdigest()
            job_id, created = store.save_review(user['account_id'], key, digest, result)
            return {'investigation_id': job_id, 'status': 'completed', 'detail_url': f'/workspace/verifications/{job_id}'}, (201 if created else 200)

        # mode == 'source_check': snapshot archive + deterministic predicate
        if request.content_length and request.content_length > 11 * 1024 * 1024:
            return _err('archive_too_large', 'Upload limit is 10 MiB.', 413)
        source = request.files.get('source') if is_multipart else None
        if not source:
            return _err('missing_source', 'Upload a .tar.gz source snapshot for source predicate evaluation.', 400)
        try:
            predicate = validate_predicate({
                'rule_id': payload.get('rule_id'),
                'condition': payload.get('condition'),
                'path': payload.get('path'),
                'symbol': payload.get('symbol'),
            })
        except ClaimValidationError as exc:
            return _err('unsupported_predicate', str(exc), 422)

        root = Path(app.config['UPLOAD_ROOT'])
        root.mkdir(parents=True, exist_ok=True)
        path = root / ('claim-' + secrets.token_hex(16) + '.tar.gz')
        try:
            stream_bounded_to_file(source.stream, path, max_bytes=MAX_ARCHIVE_COMPRESSED_BYTES)
            if payload.get('strip_archive_root') in ('1', 'true'):
                _strip_archive_root(path)
            else:
                validate_source_archive(path)
            archive_sha = archive_file_sha256(path)
            src_repo = str(payload.get('source_repository') or '').strip() or None
            src_commit = str(payload.get('source_commit') or '').strip() or None
            display_name = src_repo or 'Uploaded source snapshot'
            manifest = {
                'kind': 'claim_review',
                'schema_version': 1,
                'source_kind': 'github_commit' if src_repo and src_commit else 'archive',
                'display_name': display_name,
                'repository': src_repo,
                'resolved_sha': src_commit,
                'enabled_rules': [predicate['rule_id']],
                'claim_spec': {
                    'claim': raw_claim,
                    'report_text': report_text,
                    'predicate': predicate,
                },
                'subject_type': 'claim_review',
                'runtime': 'claim_review',
            }
            digest = hashlib.sha256(
                json.dumps({'archive_sha256': archive_sha, 'claim': raw_claim, 'report_text': report_text, 'predicate': predicate}, sort_keys=True).encode()
            ).hexdigest()
            job_id, created = store.submit(
                user['account_id'],
                key,
                digest,
                raw_claim,
                manifest,
                path.name,
                job_kind='claim_review',
                workflow='verification',
                request_id=_request_id(),
                archive_sha256=archive_sha,
                initial_event='Claim accepted and queued for isolated source verification.',
            )
            if not created:
                path.unlink(missing_ok=True)
            return {'investigation_id': job_id, 'status': 'queued', 'detail_url': f'/workspace/verifications/{job_id}'}, 202
        except ArchiveTooLargeError as exc:
            path.unlink(missing_ok=True)
            return _err('archive_too_large', str(exc)[:300], 413)
        except (ValueError, BundleValidationError) as exc:
            path.unlink(missing_ok=True)
            if isinstance(exc, AdmissionDenied):
                raise
            return _err('invalid_submission', str(exc)[:300], 400)
        except OSError:
            path.unlink(missing_ok=True)
            return _err('storage_unavailable', 'Source storage is unavailable.', 503, retryable=True)

    @bp.get('/investigations/<job_id>')
    def detail(job_id):
        account = identity()['account_id']
        job=store.get(account,job_id)
        if not job: raise AdmissionDenied('not_found')
        if job.get('job_kind') == 'application_audit':
            job['findings_state'] = store.get_findings(account, job_id)
            job['triage_events'] = store.list_triage_events(account, job_id)
            job['comparable_baselines'] = store.list_comparable_audits(account, job_id)
        if job.get('project_id'):
            proj = store.get_project(account, job['project_id'])
            if proj:
                job['project'] = {
                    'project_id': proj['project_id'],
                    'name': proj['name'],
                    'slug': proj['slug'],
                    'project_key': proj['project_key'],
                }
        return serialize(job)

    @bp.route('/investigations/<job_id>/conversation', methods=['GET','POST'])
    def conversation(job_id):
        account = identity()['account_id']
        report, turns = store.conversation(account,job_id)
        if request.method=='GET':
            return {'turns':turns, 'model_available':chat.model_enabled(app.config),
                    'model_name':app.config['CHAT_MODEL'] if chat.model_enabled(app.config) else None}
        data = request.get_json(silent=True)
        if not isinstance(data,dict):
            return {'error':'Expected a question.'},400
        question, mode = data.get('question'), data.get('mode','offline')
        if not isinstance(question,str) or not 1<=len(question.strip())<=1200 or mode not in ('offline','model','custom'):
            return {'error':'Enter a question of up to 1,200 characters and choose a response mode.'},400
        question = question.strip()
        include_details = bool(data.get('include_details')) and mode in ('model', 'custom')
        finding_id = str(data.get('finding_id') or '').strip()[:32]
        baseline_id = str(data.get('baseline_id') or '').strip()[:100]
        if finding_id and not re.fullmatch(r'f-[0-9]{2,6}', finding_id):
            return _err('invalid_finding', 'Selected finding identifier is invalid.', 400)
        if baseline_id and not re.fullmatch(r'inv-[a-zA-Z0-9-]{1,100}', baseline_id):
            return _err('invalid_baseline', 'Selected baseline audit identifier is invalid.', 400)
        endpoint = data.get('endpoint') if mode == 'custom' else None
        endpoint_base = endpoint.get('base_url', '') if isinstance(endpoint, dict) else ''
        endpoint_model = endpoint.get('model', '') if isinstance(endpoint, dict) else ''
        scope_key = f"{mode}|{int(include_details)}|{endpoint_base}|{endpoint_model}|{finding_id}|{baseline_id}"
        try:
            key = str(UUID(request.headers.get('Idempotency-Key','')))
        except ValueError:
            return _err('invalid_question_id', 'Invalid question identifier.', 400)
        for turn in turns:
            if turn['request_id']==key:
                if turn['question']!=question or turn['answer']['mode']!=mode:
                    raise AdmissionDenied('idempotency_conflict')
                if turn['answer'].get('_scope_key') and turn['answer'].get('_scope_key') != scope_key:
                    raise AdmissionDenied('idempotency_conflict')
                return turn['answer']
        if len(turns)>=100:
            raise AdmissionDenied('conversation_full')
        comp_data = None
        if baseline_id and isinstance(report, dict) and report.get('kind') == 'application_audit':
            try:
                comp_data = store.compare_audits(account, job_id, baseline_id)
            except AdmissionDenied:
                raise
            except ValueError as exc:
                return _err('invalid_comparison', str(exc), 422)
        dest_prefix = f"{mode}|{int(include_details)}|{endpoint_base}|{endpoint_model}|"
        history = [
            {'question': t['question'], 'citations': [c['id'] for c in t['answer']['citations']]}
            for t in turns
            if t['answer'].get('mode') in ('model', 'custom')
            and str(t['answer'].get('_scope_key') or '').startswith(dest_prefix)
        ]
        try:
            answer = chat.answer_question(
                question,
                chat.report_facts(
                    report,
                    include_details=include_details,
                    selected_finding_id=finding_id,
                    comparison=comp_data,
                ),
                history,
                mode,
                app.config,
                custom_endpoint=endpoint,
                local_access=app.config['LOCAL_ACCESS'],
            )
        except chat.InvalidEndpoint as exc:
            return _err('invalid_endpoint', str(exc), 400)
        except chat.ProviderUnavailable:
            return _err('provider_unavailable', 'Model unavailable or returned invalid evidence references. Retry or use local lookup.', 503, retryable=True)
        return store.append_turn(account,job_id,len(turns)+1,key,question,answer,scope_key=scope_key),201

    @bp.post('/investigations/<job_id>/<action>')
    def action(job_id,action):
        return store.action(identity()['account_id'],job_id,action)

    @bp.get('/shared/<token>')
    def shared(token):
        result=store.shared(token)
        if result is None: raise AdmissionDenied('not_found')
        return result

    @bp.route('/admin',methods=['GET','POST'])
    def admin():
        user=identity()
        if not is_admin(user): raise AdmissionDenied('admin_required')
        if request.method=='POST':
            store.admin_update(user['account_id'],request.get_json(silent=True) or {})
            return {'ok':True}
        data = store.admin()
        data['capabilities'] = capabilities_payload()
        return serialize(data)

    @bp.get('/account/export')
    def export_my_data():
        user = identity()
        return serialize(store.export_account_data(user['account_id']))

    @bp.post('/account/delete')
    def delete_my_workspace():
        from datetime import datetime, timezone

        user = identity()
        payload = request.get_json(silent=True) or {}
        if str(payload.get('confirm') or '').strip() != 'DELETE MY WORKSPACE':
            return _err(
                'confirmation_required',
                'Type DELETE MY WORKSPACE to confirm permanent workspace deletion.',
                422,
            )
        if not app.config['LOCAL_ACCESS']:
            created = user.get('session_created_at')
            if not created or (datetime.now(timezone.utc) - created).total_seconds() > 900:
                return _err(
                    'reauth_required',
                    'Sign in again before deleting your hosted workspace.',
                    403,
                )
        receipt = store.delete_workspace(
            user['account_id'],
            upload_root=Path(app.config['UPLOAD_ROOT']),
            suspend_account=not app.config['LOCAL_ACCESS'],
        )
        return serialize(receipt)

    app.register_blueprint(bp)
