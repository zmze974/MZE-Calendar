# Vidéo promotionnelle de Meridian

Reel vertical 1080 × 1920, 60 i/s, animé avec Remotion et calé sur la musique.
La musique n'est pas fournie : place ton fichier dans `audio/music.mp3`.

```bash
npm install
pip install numpy scipy librosa pyloudnorm edge-tts
python audio/timing.py     # tempo et basses -> src/music.json
python audio/voices.py     # voix françaises (edge-tts, demande internet)
python audio/mix.py        # effets, ducking, -14 LUFS
npm run render             # image seule -> out/video.mp4
bash tools/assemble.sh     # les deux vidéos finales
```

`tools/captures.cjs` refait les captures de l'app (après `npm run build:web` à la racine).
