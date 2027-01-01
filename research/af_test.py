# ONE-TIME TEST. Structure and all choices were fixed on 2000-2016. Fit 2002-2016, test 2017-2023.
import sys; sys.path.insert(0,'.'); from af_lib import *; import warnings; warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression; from sklearn.ensemble import RandomForestClassifier, HistGradientBoostingClassifier
from sklearn.pipeline import make_pipeline; from sklearn.preprocessing import StandardScaler; from sklearn.metrics import roc_auc_score
FINAL=len(sys.argv)>1 and sys.argv[1]=='deploy'
h,hz,_=pickle.load(open('out/af_final_fit.pkl','rb')); tr=(t>=Y0(2002))&(t<(Y0(2030) if FINAL else Y0(2017)))&(t<=D['tmax']-37.5)
# simplified: cm=0, kb=1 (they added nothing on the training years)
_EP=EP
def EP2(x): return _EP(np.r_[x,0.0,30.0])
import af_lib
def obj(x,S,T): return nllj(np.r_[x,0.0,30.0],tr,S,T)
x=pickle.load(open('out/af_final_fit.pkl','rb'))[2][:12]
for _ in range(4): S,T=loclearn(EP2(x),h,hz); x=minimize(obj,x,args=(S,T),method='Powell',options=dict(maxiter=40,ftol=1e-7)).x
P=EP2(x); S,T=loclearn(P,h,hz); mu=pr(P)*(P['ur']+S)/(P['ur']+T); rr=rdis(P); c=P['c']; p_=P['p']
bm=np.concatenate([q['am'][(q['am']>=4.95)&(q['dt']>0.3)] for q,f in zip(R,tr) if f]); b=np.log10(np.e)/(bm.mean()-4.95)
nb0=lambda e,r_,ex: 1-np.exp(-ex)*(r_/(r_+e))**r_
def seen(mm,a,b_): return np.array([((q['am']>=mm-.05)&(q['dt']>a[i])&(q['dt']<=b_)).sum() for i,q in enumerate(R)])
def ours(mm,t0,K):
    a=np.minimum(tc,t0); n0=seen(5,a,t0); E0=np.where(t0>a,G(a,max(t0,1e-9),p_,c),0)
    return nb0((rr+n0)/(rr+mu*E0)*mu*G(t0,t0+7,p_,c)*10**(-b*(mm-5))*(1+10*t0)**-K, rr+n0, BG*7*10**(-b*(mm-5))),n0
def ll(K):
    v=0
    for mm in(5,5.5,6):
        for t0 in(0,.25,1,3,7):
            p,_=ours(mm,t0,K); p=np.clip(p,1e-5,1-1e-5); y=seen(mm,np.full(len(M),float(t0)),t0+7)>0; v-=(y*np.log(p)+(1-y)*np.log(1-p))[tr].sum()
    return v
K=min(np.arange(0,.31,.02),key=ll); print('parameters',{k:np.round(v,3) for k,v in P.items()},'b',round(b,3),'K',K,'h',h,'hz',hz,'n',tr.sum())
if FINAL:
    pickle.dump(dict(P=P,b=b,K=K,h=h,hz=hz),open('out/af_deploy.pkl','wb')); sys.exit()
GH=np.polynomial.hermite_e.hermegauss(15)
def v20(m_,mm,t0):
    g=G(t0,t0+7,1.068,.01); o=0
    for q,w in zip(GH[0],GH[1]/GH[1].sum()): o=o+w*(1-np.exp(-10**(-2.621+.616*q+(m_-mm))*g))
    return o
rng=np.random.default_rng(1); out={}
def table(title,yy,cands,ref='v2.0'):
    I=rng.integers(0,len(yy),(4000,len(yy))); print(f'\n{title}: n={len(yy)}, happened {yy.mean():.3f}'); rb=(cands[ref]-yy)**2
    for k,p in cands.items():
        p=np.clip(p,1e-4,1-1e-4); e=(p-yy)**2; s=1-e[I].mean(1)/rb[I].mean(1)
        print(f'  {k:20s} Brier {e.mean():.4f} logloss {-(yy*np.log(p)+(1-yy)*np.log(1-p)).mean():.4f} AUC {roc_auc_score(yy,p):.3f} mean {p.mean():.3f}  vs v2.0 {100*(1-e.mean()/rb.mean()):5.1f}% [{100*np.percentile(s,2.5):.1f},{100*np.percentile(s,97.5):.1f}]')
        out[title+'|'+k]=dict(brier=float(e.mean()),auc=float(roc_auc_score(yy,p)),mean=float(p.mean()),obs=float(yy.mean()),n=len(yy),gain=[float(1-e.mean()/rb.mean()),float(np.percentile(s,2.5)),float(np.percentile(s,97.5))])
