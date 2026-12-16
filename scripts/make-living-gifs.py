"""Generate looping ambient-animation GIFs from 2x4 original illustration sheets.
Usage: python scripts/make-living-gifs.py <five atlas PNG paths in collection order>.
No external dependencies beyond Pillow. The stills are used for pause and thumbnails.
"""
from PIL import Image, ImageDraw, ImageOps
from pathlib import Path
import math, random, sys
sets=[
 [('firefly-garden',['rain','rain','firefly','firefly']),('squirrel-snow',['snow','snow','snow','snow'])],
 [('cloud-post',['wind','wind','wind','stars']),('ocean-orchestra',['bubbles']*4)],
 [('wind-workshop',['wind']*4),('moon-garden',['stars','stars','sparkle','stars'])],
 [('fox-lanterns',['firefly']*4),('brothers-island',['water','water','water','water'])],
 [('bear-rain',['rain','rain','rain','sparkle']),('aurora-station',['snow','stars','snow','stars'])]
]
dest=Path(__file__).resolve().parents[1]/'public/assets/living'
dest.mkdir(exist_ok=True,parents=True)
W,H=480,360;N=24
def animate(base,kind,seed):
    r=random.Random(seed)
    colors={'rain':(205,231,247),'snow':(255,255,247),'firefly':(255,227,104),'wind':(255,221,126),'stars':(232,246,255),'bubbles':(192,244,255),'water':(255,242,196),'sparkle':(255,220,125)}
    rgb=colors[kind]; n={'rain':34,'snow':25,'firefly':12,'wind':22,'stars':17,'bubbles':16,'water':18,'sparkle':12}[kind]
    points=[]
    for j in range(n):
        x=r.uniform(12,W-12); y=r.uniform(12,H-12)
        if kind=='stars':y=r.uniform(8,H*.48)
        if kind=='water':y=r.uniform(H*.60,H-15)
        points.append((x,y,r.random(),r.uniform(.7,1.3),r.choice([2,3,4])))
    pal=base.quantize(colors=112,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
    palette=pal.getpalette()
    shades=[rgb,(255,255,245),(255,246,190),(255,189,69),(176,205,224),(95,135,171),(92,110,134),(174,158,115),(215,205,170),(122,170,193),(222,244,255),(128,160,184),(255,210,100),(242,230,200),(114,104,75),(188,174,132)]
    pal.putpalette(palette[:112*3]+[v for shade in shades for v in shade]+[0]*384)
    frames=[]
    for i in range(N):
        t=i/N;layer=Image.new('RGBA',(W,H),(0,0,0,0));d=ImageDraw.Draw(layer)
        for x,y,phase,speed,rad in points:
            angle=2*math.pi*(t+phase); pulse=.5+.5*math.sin(angle)
            if kind=='rain':
                xx=(x+18*math.sin(angle))%W; yy=(y+t*H*2)%H
                d.line((xx,yy,xx-8,yy+22),fill=(*rgb,190),width=2)
                d.line((xx,yy,xx-3,yy+9),fill=(242,250,255,225),width=1)
            elif kind=='snow':
                xx=x+23*math.sin(angle); yy=(y+t*H)%H
                rr=rad+1
                d.ellipse((xx-rr-1,yy-rr-1,xx+rr+1,yy+rr+1),fill=(113,147,178,100))
                d.ellipse((xx-rr,yy-rr,xx+rr,yy+rr),fill=(*rgb,210+int(35*pulse)))
            elif kind=='bubbles':
                xx=x+15*math.sin(angle); yy=(y-t*H)%H; rr=rad+3
                d.ellipse((xx-rr,yy-rr,xx+rr,yy+rr),outline=(*rgb,210),width=2)
                d.arc((xx-rr+2,yy-rr+2,xx+rr-2,yy+rr-2),195,280,fill=(255,255,255,235),width=2)
            elif kind=='wind':
                xx=x+42*math.sin(angle); yy=y+16*math.cos(angle)
                d.ellipse((xx-7,yy-4,xx+7,yy+4),fill=(*rgb,175+int(65*pulse)))
                d.line((xx-8,yy+3,xx+8,yy-3),fill=(255,249,210,170),width=1)
            elif kind=='water':
                wave=(t+phase)%1; rr=7+32*wave; alpha=int(235*math.sin(math.pi*wave))
                d.arc((x-rr,y-rr*.23,x+rr,y+rr*.23),10,170,fill=(*rgb,alpha),width=3)
                d.arc((x-rr*.68,y-rr*.15,x+rr*.68,y+rr*.15),10,170,fill=(*rgb,int(alpha*.65)),width=1)
            else:
                travel=36 if kind=='firefly' else (13 if kind=='sparkle' else 3)
                xx=x+travel*math.sin(angle); yy=y+travel*.65*math.cos(angle)
                rr=rad if kind!='stars' else 2
                for halo,alpha in [(9,28),(6,60),(3,100)]:
                    d.ellipse((xx-rr-halo,yy-rr-halo,xx+rr+halo,yy+rr+halo),fill=(*rgb,int(alpha*(.4+.6*pulse))))
                d.ellipse((xx-rr,yy-rr,xx+rr,yy+rr),fill=(*rgb,150+int(100*pulse)))
                if kind in ('stars','sparkle'):
                    span=3+int(5*pulse);d.line((xx-span,yy,xx+span,yy),fill=(*rgb,145+int(100*pulse)),width=1);d.line((xx,yy-span,xx,yy+span),fill=(*rgb,145+int(100*pulse)),width=1)
                else:
                    d.ellipse((xx-1,yy-1,xx+1,yy+1),fill=(255,255,224,255))
        frames.append(Image.alpha_composite(base.convert('RGBA'),layer).convert('RGB').quantize(palette=pal,dither=Image.Dither.NONE))
    return frames
if len(sys.argv)>=2 and sys.argv[1]=='--refresh-motion':
    for groups in sets:
        for g,(name,modes) in enumerate(groups):
            for i,kind in enumerate(modes):
                if len(sys.argv)>2 and kind not in sys.argv[2:]:continue
                stem=dest/f'{name}-{i+1}';base=Image.open(stem.with_suffix('.webp')).convert('RGB');frames=animate(base,kind,g*4+i+sum(map(ord,name)))
                frames[0].save(stem.with_suffix('.gif'),save_all=True,append_images=frames[1:],loop=0,duration=150,optimize=True,disposal=1)
                print(stem.name,stem.with_suffix('.gif').stat().st_size)
    sys.exit(0)
for sheet,groups in zip(sys.argv[1:],sets):
    im=Image.open(sheet).convert('RGB');w,h=im.size
    for g,(name,modes) in enumerate(groups):
        for i,kind in enumerate(modes):
            idx=g*4+i;row,col=divmod(idx,2)
            bounds=(round(col*w/2)+3,round(row*h/4)+3,round((col+1)*w/2)-3,round((row+1)*h/4)-3)
            base=ImageOps.fit(im.crop(bounds),(W,H),Image.Resampling.LANCZOS)
            stem=dest/f'{name}-{i+1}'
            base.save(stem.with_suffix('.webp'),quality=83,method=5)
            frames=animate(base,kind,idx+sum(map(ord,name)))
            frames[0].save(stem.with_suffix('.gif'),save_all=True,append_images=frames[1:],loop=0,duration=150,optimize=True,disposal=1)
            print(stem.name,stem.with_suffix('.gif').stat().st_size)
