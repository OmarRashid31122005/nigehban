import pandas as pd,numpy as np,json,re,pickle
d=pd.read_csv('data/gh/noaar/inst/extdata/earthquakes.tsv.txt',sep='\t'); d=d[pd.to_numeric(d.Year,errors='coerce').notna()].copy(); d['Year']=d.Year.astype(int); print(d.Year.max(),(d.Year>=2000).sum())
d=d[d.Year>=2000]
for c in('Mo','Dy','Hr','Mn','Sec'): d[c]=pd.to_numeric(d[c],errors='coerce').fillna(0)
d['t']=pd.to_datetime(dict(year=d.Year,month=d.Mo.clip(1),day=d.Dy.clip(1),hour=d.Hr,minute=d.Mn),utc=True)
d['deaths']=pd.to_numeric(d['Deaths'],errors='coerce'); d['tot']=pd.to_numeric(d['Total Deaths'],errors='coerce'); d['tsu']=d['Tsu'].notna(); d['desc']=pd.to_numeric(d['Death Description'],errors='coerce'); d['mmi']=pd.to_numeric(d['MMI Int'],errors='coerce')
c=pd.read_csv('data/gh/SeismicDataWorldwide/query_M4.5+_2000-2024.csv',usecols=['time','latitude','longitude','depth','mag','type','id','place']); c=c[(c.type=='earthquake')&(c.mag>=5)].copy(); c['t']=pd.to_datetime(c.time,utc=True,format='ISO8601'); c=c[c.t<pd.Timestamp('2021-01-01',tz='UTC')] 
print(d.t.max(), d.groupby('Year').size().to_dict())
end=d.t.max(); c=c[c.t<=end].sort_values('t').reset_index(drop=True)
def hav(a,b,A,B):
    r=np.pi/180;x=np.sin((A-a)*r/2)**2+np.cos(a*r)*np.cos(A*r)*np.sin((B-b)*r/2)**2;return 12742*np.arcsin(np.sqrt(x))
tt=c.t.astype('int64').values/1e9 if c.t.dtype.unit=='ns' else c.t.astype('datetime64[ns, UTC]').astype('int64').values/1e9
dd=np.zeros(len(c)); td=np.zeros(len(c)); ts=np.zeros(len(c),bool); mm=np.full(len(c),np.nan); un=[]
for _,q in d.iterrows():
    x=q.t.timestamp(); la,lo=float(q.Latitude) if str(q.Latitude).strip() else np.nan,float(q.Longitude) if str(q.Longitude).strip() else np.nan
    k=np.where(np.abs(tt-x)<150)[0]; 
    if len(k): h=hav(la,lo,c.latitude.values[k],c.longitude.values[k]); k=k[h<250]
    if not len(k): un.append((q.Year,q['Location Name'],q.Mag,q.deaths)); continue
    j=k[np.argmax(c.mag.values[k])]; dd[j]=q.deaths if q.deaths==q.deaths else (0 if not q.desc==q.desc else {0:0,1:5,2:70,3:300,4:2000}.get(q.desc,0)); td[j]=q.tot if q.tot==q.tot else dd[j]; ts[j]=q.tsu; mm[j]=q.mmi
u=pd.DataFrame(un,columns=['y','loc','m','deaths']); print('unmatched',len(u)); print(u[(u.deaths>=10)])
c['deaths']=dd;c['tot']=td;c['tsu']=ts;c['obsmmi']=mm; c.to_pickle('out/loss.pkl'); print(len(c),'M5+; with deaths',(dd>0).sum(),'>=10',(dd>=10).sum(),'>=100',(dd>=100).sum(),'>=1000',(dd>=1000).sum()); print(c.sort_values('deaths').tail(25)[['time','mag','depth','deaths','tot','tsu','place']])
