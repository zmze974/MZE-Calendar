import React from "react";
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, Easing, delayRender, continueRender } from "remotion";
import music from "./music.json";
import qrcode from "../../src/vendor/qrcode.js";

export const FPS = 60;
export const C = { bg: "#090A0C", card: "#14161A", field: "#1D2026", text: "#F0F0F2", muted: "#9C9CA3", blue: "#0A84FF", hi: "#027CFE", lo: "#004CE1", line: "rgba(255,255,255,.09)", ok: "#30D158" };
export const URL_TEXT = "zmze974.github.io/Meridian";

const wait = delayRender("polices");
Promise.all([["Medium", 500], ["SemiBold", 600], ["Bold", 700], ["Black", 900]].map(async ([n, w]) => {
  const f = new FontFace("Meridian UI", `url(${staticFile(`fonts/InterDisplay-${n}.otf`)})`, { weight: String(w) });
  document.fonts.add(await f.load());
})).then(() => continueRender(wait));

/** Temps musical → image. */
export const at = (beat) => beat * music.beat * FPS;
export const useBeat = () => useCurrentFrame() / FPS / music.beat;
export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
export const mix = (v, from, to, easing = Easing.bezier(0.22, 1, 0.36, 1)) => interpolate(v, from, to, { ...clamp, easing });
/** Ressort qui part au temps `beat`. */
export const usePop = (beat, config = {}) => {
  const f = useCurrentFrame();
  return f < at(beat) ? 0 : spring({ frame: f - at(beat), fps: FPS, config: { damping: 13, stiffness: 190, mass: 0.7, ...config } });
};
/** Énergie des basses du morceau à cette image (0 → 1). */
export const useLow = () => music.low[Math.min(music.low.length - 1, useCurrentFrame())];
/** Vaut 1 sur chaque coup de grosse caisse, puis retombe. */
export const useKick = (speed = 7) => {
  const t = useCurrentFrame() / FPS;
  const last = music.kicks.filter((k) => k <= t + 0.008).pop();
  return last === undefined ? 0 : Math.exp(-(t - last) * speed);
};

/** Le paille-en-queue du logo. `wing` : 1 ailes hautes (logo), négatif ailes basses. `tail` : ondulation. */
export const Bird = ({ width = 600, wing = 1, tail = 0, color = "#fff", glow = 0, style }) => {
  // Les ailes s'étirent perpendiculairement à l'épaule, qui reste donc fixe.
  const a = -20.6;
  const flap = `translate(900 637) rotate(${a}) scale(1 ${wing}) rotate(${-a}) translate(-900 -637)`;
  return (
    <svg viewBox="40 300 1180 640" width={width} height={(width * 640) / 1180} style={{ overflow: "visible", filter: glow ? `drop-shadow(0 0 ${glow}px rgba(80,165,255,.9))` : undefined, ...style }}>
      <g fill={color}>
        <g transform={flap}>
          <path d="M642 343C722 432 838 512 837 618C836 648 827 664 813 675L880 700L976 640L974 609C968 470 872 352 642 343Z" />
          <path d="M634 542C702 535 770 540 816 570C828 610 824 642 788 665C770 618 728 570 634 542Z" />
        </g>
        <path d={`M70 ${736 + tail}C300 ${720 + tail * 0.35} 520 ${708 - tail * 0.3} 700 694C760 687 796 681 813 672L976 607C992 588 1020 577 1048 577C1078 579 1090 595 1102 602C1135 605 1165 612 1190 623C1160 621 1130 620 1100 622C1052 627 1032 645 1010 674C984 712 950 751 880 751C815 748 790 728 700 727C520 ${734 - tail * 0.3} 300 ${741 + tail * 0.35} 74 ${742 + tail}C68 ${741 + tail} 67 ${738 + tail} 70 ${736 + tail}Z`} />
      </g>
    </svg>
  );
};

