import {createRoot} from "react-dom/client";
import {FinanceApp} from "../components/finance/FinanceApp";
import "../app/globals.css";
import "../app/landing-details.css";
createRoot(document.getElementById("root")!).render(<FinanceApp/>);
