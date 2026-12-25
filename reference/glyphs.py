from PIL import Image,ImageDraw,ImageFont
import json
f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',40)
cw=24;ch=48;out=[]
for c in range(32,127):
    im=Image.new('L',(cw,ch));ImageDraw.Draw(im).text((0,1),chr(c),255,font=f)
    v=[]
    for y in range(4):
        for x in range(2):
            b=im.crop((x*12,y*12,x*12+12,y*12+12)); v.append(sum(b.tobytes())/144/255)
    out.append(v)
json.dump(out,open('glyphs.json','w'))
