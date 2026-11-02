import { redirect } from "next/navigation";

/** Legacy dashboard route: planning always uses the dedicated full-width workspace. */
export default function DashboardIdeasPage() {
  redirect("/plan-studio");
}
