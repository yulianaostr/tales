"""Compile the authored 100-story collection. No network or AI used at runtime."""
import json,re,sys
from pathlib import Path
from PIL import Image,ImageOps
root=Path(__file__).resolve().parents[1]
art={
'little-animals':'482c42ed','little-life':'5dac932b','nature':'963eb5c6','kindness':'ac00e733','magic':'c4103559','adventure':'de2b813e','mystery':'27fdb0da','science':'211e6268','worlds':'0d8786ce','grown':'47c26e86','coastal-train':'d781c638','autumn-letter':'ee40ba64'}
assets=root/'public/assets/collection';assets.mkdir(parents=True,exist_ok=True)
if len(sys.argv)>1:
 atlas=Path(sys.argv[1])
 for name,prefix in art.items():
  file=next(atlas.glob('exec-'+prefix+'*.png'));im=Image.open(file).convert('RGB');w,h=im.size
  rows=2 if name in ('coastal-train','autumn-letter') else 5
  for i in range(rows*2):
   row,col=divmod(i,2);box=(round(col*w/2)+2,round(row*h/rows)+2,round((col+1)*w/2)-2,round((row+1)*h/rows)-2)
   tile=im.crop(box);tile.thumbnail((720 if rows==2 else 512,540 if rows==2 else 320),Image.Resampling.LANCZOS)
   tile.save(assets/f'{name}-{i+1}.webp',quality=78,method=5)
stories=[]
chapter_names=['Начало','Что произошло дальше','Новый день']
for line in (root/'content/collection.txt').read_text().splitlines():
 if not line: continue
 if line.startswith('@'):
  group,age,collection=line[1:].split('|');i=0;continue
 i+=1;title,category,body=line.split('|',2);parts=body.split('~');cover=f'assets/collection/{group}-{i}.webp';long=group=='grown' and i in (1,7)
 dedicated='coastal-train' if i==1 else 'autumn-letter'
 frames=[{'title':f'Глава {j+1}' if long else '', 'text':text, 'image':f'assets/collection/{dedicated}-{min(4,1+j*4//len(parts))}.webp' if long else cover} for j,text in enumerate(parts)]
 minutes=max(1,round(sum(len(x.split()) for x in parts)/(80 if group=='grown' else 70)))
 stories.append({'id':f'new-{group}-{i}', 'title':title,'category':category,'age':age,'collection':collection,'newCollection':True,'long':True,'minutes':minutes,'cover':cover,'frames':frames})
assert len(stories)==100 and len({s['id'] for s in stories})==100
(root/'public/new-stories.js').write_text('const newStories='+json.dumps(stories,ensure_ascii=False,separators=(',',':'))+';\n')
print('Stories:',len(stories),'reading times:',[(s['title'],s['minutes']) for s in stories if s['minutes']>5])
