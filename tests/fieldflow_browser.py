"""Browser integration checks. Authentication is mocked; no credentials or writes.

Serve the local files under their real GitHub Pages origin using Playwright
routes. This tests same-origin session sharing across the two repositories.
Database authorization is verified separately using actual RLS transactions.
"""
import base64
import json
import mimetypes
import os
import shutil
import time
from pathlib import Path
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
RUGBY = ROOT.parent / 'rugby'
PUBLIC = 'https://fieldflowapp.github.io/ctd-football-2026/fieldflow/'
ADMIN = PUBLIC + 'admin/'
CATALOG = json.loads((ROOT / 'fieldflow/catalogue.json').read_text())
REPORT = ROOT.parent / 'qa-fieldflow'
REPORT.mkdir(exist_ok=True)
URLS = {
    'cda-intergeneraciones-2026': 'https://fieldflowapp.github.io/rugbytournaments/cda-intergeneraciones/admin.html',
    'absch-football-2026': 'https://fieldflowapp.github.io/ctd-football-2026/absch-football-2026-admin/',
    'ctd-football-2026': 'https://fieldflowapp.github.io/ctd-football-2026/admin/',
    'ctd-volleyball-2026': 'https://fieldflowapp.github.io/ctd-football-2026/volleyball/admin/',
}
USER = {'id': '11111111-1111-4111-8111-111111111111', 'aud': 'authenticated', 'role': 'authenticated',
        'email': 'test@example.test', 'app_metadata': {}, 'user_metadata': {},
        'created_at': '2026-01-01T00:00:00Z'}


def session():
    def enc(value):
        return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')
    token = enc({'alg': 'HS256', 'typ': 'JWT'}) + '.' + enc({
        'sub': USER['id'], 'email': USER['email'], 'aud': 'authenticated', 'role': 'authenticated',
        'iss': 'https://qhsvvlcgwdmxxappplzh.supabase.co/auth/v1',
        'exp': int(time.time()) + 3600, 'iat': int(time.time())}) + '.test-signature-not-valid'
    return {'access_token': token, 'refresh_token': 'mock-refresh-token', 'expires_in': 3600,
            'expires_at': int(time.time()) + 3600, 'token_type': 'bearer', 'user': USER}


