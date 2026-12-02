import Link from "next/link";
import AppIcon from "@/components/app-icon";
import { getSyntheticPilotWorkflows } from "@/lib/pilot/synthetic-demos";
import PilotDemosWorkbench from "./pilot-demos-workbench";

export default function PilotDemosPage() {
  const workflows = getSyntheticPilotWorkflows();

  return (
    <main className="ar-flow-page" style={{ maxWidth: 1180 }}>
      <header className="ar-flow-heading">
        <div>
          <p className="ar-flow-date">Synthetic Pilot Walkthroughs</p>
          <h1>Pilot workflow demonstrations</h1>
          <p>Step through three realistic brand flows without modifying live workspace records.</p>
        </div>
        <Link href="/dashboard" className="ar-flow-primary">
          <AppIcon name="arrow-left" size={16} /> Back to overview
        </Link>
      </header>

      <PilotDemosWorkbench workflows={workflows} />
    </main>
  );
}
