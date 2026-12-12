import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Activity,
  ShieldCheck,
  Radio,
  Wifi,
  WifiOff,
  Volume2,
  VolumeX,
  FlaskConical,
  Send,
  TriangleAlert,
  Hand,
  Check,
  RefreshCw,
  LoaderCircle,
  Clock3,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
  Tooltip,
} from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MonitorShell } from "@/components/monitor/shell";
import { useMonitor } from "@/components/monitor/use-monitor";
import { useAlarm } from "@/components/monitor/use-alarm";
import { getSupabase } from "@/lib/external-supabase";
import { DISPOSITIVO_ID } from "@/lib/config";
import {
  actionLabels,
  openAlerts,
  signalStatus,
  recentReadings,
  formatTime,
  commandPayload,
  recognitionPayload,
  type Action,
} from "@/lib/device";
export const Route = createFileRoute("/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: "Painel de cuidado | Aviso de Queda" },
      {
        name: "description",
        content: "Status do dispositivo, alertas de queda e pânico e aceleração em tempo real.",
      },
      { property: "og:title", content: "Painel de cuidado — Aviso de Queda" },
      {
        property: "og:description",
        content: "Acompanhe o dispositivo e reconheça os alertas de cuidado.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});
function Dashboard() {
  const { user } = Route.useRouteContext();
  const monitor = useMonitor();
  const {
    device,
    readings,
    events,
    commands,
    now,
    loading,
    error,
    connected,
    closedNotice,
    refresh,
  } = monitor;
  const alerts = openAlerts(events, now);
  const alert = alerts[0];
  const alarm = useAlarm(alert?.id);
  const [busy, setBusy] = useState<Action | null>(null);
  const status = signalStatus(readings.at(-1)?.criado_em, device?.ultimo_contato, now);
  const chart = recentReadings(readings, now).map((r) => ({ ...r, time: Date.parse(r.criado_em) }));
  const send = async (action: Action) => {
    setBusy(action);
    try {
      const db = getSupabase();
      const { error: insertError } = await db
        .from("comandos")
        .insert(commandPayload(DISPOSITIVO_ID, action));
      if (insertError) throw insertError;
      if (action === "reconhecer") {
        const { error: updateError } = await db
          .from("eventos")
          .update(recognitionPayload(user.id, Date.now()))
          .eq("dispositivo_id", DISPOSITIVO_ID)
          .in(
            "id",
            alerts.map((e) => e.id),
          )
          .is("reconhecido_em", null);
        if (updateError) {
          toast.error("Comando enviado, mas o alerta não foi reconhecido no app. Tente novamente.");
          await refresh();
          return;
        }
        toast.success("Ajuda a caminho. Alerta reconhecido.");
      } else
        toast.success(
          action === "testar"
            ? "Teste enviado. Aguarde a confirmação do dispositivo."
            : "Comando de silêncio enviado. O alerta permanece aberto.",
        );
      await refresh();
    } catch {
      toast.error(
        "Não foi possível concluir a operação. Verifique a conexão e os últimos comandos antes de tentar novamente.",
      );
    } finally {
      setBusy(null);
    }
  };
  return (
    <MonitorShell tab="painel">
      <div className="page-content">
        <div className="page-heading">
          <div>
            <h1>Painel de cuidado</h1>
            <p>Um olhar atento, onde você estiver.</p>
          </div>
          <span className="live-label">
            <span className={connected ? "live-dot" : ""} />
            {connected ? "Em tempo real" : "Conectando…"}
          </span>
        </div>
        {error && (
          <div className="connection-error" role="alert">
            <span>{error}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void refresh().catch(() => toast.error("Não foi possível atualizar."))}
            >
              <RefreshCw />
              Atualizar
            </Button>
          </div>
        )}
        {alert && (
          <section className="alert-card" role="alert">
            <div className="alert-heading">
              {alert.tipo === "queda" ? <TriangleAlert /> : <Hand />}
              <div>
                <h2>{alert.tipo === "queda" ? "QUEDA DETECTADA" : "BOTÃO DE PÂNICO"}</h2>
                <span>
                  {device?.apelido || DISPOSITIVO_ID} · {formatTime(alert.criado_em)} · há{" "}
                  {Math.max(0, Math.floor((now - Date.parse(alert.criado_em)) / 60000))} min
                </span>
              </div>
            </div>
            <p>O dispositivo enviou um alerta. Sua atenção é necessária.</p>
            <div className="alert-actions">
              <Button
                className="alert-help"
                onClick={() => void send("reconhecer")}
                disabled={busy !== null}
              >
                {busy === "reconhecer" ? <LoaderCircle className="spin" /> : <Check />}Ajuda a
                caminho
              </Button>
              <Button
                variant="outline"
                className="alert-silence"
                onClick={() => void send("silenciar")}
                disabled={busy !== null}
              >
                <VolumeX />
                Silenciar dispositivo
              </Button>
            </div>
          </section>
        )}
        {closedNotice && !alert && (
          <div className="notice" role="status">
            <Check size={18} />
            Alerta encerrado no dispositivo
          </div>
        )}
        <div className="overview-grid">
          <section className="status-card">
            <span className="status-icon">{status.online ? <Wifi /> : <WifiOff />}</span>
            <div>
              <p className="section-overline">SEU DISPOSITIVO</p>
              <h2 className="status-name">
                {device?.apelido || (loading ? "Carregando…" : DISPOSITIVO_ID)}
              </h2>
              <span className="status-detail">
                {status.seconds === null
                  ? "Nenhum sinal recebido"
                  : `último sinal há ${status.seconds} s`}
              </span>
            </div>
            <span className={`status-badge ${status.online ? "online" : ""}`}>
              <span>●</span>
              {status.online ? "Online" : "Offline"}
            </span>
          </section>
          {!alert ? (
            <section className="quiet-state">
              <ShieldCheck />
              <div>
                <h2>
                  {loading
                    ? "Consultando os alertas…"
                    : error
                      ? "Monitoramento indisponível"
                      : "Nenhum alerta aberto"}
                </h2>
                <p>
                  {error
                    ? "Atualize os dados para conferir os alertas."
                    : "Quedas e pedidos de ajuda aparecem aqui."}
                </p>
              </div>
            </section>
          ) : (
            <section className="quiet-state">
              <Volume2 />
              <div>
                <h2>{alarm.enabled ? "Alarme sonoro ativo" : "Alarme sonoro desativado"}</h2>
                <p>
                  {alarm.enabled
                    ? "O som acompanha o alerta aberto."
                    : "Ative o som para ouvir o alarme."}
                </p>
              </div>
            </section>
          )}
        </div>
        <section className="chart-section">
          <div className="section-top">
            <div>
              <h2 className="section-title">Movimento do dispositivo</h2>
              <p className="chart-subtitle">Aceleração · últimos 10 minutos</p>
            </div>
            <div className="chart-legend">
              <span>
                <i className="legend-line" />
                Aceleração (g)
              </span>
              <span>
                <i className="legend-line warning" />
                Referência 2,5 g
              </span>
            </div>
          </div>
          {chart.length ? (
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 15, right: 12, bottom: 10, left: -25 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 5" />
                  <XAxis
                    dataKey="time"
                    type="number"
                    domain={[now - 600000, now]}
                    tickFormatter={(v) => formatTime(new Date(v as number).toISOString())}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={45}
                  />
                  <YAxis
                    domain={[0, (max: number) => Math.max(3, max + 0.3)]}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      const r = payload?.[0]?.payload;
                      return active && r ? (
                        <div className="chart-tooltip">
                          {formatTime(r.criado_em, true)}
                          <br />
                          <strong>{Number(r.aceleracao_g).toFixed(2)} g</strong>
                        </div>
                      ) : null;
                    }}
                  />
                  <ReferenceLine y={1} stroke="var(--muted-foreground)" strokeDasharray="4 5" />
                  <ReferenceLine y={2.5} stroke="var(--warning)" strokeDasharray="4 5" />
                  <Line
                    type="linear"
                    dataKey="aceleracao_g"
                    stroke="var(--primary)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="chart-empty">
              <Activity />
              <span>
                {loading ? "Carregando leituras…" : "Nenhuma leitura nos últimos 10 minutos"}
              </span>
            </div>
          )}
        </section>
        <section className="controls-section">
          <div className="section-top">
            <h2 className="section-title">Controles do dispositivo</h2>
            <span className="chart-subtitle">
              {alarm.enabled
                ? "Som ativo"
                : alarm.preferred
                  ? "Toque para reativar o som"
                  : "Som desativado"}
            </span>
          </div>
          <div className="device-actions">
            <Button
              onClick={() => (alarm.enabled ? alarm.disable() : void alarm.enable())}
              variant={alarm.enabled ? "secondary" : "default"}
            >
              {alarm.enabled ? <VolumeX /> : <Volume2 />}
              {alarm.enabled ? "Desativar alertas sonoros" : "Ativar alertas sonoros"}
            </Button>
            <Button variant="outline" onClick={() => void send("testar")} disabled={busy !== null}>
              {busy === "testar" ? <LoaderCircle className="spin" /> : <FlaskConical />}Testar
              dispositivo
            </Button>
            {!alert && (
              <Button
                variant="outline"
                onClick={() => void send("silenciar")}
                disabled={busy !== null}
              >
                <VolumeX />
                Silenciar dispositivo
              </Button>
            )}
          </div>
        </section>
        <section className="commands-section">
          <div className="section-top">
            <h2 className="section-title">Últimos comandos</h2>
            <span className="chart-subtitle">5 mais recentes</span>
          </div>
          {commands.length ? (
            commands.map((c) => (
              <div className="command-row" key={c.id}>
                <Send />
                <div className="command-meta">
                  {actionLabels[c.acao]}
                  <small>{formatTime(c.criado_em, true)}</small>
                </div>
                <span className={`command-status ${c.status === "executado" ? "done" : ""}`}>
                  {c.status === "executado" ? "Executado pelo dispositivo ✓" : "Enviado…"}
                </span>
              </div>
            ))
          ) : (
            <div className="empty-list">
              <Clock3 size={17} />
              {loading ? "Carregando comandos…" : "Nenhum comando enviado"}
            </div>
          )}
        </section>
      </div>
    </MonitorShell>
  );
}
