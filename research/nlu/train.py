import sys,numpy as np,scipy.sparse as sp,time,warnings; warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression,SGDClassifier; from sklearn.naive_bayes import MultinomialNB
def load(n):
    src,y,I,J=[],[],[],[]
    for k,l in enumerate(open(f'd_{n}.txt')): a,b,c=l.rstrip('\n').split('\t'); src.append(a); y.append(b); f=[int(v) for v in c.split()]; I+= [k]*len(f); J+=f
    X=sp.csr_matrix((np.ones(len(I),np.float32),(I,J)),shape=(len(src),1<<15)); n_=np.sqrt(np.maximum(1,np.asarray(X.sum(1)).ravel())); return sp.diags(1/n_)@X,np.array(y),np.array(src)
def evalm(P,cl,y,src,lab):
    p=cl[P.argmax(1)]; o=[]
    for s,nm in(('held','held-out 159'),('men-test','MASSIVE en'),('mur-test','MASSIVE ur'),('clinc-test','CLINC'),('rcom-test','Roman chatter'),('held2-test','held-out 2'),('held3-test','tools 3'),('held4-test','tools 4'),('held5-test','tools 5'),('held6-test','tools 6')):
        k=src==s; 
        if not k.any(): continue
        if s in('men-test','mur-test','clinc-test'): a=y[k]!='unknown'; o.append(f'{nm} known {np.mean(p[k][a]==y[k][a]):.3f} rejects {np.mean(p[k][~a]=="unknown"):.3f}')
        else: o.append(f'{nm} {np.mean(p[k]==y[k]):.3f}')
    print(f'{lab:34s}',' | '.join(o),flush=True)
if __name__=='__main__':
    for n in('words','chars','nokel','full'):
        X,y,src=load(n); tr=~np.char.endswith(src.astype(str),'-test')&(src!='held'); w=np.where(np.isin(src,['men','mur','clinc','rcom']),1.0,1.0)
        t=time.time(); m=SGDClassifier(loss='log_loss',alpha=3e-6,max_iter=12,class_weight='balanced',random_state=0,n_jobs=2).fit(X[tr],y[tr]); evalm(m.decision_function(X),m.classes_,y,src,f'{n} logistic (sgd) {time.time()-t:.0f}s')
        if n=='full':
            for s,lab in(('mur','without MASSIVE Urdu'),('seed','without my sentences')):
                t2=tr&(src!=s)&((src!='typo')|(s!='seed')); m=SGDClassifier(loss='log_loss',alpha=3e-6,max_iter=12,class_weight='balanced',random_state=0).fit(X[t2],y[t2]); evalm(m.decision_function(X),m.classes_,y,src,'  full '+lab)
            m=MultinomialNB(alpha=.05).fit(X[tr],y[tr]); evalm(m.predict_log_proba(X),m.classes_,y,src,'  naive Bayes')
