import numpy as np,json,glob; src=open('fish_data.py').read(); exec(src[:src.index("for f in sorted(glob")])
out=[]; fs=sorted(glob.glob('../data/g2/training-data/data/labeled/*.npz'))
for f in fs[::3]:
    d=np.load(f)['x']; m=np.unique(d['mmsi'])[0]; x=d[d['mmsi']==m]; o=np.argsort(x['timestamp'],kind='stable'); x=x[o]; u,i=np.unique((x['timestamp']//300).astype(np.int64),return_index=True); x=x[i]; x=x[np.isfinite(x['lat'])&np.isfinite(x['speed'])&np.isfinite(x['course'])]; cut=np.r_[0,np.where(np.diff(x['timestamp'])>5400)[0]+1,len(x)]
    for a,e in list(zip(cut,cut[1:])):
        if e-a>=60: z=x[a:a+60]; F=feats(z['timestamp'],z['lat'],z['lon'],np.clip(z['speed'],0,40),z['course']); out.append(dict(tr=[[float(v) for v in r] for r in np.c_[z['timestamp'],z['lat'],z['lon'],np.clip(z['speed'],0,40),z['course']]],F=[float(v) for v in F[59][:17]])); break
json.dump(out,open('out/fish_feat_ref.json','w')); print(len(out))
