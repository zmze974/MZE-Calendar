"""Voix françaises (edge-tts). Chaque phrase tient dans son créneau musical, sinon elle est redite un peu plus vite."""
import asyncio,certifi,json,os,subprocess
if os.environ.get("SSL_CERT_FILE"): certifi.where=lambda: os.environ["SSL_CERT_FILE"]
import edge_tts
PROXY=os.environ.get("HTTPS_PROXY")
H=os.path.dirname(os.path.abspath(__file__)); B=json.load(open(f'{H}/../src/music.json'))['beat']; os.makedirs(f'{H}/voices',exist_ok=True)
R,V,HE,D,E='fr-FR-RemyMultilingualNeural','fr-FR-VivienneMultilingualNeural','fr-FR-HenriNeural','fr-FR-DeniseNeural','fr-FR-EloiseNeural'
# nom, temps de départ, temps de fin au plus tard, voix, débit %, hauteur Hz, texte
LINES=[('h1',0,1.7,D,5,0,'Meridian.'),('h2',1.5,3.2,HE,8,-4,'Meridian !'),('h3',3,4.7,E,5,6,'Meridian ?'),('h4',4.5,6.2,V,8,4,'Meridian !'),('h5',6,8,R,-4,-6,'Meridian.'),
('v1',8.4,15.6,R,10,0,"Tous tes cours de la fac, en un coup d'œil. Et même sans réseau !"),
('v2',16.2,19.6,R,10,0,"Tu scannes ton QR code A D E…"),('v2b',20,23.6,R,8,2,"et hop, c'est importé !"),
('v3',24.1,27.9,R,8,0,"Suis tes absences par semestre."),('v4',28.1,31.8,R,8,0,"Note tes devoirs en une phrase."),
('v5',32.1,39.4,R,8,0,"Zéro compte, zéro pub : tout reste sur ton appareil."),
('i1',40.1,44.8,V,12,0,"Sur iPhone ? Ouvre le lien dans Safari."),('i2',45,46.9,V,10,0,"Touche Partager,"),('i3',47.1,50,V,10,0,"puis « Sur l'écran d'accueil »,"),('i4',50.2,51.8,V,8,0,"Ajouter…"),('i5',52.1,55.6,V,8,4,"et voilà, c'est installé !"),
('w1',56.2,63.4,HE,10,0,"Sur Windows ? Un installeur propre, sans virus, sur Guite Hub."),
('o1',65.4,67.2,R,-4,-4,"Meridian."),('o2',67.5,73,R,4,0,"Disponible maintenant, et c'est gratuit.")]
def dur(f): return float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout)
async def one(n,a,z,voice,rate,pitch,text):
    mp3,wav=f'{H}/voices/{n}.mp3',f'{H}/voices/{n}.wav'
    for _ in range(4):
        await edge_tts.Communicate(text,voice,rate=f'{rate:+d}%',pitch=f'{pitch:+d}Hz',proxy=PROXY).save(mp3)
        subprocess.run(['ffmpeg','-v','error','-y','-i',mp3,'-af','silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.03,areverse','-ar','48000','-ac','1',wav],check=True)
        d,slot=dur(wav),(z-a)*B
        if d<=slot: break
        rate=min(45,int((100+rate)*d/slot-100)+3)
    print(f'{n:4} {d:.2f}s / {slot:.2f}s débit {rate:+d}% {voice[6:-6]:22} {text}'); return dict(name=n,beat=a,dur=d)
async def main(): json.dump(await asyncio.gather(*[one(*l) for l in LINES]),open(f'{H}/voices.json','w'))
asyncio.run(main())
