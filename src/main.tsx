import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "../css/style.css";
import { App } from "./App";
import { audio } from "./player/store";
import "./library/libraryStore.js";
import "../vendor/liquid-glass/engine.js";
import { bindLibrary } from "./library/bindLibrary.js";
import { bindGlass } from "./effects/glass.js";

const root = createRoot(document.getElementById("root")!);
flushSync(() => root.render(<App />));
void bindLibrary(audio);
bindGlass();
