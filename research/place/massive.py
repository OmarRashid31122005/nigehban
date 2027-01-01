import json,re
R='../data/gh/massive-x/1.1/data/en-US.jsonl'
out={'train':[],'dev':[],'test':[]}
for l in open(R):
    d=json.loads(l); a=d['annot_utt']; slots=re.findall(r'\[(\w+) : ([^\]]+)\]',a)
    pl=[v.strip() for k,v in slots if k=='place_name']; other=[k+'='+v.strip() for k,v in slots if k!='place_name']
    out[d['partition']].append({'u':d['utt'],'places':pl,'other':other,'intent':d['intent']})
json.dump(out,open('massive.json','w'))
print({k:(len(v),sum(1 for x in v if x['places'])) for k,v in out.items()})
