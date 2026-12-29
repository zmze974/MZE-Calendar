import librosa,numpy as np,sys
y,sr=librosa.load(sys.argv[1],sr=22050)
t,b=librosa.beat.beat_track(y=y,sr=sr,units='time'); print('tempo',t,'beats',len(b), 'écart',np.median(np.diff(b)))
S=np.abs(librosa.stft(y,n_fft=2048,hop_length=512)); f=librosa.fft_frequencies(sr=sr)
low=S[f<120].sum(0); mid=S[(f>300)&(f<3400)].sum(0); fps=sr/512
for s in range(0,int(len(y)/sr),4):
    a,z=int(s*fps),int((s+4)*fps); r=np.sqrt((y[s*sr:(s+4)*sr]**2).mean())
    print(f'{s:4d}s rms {20*np.log10(r+1e-6):6.1f} low {low[a:z].mean():7.1f} mid {mid[a:z].mean():7.1f}', '#'*int(r*120))
