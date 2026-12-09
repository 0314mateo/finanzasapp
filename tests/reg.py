import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={'width':390,'height':844})).new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8123/index.html'); await pg.evaluate("localStorage.setItem('fin.cfg', JSON.stringify({demo:true}))"); await pg.reload(); await pg.wait_for_timeout(1500)
        await pg.click('[data-a=tab][data-k=registrar]'); await pg.wait_for_timeout(500)
        print('select ahorro:', await pg.locator('select[data-a=ahorro]').count())
        await pg.select_option('select[data-a=ahorro]', '1'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/reg.png')
        await pg.click('[data-a=tab][data-k=resumen]'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='/tmp/res.png'); print(errs)
        await b.close()
asyncio.run(main())
