import { redirect } from "next/navigation";

/** Legacy link support; Ideation Studio is its own full-page workspace. */
export default function LegacyPlanStudio() { redirect("/ideation-studio"); }