def create_context(browser, assignments=(), logged_in=False, mobile=False, fail_permissions=False, touch=False):
    ctx = browser.new_context(viewport={'width': 390 if mobile else 1440, 'height': 844 if mobile else 1000},
                              device_scale_factor=1, service_workers='block', is_mobile=touch, has_touch=touch)
    errors = []
    state = {'assignments': list(assignments), 'signed_in': logged_in, 'fail_permissions': fail_permissions}
    rows = []
    for t in CATALOG:
        if t['slug'] in assignments:
            row = {**t, 'admin_url': URLS[t['slug']], 'role': 'admin'}
            rows.append(row)
    state['rows'] = rows

    def github(route):
        path = unquote(urlsplit(route.request.url).path)
        if path.startswith('/ctd-football-2026/'):
            target = ROOT / path.removeprefix('/ctd-football-2026/')
        elif path.startswith('/rugbytournaments/'):
            target = RUGBY / path.removeprefix('/rugbytournaments/')
        else:
            route.fulfill(status=404, body='Not found'); return
        if target.is_dir(): target = target / 'index.html'
        if not target.is_file():
            errors.append('Missing asset: ' + str(target))
            route.fulfill(status=404, body='Not found'); return
        mime = mimetypes.guess_type(target.name)[0] or 'application/octet-stream'
        if target.suffix == '.webmanifest': mime = 'application/manifest+json'
        if target.suffix == '.js': mime = 'text/javascript'
        route.fulfill(status=200, content_type=mime, body=target.read_bytes())

    def api(route):
        request = route.request
        path = urlsplit(request.url).path
        if path.startswith('/storage/v1/object/public/'):
            route.continue_();return
        result = None
        status = 200
        if path == '/auth/v1/token':
            state['signed_in'] = True
            result = session()
        elif path == '/auth/v1/user':
            result = USER if state['signed_in'] else {'message': 'Not signed in'}
            status = 200 if state['signed_in'] else 401
        elif path == '/auth/v1/logout':
            state['signed_in'] = False
            result = {}
        elif path == '/rest/v1/fieldflow_tournament_catalog': result = CATALOG
        elif path == '/rest/v1/fieldflow_my_tournaments':
            if state['fail_permissions']:
                route.abort('failed'); return
            result = state['rows'] if state['signed_in'] else []
        elif path == '/rest/v1/cda_2026_editors': result = [{'user_id': USER['id']}]
        elif path == '/rest/v1/cda_2026_records':
            result = [{'id': str(i), 'data': {}, 'revision': 0} for i in range(17)] + [
                {'id': name, 'data': {}, 'revision': 0} for name in ['drawOrder','silverDrawOrder','bronzeDrawOrder']]
        elif path == '/rest/v1/rpc/absch_football_my_role': result = 'admin'
        elif path.startswith('/rest/v1/absch_football_'): result = []
        elif path == '/rest/v1/tournaments': result = [{'id': '22222222-2222-4222-8222-222222222222', 'name': 'CTD Football'}]
        elif path == '/rest/v1/tournament_admins': result = [{'role': 'admin'}]
        elif path == '/rest/v1/system_admins': result = []
        elif path.startswith('/rest/v1/'): result = []
        elif path == '/functions/v1/ctd-volleyball-2026-api':
            result = {'ok': True, 'email': USER['email'], 'role': 'admin'} if request.method == 'POST' else {
                'matches': [], 'finals': [], 'teams': [], 'standings': {'Intermedia': [], 'Senior': []}}
        else:
            errors.append('Unexpected API endpoint: ' + path)
            route.fulfill(status=403, json={'error': 'Test refuses unknown requests'}); return
        if request.method in ['PATCH','DELETE','PUT']:
            errors.append('Unexpected write attempt: ' + path)
            route.fulfill(status=403, json={'error': 'No test writes permitted'}); return
        if 'application/vnd.pgrst.object+json' in request.headers.get('accept','') and isinstance(result,list):
            result=result[0] if len(result)==1 else None
        route.fulfill(status=status, json=result, headers={'Access-Control-Allow-Origin': '*'})

    ctx.route('https://fieldflowapp.github.io/**', github)
    ctx.route('https://qhsvvlcgwdmxxappplzh.supabase.co/**', api)
    if logged_in:
        value = json.dumps(json.dumps(session()))
        ctx.add_init_script(f"if(location.origin==='https://fieldflowapp.github.io')localStorage.setItem('fieldflow-tournaments-auth-v1',{value});")
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    return ctx, page, errors, state


