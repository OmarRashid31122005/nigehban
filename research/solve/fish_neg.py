import numpy as np,pickle; import importlib.util,sys
src=open('fish_data.py').read(); exec(src[:src.index("for f in sorted(glob")]) # the feature function only
from sklearn.ensemble import HistGradientBoostingClassifier; from sklearn.metrics import roc_auc_score; from sklearn.model_selection import GroupKFold
D=np.load('../out/dma.npy'); print('min',D.min(0),'max',D.max(0)); la,lo=(D[:,1],D[:,2]) if D[:,1].max()>2 else (55.5+D[:,1]*2.5,10.3+D[:,2]*2.7); sp=D[:,3] if D[:,3].max()>2 else D[:,3]*30; co=D[:,4] if D[:,4].max()>2 else D[:,4]*360; print('lat',la.min(),la.max(),'speed',np.quantile(sp,[.05,.5,.95]))
N=[]; NG=[]; c=np.r_[0,np.where(np.diff(D[:,0])!=0)[0]+1,len(D)]
for a,e in zip(c,c[1:]):
    if e-a<10: continue
    F=feats(D[a:e,5],la[a:e],lo[a:e],sp[a:e],co[a:e]); k=(F[:,15]>=4)&(F[:,16]>=.75); N.append(F[k]); NG+=[int(D[a,6])]*k.sum()
N=np.vstack(N); NG=np.array(NG); print('merchant points',len(N),'ships',len(set(NG)))
A,G,S,K=pickle.load(open('out/fish.pkl','rb')); X=A[:,:15]; y=A[:,17].astype(int); u=np.unique(G,return_inverse=True)[1]; w=1/np.bincount(u)[u]**.5
ids=np.array(sorted(set(NG))); rng=np.random.default_rng(3); half=set(rng.permutation(ids)[:len(ids)//2]); nt=np.array([g in half for g in NG])
def fit(X,y,w): return HistGradientBoostingClassifier(max_iter=60,learning_rate=.12,max_leaf_nodes=8,min_samples_leaf=300,l2_regularization=5,random_state=1).fit(X,y,sample_weight=w)
def report(nm,extra):
    P=np.zeros(len(y)); fn=[]
    for tr,te in GroupKFold(5).split(X,y,G):
        if extra: m=fit(np.vstack([X[tr],N[nt][:,:15]]),np.r_[y[tr],np.zeros(nt.sum(),int)],np.r_[w[tr],np.full(nt.sum(),extra*w[tr].sum()/nt.sum())])
        else: m=fit(X[tr],y[tr],w[tr])
        P[te]=m.predict_proba(X[te])[:,1]; fn.append(m.predict_proba(N[~nt][:,:15])[:,1])
    f=np.mean(fn,0)
    for t in (.5,.7,.8): print(f'  {nm:26s} threshold {t}: fishing found {(P[y==1]>=t).mean():.3f}, fishing boats not fishing but flagged {(P[y==0]>=t).mean():.3f}, unseen merchant ships flagged {(f>=t).mean():.4f} of the time')
    print('    AUC',round(roc_auc_score(y,P),3)); return P
print('slow rule on merchant ships',((N[:,0]>.7)&(N[:,0]<5.5)).mean()); report('fishing data only',0); P=report('with merchant negatives',.3)
np.savez('out/fish_neg.npz',N=N,NG=NG,nt=nt)
