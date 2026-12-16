import numpy as np, pickle
ZN=['Rim (0-3 ft)','Short (3-10 ft)','Mid (10-16 ft)','Long two (16 ft-3PT)','Corner three','Above-break three','Deep three (30+ ft)']
def zone7(x,y,t):
    x=x.astype(np.int32); y=y.astype(np.int32); d2=x*x+y*y
    z=np.where(d2<900,0,np.where(d2<10000,1,np.where(d2<25600,2,3)))
    z=np.where(t==1,np.where(d2>=90000,6,np.where(y<=87,4,5)),z)
    return z
DB=np.arange(0,42,2)  # distance bins ft
def dist_hist(x,y):
    d=np.sqrt(x.astype(float)**2+y.astype(float)**2)/10
    return np.histogram(np.clip(d,0,40.99),bins=DB)[0]
GX=np.arange(0,27.6,3.0); GY=np.arange(-5.5,33,3.0)
def grid(x,y):
    # shots under 4 ft go to one rim cell: before 2013-14 many rim shots are recorded at the hoop centre
    xi=x.astype(np.int32); yi=y.astype(np.int32); rim=(xi*xi+yi*yi)<1600
    ax=np.abs(x[~rim])/10; yy=y[~rim]/10
    h=np.histogram2d(np.clip(ax,0,26.9),np.clip(yy,-5.4,31.9),bins=[GX,GY])[0]
    return np.r_[rim.sum(),h.ravel()]
def build(sh):
    z=zone7(sh['x'],sh['y'],sh['t'])
    zc=np.bincount(z,minlength=7); zm=np.bincount(z,weights=sh['m'],minlength=7)
    return dict(zc=zc,zm=zm,dh=dist_hist(sh['x'],sh['y']),gr=grid(sh['x'],sh['y']),n=len(z))