/** Fond : méridiens d'un globe qui tourne, lueur bleue qui respire avec les basses. */
export const Backdrop = () => {
  const f = useCurrentFrame(), low = useLow(), kick = useKick(5);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 46%, rgba(10,132,255,.42), rgba(0,76,225,.12) 38%, transparent 64%)", opacity: 0.5 + low * 0.5, transform: `scale(${1 + kick * 0.06})` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute" }}>
        <g fill="none" stroke="#5AA9FF" strokeWidth="1.5" opacity={0.13 + kick * 0.13} transform="rotate(-18 540 900)">
          {Array.from({ length: 9 }, (_, i) => {
            const x = Math.cos((i / 9) * Math.PI + f * 0.0035);
            return <ellipse key={i} cx="540" cy="900" rx={Math.abs(x) * 760} ry="760" />;
          })}
          {[-0.75, -0.4, 0, 0.4, 0.75].map((y) => <ellipse key={y} cx="540" cy={900 + y * 760} rx={Math.sqrt(1 - y * y) * 760} ry={Math.sqrt(1 - y * y) * 90} />)}
        </g>
      </svg>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(9,10,12,.75), transparent 22%, transparent 76%, rgba(9,10,12,.9))" }} />
    </AbsoluteFill>
  );
};

/** Titre : chaque mot monte sur son temps. `lines` = [[texte, temps, couleur?], …] */
export const Title = ({ lines, top = 190, size = 104, out }) => {
  const b = useBeat();
  const gone = out ? mix(b, [out - 0.5, out], [0, 1], Easing.in(Easing.cubic)) : 0;
  return (
    <div style={{ position: "absolute", top, left: 70, right: 70, opacity: 1 - gone, transform: `translateY(${-60 * gone}px)` }}>
      {lines.map(([text, start, color], i) => <Line key={i} text={text} start={start} color={color} size={size} />)}
    </div>
  );
};
const Line = ({ text, start, color = C.text, size }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: size * 0.24, fontWeight: 700, fontSize: size, lineHeight: 1.1, letterSpacing: "-.035em", color }}>
      {text.split(" ").map((w, i) => {
        const s = spring({ frame: f - at(start) - i * 4, fps: FPS, config: { damping: 15, stiffness: 210, mass: 0.6 } });
        return <span key={i} style={{ display: "inline-block", opacity: Math.min(1, s * 1.6), transform: `translateY(${(1 - s) * 70}px) rotate(${(1 - s) * 5}deg)` }}>{w}</span>;
      })}
    </div>
  );
};

export const Badge = ({ children, beat, icon, solid }) => {
  const s = usePop(beat), k = useKick(9);
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 16, padding: "20px 34px", borderRadius: 99, fontWeight: 600, fontSize: 42, letterSpacing: "-.015em", whiteSpace: "nowrap", color: solid ? "#fff" : C.text, background: solid ? C.blue : C.field, border: `2px solid ${solid ? "transparent" : "rgba(255,255,255,.12)"}`, boxShadow: "0 18px 50px rgba(0,0,0,.5)", opacity: Math.min(1, s * 2), transform: `scale(${s * (1 + k * 0.025)}) rotate(${(1 - s) * -8}deg)` }}>
      {icon}{children}
    </div>
  );
};
export const Dot = ({ color = C.ok }) => <span style={{ width: 18, height: 18, borderRadius: 9, background: color }} />;

