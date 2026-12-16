import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { PreviewIdentidade } from "./PreviewIdentidade";
import "@/styles/console.css";
export default function Page() { assertDevRouteAllowed(); return <PreviewIdentidade />; }
