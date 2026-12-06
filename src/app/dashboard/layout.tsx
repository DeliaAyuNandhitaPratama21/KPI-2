import { redirect } from "next/navigation";
import { getCurrentProfile } from "../../lib/supabase/current-profile";
import Sidebar from "../../components/sidebar";
import DashboardTopbar from "../../components/topbar";
import QueryProvider from "../../components/providers/query-provider";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect("/login");
  }

  if (!["Admin", "Project Manager", "Staff"].includes(profile.role)) {
    redirect("/login");
  }

  const canManageTasks =
    profile.role === "Admin" || profile.role === "Project Manager";

  return (
    <QueryProvider userId={profile.id}>
      <div className="min-h-screen bg-[#f7f7f5] text-white">
        <Sidebar name={profile.name} role={profile.role} />

        <main
          className="min-h-screen min-w-0 lg:ml-64"
          style={
            {
              "--task-action-display": canManageTasks
                ? "inline-flex"
                : "none",
            } as React.CSSProperties
          }
        >
          <DashboardTopbar name={profile.name} role={profile.role} />
          {children}
        </main>
      </div>
    </QueryProvider>
  );
}