"""Effets sonores (synthétisés), ducking de la musique et mixage -> out/audio-full.wav et out/audio-no-music.wav"""
import numpy as np,json,os,subprocess
from scipy.signal import butter,sosfilt,sosfiltfilt
from scipy.io import wavfile
import pyloudnorm as pyln
H=os.path.dirname(os.path.abspath(__file__)); O=f'{H}/../out'; SR=48000; M=json.load(open(f'{H}/../src/music.json')); B=M['beat']; N=int(round(74.2*B*60)/60*SR)
rng=np.random.default_rng(974); db=lambda x:10**(x/20)
def filt(x,kind,f,o=2): return sosfilt(butter(o,f,kind,fs=SR,output='sos'),x)
def tt(d): return np.arange(int(d*SR))/SR
def whoosh(d=.62,peak=.62): # bruit filtré dont la bande monte puis redescend, avec panoramique
    t=tt(d); u=t/d; env=np.where(u<peak,(u/peak)**2.2,((1-u)/(1-peak))**1.6); n=rng.standard_normal(t.size)
    bands=[filt(n,'bandpass',[f*.75,f*1.35]) for f in(350,800,1700,3400)]; pos=env*3
    y=sum(b*np.clip(1-abs(pos-i),0,1) for i,b in enumerate(bands))*env; y/=abs(y).max(); return np.stack([y*np.sqrt(1-u),y*np.sqrt(u)],1)*1.2
def impact(d=.75,f0=130,f1=42): # coup sec : sinus grave qui chute + claquement
    t=tt(d); f=f1+(f0-f1)*np.exp(-t*28); y=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*6.5); y=np.tanh(y*1.8)
    y+=.35*filt(rng.standard_normal(t.size),'bandpass',[900,5000])*np.exp(-t*90); return np.stack([y,y],1)/1.3
def snap(d=.16): t=tt(d); y=.6*np.sin(2*np.pi*(70+110*np.exp(-t*50))*t)*np.exp(-t*26)+.3*filt(rng.standard_normal(t.size),'highpass',1800)*np.exp(-t*70); return np.stack([y,y],1)
def pop(f=520,d=.11): t=tt(d); y=np.sin(2*np.pi*np.cumsum(f*(1+.9*(1-np.exp(-t*45))))/SR)*np.exp(-t*38)*np.minimum(1,t*900); return np.stack([y,y],1)
def tick(): t=tt(.03); y=filt(rng.standard_normal(t.size),'bandpass',[2200,6500])*np.exp(-t*220); return np.stack([y,y],1)
def chime(fs,gap=.07): # confirmation douce
    d=.5+gap*len(fs); y=np.zeros(int(d*SR))
    for i,f in enumerate(fs): t=tt(.5); a=int(i*gap*SR); y[a:a+t.size]+=(np.sin(2*np.pi*f*t)+.25*np.sin(4*np.pi*f*t))*np.exp(-t*9)*np.minimum(1,t*400)
    return np.stack([y,y],1)/1.6
def riser(d): t=tt(d); u=t/d; y=filt(rng.standard_normal(t.size),'highpass',1200)*u**3*.5+np.sin(2*np.pi*np.cumsum(180*2**(u*2.2))/SR)*u**2.5*.22; return np.stack([y,y],1)
fx=np.zeros((N,2)); vo=np.zeros((N,2))
def put(bus,x,beat,g,lead=0): # lead : le sommet du son tombe pile sur le temps
    a=int(beat*B*SR-lead*SR); s=max(0,-a); a=max(0,a); x=x[s:s+N-a]; bus[a:a+len(x)]+=x*db(g)
for b in (0,1.5,3,4.5,6): put(fx,snap(),b,-7)
put(fx,riser(2.4*B),5.6,-13); put(fx,impact(1.1,150,38),8,-3); put(fx,whoosh(.8,.35),8,-13,.1)
for b in (16,24,32,40,56): put(fx,whoosh(),b-.15,-11,.38); put(fx,impact(.45),b,-12)
put(fx,whoosh(.45),28,-17,.28); put(fx,whoosh(.9,.75),64.7,-11,.68)
for b,g in ((43,-7),(52,-8),(64.8,-4)): put(fx,impact(),b,g)
for b,f in ((12,520),(20,480),(36,520),(37,585),(38,660),(60,520),(61.5,620),(67,500),(68,600)): put(fx,pop(f),b,-13)
for b in (31,45.6,48.6,50.6,54.2): put(fx,pop(900,.05),b,-15)
put(fx,chime((880,1318.5)),19,-15); put(fx,chime((659.3,880,1318.5)),52,-15); put(fx,whoosh(.4,.5),45.75,-21); put(fx,whoosh(.4,.5),48.75,-21)
for a,z,n in ((28.4,30.1,24),(40.7,42.65,24)):
    for i in range(n): put(fx,tick(),a+(z-a)*(i+rng.uniform(-.2,.2))/n,-19+rng.uniform(-3,1))
