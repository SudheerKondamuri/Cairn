import requests


def check_local_stub_calls():
    # Intentionally scoped under tests/ so rule treats as informational test fixture
    return requests.get("https://localhost:8443/health", verify=False, timeout=2)
