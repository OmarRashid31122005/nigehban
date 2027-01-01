import json,re,sys,numpy as np,pandas as pd,random,hashlib; from scam_norm import norm,key
from sklearn.linear_model import LogisticRegression,SGDClassifier; from sklearn.metrics import roc_auc_score,f1_score; import scipy.sparse as sp
N=1<<15
def h(s):
    x=2166136261
    for c in s: x^=ord(c)&0xffff; x=(x*16777619)&0xffffffff
    return x%N
def feats(n,grams=True):
    w=n.split()[:70]; f=set(); 
    for i,a in enumerate(w):
        f.add(h('w'+a)); 
        if i: f.add(h('b'+w[i-1]+' '+a))
        if grams and len(a)>3 and not a.endswith('tok'):
            q='^'+a+'$'; f.update(h('c'+q[j:j+4]) for j in range(len(q)-3))
    return f
def mat(T,grams=True):
    r,c,v=[],[],[]
    for i,t in enumerate(T):
        f=feats(t,grams); z=1/np.sqrt(len(f) or 1); r+=[i]*len(f); c+=list(f); v+=[z]*len(f)
    return sp.csr_matrix((v,(r,c)),shape=(len(T),N))
R=json.load(open('out/scam.json')); I='../data/g2/insharah/data/processed/scamshield_'
def sh(n): d=pd.read_csv(I+n+'.csv'); return [(norm(t),1 if l=='Scam' else 0,'pak-'+n,g,'' if isinstance(s,float) else s,'',str(r)) for t,l,g,s,r in zip(d.text,d.label,d.language,d.scam_type,d.group)]
PT,PE,PH=sh('train'),sh('test'),sh('hard_test')
def bucket(g): return int(hashlib.md5(' '.join(sorted(set(g.split()),key=lambda w:(-len(w),w))[:4]).encode()).hexdigest(),16)%4 # near copies fall on the same side
tr=[x for x in R if (bucket(x[6])!=0 if x[2]!='massive' else x[5]!='test')]+PT; te=[x for x in R if (bucket(x[6])==0 if x[2]!='massive' else x[5]=='test')]; random.seed(3); random.shuffle(tr); print('train',len(tr),'test',len(te),'Pakistan test',len(PE),'other authors',len(PH))
W={'imc':1,'sms-smishing':2,'sms-spam':1,'roman':2,'pak-train':6,'comment':.7,'massive':.5,'clinc':.5,'sms-ham':2}
wt=np.array([W[x[2]] for x in tr]); y=np.array([x[1] for x in tr])
def report(nm,f):
    s=f([x[0] for x in te]); g=lambda src,l: np.array([a>=0 for a,x in zip(s,te) if x[2]==src and x[1]==l]); L={}
    for x,a in zip(te,s):
        if x[2]=='imc': L.setdefault(x[3],[]).append(a>=0)
    print(f'{nm:20s} scams found: reported texts {100*g("imc",1).mean():.1f}% (English {100*np.mean(L["English"]):.1f}, Spanish {100*np.mean(L["Spanish"]):.1f}, Hindi {100*np.mean(L.get("Hindi",[0])):.0f}), smishing {100*g("sms-smishing",1).mean():.1f}%, Roman Urdu {100*g("roman",1).mean():.0f}% | false alarms: chats {100*g("sms-ham",0).mean():.2f}%, requests {100*g("massive",0).mean():.2f}%, comments {100*g("comment",0).mean():.2f}%, real Roman Urdu bank texts {100*g("roman",0).mean():.0f}%')
    for q,D in (('Pakistan set',PE),):
        a=f([x[0] for x in D]); b=np.array([x[1] for x in D]); print(f'     {q}: found {100*(a[b==1]>=0).mean():.1f}%, false alarms {100*(a[b==0]>=0).mean():.1f}%, AUC {roc_auc_score(b,a):.3f}, F1 {f1_score(b,a>=0):.3f}')
if __name__=='__main__':
    from sklearn.naive_bayes import MultinomialNB
    X=mat([x[0] for x in tr]); Xw=mat([x[0] for x in tr],False); nb=MultinomialNB(alpha=.2).fit((Xw>0).astype(float),y,sample_weight=wt); report('naive Bayes',lambda T:(lambda p:p[:,1]-p[:,0])(nb.predict_log_proba((mat(T,False)>0).astype(float))))
    for C in (3,10): m=LogisticRegression(C=C,max_iter=400,solver='liblinear').fit(Xw,y,sample_weight=wt); report(f'logistic words C{C}',lambda T:m.decision_function(mat(T,False)))
    for C in (3,10,30): m2=LogisticRegression(C=C,max_iter=400,solver='liblinear').fit(X,y,sample_weight=wt); report(f'words+letters C{C}',lambda T:m2.decision_function(mat(T)))