# --- voix : coupe-bas, présence, compression, même niveau partout
meter=pyln.Meter(SR,block_size=.2); act=np.zeros(N)
for l in json.load(open(f'{H}/voices.json')):
    _,x=wavfile.read(f'{H}/voices/{l["name"]}.wav'); x=x/32768.; x=filt(x,'highpass',85); x=x+.22*filt(x,'highpass',3500)
    e=np.sqrt(sosfiltfilt(butter(1,18,'low',fs=SR,output='sos'),x**2).clip(1e-9)); ref=np.percentile(e,90); x=x*np.minimum(1,(ref*.6/e)**.45)
    x*=db(-15-meter.integrated_loudness(x)); x*=np.minimum(1,np.minimum(np.arange(x.size),np.arange(x.size)[::-1])/200)
    pan={'h1':-.3,'h2':.3,'h3':-.2,'h4':.2}.get(l['name'],0); put(vo,np.stack([x*(1-max(0,pan)),x*(1+min(0,pan))],1),l['beat'],0)
    a=int(l['beat']*B*SR); act[a:a+x.size]=1
# --- musique : -18 dB sous la voix, plus haute sur l'accroche, le drop et la fin
raw=subprocess.run(['ffmpeg','-v','error','-ss',f"{M['start']}",'-t',f'{N/SR+.1}','-i',f'{H}/music.mp3','-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True,check=True).stdout
mu=np.frombuffer(raw,'f4').reshape(-1,2)[:N].astype(float); mu*=db(-11-pyln.Meter(SR).integrated_loudness(mu))
beat=np.arange(N)/SR/B; hold=int(.16*SR); a2=np.convolve(act,np.ones(hold),'full')[:N]>.5
hook=beat<8; free=np.where(hook,-6,-5.); down=np.where(hook,-12.,-18.) ; tgt=np.where(a2,down,free)
g=np.empty(N//64+1); c=tgt[0]
for i in range(g.size): # attaque 40 ms, retour 260 ms
    v=tgt[min(N-1,i*64)]; k=.04 if v<c else .26; c+=(v-c)*(1-np.exp(-64/SR/k)); g[i]=c
gain=db(np.interp(np.arange(N),np.arange(g.size)*64,g)); mu*=gain[:,None]
mid=mu.mean(1); cut=sosfiltfilt(butter(1,[900,3200],'bandpass',fs=SR,output='sos'),mid)*.45; mu-=(cut*np.interp(np.arange(N),np.arange(0,N,64),a2[::64].astype(float)))[:,None] # place pour la voix
fade=np.interp(beat,[0,.02,72.6,74.2],[0,1,1,0])[:,None]
def master(x,name):
    x=x*fade; wavfile.write(f'{O}/{name}.raw.wav',SR,x.astype('f4')); f='loudnorm=I=-14:TP=-1.2:LRA=9'
    j=subprocess.run(['ffmpeg','-hide_banner','-i',f'{O}/{name}.raw.wav','-af',f+':print_format=json','-f','null','-'],capture_output=True,text=True).stderr; j=json.loads(j[j.rindex('{'):])
    f=f"acompressor=threshold=-16dB:ratio=2.5:attack=8:release=120:makeup=1,"
    y=None; gdb=-14-float(j['input_i'])
    for _ in range(4): # gain + limiteur jusqu'à -14 LUFS exactement
        subprocess.run(['ffmpeg','-v','error','-y','-i',f'{O}/{name}.raw.wav','-af',f+f'volume={gdb:.2f}dB,aresample=192000,alimiter=limit=0.84:attack=3:release=60:level=0,aresample=48000','-c:a','pcm_s24le',f'{O}/{name}.wav'],check=True)
        r=subprocess.run(['ffmpeg','-hide_banner','-i',f'{O}/{name}.wav','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr.split('Summary:')[1]
        i=float(r.split('I:')[1].split()[0]); tp=r.split('Peak:')[-1].split()[0]; gdb+=-14-i
        if abs(i+14)<.15: break
    os.remove(f'{O}/{name}.raw.wav'); print(name,'LUFS',i,'pic vrai',tp)
v=act>0; r=lambda x,m:20*np.log10(np.sqrt((x[m]**2).mean())); late=beat>9
print('voix %.1f dB, musique sous la voix %.1f dB, musique seule %.1f dB'%(r(vo,v&late),r(mu,v&late),r(mu,~a2&late)))
master(vo+fx+mu,'audio-full'); master(vo+fx,'audio-no-music')
