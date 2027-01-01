import netCDF4 as nc, numpy as np, gzip
d=nc.Dataset('../data/g2/FerretDatasets/data/etopo05.cdf'); x=d['ETOPO05_X'][:].data; y=d['ETOPO05_Y'][:].data; z=d['ROSE'][:].data
print(x[:3],x[-3:],y[:3],y[-3:],z.min(),z.max())
lon=((x+180)%360)-180; o=np.argsort(lon,kind='stable'); z=z[:,o]; lon=lon[o]; print(lon[:3],lon[-2:])
# rows from 72N to 72S, 5 minutes; long-wave speed in m/s = sqrt(g*depth)
i=np.where((y<=72.001)&(y>=-72.001))[0][::-1]; Y=y[i]; Z=z[i]; print(Y[:2],Y[-2:],Z.shape)
c=np.where(Z<-1,np.sqrt(9.81*np.maximum(-Z,0)),0); b=np.clip(np.round(c),0,255).astype(np.uint8); b[(Z<-1)&(b<3)]=3
np.save('out/sea5.npy',b); raw=b.tobytes(); g=gzip.compress(raw,9); print('speed grid',b.shape,'max',b.max(),'gz MB',len(g)/1e6)
# row-difference coding squeezes better
df=np.diff(b.astype(np.int16),axis=1,prepend=0).astype(np.uint8).tobytes(); print('delta gz',len(gzip.compress(df,9))/1e6)
for nm,la,lo in [('Karachi',24.8,66.9),('Gwadar',25.05,62.3),('Hilo',19.8,-155.0),('Colombo',6.9,79.8)]:
    r=int(round((72-la)*12)); k=int(round((lo-lon[0])*12)); print(nm,b[r-2:r+3,k-2:k+3].tolist())
