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
W,H=480,360;N=20
def animate(base,kind,seed):
    r=random.Random(seed)
    colors={'rain':(201,222,230),'snow':(255,251,238),'firefly':(255,227,111),'wind':(246,236,190),'stars':(232,246,255),'bubbles':(193,237,253),'water':(255,241,199),'sparkle':(255,229,146)}
    rgb=colors[kind]; n={'rain':27,'snow':28,'firefly':14,'wind':12,'stars':22,'bubbles':18,'water':16,'sparkle':14}[kind]
    points=[]
    for j in range(n):
        x=r.uniform(12,W-12); y=r.uniform(8,H-8)
        if kind=='stars':y=r.uniform(8,H*.48)
        if kind=='water':y=r.uniform(H*.58,H-8)
        points.append((x,y,r.random(),r.uniform(0.7,1.3),r.choice([1,1,2])))
    pal=base.quantize(colors=112,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
    palette=pal.getpalette()
    # Reserve multiple shades for the moving particles, so the background pixels retain an identical palette.
    palette=palette[:112*3]+list(rgb)*16
    pal.putpalette(palette+[0]*(768-len(palette)))
    frames=[]
    for i in range(N):
        t=i/N;layer=Image.new('RGBA',(W,H),(0,0,0,0));d=ImageDraw.Draw(layer)
        for x,y,phase,speed,rad in points:
            angle=2*math.pi*(t+phase); pulse=.5+.5*math.sin(angle)
            if kind=='rain':
                xx=x+5*math.sin(angle); yy=(y+t*80*speed)%H
                d.line((xx,yy,xx-3,yy+9),fill=(*rgb,100),width=1)
            elif kind=='snow':
                xx=x+6*math.sin(angle);yy=(y+t*28*speed)%H
                d.ellipse((xx-rad,yy-rad,xx+rad,yy+rad),fill=(*rgb,135+int(70*pulse)))
            elif kind=='bubbles':
                xx=x+5*math.sin(angle);yy=(y-t*46*speed)%H; rr=rad+1
                d.ellipse((xx-rr,yy-rr,xx+rr,yy+rr),outline=(*rgb,125+int(80*pulse)),width=1)
            elif kind=='wind':
                xx=(x+t*36*speed)%W; yy=y+3*math.sin(angle)
                d.line((xx-4,yy,xx+2,yy-1),fill=(*rgb,65+int(70*pulse)),width=1)
            elif kind=='water':
                xx=x+4*math.sin(angle); yy=y+1.6*math.sin(angle)
                d.line((xx-2,yy,xx+4,yy),fill=(*rgb,60+int(130*pulse)),width=1)
            else:
                xx=x+(8 if kind=='firefly' else 1.5)*math.sin(angle); yy=y+(7 if kind=='firefly' else 1)*math.cos(angle)
                rr=rad if kind!='stars' else 1
                d.ellipse((xx-rr-2,yy-rr-2,xx+rr+2,yy+rr+2),fill=(*rgb,int(25*pulse)))
                d.ellipse((xx-rr,yy-rr,xx+rr,yy+rr),fill=(*rgb,75+int(175*pulse)))
        frame=Image.alpha_composite(base.convert('RGBA'),layer).convert('RGB').quantize(palette=pal,dither=Image.Dither.NONE)
        frames.append(frame)
    return frames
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
