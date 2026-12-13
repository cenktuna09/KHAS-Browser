"""Offline source and publication checks. No browser, credentials or network."""
import json
import subprocess
from pathlib import Path

paths = subprocess.check_output(['git', 'ls-files', '-z']).decode().split('\0')
for name in filter(None, paths):
    path = Path(name)
    assert path.parts[0] not in {'profiles', 'results', 'out', 'fork', 'flyhigh'}
    assert path.suffix.lower() not in {'.exe','.dll','.bin','.log','.zip','.pem','.key'}
    assert not path.name.startswith('.env')
    if path.suffix != '.png':
        data = path.read_text(encoding='utf8').lower().replace('\\','/')
        assert not any(x in data for x in ['c:'+'/users/', '/home'+'/', 'github'+'_pat_', '-----begin '+'private key']), name
stats = subprocess.check_output(['git','apply','--numstat','khas.patch']).decode()
assert len(stats.splitlines()) == 21
report = json.loads(Path('docs/data/report.json').read_text())
assert report['completed'] == len(report['runs']) == 60
for file in ['panel','panel-game']:
    data = json.loads(Path('docs/data/'+file+'.json').read_text(encoding='utf8'))
    assert data['off'] == 'Kapalı' and 'sunum' in data['anime30']
print('Source checks passed')
