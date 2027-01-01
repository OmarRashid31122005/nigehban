# Same polling rhythm as the app (every 2 minutes). Real tracks (linear between their 10-minute points), simulated receivers.
import numpy as np, sys, pickle, time
A=np.load('./out/dma.npy'); A=A[np.lexsort((A[:,5],A[:,0]))]
KX=111.32*np.cos(np.radians(56.75)); KY=111.32; X0=(10.3+2.7*A[:,2]-11.65)*KX; Y0=(55.5+2.5*A[:,1]-56.75)*KY; SOG=30*A[:,3]; COG=360*A[:,4]; TM=A[:,5]; TID=A[:,0].astype(int)
RX=np.array([[57.72,10.59],[57.44,10.54],[56.15,10.25],[56.41,10.92],[56.71,11.52],[57.10,12.2],[57.65,11.8],[56.05,12.7],[55.67,12.6],[55.68,11.1]]); rx=(RX[:,1]-11.65)*KX; ry=(RX[:,0]-56.75)*KY; NR=len(RX)
XB=(10.3-11.65)*KX,(13.0-11.65)*KX; YB=(55.5-56.75)*KY,(58-56.75)*KY
t0=TM.min()
def build(d0,d1,seed):
    rng=np.random.default_rng(seed); w=(TM>=t0+d0*86400)&(TM<t0+d1*86400); tid=TID[w]; u,ix=np.unique(tid,return_inverse=True); a=np.r_[0,np.where(np.diff(tid))[0]+1]; b=np.r_[a[1:],len(tid)]
    xx,yy,sg,cg,tm=X0[w],Y0[w],SOG[w],COG[w],TM[w]; P=[]
    for k,(i,j) in enumerate(zip(a,b)):
        if j-i<6: continue
        s0=int(np.ceil((tm[i]-t0)/120)); s1=int((tm[j-1]-t0)/120); q=np.arange(s0,s1+1); tt=t0+q*120
        P.append(np.c_[np.full(len(q),len(P)),q,np.interp(tt,tm[i:j],xx[i:j]),np.interp(tt,tm[i:j],yy[i:j]),np.interp(tt,tm[i:j],sg[i:j]),cg[i:j][np.clip(np.searchsorted(tm[i:j],tt,side='right')-1,0,j-i-1)]])
    n=len(P); Z=np.concatenate(P); t=Z[:,0].astype(int); s=Z[:,1].astype(int); smin=s.min(); s-=smin; T=s.max()+1
    r=rng.normal(0,1,NR); R=np.zeros((T,NR)); up=np.ones((T,NR),bool); down=np.zeros(NR,int); feed=np.ones(T,bool); fd=0; rho=np.exp(-2/360)
    for i in range(T):
        r=rho*r+np.sqrt(1-rho**2)*rng.normal(0,1,NR); R[i]=48+9*r
        down=np.where(rng.random(NR)<1/(3*720),rng.integers(15,120,NR),np.maximum(0,down-1)); up[i]=down==0
        if fd==0 and rng.random()<1/(4*720): fd=rng.integers(15,45)
        feed[i]=fd==0; fd=max(0,fd-1)
    D=np.sqrt((Z[:,2:3]-rx)**2+(Z[:,3:4]-ry)**2); qual=rng.normal(0,6,n)[t]
    fade=np.zeros(len(t)); e=rng.normal(0,1,len(t)); rf=np.exp(-2/20)
    st=np.r_[True,np.diff(t)!=0]
    for i in range(len(t)): fade[i]=e[i] if st[i] else rf*fade[i-1]+np.sqrt(1-rf*rf)*e[i]
    p=1/(1+np.exp(np.clip((D-R[s]-(qual+7*fade)[:,None])/4,-50,50))); p=(1-np.prod(1-p*up[s],1))*feed[s]*.97
    off=np.zeros(len(t),bool); EV={}; A_=np.where(st)[0]; B_=np.r_[A_[1:],len(t)]
    for i,j in zip(A_,B_):
        if j-i<150 or rng.random()>.10: continue
        k=rng.integers(i+40,j-60)
        if Z[k,4]<5: continue
        m=min(j,k+rng.integers(60,300)); off[k:m]=True; EV[t[k]]=(s[k],s[m-1])
    heard=(rng.random(len(t))<p)&~off; edge={}
    for i,j in zip(A_,B_): edge[t[i]]=(s[j-1],min(Z[j-1,2]-XB[0],XB[1]-Z[j-1,2],Z[j-1,3]-YB[0],YB[1]-Z[j-1,3])<12)
    return dict(t=t,s=s,x=Z[:,2],y=Z[:,3],v=Z[:,4],c=np.radians(Z[:,5]),heard=heard,T=T,n=n,EV=EV,edge=edge,days=T/720)
