"""Uji tampilan & alur lengkap di browser (Playwright) memakai server uji lokal."""
import asyncio, os, sys
from playwright.async_api import async_playwright

BASE = 'http://localhost:8787/mentor/'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'
os.makedirs(OUT, exist_ok=True)
errors = []

async def ctx_page(browser, w=390, h=844):
    c = await browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2)
    p = await c.new_page()
    p.on('console', lambda m: errors.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    p.on('pageerror', lambda e: errors.append(f'[pageerror] {e}'))
    await p.route('**/fonts.g*/**', lambda r: r.abort())
    return p

async def shot(p, name, full=False):
    await p.wait_for_timeout(700)
    await p.screenshot(path=f'{OUT}/{name}.png', full_page=full)

async def login(p, email, pw):
    await p.goto(BASE + '#/login'); await p.wait_for_selector('#f')
    await p.fill('[name=email]', email); await p.fill('[name=password]', pw)
    await p.click('#f button'); await p.wait_for_timeout(1200)

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        g = await ctx_page(b)
        await g.goto(BASE); await g.wait_for_selector('.band'); await shot(g, '01-welcome', True)
        await g.goto(BASE + '#/register-mentor'); await g.wait_for_selector('#f'); await shot(g, '02-daftar-mentor')

        c = await ctx_page(b)
        await login(c, 'ayu@contoh.com', 'klien1234')
        await c.wait_for_selector('#credits'); await shot(c, '03-klien-beranda', True)
        await c.click('.mini'); await c.wait_for_selector('.panel .grid3'); await shot(c, '04-profil-mentor', True)
        await c.goto(BASE + '#/book?type=chat&mode=instant'); await c.wait_for_selector('#mlist label')
        await c.fill('[name=topic]', 'Saya ingin review esai motivasi beasiswa LPDP, deadline 2 minggu lagi.')
        await shot(c, '05-pesan', True)

        m = await ctx_page(b)
        await login(m, 'rina.demo@primajana.com', 'demo12345')
        await m.wait_for_selector('#statusCard .switch'); await shot(m, '06-mentor-beranda')

        await c.click('#go'); await c.wait_for_selector('.search-anim'); await shot(c, '07-mencari-mentor')
        await m.wait_for_selector('.offer', timeout=15000); await shot(m, '08-mentor-penawaran-masuk')
        await m.click('#acc'); await m.wait_for_selector('.session', timeout=10000)
        await c.wait_for_selector('.session', timeout=15000)
        await c.fill('#txt', 'Halo Kak Rina, ini draf esai saya. Mohon masukannya.'); await c.click('#cf button')
        await m.wait_for_timeout(2500)
        await m.fill('#txt', 'Halo Ayu! Siap, saya baca dulu ya. Paragraf pembukanya sudah bagus.'); await m.click('#cf button')
        await c.wait_for_timeout(3000); await shot(c, '09-sesi-chat-klien'); await shot(m, '10-sesi-chat-mentor')
        await m.click('#end'); await m.click('#cfOk'); await c.wait_for_selector('#rs', timeout=10000)
        await c.click('#rs [data-r="5"]'); await c.fill('#rv', 'Sangat membantu, masukannya detail!'); await shot(c, '11-penilaian')
        await c.click('#rate'); await c.wait_for_timeout(800)
        await c.goto(BASE + '#/wallet'); await c.wait_for_selector('.seg'); await shot(c, '12-transaksi-klien', True)
        await c.goto(BASE + '#/buy?type=video'); await c.wait_for_selector('#f'); await shot(c, '13-beli-paket', True)
        await m.goto(BASE + '#/m/wallet'); await m.wait_for_selector('.band'); await shot(m, '14-mentor-saldo')
        await m.goto(BASE + '#/m/schedule'); await m.wait_for_selector('.sched-day'); await shot(m, '15-mentor-jadwal')

        # video call antar dua peserta (kamera palsu)
        await c.goto(BASE + '#/book?type=video&mode=instant'); await c.wait_for_selector('#mlist label')
        await c.fill('[name=topic]', 'Simulasi wawancara beasiswa via video call')
        await c.click('#go'); await m.goto(BASE + '#/m/home')
        await m.wait_for_selector('.offer', timeout=15000); await m.click('#acc'); await m.wait_for_selector('#vstart', timeout=10000)
        await c.wait_for_selector('#vstart', timeout=15000)
        await m.click('#vstart'); await c.click('#vstart')
        try:
            await c.wait_for_function("document.getElementById('vst') && document.getElementById('vst').textContent.includes('Tersambung')", timeout=25000)
            await m.wait_for_function("document.getElementById('vst') && document.getElementById('vst').textContent.includes('Tersambung')", timeout=10000)
            print('VIDEO: tersambung di kedua sisi')
        except Exception as e:
            print('VIDEO: belum tersambung', await c.inner_text('#vst'), '|', await m.inner_text('#vst'))
        await shot(c, '16-video-klien'); await shot(m, '17-video-mentor')

        a = await ctx_page(b, 1280, 860)
        await login(a, 'admin@primajana.com', 'admin12345')
        await a.wait_for_selector('.stats'); await shot(a, '18-admin-ringkasan', True)
        await a.goto(BASE + '#/a/payments'); await a.wait_for_selector('table'); await shot(a, '19-admin-pembayaran')
        await a.goto(BASE + '#/a/mentors'); await a.wait_for_selector('table'); await shot(a, '20-admin-mentor')
        await a.goto(BASE + '#/a/finance'); await a.wait_for_selector('table'); await shot(a, '21-admin-keuangan', True)
        await a.goto(BASE + '#/a/settings'); await a.wait_for_selector('#sf'); await shot(a, '22-admin-pengaturan', True)
        await b.close()
    print('ERRORS:' if errors else 'Tidak ada error konsol.')
    for e in errors: print(' ', e)

asyncio.run(main())
