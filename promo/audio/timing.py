"""Cale la vidéo sur la musique : grille des temps + énergie des basses image par image -> src/music.json"""
import librosa,numpy as np,json,os
here=os.path.dirname(os.path.abspath(__file__)); FPS=60; DUR=39
y,sr=librosa.load(f'{here}/music.mp3',sr=22050,duration=70); hop=64
S=np.abs(librosa.stft(y,n_fft=1024,hop_length=hop)); f=librosa.fft_frequencies(sr=sr,n_fft=1024)
x=np.log1p(S[(f>=20)&(f<150)]); d=np.maximum(0,x[:,4:]-x[:,:-4]).sum(0); d/=d.max(); T=(np.arange(d.size)+2)*hop/sr
# la boucle de basse se répète : autocorrélation du flux grave entre 17 et 33 s
a=d[int(17*sr/hop):int(33.8*sr/hop)]-d.mean(); ac=np.correlate(a,a,'full')[a.size-1:]
lo,hi=int(3.8*sr/hop),int(4.6*sr/hop); loop=(lo+ac[lo:hi].argmax())*hop/sr
beat=loop/8; drop=T[np.where((T>16.9)&(T<17.4))[0][d[(T>16.9)&(T<17.4)].argmax()]]
start=drop-loop
pk=librosa.util.peak_pick(d,pre_max=30,post_max=30,pre_avg=120,post_avg=120,delta=.18,wait=40)
kicks=[round(float(T[i]-start),3) for i in pk if 0<=T[i]-start<DUR]
e=np.convolve(S[(f>=30)&(f<140)].sum(0),np.ones(12)/12,'same'); e/=np.percentile(e,98)
low=[round(float(min(1,e[min(e.size-1,int((start+k/FPS)*sr/hop))])),3) for k in range(DUR*FPS)]
json.dump(dict(start=float(start),beat=float(beat),loop=float(loop),kicks=kicks,low=low),open(f'{here}/../src/music.json','w'))
print('départ %.3f boucle %.4f temps %.4f (%.1f BPM)'%(start,loop,beat,60/beat)); print('coups (en temps depuis le début):',[round(k/beat,1) for k in kicks])
rms=librosa.feature.rms(y=y[int(start*sr):],hop_length=int(beat*sr))[0]; print('niveau par temps',[int(20*np.log10(r+1e-6)) for r in rms[:75]])
