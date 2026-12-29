import asyncio
import re

import pytest
import pytest_asyncio
from playwright.async_api import async_playwright

SKIP_LINK = "a.skiptocontent"
LAYOUT_MARKER = b"layout-default"
MAIN_IS_FOCUSED = "document.activeElement === document.getElementById('main')"


@pytest_asyncio.fixture
async def fresh_page():
    """A page in its own context, so request routes do not leak to other tests."""
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        context = await browser.new_context()
        page = await context.new_page()
        yield page
        await browser.close()


async def hold_layout_chunk(page):
    """
    Holds the script chunk that contains the default layout until the returned
    event is set. Production chunk names are content-hashed, so the chunk is
    recognised by the layout's class name in its source.
    """
    release = asyncio.Event()

    async def handler(route, request):
        response = await route.fetch()
        if LAYOUT_MARKER in await response.body():
            await release.wait()
        await route.fulfill(response=response)

    await page.route(re.compile(r"/dist/.*\.js(\?.*)?$"), handler)
    return release


@pytest.mark.asyncio
async def test_skip_link_cold_load_hands_off_to_layout(fresh_page, base_url):
    # GIVEN: A cold load whose layout chunk is held, so #main does not exist yet
    page = fresh_page
    release = await hold_layout_chunk(page)
    await page.goto(base_url, wait_until="commit")
    await page.wait_for_selector(SKIP_LINK, state="attached")
    assert not await page.evaluate("!!document.getElementById('main')")

    # WHEN: The skip link is activated from the keyboard
    await page.focus(SKIP_LINK)
    await page.keyboard.press("Enter")

    # THEN: The browser's own fragment navigation left #main in the URL.
    # Focus alone cannot show this: use-document-head also focuses #main.
    await page.wait_for_function("location.hash === '#main'")
    assert not await page.evaluate("!!document.getElementById('main')")

    # WHEN: The layout loads and mounts #main
    release.set()
    await page.wait_for_selector("#main", state="attached")

    # THEN: The layout claims focus for the real #main
    await page.wait_for_function(MAIN_IS_FOCUSED)


@pytest.mark.asyncio
async def test_skip_link_warm_path_focuses_main_without_hash(fresh_page, base_url):
    # GIVEN: A fully loaded page, so #main already exists
    page = fresh_page
    await page.goto(base_url)
    await page.wait_for_selector("#main", state="attached")
    await page.wait_for_selector(SKIP_LINK, state="attached")

    # WHEN: The skip link is activated from the keyboard
    await page.focus(SKIP_LINK)
    await page.keyboard.press("Enter")

    # THEN: #main has focus and the URL gained no hash
    await page.wait_for_function(MAIN_IS_FOCUSED)
    assert await page.evaluate("location.hash") == ""
