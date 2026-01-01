import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { ConnectionStatus } from "@/components/ConnectionStatus";

export const AppShell = () => {
  return (
    <div className="flex min-h-screen text-text">
      <Sidebar />
      <div className="flex min-h-screen flex-1 flex-col">
        <Topbar />
        <ConnectionStatus />
        <main className="flex-1 px-6 pb-10 pt-6">
          <div className="mx-auto w-full max-w-[1200px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
