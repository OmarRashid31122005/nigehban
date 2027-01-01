# Shipping models: scam message (all training data except the 320 messages by other authors) and scam link. 8-bit weights, one file.
import json,struct,random,numpy as np; from scam_model import *; from scam_flags import flags,K,F; import link_model as LM; from link_data import host,side
def FL(T): return sp.csr_matrix(np.array([flags(t,t) for t in T],float)*.6)
def XF(T): return sp.hstack([mat(T),FL(T)]).tocsr()
D=tr+te+PE; W2=dict(W,**{'pak-test':6}); m=LogisticRegression(C=3,max_iter=600,solver='liblinear').fit(XF([x[0] for x in D]),[x[1] for x in D],sample_weight=[W2[x[2]] for x in D])
def pack(coef,n): # letters part in 8 bits, flags kept as numbers
    a=coef[:n]; s=np.quantile(abs(a),.9999)/127; q=np.clip(np.round(a/s),-127,127).astype(np.int8); return q,float(s)
q1,s1=pack(m.coef_[0],N); qa=np.r_[q1*s1,m.coef_[0][N:]]; b=np.array([x[1] for x in PH]); XH=XF([x[0] for x in PH]); a=XH@qa+m.intercept_[0]; a0=m.decision_function(XH)
from sklearn.metrics import roc_auc_score,f1_score
for nm,z in (('full',a0),('8 bit',a)): print(nm,'hard set found %.1f%% false %.1f%% AUC %.3f F1 %.3f | >=2.5 found %.0f%% false %.1f%%'%(100*(z[b==1]>=0).mean(),100*(z[b==0]>=0).mean(),roc_auc_score(b,z),f1_score(b,z>=0),100*(z[b==1]>=2.5).mean(),100*(z[b==0]>=2.5).mean()))
R=json.load(open('out/links.json')); random.seed(2); random.shuffle(R); w={'domain':1,'link':1.2,'top':1,'url':1,'list':2}
XL=LM.mat([x[0] for x in R]); ml=LogisticRegression(C=1,max_iter=500,solver='liblinear').fit(XL,[x[1] for x in R],sample_weight=[w[x[2]] for x in R]); q2,s2=pack(ml.coef_[0],LM.N)
head=dict(v=1,scam=dict(n=N,scale=s1,bias=float(m.intercept_[0]),flags=dict(zip(K,[round(float(x)*.6,4) for x in m.coef_[0][N:]])),patterns=F),link=dict(n=LM.N,scale=s2,bias=float(ml.intercept_[0]),keys=dict(zip(LM.KEYS,[round(float(x)*.4,4) for x in ml.coef_[0][LM.N:]])),brands=LM.BR,words=LM.WORDS,free=sorted(LM.FREE),multi=sorted(__import__('link_data').MULTI),t1=1.09,t5=-.38))
h=json.dumps(head,ensure_ascii=False).encode(); h+=b' '*((4-(len(h)+4)%4)%4); open('out/guard.bin','wb').write(struct.pack('<I',len(h))+h+q1.tobytes()+q2.tobytes()); print('guard.bin',len(h)+4+2*N)
# reference answers for the JavaScript parity test
rng=random.Random(9); S=rng.sample([x[0] for x in D],250)+[x[0] for x in PH]; json.dump([[t,round(float(z),4)] for t,z in zip(S,XF(S)@qa+m.intercept_[0])],open('out/guard_ref_text.json','w'),ensure_ascii=False)
import pandas as pd; raw=[t for n in ('test','hard_test') for t in pd.read_csv(I+n+'.csv').text]; json.dump([[t,norm(t)] for t in raw],open('out/guard_ref_norm.json','w'),ensure_ascii=False)
U=[x[0] for x in rng.sample(R,400)]; ql=np.r_[q2*s2,ml.coef_[0][LM.N:]]; json.dump([[u,round(float(z),4)] for u,z in zip(U,LM.mat(U)@ql+ml.intercept_[0])],open('out/guard_ref_link.json','w'),ensure_ascii=False)
