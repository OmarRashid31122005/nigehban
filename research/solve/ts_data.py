# Tsunami study, step 1: which strong earthquakes made a tsunami? Joins the USGS catalogue with NOAA's tsunami list.
import pandas as pd, numpy as np, netCDF4 as nc
G='../data/g2/'
e=pd.read_csv(G+'tsunamis/data/tsunami_events.csv',low_memory=False); r=pd.read_csv(G+'tsunamis/data/tsunami_runups.csv',low_memory=False)
q=pd.read_csv('../data/gh/SeismicDataWorldwide/query_M4.5+_2000-2024.csv',low_memory=False); q['t']=pd.to_datetime(q.time,utc=True); q=q[(q.type=='earthquake')&(q.mag>=6)].copy(); print('M6+ quakes',len(q),q.t.min(),q.t.max())
E=e[(e.year>=2000)&(e.validity>=3)&e.cause_code.isin([1,2,3,4,5])].copy(); print('tsunamis from quakes since 2000',len(E))
# height table: the highest water above normal level on any coast or gauge
q['ts']=0; q['h']=0.0; used=set()
for i,x in E.iterrows():
    if pd.isna(x.month) or pd.isna(x.day): continue
    d=(q.t-pd.Timestamp(int(x.year),int(x.month),int(x.day),tz='UTC')).dt.total_seconds()/86400
    c=q[(d>-1)&(d<2)]; 
    if not len(c): continue
    dist=np.hypot(c.latitude-x.latitude,(((c.longitude-x.longitude)+180)%360-180)*np.cos(np.radians(x.latitude)))*111; c=c[dist<250]
    if not len(c): continue
    j=c.mag.idxmax(); q.loc[j,'ts']=1; q.loc[j,'h']=max(q.loc[j,'h'],0 if pd.isna(x.max_water_height_m) else x.max_water_height_m); used.add(i)
print('matched',len(used),'unmatched',[(int(x.year),x.location,x.eq_magnitude) for i,x in E.iterrows() if i not in used][:12])
# sea floor
d=nc.Dataset(G+'FerretDatasets/data/etopo05.cdf'); print({k:(v.shape,getattr(v,'units','')) for k,v in d.variables.items()})
q.to_pickle('out/ts_quakes.pkl')
print(q.groupby(pd.cut(q.mag,[5.9,6.4,6.9,7.4,7.9,10])).ts.agg(['mean','sum','count']))
R=r[(r.kept==1)&r.travel_hours.notna()&(r.travel_hours>0)]; print('records with a travel time',len(R), R.year.min(), 'by year>=1990',(R.year>=1990).sum(), 'events',R.ncei_event_id.nunique()); print(R.typeMeasurementId.value_counts().head(9)); print(R[['year','country_name','location','km_from_source','travel_hours','runup_height_m','typeMeasurementId']].sample(8,random_state=1))
