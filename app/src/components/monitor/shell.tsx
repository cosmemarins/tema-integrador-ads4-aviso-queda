import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Activity, History, LogOut, GraduationCap, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand, Disclaimer } from "./brand";
import { getSupabase } from "@/lib/external-supabase";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
export function MonitorShell({
  children,
  tab,
}: {
  children: ReactNode;
  tab: "painel" | "historico";
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const query = useQueryClient();
  const [busy, setBusy] = useState(false);
  const logout = async () => {
    setBusy(true);
    await query.cancelQueries();
    query.clear();
    const { error } = await getSupabase().auth.signOut();
    if (error) {
      toast.error("Não foi possível sair. Tente novamente.");
      setBusy(false);
      return;
    }
    await navigate({ to: "/", replace: true });
    await router.invalidate();
  };
  return (
    <div className="app-shell">
      <header className="app-header">
        <Brand />
        <div className="header-end">
          <span className="header-label">
            <GraduationCap size={14} className="inline mr-2" />
            PROJETO ACADÊMICO DE IOT
          </span>
          <Button variant="ghost" onClick={() => void logout()} disabled={busy}>
            {busy ? <LoaderCircle className="spin" /> : <LogOut />}Sair
          </Button>
        </div>
      </header>
      <main>{children}</main>
      <Disclaimer />
      <nav className="bottom-nav" aria-label="Navegação principal">
        <Link
          to="/painel"
          className={tab === "painel" ? "active" : ""}
          aria-current={tab === "painel" ? "page" : undefined}
        >
          <Activity />
          Painel
        </Link>
        <Link
          to="/historico"
          className={tab === "historico" ? "active" : ""}
          aria-current={tab === "historico" ? "page" : undefined}
        >
          <History />
          Histórico
        </Link>
      </nav>
    </div>
  );
}
