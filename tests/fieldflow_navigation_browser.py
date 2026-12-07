"""Native browser history regressions; all auth and tournament APIs are mocked."""
import os
from playwright.sync_api import Error, TimeoutError, sync_playwright
from fieldflow_browser import create_context, PUBLIC, ADMIN, RUGBY


def traverse(page, direction):
    try:
        getattr(page, 'go_' + direction)(wait_until='commit', timeout=1500)
    except TimeoutError:
        # A joint history traversal can change only an iframe. Playwright then
        # awaits a main-frame commit that never happens; assert the actual UI below.
        pass


def catalogue(page, admin=False):
    page.locator('#assigned-section' if admin else '#catalogue').wait_for(state='visible')
    assert not page.locator('#viewer').is_visible()
    assert 'torneo=' not in page.url


def tournament(page, slug):
    page.locator('#viewer').wait_for(state='visible')
    page.frame_locator('#tournament-frame').locator('body').wait_for(state='visible')
    assert page.locator('#tournament-frame').get_attribute('data-slug') == slug
    assert page.locator('#tournament-frame').get_attribute('src') != 'about:blank'


def context(browser, **options):
    ctx, page, errors, state = create_context(browser, mobile=True, **options)
    ctx.route('**/*.mp4', lambda route: route.abort())
    ctx.route('**/functions/v1/analytics-track',
              lambda route: route.fulfill(status=200, json={'ok': True}))
    return ctx, page, errors, state


def release(routes):
    for route in routes:
        try:
            route.abort()
        except Error:
            # Back can cancel the request before the test releases it.
            pass


def run():
    passed = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.environ.get('FIELDFLOW_TEST_CHROMIUM'),
            headless=True, args=['--no-sandbox', '--no-zygote'])

        ctx, page, errors, _ = context(browser)
        page.goto(PUBLIC)
        page.locator('.tournament-card').first.wait_for()
        for _ in range(3):
            page.locator('[data-slug="cda-intergeneraciones-2026"] .card-link').click()
            tournament(page, 'cda-intergeneraciones-2026')
            traverse(page, 'back')
            catalogue(page)
            traverse(page, 'forward')
            tournament(page, 'cda-intergeneraciones-2026')
            page.locator('#frame-back').click()
            catalogue(page)
            traverse(page, 'back')
            tournament(page, 'cda-intergeneraciones-2026')
            traverse(page, 'back')
            catalogue(page)
        assert not errors, errors
        ctx.close()
        passed.append('repeated native Back/Forward and the Torneos button never expose a blank frame')

        ctx, page, errors, _ = context(browser)
        page.goto(PUBLIC + '?torneo=cda-intergeneraciones-2026')
        tournament(page, 'cda-intergeneraciones-2026')
        page.reload()
        tournament(page, 'cda-intergeneraciones-2026')
        traverse(page, 'back')
        catalogue(page)
        assert not errors, errors
        ctx.close()
        passed.append('shared tournament link and reload retain a catalogue to go back to')

        ctx, page, errors, _ = context(browser)
        held = []
        ctx.route('**/rugbytournaments/cda-intergeneraciones/', lambda route: held.append(route))
        page.goto(PUBLIC)
        page.locator('[data-slug="cda-intergeneraciones-2026"] .card-link').click()
        traverse(page, 'back')
        catalogue(page)
        assert not errors, errors
        release(held)
        ctx.close()
        passed.append('Back during a slow tournament load returns to the catalogue')

        ctx, page, errors, _ = context(browser)
        held = []
        ctx.route('**/pending-logo.png', lambda route: held.append(route))
        ctx.route('**/rugbytournaments/cda-intergeneraciones/', lambda route: route.fulfill(
            content_type='text/html', body=(RUGBY / 'cda-intergeneraciones/index.html').read_text()
            + '<img src="https://fieldflowapp.github.io/pending-logo.png">'))
        page.goto(PUBLIC)
        page.locator('[data-slug="cda-intergeneraciones-2026"] .card-link').click()
        tournament(page, 'cda-intergeneraciones-2026')
        frame = page.frame_locator('#tournament-frame')
        frame.locator('[data-panel="1"]').click()
        traverse(page, 'back')
        frame.locator('[data-panel="0"][aria-pressed="true"]').wait_for()
        release(held)
        assert not errors, errors
        ctx.close()
        passed.append('internal Back works while tournament media is still loading')

        ctx, page, errors, _ = context(browser)
        ctx.route('https://script.google.com/**', lambda route: route.fulfill(
            content_type='text/html', body='<!doctype html><h1>Archived tournament</h1>'))
        page.goto(PUBLIC)
        page.locator('[data-slug="intercolour-hockey-2026"] .card-link').click()
        tournament(page, 'intercolour-hockey-2026')
        traverse(page, 'back')
        catalogue(page)
        traverse(page, 'forward')
        tournament(page, 'intercolour-hockey-2026')
        assert not errors, errors
        ctx.close()
        passed.append('cross-origin archived tournaments retain safe Back/Forward navigation')

        views = [
            ('cda-intergeneraciones-2026', '[data-panel="0"]', '[data-panel="1"]', '[aria-pressed="true"]'),
            ('ctd-volleyball-2026', '.tab[data-v="fixture"]', '.tab[data-v="tables"]', '.active'),
            ('ctd-football-2026', '.tab[onclick="showView(\'fixture\',this)"]', '.tab[onclick="showView(\'tables\',this)"]', '.active'),
            ('absch-football-2026', '.bottom [data-tab="fixture"]', '.bottom [data-tab="groups"]', '.active'),
        ]
        for slug, main, subpage, active in views:
            ctx, page, errors, _ = context(browser)
            page.goto(PUBLIC)
            page.locator(f'[data-slug="{slug}"] .card-link').click()
            tournament(page, slug)
            frame = page.frame_locator('#tournament-frame')
            frame.locator(subpage).click()
            frame.locator(subpage + active).wait_for()
            traverse(page, 'back')
            tournament(page, slug)
            frame.locator(main + active).wait_for()
            traverse(page, 'forward')
            frame.locator(subpage + active).wait_for()
            traverse(page, 'back')
            frame.locator(main + active).wait_for()
            traverse(page, 'back')
            catalogue(page)
            traverse(page, 'forward')
            tournament(page, slug)
            frame.locator(main + active).wait_for()
            assert not errors, errors
            ctx.close()
            passed.append(slug + ': subpage → tournament home → catalogue, with Forward restoration')

        for assignments in [
            ['cda-intergeneraciones-2026'],
            ['ctd-football-2026', 'absch-football-2026'],
        ]:
            ctx, page, errors, _ = context(browser, assignments=assignments, logged_in=True)
            page.goto(ADMIN)
            slug = assignments[0]
            if len(assignments) > 1:
                page.locator(f'[data-slug="{slug}"] .card-link').click()
            tournament(page, slug)
            traverse(page, 'back')
            catalogue(page, admin=True)
            traverse(page, 'forward')
            tournament(page, slug)
            assert not errors, errors
            ctx.close()
        passed.append('admin automatic entry and multi-tournament selector retain safe Back/Forward navigation')
        browser.close()
    print('\n'.join(passed))


if __name__ == '__main__':
    run()
