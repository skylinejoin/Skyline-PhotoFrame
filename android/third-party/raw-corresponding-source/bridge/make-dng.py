#!/usr/bin/env python3
"""Generate a synthetic Bayer TIFF/DNG, no external photo or EXIF."""
import struct, pathlib
w,h=640,480
p=lambda f,*a:struct.pack('<'+f,*a)
tags=[]
def add(t,ty,n,data): tags.append((t,ty,n,data))
def u16(t,v): add(t,3,1,p('H',v))
def u32(t,v): add(t,4,1,p('I',v))
def rat(t,pairs,signed=False):
    add(t,10 if signed else 5,len(pairs),b''.join(p('ii' if signed else 'II',*x) for x in pairs))
def asc(t,v): b=v.encode()+b'\0';add(t,2,len(b),b)
u32(256,w);u32(257,h);u16(258,16);u16(259,1);u16(262,32803)
asc(271,'PhotoFrame Synthetic');asc(272,'Bayer smoke fixture')
u32(273,0);u16(274,1);u16(277,1);u32(278,h);u32(279,w*h*2);u16(284,1)
add(33421,3,2,p('HH',2,2));add(33422,1,4,b'\0\1\1\2')
add(50706,1,4,b'\1\4\0\0');add(50707,1,4,b'\1\1\0\0')
asc(50708,'PhotoFrame Synthetic Bayer'); add(50710,1,3,b'\0\1\2')
u16(50711,1);u16(50714,64);u32(50717,4095)
rat(50721,[(1,1),(0,1),(0,1),(0,1),(1,1),(0,1),(0,1),(0,1),(1,1)],True)
rat(50728,[(1,1),(1,1),(1,1)]);u16(50778,21)
tags.sort();base=8+2+12*len(tags)+4
ext=bytearray(); entries=[]
for t,ty,n,data in tags:
    if t==273: entries.append((t,ty,n,None));continue
    if len(data)<=4: val=data.ljust(4,b'\0')
    else:
        if len(ext)%2:ext.append(0)
        val=p('I',base+len(ext));ext+=data
    entries.append((t,ty,n,val))
if len(ext)%2:ext.append(0)
start=base+len(ext)
ifd=p('H',len(tags))+b''.join(p('HHI',t,ty,n)+(p('I',start) if val is None else val) for t,ty,n,val in entries)+p('I',0)
pixels=b''.join(p('H',128+((x*5+y*7+(700 if (x%2,y%2)==(0,0) else 0))%3500))for y in range(h)for x in range(w))
pathlib.Path('synthetic.dng').write_bytes(b'II'+p('HI',42,8)+ifd+ext+pixels)
