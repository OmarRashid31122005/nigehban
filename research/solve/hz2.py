from hz import *
import glob
f=[x for x in glob.glob('../data/gh/noaar/**/*',recursive=True) if x.endswith(('.txt','.tsv','.csv'))][0]; print(f)
h=pd.read_csv(f,sep='\t',low_memory=False,encoding='latin1'); c={k.upper():k for k in h.columns}; print(list(h.columns)[:20])
g=lambda k:pd.to_numeric(h[c[k]],errors='coerce'); H=pd.DataFrame(dict(yr=g('YEAR'),mag=g('MAG'),latitude=g('LATITUDE'),longitude=g('LONGITUDE'),depth=g('FOCAL DEPTH (KM)'))).dropna(subset=['yr','mag','latitude','longitude']); H=H[(H.yr>=1900)&(H.yr<2000)&(H.mag>=7)]; H['depth']=H.depth.fillna(15).clip(5,300); print('M7+ 1900-1999',len(H))
XH=xyz(H.latitude.values,H.longitude.values)
def hist(years,d=50): # each M7+ in the last century stands for the usual number of smaller ones
    T=cKDTree(XH); per=1/(gr()[MB>=7].sum())/100.; qs=(np.arange(6)+.5)/6; az=(np.arange(8)+.5)*np.pi/4; near=T.query_ball_point(cx,900); z=H.depth.values; rate={L:np.zeros(len(C)) for L in TB}
    for i,j in enumerate(near):
        if not j: continue
        j=np.array(j); D=np.linalg.norm(XH[j]-cx[i],axis=1); r=np.broadcast_to(d*np.sqrt(1/(1-qs[None,:,None])**2-1),(len(j),6,1)); R=np.minimum(1000,np.sqrt(D[:,None,None]**2+r**2-2*D[:,None,None]*r*np.cos(az)[None,None,:])); zz=np.broadcast_to(z[j][:,None,None],R.shape)
        for L in TB: rate[L][i]=TB[L](np.stack([zz.ravel(),R.ravel()],-1)).reshape(R.shape).mean((1,2)).sum()*per
    return rate
if __name__=='__main__':
    a=q[q.yr<2007]; b=q[(q.yr>=2007)&(q.yr<2013)]; Y=happened(b); HR={d:hist(6,d) for d in (30,50,80)}; lam=lambda P:-np.log(1-np.clip(P,0,1-1e-9))
    for d0 in (30,40,50,70):
        for u in (.01,.03):
            P=forecast(a,6,'fixed',d0,0,False,u); print('kernel',d0,'everywhere',u,{L:(round(score(P[L],Y[L]),4),round(P[L].sum())) for L in TB}, end='  ')
            for dh in (50,80):
                for w in (.15,.3,.5):
                    Q={L:1-np.exp(-((1-w)*lam(P[L])+w*HR[dh][L]*6)) for L in TB}; print(f'| old {dh} w{w}',*[f'{score(Q[L],Y[L]):.4f}' for L in TB],end=' ')
            print()
