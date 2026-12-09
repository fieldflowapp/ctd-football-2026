"""Real service-worker upgrades on localhost; no authentication or result writes."""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Handler(BaseHTTPRequestHandler):
    build = 1

    def log_message(self, *args):
        pass

    def do_GET(self):
        path = urlsplit(self.path).path
        mime = 'text/javascript'
        if path.endswith('/sw.js'):
            admin = '/admin/' in path
            settings = {'name': 'fieldflow-admin' if admin else 'fieldflow-public',
                        'version': str(Handler.build), 'admin': admin,
                        'files': ['./', './index.html']}
            body = 'const SETTINGS=' + json.dumps(settings) + ';\nimportScripts("' + ('../' if admin else './') + 'sw-runtime.js");'
        elif path.endswith('/pwa.js') or path.endswith('/updates.js') or path.endswith('/sw-runtime.js'):
            file = ROOT / 'fieldflow' / path.rsplit('/', 1)[-1]
            body = file.read_text()
        elif path == '/editor.html':
            mime = 'text/html'
            body = '<!doctype html><label>Resultado<input id="score" type="number"></label>'
        elif path.endswith('/') or path.endswith('/index.html'):
            mime = 'text/html'
            admin = '/admin/' in path
            body = f'''<!doctype html><html data-build="{Handler.build}"><meta charset="utf-8">
              <body class="{'admin' if admin else ''}">
              <main id="catalogue"><section id="boot" hidden></section>
              <section id="login-section" hidden><form id="login-form"><input id="email"><input id="password" type="password"><button id="login-submit">Ingresar</button></form></section>
              <section id="assigned-section"><button id="enter">Administrar torneo</button></section></main>
              <section id="viewer" hidden><button id="back">Torneos</button><iframe id="tournament-frame" src="/editor.html"></iframe></section>
              <script>
                document.querySelector('#enter').onclick=()=>{{document.body.classList.add('viewing');document.querySelector('#catalogue').hidden=true;document.querySelector('#viewer').hidden=false;}};
                document.querySelector('#back').onclick=()=>{{document.body.classList.remove('viewing');document.querySelector('#catalogue').hidden=false;document.querySelector('#viewer').hidden=true;}};
              </script><script type="module" src="{'../' if admin else './'}pwa.js"></script></body></html>'''
        else:
            self.send_response(404)
            self.end_headers()
            return
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body.encode())


def controlled(page):
    page.wait_for_function('''() => navigator.serviceWorker.controller?.scriptURL === new URL('./sw.js',location.href).href''')


def upgrade(page, build):
    Handler.build = build
    page.evaluate('''async()=>{const r=await navigator.serviceWorker.getRegistration(location.href);await r.update();}''')


def waiting(page):
    page.wait_for_function('''async()=>{const r=await navigator.serviceWorker.getRegistration(location.href);return r?.waiting?.state==='installed';}''')


def current_build(page, build):
    page.wait_for_function('build=>document.documentElement.dataset.build===String(build)', arg=build)
    controlled(page)


def run():
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}/fieldflow/'
    passed = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get('FIELDFLOW_TEST_CHROMIUM'),
                                        headless=True, args=['--no-sandbox', '--no-zygote'])
            ctx = browser.new_context()
            page = ctx.new_page()
            errors = []
            ctx.on('weberror', lambda error: errors.append(str(error.error)))
            page.goto(base + 'admin/')
            controlled(page)
            upgrade(page, 2)
            current_build(page, 2)
            assert page.locator('#update-banner').count() == 0
            page.reload()
            current_build(page, 2)
            assert page.locator('#update-banner').count() == 0
            passed.append('selector updates automatically once; reload does not repeat the banner')

            page.locator('#enter').click()
            score = page.frame_locator('#tournament-frame').locator('#score')
            score.fill('12')
            upgrade(page, 3)
            waiting(page)
            page.locator('#update-banner').wait_for()
            assert score.input_value() == '12'
            assert page.locator('html').get_attribute('data-build') == '2'
            page.get_by_role('button', name='Después', exact=True).click()
            assert page.locator('#update-banner').count() == 0
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            page.evaluate("document.body.classList.add('test-mutation')")
            assert page.locator('#update-banner').count() == 0
            assert score.input_value() == '12'
            page.locator('#back').click()
            current_build(page, 3)
            assert page.locator('#update-banner').count() == 0
            passed.append('editing defers the upgrade; Después stays dismissed; returning to Torneos applies it')

            page.locator('#enter').click()
            score.fill('17')
            upgrade(page, 4)
            waiting(page)
            page.locator('#update-banner').wait_for()
            other = ctx.new_page()
            other.goto(base + 'admin/')
            current_build(other, 4)
            page.wait_for_function("async()=>!(await navigator.serviceWorker.getRegistration(location.href)).waiting")
            assert page.locator('html').get_attribute('data-build') == '3'
            assert score.input_value() == '17', 'Another window must not reload an editor'
            page.get_by_role('button', name='Actualizar app', exact=True).click()
            current_build(page, 4)
            assert page.locator('#update-banner').count() == 0
            other.close()
            passed.append('another window can activate the worker without losing this window’s draft; its update button still works')

            page.locator('#enter').click()
            upgrade(page, 5)
            waiting(page)
            page.get_by_role('button', name='Actualizar app', exact=True).click()
            current_build(page, 5)
            assert page.locator('#update-banner').count() == 0
            passed.append('manual update listens before activation and clears the prompt')

            # A public parent worker may initially control the first admin visit.
            isolated = browser.new_context()
            public = isolated.new_page()
            public.goto(base)
            controlled(public)
            admin = isolated.new_page()
            admin.goto(base + 'admin/')
            controlled(admin)
            assert admin.locator('#update-banner').count() == 0
            public.close()
            admin.locator('#assigned-section').evaluate("e=>e.hidden=true")
            admin.locator('#login-section').evaluate("e=>e.hidden=false")
            admin.locator('#email').fill('draft@example.test')
            upgrade(admin, 6)
            waiting(admin)
            admin.locator('#update-banner').wait_for()
            assert admin.locator('#email').input_value() == 'draft@example.test'
            admin.locator('#email').fill('')
            current_build(admin, 6)
            assert 'fieldflow-public-5' in admin.evaluate('caches.keys()'), 'Admin must retain the public cache'
            isolated.close()
            passed.append('first admin installation is not an update; a partially filled login is preserved')

            public_ctx = browser.new_context()
            public = public_ctx.new_page()
            public.goto(base)
            controlled(public)
            navigations = []
            public.on('framenavigated', lambda frame: navigations.append(frame.url) if frame == public.main_frame else None)
            upgrade(public, 7)
            current_build(public, 7)
            public.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
            assert len(navigations) == 1, navigations
            assert public.locator('#update-banner').count() == 0
            public_ctx.close()
            passed.append('public app applies an upgrade with exactly one reload')
            assert not errors, errors
            ctx.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
    print('\n'.join(passed))


if __name__ == '__main__':
    run()
