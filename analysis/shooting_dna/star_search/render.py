import json, math
from PIL import Image, ImageDraw, ImageFont
R='/home/claude/court-dna-basketball-analytics/public/data'
def dec(s):
    for i in range(0,len(s),5):
        yield int(s[i:i+2],36)-250, int(s[i+2:i+4],36)-100, (ord(s[i+4])-48)&1
S=0.5
def court(pid,yr,label):
    W,H=int(500*S),int(400*S); im=Image.new('RGB',(W,H+34),(16,19,26)); d=ImageDraw.Draw(im)
    bx,by=250,52.5
    def P(x,y): return (x*S,y*S)
    d.rectangle([P(170,0),P(330,190)],outline=(90,100,120)); 
    r=237.5; d.arc([P(bx-r,by-r),P(bx+r,by+r)],0,180,fill=(90,100,120)); d.line([P(30,0),P(30,140)],fill=(90,100,120)); d.line([P(470,0),P(470,140)],fill=(90,100,120))
    f=json.load(open(f'{R}/shots/{yr}/{pid}.json'))
    for x,y,m in dec(f['s']):
        X,Y=(bx+x)*S,(by+y)*S
        if Y>H: continue
        if m: d.ellipse([X-1.3,Y-1.3,X+1.3,Y+1.3],fill=(94,234,212))
        else: d.line([X-1.2,Y-1.2,X+1.2,Y+1.2],fill=(240,140,60)); d.line([X-1.2,Y+1.2,X+1.2,Y-1.2],fill=(240,140,60))
    d.text((4,H+4),label,fill=(240,240,240)); d.text((4,H+18),f"{f['attempts']} shots",fill=(150,150,160))
    return im
L=json.load(open('shortlist.json'))
tiles=[]
for o in L:
    a=court(o['ida'],o['ya'],f"{o['a']} {o['ya']-1}-{str(o['ya'])[2:]}"); b=court(o['idb'],o['yb'],f"{o['b']} {o['yb']-1}-{str(o['yb'])[2:]}")
    t=Image.new('RGB',(a.width*2+30,a.height+24),(30,33,42)); t.paste(a,(5,22)); t.paste(b,(a.width+25,22))
    ImageDraw.Draw(t).text((6,4),f"{o['pct']} pct  rank {o['rank']}",fill=(255,160,80)); tiles.append(t)
cols=3
for s in range(0,len(tiles),9):
    ch=tiles[s:s+9]; w=ch[0].width; h=ch[0].height
    sheet=Image.new('RGB',(w*cols,h*math.ceil(len(ch)/cols)),(0,0,0))
    for k,t in enumerate(ch): sheet.paste(t,((k%cols)*w,(k//cols)*h))
    sheet.save(f'charts{s//9}.png')
print(len(tiles))
