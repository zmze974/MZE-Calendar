import React from "react";
import { AbsoluteFill, Audio, Easing, Img, staticFile, useCurrentFrame } from "remotion";
import { at, Backdrop, Badge, Bird, C, Dot, FPS, IPhone, mix, Qr, Shot, Tap, Title, URL_TEXT, useBeat, useKick, useLow, usePop } from "./kit.jsx";
import music from "./music.json";

export const VERSION = "1.0.1";
export const FRAMES = Math.round(74.2 * music.beat * FPS);
const HOOK = [0, 1.5, 3, 4.5, 6]; // une voix par « Meridian »
const inOut = Easing.inOut(Easing.cubic);

/** Visible seulement entre deux temps. */
const Between = ({ from, to, children }) => { const b = useBeat(); return b >= from && b < to ? children : null; };

/* ---------- 1. Accroche ---------- */
const Hook = () => {
  const b = useBeat(), f = useCurrentFrame(), low = useLow();
  const i = HOOK.filter((h) => b >= h).length - 1, start = HOOK[i], s = usePop(start, { damping: 11, stiffness: 260 });
  const since = b - start, push = 1 + since * 0.035;
  const look = [
    { word: "Meridian.", size: 226, color: C.text },
    { word: "Meridian !", size: 206, color: "#fff", bg: `linear-gradient(180deg,${C.hi},${C.lo})` },
    { word: "Meridian.", size: 226, outline: true },
    { word: "Meridian !", size: 206, color: C.bg, bg: "#F5F6F8" },
    { word: "Meridian.", size: 226, color: C.blue },
  ][i];
  const flash = Math.exp(-since * 9), tilt = [0, -7, 6, -5, 0][i];
  const charge = mix(b, [6.3, 8], [0, 1], Easing.in(Easing.cubic)); // l'oiseau prend son élan
  return (
    <AbsoluteFill>
      {look.bg && <AbsoluteFill style={{ background: look.bg }} />}
      <AbsoluteFill style={{ alignItems: "center", transform: `translateY(${540 + charge * 60}px)` }}>
        <Bird width={660} wing={1 - 1.55 * Math.exp(-since * 3.2) * Math.abs(Math.cos(since * 5)) + charge * 0.3} tail={Math.sin(f * 0.16) * 14} color={i === 3 ? C.lo : "#fff"} glow={i === 3 ? 0 : 16 + low * 40 + flash * 40}
          style={{ transform: `rotate(${tilt * (1 - s * 0.4) - charge * 16}deg) scale(${(0.86 + 0.14 * s) * (1 + flash * 0.1) * (1 - charge * 0.14)})` }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", top: 990 }}>
        <div style={{ fontWeight: 900, fontSize: look.size, letterSpacing: "-.055em", lineHeight: 1, whiteSpace: "nowrap", color: look.outline ? "transparent" : look.color, WebkitTextStroke: look.outline ? `5px ${C.text}` : undefined, transform: `scale(${(1.5 - 0.5 * s) * push}) rotate(${(1 - s) * tilt}deg)`, filter: flash > 0.08 ? `blur(${flash * 9}px)` : undefined }}>{look.word}</div>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#fff", opacity: i === 0 ? 0 : flash * 0.22 }} />
    </AbsoluteFill>
  );
};

/* ---------- 2. L'app ---------- */
const Stage = ({ children, from, drift = 1 }) => { // téléphone posé en 3D, qui réagit aux basses
  const b = useBeat(), s = usePop(from, { damping: 16, stiffness: 120 }), k = useKick(6);
  return <AbsoluteFill style={{ perspective: 2400, alignItems: "center" }}>
    <div style={{ position: "absolute", top: 500, transform: `translateY(${(1 - s) * 900}px) rotateY(${drift * (13 - (b - from) * 2.6)}deg) rotateX(${5 - (b - from) * 0.5}deg) scale(${1 + k * 0.012 + (b - from) * 0.004})` }}>{children}</div>
  </AbsoluteFill>;
};
const Row = ({ top, shift = 0, children }) => <div style={{ position: "absolute", top, left: shift * 2, right: 0, display: "flex", justifyContent: "center", gap: 22, zIndex: 5 }}>{children}</div>;

const Timetable = () => <>
  <Title lines={[["Tes cours,", 8.05], ["en un coup d'œil.", 9, C.blue]]} />
  <Stage from={7.8}><IPhone scale={1.62} home={false}><Shot name="jour" /></IPhone></Stage>
  <Row top={985} shift={175}><Badge beat={12} solid icon={<Offline />}>Hors-ligne</Badge></Row>
</>;
const Offline = () => <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round"><path d="M3 3l18 18M8.500 16.400a5 5 0 0 1 7 0M5 12.900a10 10 0 0 1 5.200-2.700M19 12.900a10 10 0 0 0-2.700-1.900M2 8.800a15 15 0 0 1 4.200-2.600M22 8.800A15 15 0 0 0 10.700 5M12 20h.01" /></svg>;

const Scan = () => {
  const b = useBeat(), done = usePop(20, { damping: 14, stiffness: 160 }), s = usePop(16.2), line = 0.5 + 0.5 * Math.sin((b - 16) * Math.PI * 1.0 - Math.PI / 2);
  const lock = b >= 19 ? Math.exp(-(b - 19) * 4) : 0;
  return <>
    <Title lines={[["Scanne ton QR ADE.", 16.1], ["C'est importé.", 20, C.blue]]} />
    <Stage from={14.2} drift={-1}>
      <IPhone scale={1.62} home={false}>
        <AbsoluteFill style={{ background: "#050607" }} />
        <AbsoluteFill style={{ alignItems: "center", top: 210 }}>
          <div style={{ color: "#fff", fontSize: 22, fontWeight: 600, marginBottom: 46 }}>Scanner un QR code</div>
          <div style={{ position: "relative", transform: `scale(${0.8 + 0.2 * s + lock * 0.07})` }}>
            <Qr size={236} reveal={mix(b, [16.1, 17.4], [0, 1.02])} />
            <svg viewBox="0 0 300 300" width="300" height="300" style={{ position: "absolute", left: -32, top: -32 }} fill="none" stroke={b >= 19 ? C.ok : C.blue} strokeWidth="7" strokeLinecap="round"><path d="M10 62V34a24 24 0 0 1 24-24h28M238 10h28a24 24 0 0 1 24 24v28M290 238v28a24 24 0 0 1-24 24h-28M62 290H34a24 24 0 0 1-24-24v-28" /></svg>
            {b < 19 && <i style={{ position: "absolute", left: -10, right: -10, top: `${line * 96}%`, height: 5, borderRadius: 3, background: C.blue, boxShadow: `0 0 26px 7px ${C.blue}` }} />}
          </div>
          <div style={{ marginTop: 62, fontSize: 19, fontWeight: 600, color: b >= 19 ? C.ok : C.muted }}>{b >= 19 ? "Agenda trouvé" : "Vise le QR code d'ADE"}</div>
        </AbsoluteFill>
        <AbsoluteFill style={{ background: C.bg, transform: `translateY(${(1 - done) * 860}px)` }}><Shot name="jour" /></AbsoluteFill>
      </IPhone>
    </Stage>
  </>;
};

const Track = () => {
  const b = useBeat(), swap = mix(b, [27.7, 28.3], [0, 1], inOut), zoom = usePop(24.9, { damping: 18, stiffness: 110 }) * (1 - swap);
  const text = "R101 vendredi TP boucles", typed = text.slice(0, Math.floor(mix(b, [28.4, 30.1], [0, text.length], Easing.linear)));
  return <>
    {b < 28 ? <Title lines={[["Tes absences,", 24.1], ["par semestre.", 25, C.blue]]} out={28} /> : <Title lines={[["Tes devoirs,", 28.1], ["en une phrase.", 29, C.blue]]} />}
    <Stage from={22.2}>
      <IPhone scale={1.62} home={false}>
        <AbsoluteFill style={{ transform: `translateX(${-swap * 393}px)` }}><AbsoluteFill style={{ transformOrigin: "50% 42%", transform: `scale(${1 + zoom * 0.04})` }}><Shot name="absences" /></AbsoluteFill></AbsoluteFill>
        <AbsoluteFill style={{ background: C.bg, transform: `translateX(${(1 - swap) * 393}px)` }}>
          <Shot name={b < 30.1 ? "devoirs-avant" : b < 31 ? "devoirs-saisie" : "devoirs"} />
          {b < 30.1 && <div style={{ position: "absolute", left: 34, top: 54 + 142, width: 325, height: 48, boxSizing: "border-box", borderRadius: 11, border: `1.500px solid ${C.blue}`, background: C.field, color: C.text, fontSize: 16.5, lineHeight: "45px", paddingLeft: 14 }}>{typed}<i style={{ display: "inline-block", width: 2, height: 20, marginLeft: 2, verticalAlign: -4, background: C.blue }} /></div>}
          <Tap x={196} y={54 + 399} beat={31} />
        </AbsoluteFill>
      </IPhone>
    </Stage>
  </>;
};

const Local = () => {
  const b = useBeat(), s = usePop(30.6, { damping: 16, stiffness: 120 }), k = useKick(6);
  return <>
    <Title lines={[["Zéro compte.", 32.1], ["Zéro pub.", 33.6], ["Tout reste chez toi.", 35, C.blue]]} size={100} />
    <AbsoluteFill style={{ perspective: 2200, alignItems: "center" }}>
      <div style={{ position: "absolute", top: 640, width: 960, transform: `translateY(${(1 - s) * 800}px) rotateX(${8 - (b - 32)}deg) rotateY(${-9 + (b - 32) * 1.6}deg) scale(${1 + k * 0.012})` }}>
        <Window title="Meridian"><Img src={staticFile("shots/semaine.png")} style={{ width: 960, display: "block" }} /></Window>
      </div>
    </AbsoluteFill>
    <Row top={1375}><Badge beat={36} icon={<Dot />}>100 % local</Badge><Badge beat={37} icon={<Dot color={C.blue} />}>Open source</Badge></Row>
    <Row top={1490}><Badge beat={38} solid>Android · Windows · Web</Badge></Row>
  </>;
};
const Window = ({ title, children }) => <div style={{ borderRadius: 22, overflow: "hidden", border: "2px solid rgba(255,255,255,.14)", background: C.card, boxShadow: "0 60px 130px rgba(0,0,0,.7), 0 0 100px rgba(10,132,255,.2)" }}>
  <div style={{ height: 54, display: "flex", alignItems: "center", padding: "0 22px", gap: 14, color: C.muted, fontSize: 24, fontWeight: 500 }}><Img src={staticFile("icon.png")} style={{ width: 28 }} />{title}
    <svg style={{ marginLeft: "auto" }} width="130" height="20" fill="none" stroke={C.muted} strokeWidth="2"><path d="M4 11h16M58 4h14v14H58zM110 4l14 14M124 4l-14 14" /></svg></div>
  {children}</div>;

/* ---------- 3. Installer sur iPhone ---------- */
const ShareIcon = ({ size = 25, color = C.blue }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V2.500M7.800 6.500L12 2.300l4.200 4.200M8 10H5.500v11.500h13V10H16" /></svg>;
const T = { type: 41, load: 43, share: 45.6, scroll: 47, add: 48.6, confirm: 50.6, home: 51.3, icon: 52, open: 54.2 };
const Safari = () => {
  const b = useBeat();
  const typed = URL_TEXT.slice(0, Math.floor(mix(b, [T.type - 0.3, T.load - 0.35], [0, URL_TEXT.length], Easing.linear)));
  const loaded = b >= T.load, bar = mix(b, [T.load - 0.3, T.load + 0.1], [0, 100]);
  const sheet = usePop(T.share + 0.15, { damping: 20, stiffness: 170 }), scroll = mix(b, [T.scroll, T.scroll + 0.9], [0, 1], inOut);
  const dialog = usePop(T.add + 0.15, { damping: 20, stiffness: 170 }), press = b >= T.add - 0.05 && b < T.add + 0.5;
  const item = (label, icon, hot) => <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 50, padding: "0 16px", fontSize: 17, color: "#fff", background: hot && press ? "#5a5a60" : "transparent", borderBottom: "1px solid rgba(255,255,255,.09)" }}>
    <span style={{ fontWeight: hot ? 600 : 500 }}>{label}</span>{icon}</div>;
  const g = (d) => <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
  return <AbsoluteFill style={{ background: "#1c1c1e" }}>
    <AbsoluteFill style={{ background: loaded ? C.bg : "#111113", height: 744 }}>
      {loaded ? <Shot name="site" style={{ opacity: mix(b, [T.load, T.load + 0.4], [0, 1]) }} /> : <div style={{ position: "absolute", top: 320, width: "100%", textAlign: "center", color: "#6d6d72", fontSize: 20 }}>Safari</div>}
    </AbsoluteFill>
    <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 132, background: "#1c1c1e", borderTop: "1px solid rgba(255,255,255,.1)" }}>
      <div style={{ margin: "10px 14px 0", height: 46, borderRadius: 13, background: "#2f2f32", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 18, position: "relative", overflow: "hidden" }}>
        {loaded ? <><svg width="13" height="15" viewBox="0 0 13 15" style={{ marginRight: 7 }}><path d="M1 6.500h11V14H1zM3.500 6.500V4a3 3 0 0 1 6 0v2.500" fill="#fff" stroke="#fff" strokeWidth="1.500" fillOpacity="1" /></svg>zmze974.github.io</> : <>{typed}<i style={{ width: 2, height: 22, background: C.blue, marginLeft: 1 }} /></>}
        <i style={{ position: "absolute", left: 0, bottom: 0, height: 3, width: `${bar}%`, background: C.blue, opacity: b < T.load + 0.3 ? 1 : 0 }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-around", marginTop: 12, padding: "0 6px" }}>{["M15 5l-7 7 7 7", "M9 5l7 7-7 7"].map((d) => <svg key={d} width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#6d6d72" strokeWidth="2" strokeLinecap="round"><path d={d} /></svg>)}<ShareIcon size={27} />{["M12 6c-2-1.500-5-2-9-1.500v14c4-.5 7 0 9 1.500 2-1.500 5-2 9-1.500v-14c-4-.5-7 0-9 1.500zM12 6v14", "M8 8h12v12H8zM16 8V4H4v12h4"].map((d) => <svg key={d} width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={C.blue} strokeWidth="1.700" strokeLinejoin="round"><path d={d} /></svg>)}</div>
    </div>
    <AbsoluteFill style={{ background: "#000", opacity: Math.min(1, sheet) * 0.5 }} />
    <div style={{ position: "absolute", left: 0, right: 0, top: 210, height: 660, borderRadius: "14px 14px 0 0", background: "#232326", overflow: "hidden", transform: `translateY(${(1 - sheet) * 680}px)` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: 16, borderBottom: "1px solid rgba(255,255,255,.09)", color: "#fff", background: "#232326", position: "relative", zIndex: 2 }}><Img src={staticFile("icon.png")} style={{ width: 46, borderRadius: 10 }} /><div><b style={{ fontSize: 17, fontWeight: 600 }}>Meridian</b><div style={{ color: "#98989f", fontSize: 14 }}>zmze974.github.io</div></div></div>
      <div style={{ padding: 16, transform: `translateY(${-scroll * 130}px)` }}>
        <div style={{ display: "flex", gap: 20, marginBottom: 22 }}>{[["AirDrop", "#0A84FF"], ["Messages", "#30D158"], ["Mail", "#409CFF"], ["Notes", "#FFD60A"]].map(([n, c]) => <div key={n} style={{ textAlign: "center", color: "#d0d0d5", fontSize: 12 }}><div style={{ width: 62, height: 62, borderRadius: 15, background: `linear-gradient(180deg,${c},${c}bb)`, marginBottom: 7 }} />{n}</div>)}</div>
        <div style={{ borderRadius: 12, background: "#323236", overflow: "hidden", marginBottom: 16 }}>{item("Copier", g("M8 8h12v12H8zM16 8V4H4v12h4"))}{item("Ajouter à la liste de lecture", g("M3 14a4 4 0 0 1 8 0 4 4 0 0 1-8 0zm10 0a4 4 0 0 1 8 0 4 4 0 0 1-8 0zM11 13q1-1 2 0"))}{item("Ajouter un signet", g("M12 6c-2-1.500-5-2-9-1.500v14c4-.5 7 0 9 1.500 2-1.500 5-2 9-1.500v-14c-4-.5-7 0-9 1.500zM12 6v14"))}</div>
        <div style={{ borderRadius: 12, background: "#323236", overflow: "hidden" }}>{item("Ajouter aux favoris", g("M12 3l2.800 5.800 6.200.8-4.500 4.400 1.100 6.300L12 17.300 6.400 20.300 7.500 14 3 9.600l6.200-.8z"))}{item("Rechercher dans la page", g("M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L21 21"))}{item("Sur l'écran d'accueil", g("M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM12 8v8M8 12h8"), true)}{item("Imprimer", g("M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6z"))}</div>
      </div>
    </div>
    <div style={{ position: "absolute", left: 0, right: 0, top: 60, bottom: 0, borderRadius: "14px 14px 0 0", background: "#1c1c1e", color: "#fff", transform: `translateY(${(1 - dialog) * 820}px)` }}>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "18px 16px", fontSize: 17, color: C.blue }}><span>Annuler</span><b style={{ color: "#fff", fontWeight: 600 }}>Écran d'accueil</b><b style={{ fontWeight: 700 }}>Ajouter</b></div>
      <div style={{ margin: 16, padding: 14, display: "flex", alignItems: "center", gap: 14, borderRadius: 12, background: "#2c2c2e" }}><Img src={staticFile("icon.png")} style={{ width: 62, borderRadius: 14 }} /><div><div style={{ fontSize: 19 }}>Meridian</div><div style={{ color: "#98989f", fontSize: 14, marginTop: 5 }}>https://{URL_TEXT}/</div></div></div>
      <div style={{ padding: "0 26px", color: "#98989f", fontSize: 14, lineHeight: 1.4 }}>Une icône sera ajoutée à ton écran d'accueil pour un accès rapide.</div>
    </div>
    <Tap x={196} y={852 - 52} beat={T.share} />
    <Tap x={196} y={568} beat={T.add} />
    <Tap x={347} y={90} beat={T.confirm} />
  </AbsoluteFill>;
};
const HomeScreen = () => {
  const b = useBeat(), icon = usePop(T.icon, { damping: 9, stiffness: 200 }), open = usePop(T.open + 0.05, { damping: 20, stiffness: 150 }), ring = mix(b, [T.icon, T.icon + 1.4], [0, 1]);
  const apps = [["Calendrier", "#fff", <b key="c" style={{ color: "#111", fontSize: 31, fontWeight: 500 }}>13</b>], ["Photos", "conic-gradient(#ff453a,#ff9f0a,#ffd60a,#30d158,#40c8e0,#0a84ff,#bf5af2,#ff453a)"], ["Plans", "linear-gradient(135deg,#34c759,#5ac8fa)"], ["Météo", "linear-gradient(180deg,#1e6fd9,#6cc1ff)"], ["Notes", "linear-gradient(180deg,#ffd60a 26%,#fafafa 26%)"], ["Horloge", "#111"], ["Musique", "linear-gradient(180deg,#fb5c74,#fa233b)"]];
  const Cell = ({ name, bg, inner }) => <div style={{ width: 62, textAlign: "center", color: "#fff", fontSize: 12.5 }}><div style={{ width: 62, height: 62, borderRadius: 15, background: bg, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 6 }}>{inner}</div>{name}</div>;
  return <AbsoluteFill style={{ background: "radial-gradient(circle at 20% 15%,#2b6fd6,transparent 55%),radial-gradient(circle at 85% 75%,#5b3bd1,transparent 55%),#0b1636" }}>
    <div style={{ position: "absolute", top: 84, left: 28, right: 28, display: "grid", gridTemplateColumns: "repeat(4,62px)", justifyContent: "space-between", rowGap: 24 }}>
      {apps.map(([n, bg, inner]) => <Cell key={n} name={n} bg={bg} inner={inner} />)}
      <div style={{ width: 62, textAlign: "center", color: "#fff", fontSize: 12.5, position: "relative", transform: `scale(${icon})`, zIndex: 3 }}>
        <i style={{ position: "absolute", left: 0, top: 0, width: 62, height: 62, borderRadius: 15, border: "3px solid #7cc0ff", boxSizing: "border-box", opacity: 1 - ring, transform: `scale(${1 + ring * 1.5})` }} />
        <Img src={staticFile("icon.png")} style={{ width: 62, height: 62, borderRadius: 14, marginBottom: 3, display: "block", boxShadow: "0 0 30px rgba(10,132,255,.9)" }} />Meridian</div>
    </div>
    <div style={{ position: "absolute", left: 12, right: 12, bottom: 22, height: 92, borderRadius: 32, background: "rgba(255,255,255,.2)", display: "flex", justifyContent: "space-around", alignItems: "center" }}>{["#30d158", "linear-gradient(180deg,#5ac8fa,#0a84ff)", "#34c759", "linear-gradient(180deg,#f5f5f7,#d5d5da)"].map((c, i) => <div key={i} style={{ width: 62, height: 62, borderRadius: 15, background: c }} />)}</div>
    <Tap x={334} y={201} beat={T.open} />
    {open > 0 && <div style={{ position: "absolute", left: (1 - open) * 303, top: (1 - open) * 170, width: 62 + open * 331, height: 62 + open * 790, borderRadius: 15 + open * 30, overflow: "hidden", background: C.bg, zIndex: 10 }}><div style={{ width: 393, height: 852, transformOrigin: "0 0", transform: `scale(${(62 + open * 331) / 393})`, position: "relative" }}><Shot name="jour" /></div></div>}
  </AbsoluteFill>;
};
const Step = ({ n, from, to, children }) => {
  const b = useBeat(), s = usePop(from), gone = mix(b, [to - 0.35, to], [0, 1], Easing.in(Easing.cubic));
  if (b < from || b >= to) return null;
  return <div style={{ position: "absolute", top: 340, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: 24, opacity: Math.min(1, s * 2) * (1 - gone), transform: `translateX(${(1 - s) * 120 - gone * 120}px)`, fontSize: 52, fontWeight: 600, letterSpacing: "-.025em" }}>
    <span style={{ width: 78, height: 78, borderRadius: 39, background: C.blue, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 44, fontWeight: 700, flex: "none" }}>{n}</span>{children}</div>;
};
const Install = () => {
  const b = useBeat(), s = usePop(38.4, { damping: 16, stiffness: 120 }), k = useKick(6), home = usePop(T.home, { damping: 20, stiffness: 160 });
  const near = mix(b, [T.share - 1, T.share], [0, 1], inOut) * (1 - mix(b, [T.home - 0.3, T.home + 0.6], [0, 1], inOut));
  return <>
    <Title lines={[["Sur iPhone aussi.", 40.1]]} size={112} />
    <Step n="1" from={40.8} to={45}>Ouvre le lien dans Safari</Step>
    <Step n="2" from={45} to={47}>Touche Partager <ShareIcon size={62} /></Step>
    <Step n="3" from={47} to={49.8}>« Sur l'écran d'accueil »</Step>
    <Step n="4" from={49.8} to={51.3}>Touche Ajouter</Step>
    <Step n="✓" from={51.4} to={56.5}>C'est installé.</Step>
    <AbsoluteFill style={{ perspective: 2400, alignItems: "center" }}>
      <div style={{ position: "absolute", top: 480, transform: `translateY(${(1 - s) * 1200}px) rotateY(${(b - 48) * 0.7}deg) scale(${1 + near * 0.05 + k * 0.008})` }}>
        <IPhone scale={1.57} home={b < T.open}>
          <HomeScreen />
          {home < 0.995 && <AbsoluteFill style={{ borderRadius: 50, overflow: "hidden", transformOrigin: "85% 23%", transform: `scale(${1 - home * 0.85})`, opacity: 1 - home }}><Safari /></AbsoluteFill>}
        </IPhone>
      </div>
    </AbsoluteFill>
  </>;
};

