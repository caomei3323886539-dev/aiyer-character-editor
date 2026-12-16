"""Only edit Gradle's generated Android copy. Keep Web and source art intact."""
from pathlib import Path
import json, sys

sun = ['atlas','desk','single','stack']
orbit = ['promise','letter','flowers','standard']
cards = {
    'card-frame':'frame', 'card-frame-selected':'selected',
    'name-strip':'name-strip', 'level-plate':'level',
    'pin-plate':'#f6fbff', 'roster-panel':'#edf7ffed',
    'scroll-thumb':'#75adcc','scroll-track':'#d6ebfa',
    'unowned-dim':'#18335266','unowned-plate':'#183352dd',
}
retired = (['assets/lobby-account/nameplate.png'] +
           ['assets/suntrack-systems/'+n+'.png' for n in sun] +
           ['assets/recruitment/star-orbit/'+n+'.png' for n in orbit] +
           ['assets/character-atlas/card/'+n+'.png' for n in cards])

def slim(root):
    if root.resolve() == Path(__file__).resolve().parents[2]:
        raise ValueError('Refusing to edit source art')
    css = root/'astral-character-atlas.css'
    text = css.read_text()
    for name, style in cards.items():
        old = 'url(assets/character-atlas/card/'+name+'.png)'
        if style.startswith('#'):
            replacement = f'linear-gradient({style},{style})'
        else:
            asset = 'assets/roster-glass/card/'+style+'.png'
            assert (root/asset).is_file(), asset
            replacement = 'url('+asset+')'
        text = text.replace(old,replacement)
    manifest = root/'assets/suntrack-systems/manifest.json'
    data = json.loads(manifest.read_text())
    data['files'] = [x for x in data['files'] if x['name'] not in {n+'.png' for n in sun}]
    data['retired'] = list(dict.fromkeys(data['retired']+retired))
    css.write_text(text)
    manifest.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    for file in root.rglob('*'):
        if file.suffix in ('.js','.css','.html','.webmanifest'):
            content = file.read_text()
            for path in retired:
                if path in content: raise ValueError(f'{file} still references {path}')
    for path in retired:
        (root/path).unlink(missing_ok=True)

if __name__=='__main__':
    slim(Path(sys.argv[1]))
