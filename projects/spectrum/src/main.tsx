import "@fontsource-variable/mona-sans/wdth.css";
import "./styles.css";
import { createRoot } from "react-dom/client";
import { Screening } from "./screening/Screening.tsx";
createRoot(document.getElementById("root")!).render(<Screening />);
