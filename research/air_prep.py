import pandas as pd,gzip,json,numpy as np,io
b='data/gh/traffic/src/traffic/data/samples/collections/'
for f in('switzerland','quickstart','savan'):
    s=gzip.open(b+f+'.json.gz','rt').read(); 
    try: d=pd.read_json(io.StringIO(s))
    except ValueError: d=pd.read_json(io.StringIO(s),lines=True)
    print(f,len(d),list(d.columns)[:22]); print(d.iloc[0].to_dict())
    if 'timestamp' in d: t=pd.to_datetime(d.timestamp); print(t.min(),t.max(),d.icao24.nunique(),d.latitude.min(),d.latitude.max(),d.longitude.min(),d.longitude.max()); print('dt',t.groupby(d.icao24).diff().dt.total_seconds().describe().to_dict())
    d.to_pickle(f'out/air_{f}.pkl')