def no_overflow(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Horizontal overflow'


def run():
    passed = []
    with sync_playwright() as p:
        executable=os.environ.get('FIELDFLOW_TEST_CHROMIUM')
        browser = p.chromium.launch(headless=True, executable_path=executable, args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote'])
        for mobile in [False, True]:
            ctx, page, errors, state = create_context(browser, mobile=mobile)
            page.goto(PUBLIC)
            page.wait_for_selector('.tournament-card')
            assert page.locator('.tournament-card').count() == 6
            assert page.locator('.tournament-card').first.get_attribute('data-slug') == CATALOG[0]['slug']
            no_overflow(page)
            page.wait_for_function('Array.from(document.images).every(image=>image.complete)')
            page.screenshot(path=str(REPORT / ('public-mobile.png' if mobile else 'public-desktop.png')), full_page=True)
            page.locator('[data-sport="hockey"]').click()
            assert page.locator('.tournament-card').count() == 1
            page.locator('[data-sport=""]').click()
            page.locator('#search').fill('alumni')
            assert page.locator('.tournament-card').count() == 1
            page.locator('.card-link').click()
            assert page.locator('#viewer').is_visible()
            assert 'cda-intergeneraciones' in page.locator('#tournament-frame').get_attribute('src')
            page.locator('#frame-back').click()
            assert page.locator('#catalogue').is_visible()
            assert page.locator('#tournament-frame').get_attribute('src') == 'about:blank'
            assert not errors, errors
            ctx.close()
            passed.append('public mobile' if mobile else 'public desktop')

        ctx, page, errors, state = create_context(browser, ['cda-intergeneraciones-2026'])
        page.goto(ADMIN)
        page.wait_for_selector('#login-form', state='visible')
        page.screenshot(path=str(REPORT / 'admin-login.png'), full_page=True)
        page.locator('#email').fill(USER['email']); page.locator('#password').fill('mock-password-only')
        page.locator('#login-submit').click()
        page.wait_for_selector('#viewer', state='visible')
        page.frame_locator('#tournament-frame').locator('main').wait_for(state='visible')
        assert page.locator('#password').input_value() == ''
        frame=page.frame_locator('#tournament-frame')
        field=frame.locator('#games input[type=number]').first
        field.fill('12')
        state['fail_permissions']=True
        page.locator('#refresh-access').dispatch_event('click')
        page.wait_for_selector('#access-blocker')
        assert field.input_value() == '12'
        state['fail_permissions']=False
        page.locator('#access-blocker button').click()
        page.locator('#access-blocker').wait_for(state='detached')
        assert field.input_value() == '12'
        page.reload(); page.wait_for_selector('#viewer', state='visible')
        assert page.locator('#tournament-frame').get_attribute('src') == URLS['cda-intergeneraciones-2026']
        page.locator('#logout').click(); page.wait_for_selector('#login-form', state='visible')
        assert not page.locator('#viewer').is_visible()
        page.reload(); page.wait_for_selector('#login-form', state='visible')
        assert not errors, errors
        ctx.close(); passed.append('single assignment, child SSO, remembered login and logout')

        for slug,panel in [('ctd-football-2026','#adminView'),('ctd-volleyball-2026','#panel')]:
            ctx,page,errors,state=create_context(browser,[slug],logged_in=True)
            page.goto(ADMIN);page.wait_for_selector('#viewer',state='visible')
            page.frame_locator('#tournament-frame').locator(panel).wait_for(state='visible')
            assert not errors,errors
            ctx.close();passed.append(slug+' SSO')

        ctx, page, errors, state = create_context(browser, ['ctd-football-2026','absch-football-2026'], logged_in=True, mobile=True)
        page.goto(ADMIN)
        page.wait_for_selector('#assigned .tournament-card')
        assert page.locator('#assigned .tournament-card').count() == 2
        assert not page.locator('#viewer').is_visible()
        no_overflow(page)
        page.screenshot(path=str(REPORT / 'admin-selector-mobile.png'), full_page=True)
        page.locator('[data-slug="absch-football-2026"] .card-link').click()
        page.wait_for_selector('#viewer', state='visible')
        page.frame_locator('#tournament-frame').locator('#app').wait_for(state='visible')
        page.locator('#frame-back').click()
        assert page.locator('#assigned .tournament-card').count() == 2
        page.goto(ADMIN + '?torneo=cda-intergeneraciones-2026')
        page.wait_for_selector('#assigned .tournament-card')
        assert not page.locator('#viewer').is_visible()
        assert 'No tienes acceso' in page.locator('#notice').inner_text()
        assert not errors, errors
        ctx.close(); passed.append('multiple assignments, ABSCH SSO, switching and denied deep link')

        ctx, page, errors, state = create_context(browser, logged_in=True)
        page.goto(ADMIN);page.wait_for_selector('#assigned .empty')
        assert 'No tienes torneos' in page.locator('#assigned').inner_text()
        assert not page.locator('#viewer').is_visible()
        assert not errors, errors
        ctx.close(); passed.append('unassigned account')

        ctx, page, errors, state = create_context(browser, ['cda-intergeneraciones-2026'], logged_in=True, fail_permissions=True)
        page.goto(ADMIN);page.wait_for_selector('#notice', state='visible')
        assert 'No pudimos comprobar' in page.locator('#notice').inner_text()
        assert not page.locator('#viewer').is_visible()
        state['fail_permissions']=False
        page.locator('#refresh-access').click();page.wait_for_selector('#viewer',state='visible')
        assert not errors, errors
        ctx.close();passed.append('permission-service outage fails closed and recovers')
        browser.close()
    print(json.dumps({'passed': passed, 'screenshots': str(REPORT)}, ensure_ascii=False, indent=2))


if __name__ == '__main__': run()
