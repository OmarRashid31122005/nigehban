from export import *; import json,re
X0,y,src=load('full'); T=json.load(open('texts.json')); X=fold(X0,1<<14); tr=~np.char.endswith(src.astype(str),'-test')&(src!='held')
nat=np.array([int(re.sub(r'\D','',s)) if s.startswith('nat') else 0 for s in src]); first=np.array([s.startswith('natfirst') for s in src]); out=[]
def dump(m,idx,tag):
    D=m.decision_function(X[idx])
    for i,d in zip(idx,D):
        o=np.argsort(-d)[:10]; out.append([tag,T[i],y[i],[[m.classes_[k],round(float(d[k]),3)] for k in o]])
for f in range(4):
    te=(nat>0)&(nat%4==f); m=SGDClassifier(loss='log_loss',alpha=1e-6,max_iter=12,class_weight='balanced',random_state=0,average=True,n_jobs=2).fit(X[tr&~te],y[tr&~te]); k=te&first; print(f, k.sum(), np.mean(m.predict(X[k])==y[k]),flush=True); dump(m,np.where(k)[0],'nat')
    if f==0:
        for s in('held','held2-test','held7-test'):
            if (src==s).any(): dump(m,np.where(src==s)[0],s)
        idx=np.where(np.isin(src,['men-test','mur-test','clinc-test','rcom-test'])&(y=='unknown'))[0][::8]; dump(m,idx,'chat')
        idx=np.where(np.isin(src,['men-test','mur-test','clinc-test'])&(y!='unknown'))[0][::2]; dump(m,idx,'known')
json.dump(out,open('cv.json','w'))
