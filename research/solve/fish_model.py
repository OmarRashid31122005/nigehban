import numpy as np,pickle; from sklearn.linear_model import LogisticRegression; from sklearn.ensemble import RandomForestClassifier,GradientBoostingClassifier,HistGradientBoostingClassifier; from sklearn.metrics import roc_auc_score; from sklearn.model_selection import GroupKFold; from sklearn.preprocessing import StandardScaler; from sklearn.pipeline import make_pipeline
A,G,S,K=pickle.load(open('out/fish.pkl','rb')); X=A[:,:15]; y=A[:,17].astype(int); w=1/np.bincount(np.unique(G,return_inverse=True)[1])[np.unique(G,return_inverse=True)[1]]**.5
print({s:(int((S==s).sum()),len(set(G[S==s])),round(y[S==s].mean(),2)) for s in set(S)})
def bal(p,y): t=p>=.5; return (t[y==1].mean()+1-t[y==0].mean())/2
def rule(X): return ((X[:,0]>.7)&(X[:,0]<5.5)).astype(float) # slow but not stopped
mods={'slow speed rule':None,'logistic':lambda:make_pipeline(StandardScaler(),LogisticRegression(C=1,max_iter=2000)),'forest':lambda:RandomForestClassifier(200,min_samples_leaf=60,max_features=.4,n_jobs=2,random_state=1),'boosting':lambda:HistGradientBoostingClassifier(max_iter=150,learning_rate=.08,max_leaf_nodes=12,min_samples_leaf=200,l2_regularization=5,random_state=1),'small boosting':lambda:HistGradientBoostingClassifier(max_iter=40,learning_rate=.15,max_leaf_nodes=8,min_samples_leaf=300,l2_regularization=5,random_state=1)}
P={k:np.zeros(len(y)) for k in mods}
for tr,te in GroupKFold(5).split(X,y,G):
    for k,f in mods.items():
        if f is None: P[k][te]=rule(X[te]); continue
        m=f(); m.fit(X[tr],y[tr],**({'logisticregression__sample_weight':w[tr]} if k=='logistic' else {'sample_weight':w[tr]})); P[k][te]=m.predict_proba(X[te])[:,1]
for k,p in P.items(): print(f'{k:16s} AUC {roc_auc_score(y,p):.3f}  balanced accuracy {bal(p,y):.3f}  ', '  '.join(f'{g[:12]} {bal(p[K==g],y[K==g]):.2f}' for g in ('Drifting_longlines','Trawlers','Purse_seines','Fixed_gear','Trollers','Pole_and_line')))
