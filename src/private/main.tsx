import { createRoot } from "react-dom/client";

import "@fontsource/inter/300.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";

import "../index.css";
import "../styles/dashboard-theme.css";

import App from "./App";

createRoot(document.getElementById("root")!).render(<App />);
