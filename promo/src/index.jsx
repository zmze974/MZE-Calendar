import React from "react";
import { registerRoot, Composition } from "remotion";
import { Reel, FRAMES } from "./Reel.jsx";
registerRoot(() => <Composition id="Reel" component={Reel} width={1080} height={1920} fps={60} durationInFrames={FRAMES} />);
