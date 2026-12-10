import { createRoot } from "react-dom/client";
import App from "./App";
import { initTelegram } from "./tg";
import { initTheme } from "./theme";
import "./styles.css";

initTelegram();
initTheme();
createRoot(document.getElementById("root")!).render(<App />);