/** iPhone. L'intérieur se dessine en points iOS : 393 × 852. */
export const IPhone = ({ scale = 1.7, children, dark = true, time = "9:41", home = true, style }) => (
  <div style={{ width: 393 * scale + 44, height: 852 * scale + 44, position: "relative", ...style }}>
    {[[-6, 0.17, 0.035], [-6, 0.245, 0.07], [-6, 0.335, 0.07]].map(([x, y, h]) => <i key={y} style={{ position: "absolute", left: x, top: `${y * 100}%`, width: 8, height: `${h * 100}%`, borderRadius: "4px 0 0 4px", background: "linear-gradient(90deg,#77797f,#3a3c41)" }} />)}
    <i style={{ position: "absolute", right: -6, top: "27%", width: 8, height: "11%", borderRadius: "0 4px 4px 0", background: "linear-gradient(270deg,#77797f,#3a3c41)" }} />
    <div style={{ position: "absolute", inset: 0, borderRadius: 55 * scale + 22, background: "linear-gradient(125deg,#a5a8ae 0%,#4a4c52 14%,#2b2d31 45%,#55575d 78%,#b4b7bc 100%)", boxShadow: "0 70px 140px rgba(0,0,0,.65), 0 0 110px rgba(10,132,255,.18)" }} />
    <div style={{ position: "absolute", inset: 6, borderRadius: 55 * scale + 16, background: "#000" }} />
    <div style={{ position: "absolute", inset: 22, borderRadius: 55 * scale, overflow: "hidden", background: C.bg }}>
      <div style={{ width: 393, height: 852, transformOrigin: "0 0", transform: `scale(${scale})`, position: "relative", fontWeight: 500 }}>
        {children}
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 54, zIndex: 40, color: dark ? "#fff" : "#000" }}>
          <span style={{ position: "absolute", left: 50, top: 18, fontSize: 17, fontWeight: 600 }}>{time}</span>
          <i style={{ position: "absolute", left: 134, top: 11, width: 125, height: 36, borderRadius: 18, background: "#000" }}><i style={{ position: "absolute", right: 11, top: 12, width: 12, height: 12, borderRadius: 6, background: "radial-gradient(circle at 40% 40%,#27406b,#0a0f1a 70%)" }} /></i>
          <svg style={{ position: "absolute", right: 30, top: 21 }} width="78" height="14" fill="currentColor"><rect x="0" y="8" width="3" height="5" rx="1" /><rect x="5" y="5.500" width="3" height="7.500" rx="1" /><rect x="10" y="3" width="3" height="10" rx="1" /><rect x="15" y="0" width="3" height="13" rx="1" /><path d="M33 2.500a12 12 0 0 1 8.200 3.300l1.400-1.500a14 14 0 0 0-19.200 0l1.400 1.500A12 12 0 0 1 33 2.500zm0 4a8 8 0 0 1 5.400 2.100l1.400-1.500a10 10 0 0 0-13.600 0l1.400 1.500A8 8 0 0 1 33 6.500zm0 3.800a4 4 0 0 0-2.700 1L33 14l2.700-2.700a4 4 0 0 0-2.700-1z" /><rect x="50" y=".7" width="23" height="11.600" rx="3.600" fill="none" stroke="currentColor" opacity=".45" /><rect x="52" y="2.700" width="19" height="7.600" rx="2" /><path d="M74.500 4.500v4a2 2 0 0 0 0-4z" opacity=".5" /></svg>
        </div>
        {home && <i style={{ position: "absolute", bottom: 8, left: 129, width: 135, height: 5, borderRadius: 3, zIndex: 40, background: dark ? "#fff" : "#000" }} />}
      </div>
    </div>
  </div>
);
/** Une capture de l'app, sous la barre d'état. */
export const Shot = ({ name, style }) => <Img src={staticFile(`shots/${name}.png`)} style={{ position: "absolute", top: 54, left: 0, width: 393, ...style }} />;

/** Vrai QR code, qui ouvre le site. */
export const Qr = ({ size, reveal = 1 }) => {
  const q = qrcode(0, "M"); q.addData(`https://${URL_TEXT}/`); q.make();
  const n = q.getModuleCount(), cells = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x) && (x + y) / (2 * n) <= reveal) cells.push(`M${x} ${y}h1.02v1.02h-1.02z`);
  return <svg viewBox={`-2.500 -2.500 ${n + 5} ${n + 5}`} width={size} height={size} style={{ background: "#fff", borderRadius: size * 0.07, display: "block" }}><path d={cells.join("")} fill="#090A0C" /></svg>;
};

/** Doigt : apparaît, appuie au temps `beat`, disparaît. */
export const Tap = ({ x, y, beat }) => {
  const b = useBeat();
  const press = mix(b, [beat - 0.25, beat], [1.7, 1]), ring = mix(b, [beat, beat + 0.9], [0, 1]);
  const show = mix(b, [beat - 0.6, beat - 0.3], [0, 1]) * (1 - mix(b, [beat + 0.15, beat + 0.6], [0, 1]));
  return <div style={{ position: "absolute", left: x, top: y, zIndex: 60 }}>
    <i style={{ position: "absolute", width: 46, height: 46, margin: -23, borderRadius: 23, background: "rgba(10,132,255,.55)", border: "2px solid rgba(255,255,255,.9)", boxSizing: "border-box", opacity: show, transform: `scale(${press})` }} />
    <i style={{ position: "absolute", width: 46, height: 46, margin: -23, borderRadius: 23, border: "3px solid #0A84FF", boxSizing: "border-box", opacity: b >= beat ? 1 - ring : 0, transform: `scale(${1 + ring * 1.8})` }} />
  </div>;
};
