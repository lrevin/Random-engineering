# 분야마다 세부 지역 지도 만들기: 세계 지도의 그 분야 구역 모양을 크게 키워, 세부 분야 수만큼 나눔.
# 씨앗점은 고르게 퍼지도록 로이드 완화, 열리는 순서대로 이웃끼리 이어지도록 가까운 점 순서로 정렬.
import json, math, random, sys
sys.path.insert(0,'.')
from gen import clip, wiggle, path, centroid
COUNTS=json.loads(sys.argv[2])
m=json.load(open(sys.argv[1]))
VW,VH=360,440;PAD=26
def inside(pt,poly):
    x,y=pt;c=False
    for i in range(len(poly)):
        x1,y1=poly[i];x2,y2=poly[(i+1)%len(poly)]
        if (y1>y)!=(y2>y) and x<(x2-x1)*(y-y1)/(y2-y1)+x1: c=not c
    return c
def cells_for(poly,seeds):
    out=[]
    for i,(sx,sy) in enumerate(seeds):
        p=poly[:]
        for j,(tx,ty) in enumerate(seeds):
            if i==j: continue
            p=clip(p,tx-sx,ty-sy,(tx*tx+ty*ty-sx*sx-sy*sy)/2)
        out.append(p)
    return out
def area(p): return abs(sum(p[i][0]*p[(i+1)%len(p)][1]-p[(i+1)%len(p)][0]*p[i][1] for i in range(len(p))))/2
res={}
for dom,n in COUNTS.items():
    pts0=m['regions'][dom]['pts']
    # 화면을 가장 크게 채우는 각도로 돌림 (길쭉한 구역도 크게 보이게)
    def rot(a):
        ca,sa=math.cos(a),math.sin(a);return [(x*ca-y*sa,x*sa+y*ca) for x,y in pts0]
    def fitk(p):
        xs=[q[0] for q in p];ys=[q[1] for q in p]
        return min((VW-2*PAD)/(max(xs)-min(xs)),(VH-2*PAD)/(max(ys)-min(ys)))
    best=max((math.radians(a) for a in range(-60,61,5)),key=lambda a:fitk(rot(a)))
    pts=rot(best)
    xs=[p[0] for p in pts];ys=[p[1] for p in pts]
    w,h=max(xs)-min(xs),max(ys)-min(ys)
    k=min((VW-2*PAD)/w,(VH-2*PAD)/h)
    ox=(VW-w*k)/2-min(xs)*k;oy=(VH-h*k)/2-min(ys)*k
    poly=[(x*k+ox,y*k+oy) for x,y in pts]
    rnd=random.Random(dom)
    seeds=[]
    bx0,bx1=min(p[0] for p in poly),max(p[0] for p in poly);by0,by1=min(p[1] for p in poly),max(p[1] for p in poly)
    while len(seeds)<n:
        q=(rnd.uniform(bx0,bx1),rnd.uniform(by0,by1))
        if inside(q,poly): seeds.append(q)
    for _ in range(40):
        cs=cells_for(poly,seeds)
        seeds=[centroid(c) if len(c)>2 and area(c)>1 else s for c,s in zip(cs,seeds)]
    # 열리는 순서: 왼쪽 아래에서 시작해 가장 가까운 점으로 이어 감
    order=[min(range(n),key=lambda i:seeds[i][0]-seeds[i][1]*0.6)]
    while len(order)<n:
        last=seeds[order[-1]]
        order.append(min((i for i in range(n) if i not in order),key=lambda i:math.dist(seeds[i],last)))
    seeds=[seeds[i] for i in order]
    cs=cells_for(poly,seeds)
    cells=[]
    for c in cs:
        wp=wiggle(c,step=7,amp=6,coast=poly)
        cx,cy=centroid(c)
        cells.append({'d':path(wp),'cx':round(cx,1),'cy':round(cy,1)})
    res[dom]={'coast':path(poly),'cells':cells}
json.dump(res,open(sys.argv[3],'w'))
print('ok',len(res))
