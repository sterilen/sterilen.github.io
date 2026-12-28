"""Kontrollerar webbsidorna (flödet Kolla sidor, Pelle 2026-12-19): laddar varje sida i Chrome i mobil- och datorbredd och
letar efter fel i sidornas skript, egna filer som saknas, länkar till sidor som inte finns och sidor som blir bredare än
skärmen. Söksidan provas också med några sökningar. Fel ger röd körning (och mejl från GitHub); övrigt skrivs bara ut."""
import asyncio
import glob
import os
import sys

from playwright.async_api import async_playwright

ROT = os.environ.get('ROT', '.')
BAS = 'http://localhost:8765/'
SIDOR = sorted(os.path.basename(f) for f in glob.glob(os.path.join(ROT, '*.html')) if not os.path.basename(f).startswith('_'))
CHROME = next((c for c in ('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium') if os.path.exists(c)), None)
STAT = 'https://sterilsok-stat.pelle-holmstrom.workers.dev'   # statistiktjänsten: loggningen stoppas under provet
STOPPADE = []
fel, varningar = [], []


async def kolla(b, sida, bredd):
    ctx = await b.new_context(viewport={'width': bredd, 'height': 900})
    # Provsökningarna ska inte hamna i statistiken (veckogenomgången 2026-12-28: 495 av 546 sökningar en vecka kom härifrån).
    await ctx.route(STAT + '/log*', lambda r: STOPPADE.append(r.request.url) or r.abort())
    pg = await ctx.new_page()
    js, saknas = [], []
    pg.on('pageerror', lambda e: js.append(str(e)[:200]))
    pg.on('response', lambda r: saknas.append(r.url.replace(BAS, '')) if r.status == 404 and r.url.startswith(BAS) else None)
    try:
        await pg.goto(BAS + sida, wait_until='load', timeout=30000)
        await pg.wait_for_timeout(3000)
    except Exception as e:
        fel.append(f'{sida} @{bredd}: laddades inte ({e})')
        await ctx.close()
        return set()
    if sida == 'index.html':
        for q, minst in (('operationsset', 5), ('100082', 1), ('E-05', 1)):
            await pg.fill('#searchInput', q)
            await pg.keyboard.press('Enter')
            await pg.wait_for_timeout(800)
            n = await pg.evaluate("document.querySelectorAll('#resultatOmråde tr').length")
            if n < minst:
                fel.append(f'{sida} @{bredd}: sökningen "{q}" gav {n} rader (väntade minst {minst})')
    over = await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    lankar = await pg.evaluate("[...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))"
                               ".filter(h => h && !/^(https?:|mailto:|tel:|#|javascript:)/.test(h))")
    await ctx.close()
    for t in sorted(set(js)):
        fel.append(f'{sida} @{bredd}: fel i skript: {t}')
    for s in sorted(set(saknas)):
        fel.append(f'{sida} @{bredd}: filen finns inte: {s}')
    if over > 2:
        varningar.append(f'{sida} @{bredd}: {over} px bredare än skärmen')
    return set(lankar)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch()
        alla = {}
        for s in SIDOR:
            for w in (390, 1280):
                for l in await kolla(b, s, w):
                    alla.setdefault(l, s)
        await b.close()
    for l, s in sorted(alla.items()):
        f = l.split('#')[0].split('?')[0]
        if f and not os.path.exists(os.path.join(ROT, f)):
            fel.append(f'{s}: länken {l} pekar på en sida som inte finns')
    print(f'{len(SIDOR)} sidor kontrollerade i mobil- och datorbredd.')
    print(f'{len(STOPPADE)} anrop till statistiken stoppades.')
    for v in varningar:
        print('Varning:', v)
    for f in fel:
        print('FEL:', f)
    if fel:
        sys.exit(1)
    print('Inga fel.')


asyncio.run(main())
