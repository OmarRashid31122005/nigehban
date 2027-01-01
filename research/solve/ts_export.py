import pandas as pd,numpy as np,json; from sklearn.linear_model import LogisticRegression; from sklearn.metrics import roc_auc_score
q=pd.read_pickle('out/ts_feat.pkl'); X=np.column_stack([q.mag-7,np.log1p(q.depth.clip(0,700)/10),np.maximum(0,q.depth-50)/50,q.s30,np.minimum(q.deep,150)/50]); out={}
for y in ('ts','big'): m=LogisticRegression(C=3,max_iter=5000).fit(X,q[y]); out[y]=[round(float(v),4) for v in (*m.coef_[0],m.intercept_[0])]; p=m.predict_proba(X)[:,1]; print(y,len(q),q[y].sum(),round(p.sum(),1),round(roc_auc_score(q[y],p),3),out[y])
json.dump(out,open('out/tsprob.json','w')); print(q[['mag','depth','s30','deep','ts','big']].sample(3,random_state=1))
