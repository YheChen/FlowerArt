import json,sys
from PIL import Image,ImageDraw,ImageFont
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',10)
def one(n):
    d=json.load(open(n+'.json'));W,H=6,12;im=Image.new('RGB',(d['cols']*W,d['rows']*H),(14,12,16));g=ImageDraw.Draw(im)
    bg=d.get('bg')
    for r,s in enumerate(d['c']):
        for c,ch in enumerate(s):
            if bg and bg[r*d['cols']+c]:
                g.rectangle((c*W,r*H,c*W+W-1,r*H+H-1),fill=(246,232,208))
                k=(r*d['cols']+c)*3
                if tuple(d['k'][k:k+3])==(60,28,40): g.text((c*W,r*H),ch,(60,28,40),font=F)
                continue
            if ch!=' ':
                k=(r*d['cols']+c)*3;g.text((c*W,r*H),ch,tuple(d['k'][k:k+3]),font=F)
    return im
def sheet(ns,cols,out):
    a=[one(n) for n in ns];w,h=a[0].size;s=Image.new('RGB',(w*cols,h*((len(a)+cols-1)//cols)))
    for i,x in enumerate(a): s.paste(x,(i%cols*w,i//cols*h))
    s.save(out)
sheet(['s_rose','s_peony','s_tulip','s_lily','s_sunflower','s_daisy'],3,'species.png');sheet(['b_0','b_1','b_2','b_3'],2,'bouquet.png')
sheet(['u_%d'%i for i in range(6)],3,'unwrap.png')