def run(W,learn=None):
    n,T=W['n'],W['T']; o=np.argsort(W['s'],kind='stable'); h=W['heard'][o]; s=W['s'][o]; pt=np.searchsorted(s,np.arange(T+1)); t=W['t'][o]; x=W['x'][o]; y=W['y'][o]; v=W['v'][o]; c=W['c'][o]
    last=np.full(n,-1); LX=np.zeros(n);LY=np.zeros(n);LV=np.zeros(n);LC=np.zeros(n); cnt=np.zeros(n,int); own=np.full(n,.9); LLR=np.zeros(n); gaps=[[] for _ in range(n)]
    CS=12.0; nx=int((XB[1]-XB[0])/CS)+3; ny=int((YB[1]-YB[0])/CS)+3; H,E=learn if learn else(np.full((nx,ny),1.0),np.full((nx,ny),2.0))
    cx=lambda q: np.clip(((q-XB[0])/CS).astype(int)+1,0,nx-1); cy=lambda q: np.clip(((q-YB[0])/CS).astype(int)+1,0,ny-1)
    F={k:{} for k in('A 25 min','B 6x usual','C v2.0 rule','D likelihood')}; S=[]   # flag score per silence: (ship,last)-> list of (slot,score)
    best={}
    for i in range(T):
        k=slice(pt[i],pt[i+1]); hh=h[k]; id_=t[k][hh]; 
        act=np.where((last>=0)&(i-last<=300)&(cnt>=4))[0]
        # --- likelihood detector: what would we expect to hear now if everybody were still transmitting?
        dtm=(i-last[act])*2/60; px=LX[act]+LV[act]*1.852*dtm*np.sin(LC[act]); py=LY[act]+LV[act]*1.852*dtm*np.cos(LC[act]); now=np.zeros(n,bool); now[id_]=True
        inside=(px>XB[0]+4)&(px<XB[1]-4)&(py>YB[0]+4)&(py<YB[1]-4)
        rec=(i-last[act])<=8   # ships heard within 16 minutes are the witnesses
        gx,gy=cx(px),cy(py); base=(H[gx,gy]+1.0)/(E[gx,gy]+2.0)
        if rec.sum()>0:
            wx,wy=px[rec],py[rec]; exp_=base[rec]*np.clip(own[act][rec],.2,1.05); got=now[act][rec].astype(float)
            d2=(px[:,None]-wx)**2+(py[:,None]-wy)**2; w=np.exp(-d2/(2*18.0**2)); 
            me=act[:,None]==act[rec][None]; w=np.where(me,0,w)
            phi=(w@got+.35*1.0)/(w@exp_+.35*1.25); wit=w.sum(1)
        else: phi=np.full(len(act),.5); wit=np.zeros(len(act))
        q=np.clip(base*np.clip(own[act],.2,1.0)*np.clip(phi,0,1.0),0,.97)*inside*np.clip(wit/1.0,0,1)
        sil=~now[act]; LLR[act]=np.where(sil,.97*LLR[act]-np.log(1-q)*.55,0)
        # learn the reception map from ships that are certainly transmitting (heard within 16 minutes)
        np.add.at(H,(gx[rec],gy[rec]),now[act][rec]*1.0); np.add.at(E,(gx[rec],gy[rec]),1.0)
        if i%30==0: H*=.997;E*=.997
        own[act[rec]]=.96*own[act[rec]]+.04*np.clip(now[act][rec]/np.maximum(base[rec],.3),0,1.2)
        # --- v2.0 rule and simple rules
        silent=(i-last[act])*2.0; mov=LV[act]>=3
        cand=act[(silent>=25)&mov&(silent<=720)]
        for a in cand:
            key=(a,last[a]); sm=(i-last[a])*2.0; F['A 25 min'].setdefault(key,i); g=gaps[a][-29:]; us=max(1.0,sorted(g)[int(len(g)*.9)]*2.0 if g else 1.0)
            if sm>=6*us:
                F['B 6x usual'].setdefault(key,i)
                if key not in F['C v2.0 rule']:
                    ex=LX[a]+LV[a]*1.852*sm/60*np.sin(LC[a]); ey=LY[a]+LV[a]*1.852*sm/60*np.cos(LC[a])
                    if XB[0]<ex<XB[1] and YB[0]<ey<YB[1]:
                        nb=np.where((last>=0)&(i-last<=360)&(np.hypot(LX-LX[a],LY-LY[a])<30))[0]; nb=nb[nb!=a]
                        if len(nb)>=5 and (last[nb]>last[a]+5).mean()>=.7: F['C v2.0 rule'][key]=i
        for a,l in zip(act[mov&sil],LLR[act][mov&sil]):
            if l>2: 
                key=(a,last[a]); b=best.setdefault(key,[])
                if not b or l>b[-1][1]+.25: b.append((i,float(l)))
        # --- update ships heard now
        X_=x[k][hh]; Y_=y[k][hh]
        for a in id_: 
            if last[a]>=0: gaps[a].append(i-last[a]); 
            if len(gaps[a])>40: del gaps[a][:10]
        last[id_]=i; LX[id_]=X_; LY[id_]=Y_; LV[id_]=v[k][hh]; LC[id_]=c[k][hh]; cnt[id_]+=1
    return F,best,(H,E)
def judge(W,flags):
    tp={}; fa=0
    for (a,l),i in flags.items():
        ev=W['EV'].get(a)
        if ev and l>=ev[0]-8 and l<=ev[1] and i<=ev[1]+0: 
            if a not in tp: tp[a]=(i-ev[0])*2
            continue
        e,ed=W['edge'][a]
        if l>=e-8 and not ed: continue       # track ends in port or at anchor: truth unknown, not counted
        fa+=1
    N=len(W['EV']); return len(tp)/N,np.median(list(tp.values())) if tp else np.nan,fa/W['days'],N
if __name__=='__main__':
    t1=time.time(); W=build(0,3,1); print('days',W['days'],'ships',W['n'],'switch-offs',len(W['EV']),'heard',W['heard'].mean().round(3),round(time.time()-t1,1),'s'); F,b,L=run(W); print(round(time.time()-t1,1),'s')
    for k in list(F)[:3]: print(f'{k:16s} found %.2f, median delay %.0f min, false alarms per day %.1f (n=%d)'%judge(W,F[k]))
    for th in(3,4,5,6,8,10,12,15): print(f'D likelihood >{th:3d}  found %.2f, median delay %.0f min, false alarms per day %.1f (n=%d)'%judge(W,{k:next(i for i,l in v if l>=th) for k,v in b.items() if v[-1][1]>=th}))
