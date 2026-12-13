"""Assemble the Windows preview from a completed, reviewed Component build."""
import hashlib
import os
from pathlib import Path
from shutil import copyfile
import subprocess
import zipfile
from deps import closure

dist=Path(__file__).resolve().parent
repo=dist.parent
src=Path('D:/KHASBuild/src')
build=src/'out/Component'
release=repo/'out/release'
name='KHAS-Browser-0.1.1-Windows-x64'
root=repo/'out'/name
browser=root/'Browser'
licenses=root/'Licenses'

def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def check_inputs():
    args=(build/'args.gn').read_text()
    assert args.strip().endswith((dist/'windows.gn').read_text().strip())
    assert subprocess.check_output(['git','-C',str(src/'brave'),'rev-parse','HEAD']).strip()==b'c144fb58e523f3bc40fc4c79ab9b306fc0416063'
    subprocess.run(['git','-C',str(src/'brave'),'apply','--reverse','--check',str(repo/'khas.patch')],check=True)
    subprocess.run(['git','-C',str(src/'brave'),'apply','--reverse','--check',str(dist/'no-widevine.patch')],check=True)
    assert (release/'KHAS-Library-Sources-0.1.1.zip').is_file()
    credits=(build/'gen/components/resources/about_credits.html').read_text(encoding='utf8')
    assert credits.count('class="title"')>700 and 'sample credits page' not in credits
    assert all(n in credits for n in ['ffmpeg','WebKit','Brave','SwiftShader'])

def copy(path,destination):
    assert not path.is_symlink()
    destination.parent.mkdir(exist_ok=True,parents=True)
    copyfile(path,destination)

def stage():
    check_inputs()
    root.mkdir()
    system={'vcruntime140.dll','vcruntime140_1.dll','dbghelp.dll','dbgcore.dll','d3dcompiler_47.dll',
            'msvcp140.dll','dxcompiler.dll','msvcp140_atomic_wait.dll'}
    for key,path in closure(build).items():
        if key in system: continue
        assert key not in {'wireguard.dll','tunnel.dll','boringtun.dll','widevinecdm.dll','msdia140.dll'}
        copy(path,browser/path.name)
    for n in ['159.1.101.0.manifest','brave_100_percent.pak','brave_200_percent.pak',
              'brave_resources.pak','chrome_100_percent.pak','chrome_200_percent.pak',
              'icudtl.dat','resources.pak','snapshot_blob.bin','v8_context_snapshot.bin',
              'vk_swiftshader_icd.json','resources/inspector_overlay/main.js']:
        copy(build/n,browser/n)
    for pat in ['locales/*.pak','resources/brave_extension/_locales/*/messages.json']:
        for p in build.glob(pat):
            copy(p,browser/p.relative_to(build))
    for n in ['en-US','tr']:
        assert (browser/f'locales/{n}.pak').is_file()
    for n in ['Enable Engine.cmd','Welcome.html','README.txt']:
        copy(dist/n,root/n)
    copy(repo/'docs/khas.png',root/'khas.png')
    for p in (repo/'licenses').iterdir():
        copy(p,licenses/p.name)
    for n in ['LICENSE','NOTICE.md']:
        copy(repo/n,licenses/n)
    copy(dist/'SOURCES.txt',licenses/'SOURCES.txt')
    copy(build/'gen/components/resources/about_credits.html',licenses/'ThirdParty.html')
    for n in ['COPYING.LGPLv2.1','CREDITS.chromium','LICENSE.md']:
        copy(src/'third_party/ffmpeg'/n,licenses/('FFmpeg' if n!='COPYING.LGPLv2.1' else '')/n)
    compile_launcher(root)

def compile_launcher(folder):
    csc=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    icon=src/'brave/app/theme/brave/win/brave_development.ico'
    subprocess.run([str(csc),'/nologo','/platform:x64','/target:winexe','/optimize+',
                    '/debug-','/codepage:65001','/win32icon:'+str(icon),
                    '/out:'+str(folder/'KHAS Browser.exe'),'/reference:System.Windows.Forms.dll',
                    '/reference:System.IO.Compression.dll','/reference:System.Drawing.dll',
                    str(dist/'Launcher.cs')],check=True)

def pack():
    files=sorted(f for f in root.rglob('*') if f.is_file())
    assert {p.name for p in files if p.suffix.lower()=='.exe'}=={'brave.exe','KHAS Browser.exe'}
    markers=[os.environ.get('USERPROFILE',''),os.environ.get('COMPUTERNAME',''),os.environ.get('USERPROFILE','').replace('\\','/')]
    patterns=[txt.encode(enc) for m in markers if len(m)>5 for txt in (m,m.lower(),m.upper()) for enc in ('utf8','utf-16-le')]
    for p in files:
        assert p.suffix.lower() not in ['.log','.pem','.pdb','.key','.info']
        assert 'siso' not in p.name.lower()
        with p.open('rb') as f:
            tail=b''
            while data:=f.read(4*1024*1024):
                block=tail+data
                assert not any(marker in block for marker in patterns), p.name
                tail=block[-512:]
    with zipfile.ZipFile(release/(name+'.zip'),'x',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
        for p in files:
            z.write(p,p.relative_to(root.parent))
    sums=release/'SHA256SUMS.txt'
    sums.write_text(''.join(digest(f)+'  '+f.name+'\n' for f in sorted(release.glob('*.zip'))),encoding='ascii')
    print(len(files),'files packaged')
    print(sums.read_text())

if __name__=='__main__':
    stage()
    pack()
