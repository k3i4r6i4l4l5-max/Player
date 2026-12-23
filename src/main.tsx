import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "../css/style.css";
import { App } from "./App";
import { audio } from "./player/store";
import "../js/library.js";
import "../vendor/liquid-glass/engine.js";
import { bindLibrary } from "../js/app.js";
import { bindGlass } from "../js/glass.js";

const root = createRoot(document.getElementById("root")!);
flushSync(() => root.render(<App />));
void bindLibrary(audio);
bindGlass();