ix=np.where(test&(M>=5.95))[0]; allp=[];ally=[];oldp=[]
for mm,t0 in[(5,0),(5.5,0),(6,0),(5,1),(5.5,1),(5,3)]:
    y=(seen(mm,np.full(len(M),float(t0)),t0+7)>0).astype(float); p,n0=ours(mm,t0,K); mb=np.clip(((M-5.45)/.5).astype(int),0,4); cl=np.zeros(len(M))
    for k in range(5): s=tr&(mb==k); cl[mb==k]=(y[s].sum()+.5)/(s.sum()+1)
    ml=(P['ur']+S)/(P['ur']+T); X=[M,np.log(Z+20),np.log(BG+1e-3),np.log(ml),np.log(mu)]+([np.log(n0+.3)] if t0 else []); X=np.array(X).T
    C={'base rate by size':cl,'v2.0':v20(M,mm,t0),'new model':p}
    C['logistic']=make_pipeline(StandardScaler(),LogisticRegression()).fit(X[tr],y[tr]).predict_proba(X)[:,1]
    C['random forest']=RandomForestClassifier(500,min_samples_leaf=20,random_state=0,n_jobs=-1).fit(X[tr],y[tr]).predict_proba(X)[:,1]
    C['boosting']=HistGradientBoostingClassifier(max_depth=3,learning_rate=.04,max_iter=150,min_samples_leaf=30,random_state=0).fit(X[tr],y[tr]).predict_proba(X)[:,1]
    table(f'M{mm}+ in the next 7 days, issued day {t0}',y[ix],{k:v[ix] for k,v in C.items()}); allp.append(p[ix]); ally.append(y[ix]); oldp.append(C['v2.0'][ix])
    if t0==0 and mm==5:
        s2=np.where(test&(M<5.95))[0]; table('M5.5 to 5.9 mainshocks, M5+ in 7 days',y[s2],{'v2.0':C['v2.0'][s2],'new model':p[s2],'boosting':C['boosting'][s2]})
ap=np.concatenate(allp); ay=np.concatenate(ally); op=np.concatenate(oldp); print('\nReliability, all six questions pooled'); rel=[]
for lo,hi in((0,.05),(.05,.1),(.1,.2),(.2,.35),(.35,.5),(.5,.7),(.7,.9),(.9,1.01)):
    s=(ap>=lo)&(ap<hi); s2=(op>=lo)&(op<hi); rel.append([lo,hi,int(s.sum()),float(ap[s].mean()),float(ay[s].mean())]); print(f'  {lo:.2f}-{hi:.2f} new n={s.sum():4d} forecast {ap[s].mean():.2f} seen {ay[s].mean():.2f}   | v2.0 n={s2.sum():4d} '+(f'forecast {op[s2].mean():.2f} seen {ay[s2].mean():.2f}' if s2.sum() else ''))
# ---- quakes inside an older, larger sequence
Q=[q for q in D['R'] if q['after'] and q['m']>=5.45]; tq=np.array([q['t'] for q in Q]); qM=np.array([q['m'] for q in Q]); qZ=np.array([q['z'] for q in Q]); qBG=np.nan_to_num(np.array([q['bg'] for q in Q]))
rad=lambda M: np.maximum(40,2*10**(-2.44+0.59*M)); Gt=G(lo_,hi_,p_,c); Eo=(pr(P)[:,None]*Gt).sum(1); no=np.maximum(0,n-bgE); w0=1/(1+Eo/rr); own=np.zeros(len(Q)); par=np.zeros(len(Q)); g7=G(0,7,p_,c)
for i,q in enumerate(Q):
    j=np.where(t<q['t']-30.01)[0]; d=hav(q['la'],q['lo'],LA[j],LO[j]); k=d<2500; j=j[k]; d=d[k]; w=1/(1+(d/h)**2)**1.5*np.exp(-(np.log((q['z']+20)/(Z[j]+20)))**2/(2*hz*hz))*w0[j]
    f=(P['ur']+(w*no[j]).sum())/(P['ur']+(w*Eo[j]).sum())*10**np.interp(q['z'],KN,P['dz'])*10**P['A']; own[i]=f*10**(P['al']*(q['m']-6))*g7
    par[i]=f*(10**(P['al']*(q['pm']-6))*np.minimum(1,rad(q['m'])/rad(q['pm']))**.75*G(q['pdt'],q['pdt']+7,p_,c)*(1+10*q['pdt'])**-K).sum()
for mm in(5,5.5):
    y=np.array([((q['am']>=mm-.05)&(q['dt']<=7)).any() for q in Q]).astype(float); s=(tq>=Y0(2017))&(tq<=D['tmax']-37.5); fb=10**(-b*(mm-5))
    table(f'Quakes inside an older sequence, M{mm}+ in 7 days',y[s],{'v2.0':v20(qM,mm,0)[s],'own only':nb0(own*fb,np.exp(P['r0']+P['r1']*(qM-6)),qBG*7*fb)[s],'new model':nb0((own+par)*fb,1.5,qBG*7*fb)[s]})
json.dump(dict(tables=out,reliability=rel),open('out/af_test.json','w'),indent=1)
