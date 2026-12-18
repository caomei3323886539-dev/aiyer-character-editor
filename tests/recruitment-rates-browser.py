"""Check the probability dialog through the actual recruitment page."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


root = Path(__file__).resolve().parent.parent
with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=root)) as http:
    server = Thread(target=http.serve_forever, daemon=True)
    server.start()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=os.environ.get('CHROME'))
            for width, height in [(640, 400), (1280, 720)]:
                page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
                page.goto(f'http://127.0.0.1:{http.server_port}/astral-recruit.html')
                opener = page.get_by_role('button', name='概率公示')
                dialog = page.get_by_role('dialog')
                for tab, title, featured, probabilities in [
                    ('limitedTab', '自天穹之上的神女之音', '斯蕾缇娅', ['1.50%', '1.50%', '97.00%']),
                    ('letterTab', '月下秘卷的灵魂回响', '菲莉娅', ['1.50%', '1.50%', '97.00%']),
                    ('regularTab', '群星来信', None, ['3.00%', '97.00%']),
                ]:
                    page.locator(f'#{tab}').click()
                    opener.click()
                    expect(dialog.get_by_role('heading', name='招募概率')).to_be_visible()
                    expect(dialog.locator('#recruitDialogPool')).to_have_text(title)
                    expect(dialog.locator('dd')).to_have_text(probabilities)
                    expect(dialog.locator('li').filter(has_text='第 80 抽')).to_be_visible()
                    if featured:
                        expect(dialog.locator('li').filter(has_text='第 61 抽')).to_contain_text(featured)
                    else:
                        expect(dialog.locator('li').filter(has_text='第 61 抽')).to_have_count(0)
                    close = dialog.get_by_role('button', name='关闭').last
                    assert close.evaluate('(button) => {const r=button.getBoundingClientRect();return r.height>=44 && r.bottom<=innerHeight;}')
                    dialog.locator('summary').click()
                    expect(dialog.get_by_role('table')).to_be_visible()
                    assert dialog.locator('.recruit-dialog-content').evaluate('node => node.scrollWidth <= node.clientWidth')
                    close.click()
                    expect(dialog).not_to_be_visible()
                    expect(opener).to_be_focused()
                page.get_by_role('button', name='招募记录').click()
                expect(dialog.get_by_role('heading', name='招募记录')).to_be_visible()
                page.keyboard.press('Escape')
                expect(dialog).not_to_be_visible()
                page.close()
            browser.close()
    finally:
        http.shutdown()
print('Recruitment dialogs passed at 640×400 and 1280×720')
