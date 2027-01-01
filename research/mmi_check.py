import re,numpy as np,glob
def I(m,d,z):
    r=np.hypot(d,max(1,z)); rm=-.209+2.042*np.exp(m-5); v=2.085+1.428*m-1.402*np.log(np.sqrt(r*r+rm*rm)); return np.clip(np.where(r>50,v+.078*np.log(r/50),v),1,10)
def hav(a,b,A,B):
    r=np.pi/180;x=np.sin((A-a)*r/2)**2+np.cos(a*r)*np.cos(A*r)*np.sin((B-b)*r/2)**2;return 12742*np.arcsin(np.sqrt(x))
for f in glob.glob('data/pypi/pager/esi_utils_pager-*/notebooks/*grid.xml')+glob.glob('data/pypi/pager/esi_utils_pager-*/test/data/northridge_grid.xml'):
    s=open(f).read(); h=s[:4000]; ev=dict(re.findall(r'(\w+)="([^"]*)"',re.search(r'<event [^>]*>',h).group(0))); fld=re.findall(r'<grid_field index="(\d+)" name="(\w+)"',h); ix={n:int(i)-1 for i,n in fld}
    d=np.array(s.split('<grid_data>')[1].split('</grid_data>')[0].split(),float).reshape(-1,len(fld)); M=float(ev['magnitude']);z=float(ev['depth']);la=float(ev['lat']);lo=float(ev['lon']); D=hav(la,lo,d[:,ix['LAT']],d[:,ix['LON']]); m=d[:,ix['MMI']]
    print(f.split('/')[-1],ev.get('event_description'),ev.get('event_timestamp'),'M',M,'z',z,len(m),'max',m.max()); p=I(M,D,z)
    for a,b in((0,10),(10,25),(25,50),(50,100),(100,200),(200,400)):
        k=(D>=a)&(D<b)
        if k.sum()>20: print(f'  {a:3d}-{b:3d} km n={k.sum():6d} ShakeMap {m[k].mean():.2f} (sd {m[k].std():.2f})  ours {p[k].mean():.2f}')
    for t in(4.5,5.5,6.5,7.5): print('   area km2 with MMI>=',t,'ShakeMap share',round((m>=t).mean(),4),'ours',round((p>=t).mean(),4))
