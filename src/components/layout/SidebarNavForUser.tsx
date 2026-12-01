import { getCurrentUser } from "@/lib/auth";
import { SidebarNav } from "./SidebarNav";

/** Sidebar menu; administration items are only shown to admins. */
export async function SidebarNavForUser() {
  const user = await getCurrentUser();
  return <SidebarNav isAdmin={user.isAdmin} />;
}
