"""Publish corresponding library sources from the checked, patched tree."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import subprocess
src = Path('D:/KHASBuild/src')
dist = Path(__file__).resolve().parent
release = dist.parent/'out/release'
release.mkdir(parents=True,exist_ok=True)

def git(root,*args):
    return subprocess.check_output(['git','-C',str(root),*args])

def include(z,root,prefix,revision,paths):
    assert git(root,'rev-parse','HEAD').decode().strip()==revision
    names=git(root,'ls-files','-z','--',*paths).decode().split('\0')
    for name in filter(None,names):
        p=root/name
        if p.is_dir():
            raise ValueError('Check submodule '+name)
        if p.is_symlink():
            raise ValueError('Unexpected link '+name)
        assert p.resolve().is_relative_to(root)
        z.write(p,prefix+name)
    diff=git(root,'diff','--binary','HEAD','--',*paths)
    z.writestr('changes/'+root.name+'.patch',diff)

with ZipFile(release/'KHAS-Library-Sources-0.1.1.zip','x',ZIP_DEFLATED,compresslevel=5) as z:
    include(z,src,'src/','feb46ee808abee961e9321277b70b55697d3f8ad',
            ['LICENSE','third_party/blink','third_party/hunspell','third_party/libusb',
             'media/ffmpeg',':!third_party/blink/web_tests',':!third_party/blink/perf_tests',
             ':!third_party/blink/manual_tests',':!**/GEMINI.md',
             ':!third_party/blink/tools/apache_config/webkit-httpd.pem',
             ':!third_party/blink/renderer/bindings/modules/v8/serialization/v8_script_value_serializer_for_modules_test.cc'])
    include(z,src/'third_party/ffmpeg','src/third_party/ffmpeg/',
            '50888952b9399d6f95316f19916d1a8ba31765d5',['.'])
    for n in ['BUILD.md','LICENSE','distribution/SOURCES.txt','distribution/windows.gn','distribution/BUILD.md','distribution/no-widevine.patch']:
        z.write(dist.parent/n,'KHAS/'+n)
    print(len(z.infolist()),'files')
