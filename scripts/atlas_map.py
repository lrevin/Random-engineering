# 분야 지도 모양 만들기: 대륙 두 개를 보로노이로 나누고, 경계를 위치 기반 잡음으로 구불구불하게
import math, json, sys
W,H=360,600
def noise2(x,y,seed=0):
    # 매끈한 값 잡음 (격자 보간)
    def h(i,j):
        n=(i*374761393+j*668265263+seed*982451653)&0xffffffff
        n=(n^(n>>13))*1274126177&0xffffffff
        return ((n^(n>>16))&0xffff)/65535*2-1
    xi,yi=math.floor(x),math.floor(y); xf,yf=x-xi,y-yi
    s=lambda t:t*t*(3-2*t)
    a=h(xi,yi);b=h(xi+1,yi);c=h(xi,yi+1);d=h(xi+1,yi+1)
    return (a+(b-a)*s(xf))+((c+(d-c)*s(xf))-(a+(b-a)*s(xf)))*s(yf)
def blob(cx,cy,rx,ry,seed,n=90,amp=0.16):
    pts=[]
    for k in range(n):
        t=2*math.pi*k/n
        r=1+amp*(noise2(math.cos(t)*2.2+5,math.sin(t)*2.2+5,seed)+0.5*noise2(math.cos(t)*5+9,math.sin(t)*5+9,seed+7))
        pts.append((cx+rx*r*math.cos(t),cy+ry*r*math.sin(t)))
    return pts
def clip(poly,a,b,c):  # keep a*x+b*y<=c
    out=[]
    for i in range(len(poly)):
        p=poly[i];q=poly[(i+1)%len(poly)]
        fp=a*p[0]+b*p[1]-c; fq=a*q[0]+b*q[1]-c
        if fp<=0: out.append(p)
        if (fp<0)!=(fq<0) and fp!=fq:
            t=fp/(fp-fq); out.append((p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t))
    return out
def voronoi(cont,seeds):
    cells={}
    for k,(sx,sy) in seeds.items():
        poly=cont[:]
        for j,(tx,ty) in seeds.items():
            if j==k: continue
            a,b=tx-sx,ty-sy; c=(tx*tx+ty*ty-sx*sx-sy*sy)/2
            poly=clip(poly,a,b,c)
        cells[k]=poly
    return cells
def segdist(pt,a,b):
    ax,ay=a;bx,by=b;px,py=pt;dx,dy=bx-ax,by-ay;L=dx*dx+dy*dy
    t=0 if L==0 else max(0,min(1,((px-ax)*dx+(py-ay)*dy)/L))
    return math.hypot(px-ax-t*dx,py-ay-t*dy)
def onb(pt,coast): return any(segdist(pt,coast[i],coast[(i+1)%len(coast)])<0.05 for i in range(len(coast)))
def wiggle(poly,step=6,amp=5.5,coast=None):
    out=[]
    for i in range(len(poly)):
        p=poly[i];q=poly[(i+1)%len(poly)]
        L=math.hypot(q[0]-p[0],q[1]-p[1]); n=max(1,int(L/step))
        if coast and onb(p,coast) and onb(q,coast) and onb(((p[0]+q[0])/2,(p[1]+q[1])/2),coast):
            out.append(p); continue
        for s in range(n):
            t=s/n; x=p[0]+(q[0]-p[0])*t; y=p[1]+(q[1]-p[1])*t
            if s>0:
                x+=amp*noise2(x/23,y/23,11); y+=amp*noise2(x/23+40,y/23+40,12)
            out.append((x,y))
    return out
def path(poly): return "M"+" L".join(f"{x:.1f} {y:.1f}" for x,y in poly)+" Z"
def centroid(poly):
    A=cx=cy=0
    for i in range(len(poly)):
        x0,y0=poly[i];x1,y1=poly[(i+1)%len(poly)];cr=x0*y1-x1*y0
        A+=cr;cx+=(x0+x1)*cr;cy+=(y0+y1)*cr
    A/=2;return (cx/(6*A),cy/(6*A))
eng=blob(180,205,158,158,3,n=120,amp=0.19)
sci=blob(185,490,150,80,9,n=110,amp=0.15)
ENG={'it':(92,112),'ee':(180,88),'me':(268,112),'che':(62,205),'civil':(146,180),'arch':(222,182),'mat':(300,212),'ie':(105,290),'env':(185,268),'aero':(268,292),'bio':(185,345)}
SCI={'math':(78,478),'phys':(150,450),'chem':(232,452),'life':(300,492),'earth':(185,528)}
out={'eng':path(wiggle(eng,amp=0)),'sci':path(wiggle(sci,amp=0)),'regions':{}}
for cont,seeds in [(eng,ENG),(sci,SCI)]:
    for k,poly in voronoi(cont,seeds).items():
        c=centroid(poly)
        wp=wiggle(poly,coast=cont)
        out['regions'][k]={'d':path(wp),'cx':round(c[0],1),'cy':round(c[1],1),'pts':[[round(x,2),round(y,2)] for x,y in wp]}
json.dump(out,open(sys.argv[1],'w'))
print(len(out['regions']))
