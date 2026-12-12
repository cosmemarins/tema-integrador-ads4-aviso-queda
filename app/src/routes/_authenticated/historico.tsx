import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  TriangleAlert,
  Hand,
  Check,
  X,
  History,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { MonitorShell } from "@/components/monitor/shell";
import { getSupabase } from "@/lib/external-supabase";
import { DISPOSITIVO_ID } from "@/lib/config";
import {
  eventLabels,
  periodStart,
  formatDate,
  formatTime,
  HISTORY_PAGE_SIZE,
  type DeviceEvent,
} from "@/lib/device";
export const Route = createFileRoute("/_authenticated/historico")({
  head: () => ({
    meta: [
      { title: "Histórico de eventos | Aviso de Queda" },
      {
        name: "description",
        content:
          "Histórico real de quedas, pânico e encerramentos do dispositivo, com filtros por tipo e período.",
      },
      { property: "og:title", content: "Histórico de eventos — Aviso de Queda" },
      {
        property: "og:description",
        content: "Consulte os eventos e os reconhecimentos do dispositivo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EventHistory,
});
function EventHistory() {
  const [type, setType] = useState("todos");
  const [period, setPeriod] = useState("7");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<DeviceEvent[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const fetchRows = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      let query = getSupabase()
        .from("eventos")
        .select("id,dispositivo_id,tipo,criado_em,reconhecido_por,reconhecido_em", {
          count: "exact",
        })
        .eq("dispositivo_id", DISPOSITIVO_ID)
        .gte("criado_em", periodStart(period, Date.now()))
        .order("criado_em", { ascending: false })
        .order("id", { ascending: false });
      if (type !== "todos") query = query.eq("tipo", type);
      const {
        data,
        error: err,
        count: total,
      } = await query.range(page * HISTORY_PAGE_SIZE, (page + 1) * HISTORY_PAGE_SIZE - 1);
      if (err) throw err;
      setRows((data ?? []) as DeviceEvent[]);
      setCount(total ?? 0);
    } catch {
      setError("Não foi possível carregar o histórico. Verifique sua conexão e tente novamente.");
    } finally {
      setLoading(false);
    }
  }, [type, period, page]);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (active) void fetchRows();
    };
    refresh();
    const channel = getSupabase()
      .channel(`historico-${type}-${period}-${page}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "eventos",
          filter: `dispositivo_id=eq.${DISPOSITIVO_ID}`,
        },
        refresh,
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") refresh();
      });
    window.addEventListener("online", refresh);
    return () => {
      active = false;
      void getSupabase().removeChannel(channel);
      window.removeEventListener("online", refresh);
    };
  }, [fetchRows, type, period, page]);
  return (
    <MonitorShell tab="historico">
      <div className="page-content">
        <div className="page-heading">
          <div>
            <h1>Histórico de eventos</h1>
            <p>Os registros de cuidado do dispositivo.</p>
          </div>
          <History className="text-primary" size={25} />
        </div>
        <div className="filters">
          <div className="filter-field">
            <label htmlFor="type">Tipo de evento</label>
            <select
              id="type"
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(0);
              }}
            >
              <option value="todos">Todos os eventos</option>
              {Object.entries(eventLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="period">Período</label>
            <select
              id="period"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setPage(0);
              }}
            >
              <option value="hoje">Hoje</option>
              <option value="7">Últimos 7 dias</option>
              <option value="30">Últimos 30 dias</option>
            </select>
          </div>
        </div>
        {error ? (
          <div className="connection-error mt-6" role="alert">
            <span>{error}</span>
            <Button variant="ghost" size="sm" onClick={() => void fetchRows()}>
              <RefreshCw />
              Tentar novamente
            </Button>
          </div>
        ) : loading ? (
          <div className="empty-list" role="status">
            Carregando eventos…
          </div>
        ) : rows.length ? (
          rows.map((e) => (
            <article className="history-row" key={e.id}>
              <span
                className={`history-icon ${e.tipo === "queda" || e.tipo === "panico" ? "danger" : ""}`}
              >
                {e.tipo === "queda" ? (
                  <TriangleAlert size={20} />
                ) : e.tipo === "panico" ? (
                  <Hand size={20} />
                ) : e.tipo === "cancelado_pela_usuaria" ? (
                  <X size={20} />
                ) : (
                  <Check size={20} />
                )}
              </span>
              <div>
                <h3>{eventLabels[e.tipo]}</h3>
                {(e.tipo === "queda" || e.tipo === "panico") && (
                  <p>
                    {e.reconhecido_em
                      ? `Reconhecido às ${formatTime(e.reconhecido_em)} (em ${Math.max(0, Math.floor((Date.parse(e.reconhecido_em) - Date.parse(e.criado_em)) / 60000))} min)`
                      : "Não reconhecido"}
                  </p>
                )}
              </div>
              <time className="history-date" dateTime={e.criado_em}>
                {formatDate(e.criado_em)}
                <br />
                {formatTime(e.criado_em, true)}
              </time>
            </article>
          ))
        ) : (
          <div className="chart-empty">
            <History />
            <span>Nenhum evento neste período</span>
          </div>
        )}
        <div className="pagination">
          <span>
            {count} {count === 1 ? "evento" : "eventos"} · Página {page + 1}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Página anterior"
              title="Página anterior"
              disabled={page === 0 || loading}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Próxima página"
              title="Próxima página"
              disabled={(page + 1) * 50 >= count || loading}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </div>
    </MonitorShell>
  );
}
