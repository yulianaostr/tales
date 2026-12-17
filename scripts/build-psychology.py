"""Compile manuscripts for the psychology and growth collection."""
from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
manuscripts=json.loads((root/'content/psychology-stories.json').read_text())
stories=[]
for item in manuscripts:
    key=item['id']
    frames=[{'title':title,'text':body,'image':f'assets/psychology/{key}-{i+1}.webp'} for i,(title,body) in enumerate(item['chapters'])]
    assert len(frames)==4 and all((root/'public'/f['image']).exists() for f in frames)
    words=sum(len(f['text'].split()) for f in frames)
    stories.append(dict(id='psychology-'+key,title=item['title'],age=item['age'],category='Психология и рост',theme=item['theme'],long=True,minutes=round(words/75),cover=frames[0]['image'],frames=frames,discussion=item['discussion']))
(root/'public/psychology-stories.js').write_text('const psychologyStories='+json.dumps(stories,ensure_ascii=False,separators=(',',':'))+';\n')
print([(s['title'],s['minutes']) for s in stories])
