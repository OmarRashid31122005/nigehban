from train import *; import json
def fold(X,d): X=X.tocoo(); Z=sp.csr_matrix((np.ones(X.nnz,np.float32),(X.row,X.col%d)),shape=(X.shape[0],d)); Z.data[:]=1; n=np.sqrt(np.maximum(1,np.asarray(Z.sum(1)).ravel())); return sp.csr_matrix(sp.diags(1/n)@Z)
if __name__=='__main__':
    X0,y,src=load('full'); tr=~np.char.endswith(src.astype(str),'-test')&(src!='held')
    for d in():
        X=fold(X0,d); m=SGDClassifier(loss='log_loss',alpha=1e-6,max_iter=15,class_weight='balanced',random_state=0,average=True,n_jobs=2).fit(X[tr],y[tr]); evalm(m.decision_function(X),m.classes_,y,src,f'dim {d}')
        W=m.coef_; B=m.intercept_
        for q in(.5,.7,.85):
            t=np.quantile(np.abs(W),q); V=np.where(np.abs(W)<t,0,W); s=np.quantile(np.abs(V),.9995)/127; Q=np.clip(np.round(V/s),-127,127).astype(np.int8); evalm(X@(Q.T*s)+B,m.classes_,y,src,f'   int8, {int(q*100)}% dropped')
            import gzip; print('      gz KB',len(gzip.compress(Q.tobytes(),9))//1024)
        if d==1<<14: best=(m.classes_,Q,s,B)
    # final file: header JSON + int8 matrix (feature-major), 70% of the smallest weights dropped
    X=fold(X0,1<<14); m=SGDClassifier(loss='log_loss',alpha=1e-6,max_iter=15,class_weight='balanced',random_state=0,average=True,n_jobs=2).fit(X[tr],y[tr]); evalm(m.decision_function(X),m.classes_,y,src,'float'); W=m.coef_; t=np.quantile(np.abs(W),.7); V=np.where(np.abs(W)<t,0,W); s=np.quantile(np.abs(V),.9995)/127; Q=np.clip(np.round(V/s),-127,127).astype(np.int8)
    h=json.dumps(dict(dim=1<<14,classes=m.classes_.tolist(),scale=float(s),bias=[round(float(b),4) for b in m.intercept_])).encode(); h+=b' '*((4-len(h)%4)%4)
    evalm(X@(Q.T*s)+m.intercept_,m.classes_,y,src,'shipped, 8 bit'); P=(X@(Q.T*s)+m.intercept_); k=src=='held6-test'; p=m.classes_[P[k].argmax(1)]; T=json.load(open('texts.json')); idx=np.where(k)[0]; [print('   miss',y[i],'->',q,'|',T[i]) for i,q in zip(idx,p) if q!=y[i]]
    open('nlu.bin','wb').write(np.uint32(len(h)).tobytes()+h+Q.T.tobytes()); print('nlu.bin',4+len(h)+Q.size)
