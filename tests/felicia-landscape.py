"""Exercise the actual Felicia UI with an isolated server-response fixture."""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    profile = json.loads((ROOT / 'tests/fixtures/felicia-r1-mechanics.json').read_text())
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
        for width, height in [(640, 360), (800, 400), (1024, 576), (1440, 630)]:
            page = browser.new_page(viewport={'width': width, 'height': height})
            page.set_content('<style>body{margin:0} main{height:100dvh}</style><main></main>')
            page.add_style_tag(path=ROOT / 'android-felicia-battle.css')
            for f in ['astral-portrait-elements.js', 'astral-felicia-mechanisms.js', 'android-felicia-battle.js']:
                page.add_script_tag(path=ROOT / f)
            page.evaluate('''profile => {
                const p=AstralMechanisms.compile(profile);
                const def={hp:6800,mp:100,attack:1,defense:15,speed:70};
                const ally={hp:677,mp:726,attack:720,defense:36,speed:126};
                const stage={id:'01-01',title:'星桥演练',enemies:[{name:'训练魔物'}]};
                const party=[{name:'菲莉娅',id:p.id,revision:p.revision,mechanism:p.mechanism},
                             {name:'斯蕾缇娅',id:'CHR-900001'}];
                AstralSoulBattle.mount(document.querySelector('main'),{
                    stage,party,request:async() => ({battleId:'fixture',profile:p,
                        options:{level:1,seed:12345,talents:[],enemies:[def,def],allies:[ally]}}),
                    leave:()=>{}
                });
            }''', profile)
            page.get_by_role('button', name='空魂之锁·灵魂震荡').click()
            page.get_by_role('button', name='训练魔物').click()
            page.get_by_role('button', name='生命链·转').click()
            page.get_by_role('button', name='训练魔物').click()
            assert page.get_by_text('伤害转移', exact=False).count() == 1
            page.get_by_role('button', name='生命链·共享').click()
            page.get_by_role('button', name='斯蕾缇娅').click()
            assert page.get_by_text('生命共享', exact=True).count() == 1
            assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
            assert page.locator('.asoul-btn').evaluate_all('(b) => b.every(x=>x.getBoundingClientRect().height>=44)')
            print(f'{width}×{height}: skill and target click-through; no horizontal overflow')
            page.close()
        browser.close()


if __name__ == '__main__':
    main()
