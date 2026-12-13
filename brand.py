"""Apply KHAS development identity only to a clean, local Brave fork."""
from pathlib import Path
import subprocess
from PIL import Image,ImageDraw
root=Path('fork')
assert subprocess.check_output(['git','-C',str(root),'branch','--show-current'],text=True).strip()=='khas/windows-x64'
def edit(path,changes):
    file=root/path
    data=file.read_text(encoding='utf8')
    for old,new in changes:
        if new in data and old not in data: continue
        assert old in data,old
        data=data.replace(old,new)
    file.write_text(data,encoding='utf8',newline='\n')
edit('app/theme/brave/BRANDING',[
 ('PRODUCT_FULLNAME=Brave Browser','PRODUCT_FULLNAME=KHAS Browser'),
 ('PRODUCT_SHORTNAME=Brave','PRODUCT_SHORTNAME=KHAS')])
edit('app/brave_strings.grd',[
 ('desc="The format for titles displayed in tabs and popup windows">\n              <ph name="PAGE_TITLE">$1<ex>Brave</ex></ph> - Brave\n','desc="The format for titles displayed in tabs and popup windows" translateable="false">\n              <ph name="PAGE_TITLE">$1<ex>KHAS</ex></ph> - KHAS Browser\n'),
 ('desc="The Brave application name" translateable="false">\n            Brave\n','desc="The Brave application name" translateable="false">\n            KHAS Browser\n'),
 ('desc="The Brave application short name." translateable="false">\n            Brave\n','desc="The Brave application short name." translateable="false">\n            KHAS\n')])
edit('chromium_src/chrome/install_static/chromium_install_modes.h',[
 ('L"Brave-Browser-Development"','L"KHAS-Browser-Development"'),
 ('L"Brave Development','L"KHAS Browser'),('L"BraveDevelopment"','L"KHASBrowserDev"'),
 ('L"BraveDevHTM"','L"KHASDevHTM"'),('L"BraveDevPDF"','L"KHASDevPDF"'),
 ('"brave-browser-development"','"khas-browser-development"')])
im=Image.new('RGBA',(512,512))
d=ImageDraw.Draw(im)
d.rounded_rectangle((12,12,500,500),radius=127,fill='#101d36')
d.polygon([(102,98),(176,98),(176,224),(308,98),(406,98),(245,248),(414,414),(310,414),(176,277),(176,414),(102,414)],fill='#54edca')
d.polygon([(326,248),(396,185),(396,314)],fill='#ff9050')
im.save(root/'app/theme/brave/win/brave_development.ico',sizes=[(i,i) for i in (16,20,24,32,40,48,64,128,256)])
im.save('results/khas.png')
edit('app/theme/brave/BRANDING.development',[
 ('PRODUCT_FULLNAME=Brave Browser Development','PRODUCT_FULLNAME=KHAS Browser'),
 ('PRODUCT_SHORTNAME=Brave Development','PRODUCT_SHORTNAME=KHAS')])
