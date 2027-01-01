import numpy as np,pickle,json; from sklearn.ensemble import HistGradientBoostingClassifier
A,G,S,K=pickle.load(open('out/fish.pkl','rb')); Z=np.load('out/fish_neg.npz'); N=Z['N']; X=A[:,:15]; y=A[:,17].astype(int); u=np.unique(G,return_inverse=True)[1]; w=1/np.bincount(u)[u]**.5
XX=np.vstack([X,N[:,:15]]).astype(np.float64); yy=np.r_[y,np.zeros(len(N),int)]; ww=np.r_[w,np.full(len(N),.3*w.sum()/len(N))]
m=HistGradientBoostingClassifier(max_iter=60,learning_rate=.12,max_leaf_nodes=8,min_samples_leaf=300,l2_regularization=5,random_state=1).fit(XX,yy,sample_weight=ww)
T=[]
for it in m._predictors:
    n=it[0].nodes; T.append([[round(float(a['value']),5)] if a['is_leaf'] else [int(a['feature_idx']),float('%.8g'%(a['num_threshold']+1e-6*max(1,abs(a['num_threshold'])))),int(a['left']),int(a['right']),int(a['missing_go_to_left'])] for a in n])
b=float(m._baseline_prediction.ravel()[0]); json.dump(dict(base=b,trees=T),open('out/fishing.json','w'),separators=(',',':')); import os; print('KB',os.path.getsize('out/fishing.json')/1e3)
rng=np.random.default_rng(4); i=rng.choice(len(XX),300,replace=False); json.dump(dict(x=[[None if not np.isfinite(v) else float(v) for v in r] for r in XX[i]],p=[round(float(p),5) for p in m.predict_proba(XX[i])[:,1]]),open('out/fishing_ref.json','w'))
