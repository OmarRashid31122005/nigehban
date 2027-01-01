import sys; sys.path.insert(0,'.'); import sea_cmp as C, numpy as np, json
def rep(name,Ws,ths=(6,8,10,12)):
    Fs=[C.run(W) for W in Ws]; out={}
    def agg(fl):
        r=[C.judge(W,f) for W,f in zip(Ws,fl)]; n=sum(q[3] for q in r); d=sum(W['days'] for W in Ws); return sum(q[0]*q[3] for q in r)/n,float(np.nanmean([q[1] for q in r])),sum(q[2]*W['days'] for q,W in zip(r,Ws))/d,n,d
    print('==',name)
    for k in('A 25 min','C v2.0 rule'): out[k]=agg([F[0][k] for F in Fs]); print('  %-16s found %.2f  delay %.0f min  false/day %.2f  (switch-offs %d, days %.0f)'%((k,)+out[k]))
    for th in ths: out[f'D>{th}']=agg([{k:next(i for i,l in v if l>=th) for k,v in F[1].items() if v[-1][1]>=th} for F in Fs]); print('  %-16s found %.2f  delay %.0f min  false/day %.2f'%((f'D likelihood >{th}',)+out[f'D>{th}'][:3]))
    return out
R={}
R['tune']=rep('tuning period (days 12-24)',[C.build(12,24,11)])
R['test1']=rep('TEST other months, days 43-59',[C.build(43,59,21)]); R['test2']=rep('TEST days 70-88',[C.build(70,88,31)])
RX0=C.RX.copy(),C.rx.copy(),C.ry.copy(),C.NR
for nm,sel in(('only 5 receivers',[0,3,5,7,9]),('4 receivers in the south and west',[2,3,8,9])):
    C.rx,C.ry,C.NR=RX0[1][sel],RX0[2][sel],len(sel); R[nm]=rep('STRESS '+nm,[C.build(43,55,41)])
C.rx,C.ry,C.NR=RX0[1],RX0[2],RX0[3]
json.dump({k:{a:list(b) for a,b in v.items()} for k,v in R.items()},open('out/sea_test.json','w'))
