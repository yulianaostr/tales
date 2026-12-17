"""Compile the released books and series plan. Only actual manuscripts are published."""
from pathlib import Path
from PIL import Image
import sys,json
root=Path(__file__).resolve().parents[1]
plan=json.loads((root/'content/series-plan.json').read_text())
art={'star-cartographers':'deb17ed1','dragon-winds':'cc0be9a1','cubic-grove':'b28b1851','living-archipelago':'2f80284d','impossible-maps':'d73b42ed'}
out=root/'public/assets/series';out.mkdir(exist_ok=True,parents=True)
if len(sys.argv)>1:
 atlas=Path(sys.argv[1])
 for key,prefix in art.items():
  file=next(atlas.glob('exec-'+prefix+'*.png'));im=Image.open(file).convert('RGB');w,h=im.size
  for i in range(4):
   row,col=divmod(i,2);tile=im.crop((round(col*w/2)+3,round(row*h/2)+3,round((col+1)*w/2)-3,round((row+1)*h/2)-3));tile.thumbnail((720,540),Image.Resampling.LANCZOS);tile.save(out/f'{key}-1-{i+1}.webp',quality=78,method=5)
books=[]
for volume, filename in enumerate(['series-first.txt','series-second.txt'],1):
 source=root/'content'/filename
 if not source.exists(): continue
 for chunk in source.read_text().split('@')[1:]:
  key,*lines=chunk.strip().splitlines();ser=next(x for x in plan if x['id']==key);parts=[l.split('|',1) for l in lines if l]
  minutes=round(sum(len(text.split()) for title,text in parts)/75)
  frames=[{'title':title,'text':text,'image':f'assets/series/{key}-{volume}-{min(4,1+i*4//len(parts))}.webp'} for i,(title,text) in enumerate(parts)]
  assert all((root/'public'/f['image']).exists() for f in frames)
  books.append({'id':f'series-{key}-{volume}','seriesId':key,'volume':volume,'title':ser['titles'][volume-1],'category':ser['category'],'age':ser['age'],'long':True,'teen':True,'minutes':minutes,'cover':frames[0]['image'],'frames':frames})
for s in plan:s['cover']=next(b['cover'] for b in books if b['seriesId']==s['id'])
assert all(len(p['titles'])==20 for p in plan) and len({b['id'] for b in books})==len(books) and sum(b['volume']==1 for b in books)==5
(root/'public/series-data.js').write_text('const seriesPlan='+json.dumps(plan,ensure_ascii=False,separators=(',',':'))+';\nconst seriesStories='+json.dumps(books,ensure_ascii=False,separators=(',',':'))+';\n')
print([(b['title'],b['minutes']) for b in books])
