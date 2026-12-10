"""Shared fixtures for the Python suite.

The suite uses plain pytest fixtures on top of Playwright's sync API, so the only
dependencies are `playwright` and `pytest`. If the demo app is not already running,
the `app_server` fixture starts it for the session and stops it afterwards.
"""

from __future__ import annotations

import os
import pathlib
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable, Iterator

import pytest
from playwright.sync_api import APIRequestContext, Browser, Page, Playwright, sync_playwright

from case_data import build_case
from registry_page import RegistryPage

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:3100")
REPO_ROOT = pathlib.Path(__file__).resolve().parents[1]

# Talk to the local app directly, even when the machine has a proxy configured.
_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def _app_is_healthy() -> bool:
    try:
        with _opener.open(f"{BASE_URL}/api/health", timeout=2) as response:
            return response.status == 200
    except (urllib.error.URLError, OSError):
        return False


@pytest.fixture(scope="session", autouse=True)
def app_server() -> Iterator[None]:
    """Starts the demo app unless one is already answering at BASE_URL."""
    if _app_is_healthy():
        yield
        return

    port = urllib.parse.urlparse(BASE_URL).port or 3100
    process = subprocess.Popen(
        ["node", str(REPO_ROOT / "app" / "server.js")],
        env={**os.environ, "PORT": str(port)},
        stdout=subprocess.DEVNULL,
        stderr=subprocess.STDOUT,
    )
    try:
        deadline = time.monotonic() + 15
        while not _app_is_healthy():
            if process.poll() is not None or time.monotonic() > deadline:
                raise RuntimeError(f"The demo app did not start at {BASE_URL}")
            time.sleep(0.2)
        yield
    finally:
        process.terminate()
        process.wait(timeout=10)


@pytest.fixture(scope="session")
def playwright_instance() -> Iterator[Playwright]:
    with sync_playwright() as playwright:
        yield playwright


@pytest.fixture(scope="session")
def browser(playwright_instance: Playwright) -> Iterator[Browser]:
    browser = playwright_instance.chromium.launch(headless=os.environ.get("HEADED") != "1")
    yield browser
    browser.close()


@pytest.fixture()
def page(browser: Browser) -> Iterator[Page]:
    """A fresh browser context per test, so tests never share cookies or storage."""
    context = browser.new_context(base_url=BASE_URL)
    yield context.new_page()
    context.close()


@pytest.fixture()
def registry_page(page: Page) -> RegistryPage:
    registry = RegistryPage(page)
    registry.goto()
    return registry


@pytest.fixture(scope="session")
def api(playwright_instance: Playwright) -> Iterator[APIRequestContext]:
    context = playwright_instance.request.new_context(base_url=BASE_URL)
    yield context
    context.dispose()


@pytest.fixture()
def case_data() -> Callable[..., dict[str, Any]]:
    """Builds a valid case payload. Pass keyword overrides for the fields a test cares about."""
    return build_case


@pytest.fixture()
def cleanup(api: APIRequestContext) -> Iterator[Callable[[str], None]]:
    """Call with a record number to have that case deleted when the test ends."""
    record_numbers: list[str] = []
    yield record_numbers.append
    for record_number in record_numbers:
        found = api.get("/api/cases", params={"q": record_number}).json()["items"]
        for item in found:
            if item["recordNumber"] == record_number:
                api.delete(f"/api/cases/{item['id']}")


@pytest.fixture()
def create_case(
    api: APIRequestContext,
    case_data: Callable[..., dict[str, Any]],
    cleanup: Callable[[str], None],
) -> Callable[..., dict[str, Any]]:
    """Creates a case through the API and removes it after the test."""

    def create(**overrides: Any) -> dict[str, Any]:
        payload = case_data(**overrides)
        cleanup(payload["recordNumber"])
        response = api.post("/api/cases", data=payload)
        assert response.status == 201, response.text()
        return response.json()

    return create
