# Will this earthquake make a tsunami? Fitted on 2000-2014, tested once on 2015 to Jan 2024.
import pandas as pd, numpy as np, warnings; warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression; from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier; from sklearn.metrics import roc_auc_score, brier_score_loss, average_precision_score
q=pd.read_pickle('out/ts_quakes.pkl'); sea=np.load('out/sea5.npy'); ny,nx=sea.shape
def feat(la,lo):
    r=int(round((72-la)*12)); k=int(round((lo+180)*12))%nx
    if r<0 or r>=ny: return 0,0,400,0
    c=sea[r,k]; depth=(c*c/9.81); out=[]
    # share of sea within 30 and 100 km, and distance to water deeper than 200 m
    w=14; rr=np.arange(max(0,r-w),min(ny,r+w+1)); kk=np.arange(k-int(w/max(.25,np.cos(np.radians(la)))),k+int(w/max(.25,np.cos(np.radians(la))))+1)%nx
    B=sea[np.ix_(rr,kk)]; la2=72-rr/12; dy=(la2-la)*111; dlo=((kk/12-180-lo+180)%360-180)*111*np.cos(np.radians(la)); D=np.hypot(dy[:,None],dlo[None,:]); dp=B.astype(float)**2/9.81
    s30=(B[D<=30]>0).mean() if (D<=30).any() else 0; s100=(B[D<=100]>0).mean(); m=D[dp>200]; near=m.min() if len(m) else 150; mean=dp[D<=30].mean() if (D<=30).any() else 0
    return s30,s100,near,mean
F=np.array([feat(a,b) for a,b in zip(q.latitude,q.longitude)]); q['s30'],q['s100'],q['deep'],q['wat']=F.T; q['yr']=q.t.dt.year; q['big']=(q.h>=0.5).astype(int); q['one']=(q.h>=1).astype(int)
print('h>=0.5:',q.big.sum(),'h>=1:',q.one.sum()); q.to_pickle('out/ts_feat.pkl')
def X(q): 
    m=q.mag.values; d=q.depth.values.clip(0,700); return np.column_stack([m-7,np.maximum(0,m-7),np.maximum(0,m-7.8),np.log1p(d/10),np.maximum(0,d-50)/50,q.s30,q.s100,np.minimum(q.deep,150)/50,np.sqrt(q.wat.values)/60,(m-7)*q.s30.values])
tr=q.yr<=2014; te=~tr; print('train',tr.sum(),'test',te.sum(),'tsunamis in test',q[te].ts.sum(),'0.5 m+',q[te].big.sum(),'1 m+',q[te].one.sum())
rule=((q.mag>=7)&(q.depth<100)&(q.s30>0.2)).astype(float)
for y in ('ts','big'):
    Y=q[y].values; base=Y[tr].mean(); res={}
    res['rate by size']=np.array([Y[tr&(abs(q.mag-m)<=.25)].mean() for m in q.mag]); 
    res['logistic, all']=LogisticRegression(C=1,max_iter=5000).fit(X(q)[tr],Y[tr]).predict_proba(X(q))[:,1]
    res['logistic, small']=LogisticRegression(C=3,max_iter=5000).fit(X(q)[tr][:,[0,3,4,5,7]],Y[tr]).predict_proba(X(q)[:,[0,3,4,5,7]])[:,1]
    G=np.column_stack([q.mag,q.depth,q.s30,q.s100,q.deep,q.wat,q.latitude,q.longitude]); res['boosting']=np.mean([HistGradientBoostingClassifier(max_iter=80,learning_rate=.05,max_leaf_nodes=6,min_samples_leaf=20,random_state=s).fit(G[tr],Y[tr]).predict_proba(G)[:,1] for s in range(5)],0)
    res['forest']=RandomForestClassifier(500,min_samples_leaf=5,random_state=1,n_jobs=2).fit(G[tr],Y[tr]).predict_proba(G)[:,1]
    print('==',y,'happened in test',Y[te].sum())
    for k,p in res.items(): print(f'  {k:16s} Brier {brier_score_loss(Y[te],p[te]):.4f}  AUC {roc_auc_score(Y[te],p[te]):.3f}  AP {average_precision_score(Y[te],p[te]):.3f}  expected {p[te].sum():.1f}')
    r=rule[te].values; print('  fixed rule M7+, under 100 km, at sea: flagged',int(r.sum()),'right',int((r*Y[te]).sum()),'missed',int(((1-r)*Y[te]).sum()))
