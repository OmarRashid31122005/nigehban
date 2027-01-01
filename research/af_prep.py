# Build one record per M5.5+ earthquake: what followed (37 days), what came before (180 days), local history index.
import pandas as pd, numpy as np, pickle
d=pd.read_csv('data/gh/SeismicDataWorldwide/query_M4.5+_2000-2024.csv',usecols=['time','latitude','longitude','depth','mag','magType','type','id'])
print(d.type.value_counts().head()); d=d[d.type=='earthquake'].copy()
d['t']=pd.to_datetime(d.time,utc=True,format='ISO8601'); d=d.sort_values('t').drop_duplicates('id').reset_index(drop=True)
T0=pd.Timestamp('2000-01-01',tz='UTC'); t=((d.t-T0).dt.total_seconds()/86400).values
la,lo,z,m=[d[c].fillna(10).values.astype(float) for c in('latitude','longitude','depth','mag')]
print(len(d),d.t.min(),d.t.max()); print('per year M5+',d[d.mag>=5].groupby(d.t.dt.year).size().to_dict())
r=np.pi/180
def hav(a,b,A,B):
    x=np.sin((A-a)*r/2)**2+np.cos(a*r)*np.cos(A*r)*np.sin((B-b)*r/2)**2; return 12742*np.arcsin(np.sqrt(np.minimum(1,x)))
rad=lambda M: np.maximum(40,2*10**(-2.44+0.59*M))
R=[]
for i in np.where(m>=5.45)[0]:
    a,b=np.searchsorted(t,[t[i]-180,t[i]+37.01]); j=np.arange(a,b); dd=hav(la[i],lo[i],la[j],lo[j])
    aft=(j>i)&(dd<rad(m[i])); pre=(j<i)
    big=pre&(m[j]>=m[i])&(dd<rad(m[j]))        # inside the zone of an earlier, equal or larger one
    # earlier shocks whose own zone covers this place: their aftershocks are still falling here
    par=pre&(m[j]>=5.5)&(dd<rad(m[j])); 
    R.append(dict(i=i,t=t[i],m=m[i],la=la[i],lo=lo[i],z=z[i],after=bool(big.any()),
        dt=t[j[aft]]-t[i],am=m[j[aft]],
        bg=0, pdt=t[i]-t[j[par]],pm=m[j[par]],pd=dd[par],
        pre30=int((pre&(t[j]>t[i]-30)&(dd<rad(m[i]))&(m[j]>=5)).sum())))
# long-run background of M5+ inside the zone, from everything up to 180 days before
m5=np.where(m>=4.95)[0]; tt=t[m5]; A=la[m5]; O=lo[m5]
for q in R:
    k=np.searchsorted(tt,q['t']-180); 
    q['bg']=(hav(q['la'],q['lo'],A[:k],O[:k])<rad(q['m'])).sum()/max(q['t']-180,1) if k>0 and q['t']>545 else np.nan
pickle.dump(dict(R=R,tmax=t.max()),open('out/af.pkl','wb')); print('records',len(R),'mainshocks',sum(not q['after'] for q in R),'M6+ mainshocks',sum((not q['after']) and q['m']>=5.95 for q in R))
