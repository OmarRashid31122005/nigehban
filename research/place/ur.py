import json,re,collections
R='../data/gh/massive-x/1.1/data/ur-PK.jsonl'; out={'train':[],'dev':[],'test':[]}; c=collections.Counter()
for l in open(R):
    d=json.loads(l); slots=re.findall(r'\[(\w+) : ([^\]]+)\]',d['annot_utt']); pl=[v.strip() for k,v in slots if k=='place_name']; c.update(pl)
    out[d['partition']].append({'u':d['utt'],'places':pl,'other':[k+'='+v.strip() for k,v in slots if k!='place_name'],'id':d['id']})
json.dump(out,open('massive_ur.json','w'),ensure_ascii=False); print({k:(len(v),sum(1 for x in v if x['places'])) for k,v in out.items()}); print(c.most_common(120))
