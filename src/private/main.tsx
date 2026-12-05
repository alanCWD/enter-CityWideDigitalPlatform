import { createRoot } from "react-dom/client";

/* Inter is the self-hosted variable face declared in index.css (one latin file). */
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";

import "../index.css";
import "../styles/dashboard-theme.css";

import App from "./App";

createRoot(document.getElementById("root")!).render(<App />);
