"""Inspect trusted x64 build outputs. Follow normal and delay-load imports."""
import struct
import mmap
from pathlib import Path
import sys

def imports(path):
    with path.open('rb') as file, mmap.mmap(file.fileno(),0,access=mmap.ACCESS_READ) as buf:
        def get(fmt,pos):
            return struct.unpack_from('<'+fmt,buf,pos)
        pe=get('I',60)[0]
        assert buf[pe:pe+4]==b'PE\0\0' and get('H',pe+24)[0]==0x20b, path
        n=get('H',pe+6)[0]
        first=pe+24+get('H',pe+20)[0]
        sections=[get('IIII',first+40*i+8) for i in range(n)]
        def offset(rva):
            for size,addr,raw,ptr in sections:
                if addr<=rva<addr+raw:
                    return ptr+rva-addr
            raise ValueError((path,rva))
        for index,step,field in [(1,20,12),(13,32,4)]:
            rva,size=get('II',pe+24+112+index*8)
            if not rva: continue
            pos=offset(rva)
            for entry in range(pos,pos+size,step):
                name=get('I',entry+field)[0]
                if not name: break
                start=offset(name)
                yield buf[start:buf.find(b'\0',start)].decode('ascii').lower()

def closure(root):
    files={file.name.lower():file for file in root.iterdir() if file.is_file()}
    queue=['brave.exe','chrome.dll','chrome_elf.dll','libegl.dll','libglesv2.dll','vk_swiftshader.dll','vulkan-1.dll']
    seen={}
    while queue:
        name=queue.pop()
        if name in seen: continue
        path=files[name]
        seen[name]=path
        for dep in imports(path):
            if dep in files and dep not in seen:
                queue.append(dep)
    return seen

if __name__=='__main__':
    root=Path(sys.argv[1])
    found=closure(root)
    print(len(found),'reachable files')
    print('Omitted:',', '.join(p.name for p in root.glob('*.dll') if p.name.lower() not in found))
    for name,path in found.items():
        for dep in imports(path):
            if dep.startswith(('msvcp','vcruntime','d3dcompiler','dxcompiler','wireguard','vccorlib')):
                print(name,dep)