/* ---------- 4. Windows ---------- */
const Windows = () => {
  const b = useBeat(), s = usePop(54.6, { damping: 16, stiffness: 120 }), k = useKick(6), hot = b >= 60;
  const row = (name, size, on) => <div style={{ display: "flex", alignItems: "center", gap: 20, padding: "30px 32px", borderTop: `1px solid ${C.line}`, fontSize: 32, fontWeight: on ? 600 : 500, color: on ? "#fff" : C.muted, background: on && hot ? "rgba(10,132,255,.2)" : "transparent" }}>
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={on ? C.blue : C.muted} strokeWidth="1.800" strokeLinejoin="round"><path d="M12 2.500l8.500 4.700v9.600L12 21.500l-8.500-4.700V7.200zM3.500 7.200L12 12l8.500-4.800M12 12v9.500" /></svg>{name}<span style={{ marginLeft: "auto", color: C.muted, fontSize: 28 }}>{size}</span></div>;
  return <>
    <Title lines={[["Et sur Windows ?", 56.1], ["Un simple .msi.", 58, C.blue]]} />
    <AbsoluteFill style={{ perspective: 2200, alignItems: "center" }}>
      <div style={{ position: "absolute", top: 620, width: 950, transform: `translateY(${(1 - s) * 900}px) rotateX(${7 - (b - 56) * 0.8}deg) rotateY(${8 - (b - 56) * 1.5}deg) scale(${1 + k * 0.012})` }}>
        <Window title="GitHub · zmze974/Meridian">
          <div style={{ padding: "34px 32px 30px", display: "flex", alignItems: "center", gap: 22, background: C.bg }}><Img src={staticFile("icon.png")} style={{ width: 92 }} /><div><div style={{ fontSize: 48, fontWeight: 700, letterSpacing: "-.02em" }}>Meridian v{VERSION}</div><div style={{ color: C.muted, fontSize: 28, marginTop: 6 }}>Releases</div></div><span style={{ marginLeft: "auto", padding: "8px 22px", borderRadius: 99, border: `2px solid ${C.ok}`, color: C.ok, fontSize: 28, fontWeight: 600 }}>Latest</span></div>
          <div style={{ background: C.bg }}>{row(`Meridian_${VERSION}_x64_en-US.msi`, "3,4 Mo", true)}{row(`Meridian-v${VERSION}.apk`, "17,5 Mo")}</div>
        </Window>
      </div>
    </AbsoluteFill>
    <Row top={1290}><Badge beat={60} solid icon={<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2.500l8 3v6c0 5-3.400 8.400-8 10-4.600-1.600-8-5-8-10v-6zM8.500 12l2.500 2.500 4.500-5" /></svg>}>Propre, sans virus</Badge></Row>
    <Row top={1405}><Badge beat={61.5} icon={<Dot color={C.blue} />}>Code ouvert sur GitHub</Badge></Row>
  </>;
};

/* ---------- 5. Fin ---------- */
const Outro = () => {
  const b = useBeat(), f = useCurrentFrame(), k = useKick(5), low = useLow();
  const land = usePop(64.7, { damping: 12, stiffness: 150 }), fly = mix(b, [63.5, 64.8], [0, 1], Easing.out(Easing.cubic)), word = usePop(65.5), ring = mix(b, [64.8, 67.3], [0, 1]);
  return <AbsoluteFill style={{ alignItems: "center" }}>
    <i style={{ position: "absolute", top: 430, width: 420, height: 420, borderRadius: 100, border: `5px solid ${C.blue}`, boxSizing: "border-box", opacity: b > 64.8 ? 1 - ring : 0, transform: `scale(${1 + ring * 1.4})` }} />
    <div style={{ position: "absolute", top: 430, width: 420, height: 420, borderRadius: 98, background: `linear-gradient(180deg,${C.hi},${C.lo})`, boxShadow: `0 0 ${70 + low * 130}px rgba(10,132,255,${0.45 + k * 0.35})`, transform: `scale(${land * (1 + k * 0.03)})` }} />
    <div style={{ position: "absolute", top: 430, width: 420, height: 420, display: "flex", alignItems: "center", justifyContent: "center", transform: `translate(${(1 - fly) * -900}px, ${(1 - fly) * -520 + Math.sin(f * 0.05) * 3}px) rotate(${(1 - fly) * 24}deg) scale(${1.9 - fly * 0.9 + k * 0.03})` }}>
      <Bird width={372} wing={b < 64.8 ? 0.3 + 0.7 * Math.cos((b - 63.6) * 9) : 1 - 0.9 * Math.exp(-(b - 64.8) * 2.4) * Math.cos((b - 64.8) * 6) - k * 0.1} tail={Math.sin(f * 0.13) * 12 * (1.3 - fly)} style={{ marginTop: 6 }} /></div>
    <div style={{ position: "absolute", top: 920, fontWeight: 900, fontSize: 214, letterSpacing: "-.055em", lineHeight: 1, opacity: Math.min(1, word * 1.5), transform: `translateY(${(1 - word) * 90}px) scale(${1 + k * 0.012})` }}>Meridian</div>
    <Fade beat={67} top={1165}><span style={{ fontSize: 52, fontWeight: 600, letterSpacing: "-.02em" }}>Disponible maintenant <span style={{ color: C.muted }}>· v{VERSION}</span></span></Fade>
    <Fade beat={68} top={1275}><span style={{ display: "inline-block", padding: "26px 46px", borderRadius: 99, background: "#fff", color: C.bg, fontSize: 48, fontWeight: 700, letterSpacing: "-.02em", transform: `scale(${1 + k * 0.02})` }}>{URL_TEXT}</span></Fade>
    <Fade beat={69} top={1425}><span style={{ fontSize: 36, color: C.muted }}>Android · Windows · iPhone via le web</span></Fade>
  </AbsoluteFill>;
};
const Fade = ({ beat, top, children }) => { const s = usePop(beat); return <div style={{ position: "absolute", top, whiteSpace: "nowrap", opacity: Math.min(1, s * 1.5), transform: `translateY(${(1 - s) * 50}px)` }}>{children}</div>; };

/* ---------- Transitions : l'oiseau traverse et découvre la scène suivante ---------- */
const SCENES = [[0, 8, Hook], [8, 16, Timetable], [16, 24, Scan], [24, 32, Track], [32, 40, Local], [40, 56, Install], [56, 64, Windows], [64, 99, Outro]];
const LEAD = 0.75; // le balayage finit un quart de temps après le temps fort
const wipeOf = (b, start) => mix(b, [start - LEAD, start + 0.25], [0, 1], inOut);
const Flight = ({ start, up }) => {
  const b = useBeat(), p = wipeOf(b, start);
  if (p <= 0 || p >= 1) return null;
  const x = -760 + p * 2000, y = 900 + (up ? 1 : -1) * (300 - p * 600) - Math.sin(p * Math.PI) * 160;
  return <div style={{ position: "absolute", left: x - 420, top: y - 220 }}><Bird width={840} wing={0.3 + 0.7 * Math.cos((b - start) * Math.PI * 2.6)} tail={Math.sin(b * 6) * 26} glow={46} style={{ transform: `rotate(${(up ? -1 : 1) * 15}deg)` }} /></div>;
};

export const Reel = ({ audio }) => {
  const b = useBeat(), drop = b >= 8 ? Math.exp(-(b - 8) * 3) : 0, hit = b >= T.load ? Math.exp(-(b - T.load) * 5) : 0;
  return (
    <AbsoluteFill style={{ background: C.bg, color: C.text, fontFamily: "'Meridian UI', sans-serif", overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${1 + drop * 0.05 + hit * 0.02}) translateY(${drop * Math.sin(b * 40) * 10}px)` }}>
        <Backdrop />
        {SCENES.map(([from, to, Scene], i) => {
          if (b < from - (i > 1 ? LEAD : 0) || b >= to + (i > 0 ? 0.25 : 0)) return null;
          const inn = i > 1 ? wipeOf(b, from) : 1, out = i > 0 && i < SCENES.length - 1 ? wipeOf(b, to) : 0;
          return <AbsoluteFill key={i} style={{ clipPath: inn < 1 || out > 0 ? `polygon(${out * 130 - 15}% 0, ${inn * 130}% 0, ${inn * 130 - 15}% 100%, ${out * 130 - 30}% 100%)` : undefined }}><Scene /></AbsoluteFill>;
        })}
        {[16, 24, 32, 40, 56].map((s, i) => <Flight key={s} start={s} up={i % 2 === 0} />)}
        <Launch />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: "#cfe6ff", opacity: drop * 0.55 }} />
      <AbsoluteFill style={{ background: "#000", opacity: mix(b, [73.2, 74.2], [0, 1], Easing.linear) }} />
      {audio && <Audio src={staticFile(audio)} />}
    </AbsoluteFill>
  );
};
/** Au drop, l'oiseau décolle de l'accroche et file vers le haut. */
const Launch = () => {
  const b = useBeat(), p = mix(b, [8, 9.3], [0, 1], Easing.in(Easing.quad));
  if (b < 8 || p >= 1) return null;
  return <div style={{ position: "absolute", left: 210 + p * 900, top: 600 - p * 1150 }}><Bird width={660} wing={0.3 + 0.7 * Math.cos((b - 8) * 11)} tail={Math.sin(b * 8) * 24} glow={50} style={{ transform: `rotate(${-16 - p * 22}deg) scale(${0.86 + p * 0.5})` }} /></div>;
};
