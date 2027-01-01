import pvlib,pandas as pd,numpy as np,json
rng=np.random.default_rng(1); out=[]
for _ in range(400):
    t=pd.Timestamp('2020-01-01',tz='UTC')+pd.Timedelta(minutes=int(rng.integers(0,60*24*365*8))); la=float(rng.uniform(-60,65)); lo=float(rng.uniform(-180,180)); s=pvlib.solarposition.get_solarposition(pd.DatetimeIndex([t]),la,lo).iloc[0]
    ghi=float(rng.uniform(20,1000)); el=float(s.elevation); tilt=float(rng.uniform(0,60)); face=float(rng.uniform(0,360)); e=pvlib.irradiance.erbs(ghi,90-el,pd.DatetimeIndex([t])); extra=float(pvlib.irradiance.get_extra_radiation(pd.DatetimeIndex([t])).iloc[0])
    r=None
    if el>8 and ghi<extra*np.sin(np.radians(el))*.8: p=pvlib.irradiance.get_total_irradiance(tilt,face,90-el,float(s.azimuth),e['dni'].item() if hasattr(e['dni'],'item') else float(e['dni'][0]),ghi,float(np.ravel(e['dhi'])[0]),dni_extra=extra,model='haydavies',albedo=.2); r=float(np.ravel(p['poa_global'])[0])
    out.append([int(t.value//10**6),la,lo,el,float(s.azimuth),ghi,float(np.ravel(e['dni'])[0]),float(np.ravel(e['dhi'])[0]),tilt,face,r])
json.dump(out,open('out/sun_ref.json','w'))
