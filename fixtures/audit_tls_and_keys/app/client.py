import os
import requests


def fetch_status(url: str) -> int:
    # Unsafe direct TLS bypass in application module
    resp = requests.get(url, verify=False, timeout=5)
    return resp.status_code


def post_safe(url: str) -> int:
    resp = requests.post(url, verify=True, timeout=5)
    return resp.status_code


def fetch_dynamic(url: str) -> int:
    flag = os.getenv("TLS_CHECK", "true") == "true"
    resp = requests.get(url, verify=flag, timeout=5)
    return resp.status_code

