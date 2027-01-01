import sys; sys.path.insert(0,'.'); from loss_model import *; import warnings; warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression; from sklearn.ensemble import HistGradientBoostingClassifier,RandomForestClassifier; from sklearn.pipeline import make_pipeline; from sklearn.preprocessing import StandardScaler; from sklearn.model_selection import cross_val_predict,StratifiedKFold
yr=pd.to_datetime(ev.time,utc=True,format='ISO8601').dt.year.values; tr=yr<=2011; te=yr>=2012; dth=ev.deaths.values; M=ev.mag.values; Z=ev.depth.fillna(10).values
L=lambda v,a=1: np.log10(np.maximum(v,0)+a)
F={}
D15,e15,m15=run(15000); F['15k']=(run(15000,sc15,.7)[0],e15,m15)
for near in(0,.7): D,_,_=run(1000,sc1,.7,near); _,e,m=run(1000,sc1,0,near); F[f'1k near{near}']=(D,e,m)
vul=np.zeros(len(ev)); k1=T.query(q)[1]; vul=np.log10(Phi(np.log(8/TH[k1])/BE[k1])+1e-6)
sev=np.clip((M-4.5)*9,0,30)+np.where(m15>=4,np.clip((m15-4)*9,0,36),0)+np.where(e15[:,1]>0,np.clip((np.log10(np.maximum(e15[:,1],1))-4)*9,0,22),0)
sets={}
for n,(D,e,m) in F.items():
    sets[n+' M,D']=np.c_[M,L(D,.01)]; sets[n+' M,D,mmi']=np.c_[M,L(D,.01),m]; sets[n+' M,D,mmi,exp']=np.c_[M,L(D,.01),m,L(e[:,0],100),L(e[:,1],100)]; sets[n+' M,mmi,exp,vul']=np.c_[M,m,L(e[:,0],100),L(e[:,1],100),L(e[:,2],100),vul]; sets[n+' all']=np.c_[M,L(D,.01),m,L(e[:,0],100),L(e[:,1],100),L(e[:,2],100),vul,np.log(Z+10)]
sets['severity']=sev[:,None]; sets['severity+vul']=np.c_[sev,vul]
if __name__=='__main__':
    kf=StratifiedKFold(5,shuffle=True,random_state=0)
    for n,X in sets.items():
        o=[]
        for t in(1,10,100):
            y=(dth[tr]>=t).astype(int); p=cross_val_predict(make_pipeline(StandardScaler(),LogisticRegression(C=.3,max_iter=500)),X[tr],y,cv=kf,method='predict_proba')[:,1]; o.append(f'{-(y*np.log(p)+(1-y)*np.log(1-p)).sum():6.1f} {roc_auc_score(y,p):.3f} {average_precision_score(y,p):.3f}')
        print(f'{n:26s} logloss-sum, AUC, AP:  '+' | '.join(o))
    X=sets['1k near0 all']
    for nm,m in(('boosting',HistGradientBoostingClassifier(max_depth=3,learning_rate=.04,max_iter=120,min_samples_leaf=40,random_state=0)),('forest',RandomForestClassifier(500,min_samples_leaf=8,n_jobs=-1,random_state=0))):
        o=[]
        for t in(1,10,100):
            y=(dth[tr]>=t).astype(int); p=np.clip(cross_val_predict(m,X[tr],y,cv=kf,method='predict_proba')[:,1],1e-5,1-1e-5); o.append(f'{-(y*np.log(p)+(1-y)*np.log(1-p)).sum():6.1f} {roc_auc_score(y,p):.3f} {average_precision_score(y,p):.3f}')
        print(f'{nm:26s} logloss-sum, AUC, AP:  '+' | '.join(o))
