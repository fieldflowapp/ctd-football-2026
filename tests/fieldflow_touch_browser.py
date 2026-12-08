"""Phone layout, touch and usable-viewport regressions; APIs and auth are mocked."""
import os
from playwright.sync_api import sync_playwright
from fieldflow_browser import create_context, PUBLIC, ADMIN


def context(browser, **options):
    ctx, page, errors, state = create_context(browser, mobile=True, touch=True, **options)
    ctx.route('**/*.mp4', lambda route: route.abort())
    ctx.route('**/functions/v1/analytics-track',
              lambda route: route.fulfill(status=200, json={'ok': True}))
    return ctx, page, errors, state


def phone_layout(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Page overflows sideways'
    assert abs(page.evaluate('visualViewport.scale') - 1) < .02, 'Unrequested zoom'


def viewer_fills_viewport(page):
    page.wait_for_function('''() => {
      const frame=document.querySelector('#tournament-frame').getBoundingClientRect();
      const header=document.querySelector('.topbar').getBoundingClientRect();
      return Math.abs(frame.top-header.bottom)<2 && Math.abs(frame.bottom-visualViewport.height)<2;
    }''')


def run():
    passed = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.environ.get('FIELDFLOW_TEST_CHROMIUM'),
            headless=True, args=['--no-sandbox', '--no-zygote'])

        for width in [320, 360, 390, 430]:
            ctx, page, errors, _ = context(browser)
            page.set_viewport_size({'width': width, 'height': 844})
            page.goto(PUBLIC)
            page.locator('.tournament-card').first.wait_for()
            phone_layout(page)
            for selector in ['#search', '#year', '.sport-button', '.card-link', '.top-actions .btn']:
                assert page.locator(selector).first.bounding_box()['height'] >= 44, selector
            search = page.locator('#search')
            assert float(search.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)')) >= 16
            search.tap()
            search.fill('alumni')
            assert page.locator('.tournament-card').count() == 1
            phone_layout(page)
            search.fill('')
            page.locator('[data-sport="football"]').tap()
            assert page.locator('.tournament-card').count() == 2
            phone_layout(page)
            page.evaluate('scrollTo(0,document.body.scrollHeight)')
            assert abs(page.locator('.topbar').bounding_box()['y']) < 1, 'Header must remain accessible'
            assert not errors, errors
            ctx.close()
        passed.append('320–430 px phones: reachable filters, readable search, touch targets and sticky header')

        ctx, page, errors, _ = context(browser)
        page.goto(PUBLIC)
        page.locator('.tournament-card').first.wait_for()
        cdp = ctx.new_cdp_session(page)
        cdp.send('Input.synthesizeTapGesture',
                 {'x': 170, 'y': 225, 'tapCount': 2, 'gestureSourceType': 'touch'})
        phone_layout(page)
        # Headless Chromium does not magnify with synthesizePinchGesture (even
        # touch-action:auto). Emulate its page-scale effect and verify our resize
        # handling never cancels intentional zoom or shrinks the content layout.
        initial_height = page.evaluate('parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--app-height"))')
        cdp.send('Emulation.setPageScaleFactor', {'pageScaleFactor': 1.5})
        page.wait_for_function('visualViewport.scale > 1.4')
        page.wait_for_function('''initial =>
          parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-height'))===initial
        ''', arg=initial_height)
        assert page.evaluate('getComputedStyle(document.body).touchAction') == 'manipulation'
        viewport = page.locator('meta[name="viewport"]').get_attribute('content')
        assert 'user-scalable=no' not in viewport and 'maximum-scale' not in viewport
        cdp.send('Emulation.setPageScaleFactor', {'pageScaleFactor': 1})
        page.locator('[data-slug="cda-intergeneraciones-2026"] .card-link').tap()
        page.frame_locator('#tournament-frame').locator('#fieldflow-touch-layout').wait_for(state='attached')
        viewer_fills_viewport(page)
        for height in [500, 844]:
            page.set_viewport_size({'width': 390, 'height': height})
            viewer_fills_viewport(page)
            phone_layout(page)
        frame_height = page.locator('#tournament-frame').bounding_box()['height']
        cdp.send('Emulation.setPageScaleFactor', {'pageScaleFactor': 1.5})
        page.wait_for_function('visualViewport.scale > 1.4')
        assert abs(page.locator('#tournament-frame').bounding_box()['height'] - frame_height) < 2
        cdp.send('Emulation.setPageScaleFactor', {'pageScaleFactor': 1})
        page.locator('#frame-back').tap()
        page.locator('#catalogue').wait_for(state='visible')
        phone_layout(page)
        assert not errors, errors
        ctx.close()
        passed.append('double-tap stays at normal scale; deliberate magnification and viewport-height changes preserve layout')

        ctx, page, errors, _ = context(browser)
        page.goto(ADMIN)
        page.locator('#login-form').wait_for(state='visible')
        for selector in ['#email', '#password']:
            field = page.locator(selector)
            assert float(field.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)')) >= 16
            assert field.bounding_box()['height'] >= 44
            field.tap()
            phone_layout(page)
        assert not errors, errors
        ctx.close()
        passed.append('admin sign-in fields remain readable without changing the page scale')

        for slug in ['cda-intergeneraciones-2026', 'ctd-football-2026',
                     'ctd-volleyball-2026', 'absch-football-2026']:
            ctx, page, errors, _ = context(browser, assignments=[slug], logged_in=True)
            page.goto(ADMIN)
            page.locator('#viewer').wait_for(state='visible')
            frame = page.frame_locator('#tournament-frame')
            frame.locator('#fieldflow-touch-layout').wait_for(state='attached')
            viewer_fills_viewport(page)
            phone_layout(page)
            assert frame.locator('body').evaluate('e=>getComputedStyle(e).touchAction') == 'manipulation'
            controls = frame.locator('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]), select, textarea')
            for control in controls.all():
                if control.is_visible():
                    assert float(control.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)')) >= 16
                    assert control.bounding_box()['height'] >= 44
            if slug == 'cda-intergeneraciones-2026':
                score = frame.locator('#games input[type=number]').first
                score.tap()
                score.fill('12')
                page.set_viewport_size({'width': 390, 'height': 500})
                viewer_fills_viewport(page)
                assert score.input_value() == '12', 'Keyboard resize must preserve unsaved input'
                phone_layout(page)
            assert not errors, errors
            ctx.close()
        passed.append('all four admin engines receive touch layout; resized score entry retains unsaved input')
        browser.close()
    print('\n'.join(passed))


if __name__ == '__main__':
    run()
