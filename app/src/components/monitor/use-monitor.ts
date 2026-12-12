import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "@/lib/external-supabase";
import { DISPOSITIVO_ID } from "@/lib/config";
import {
  recentReadings,
  type Device,
  type Reading,
  type DeviceEvent,
  type Command,
} from "@/lib/device";
export function useMonitor() {
  const [device, setDevice] = useState<Device | null>(null);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [events, setEvents] = useState<DeviceEvent[]>([]);
  const [commands, setCommands] = useState<Command[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [closedNotice, setClosedNotice] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const refresh = useCallback(async () => {
    const db = getSupabase();
    const time = Date.now();
    const results = await Promise.all([
      db
        .from("dispositivos")
        .select("id,apelido,ultimo_contato")
        .eq("id", DISPOSITIVO_ID)
        .maybeSingle(),
      db
        .from("leituras")
        .select("id,dispositivo_id,aceleracao_g,criado_em")
        .eq("dispositivo_id", DISPOSITIVO_ID)
        .gte("criado_em", new Date(time - 600000).toISOString())
        .order("criado_em", { ascending: true }),
      db
        .from("eventos")
        .select("id,dispositivo_id,tipo,criado_em,reconhecido_por,reconhecido_em")
        .eq("dispositivo_id", DISPOSITIVO_ID)
        .gte("criado_em", new Date(time - 86400000).toISOString())
        .order("criado_em", { ascending: false }),
      db
        .from("comandos")
        .select("id,dispositivo_id,acao,status,criado_em")
        .eq("dispositivo_id", DISPOSITIVO_ID)
        .order("criado_em", { ascending: false })
        .limit(5),
      db
        .from("leituras")
        .select("id,dispositivo_id,aceleracao_g,criado_em")
        .eq("dispositivo_id", DISPOSITIVO_ID)
        .order("criado_em", { ascending: false })
        .limit(1),
    ]);
    const [d, r, e, c, last] = results;
    const failure = results.find((result) => result.error)?.error;
    setError(
      failure
        ? "Não foi possível atualizar os dados. Verifique sua conexão e tente novamente."
        : "",
    );
    if (d && !d.error) setDevice(d.data as Device | null);
    if (r && !r.error) {
      const rows = (r.data ?? []) as Reading[];
      const latest = last?.data?.[0] as Reading | undefined;
      setReadings(latest && !rows.some((x) => x.id === latest.id) ? [latest, ...rows] : rows);
    }
    if (e && !e.error) setEvents((e.data ?? []) as DeviceEvent[]);
    if (c && !c.error) setCommands((c.data ?? []) as Command[]);
    setLoading(false);
  }, []);
  useEffect(() => {
    let active = true;
    const safeRefresh = () => {
      if (active)
        void refresh().catch(() => {
          if (active) {
            setError("Sem conexão. Tente atualizar os dados.");
            setLoading(false);
          }
        });
    };
    safeRefresh();
    const ticker = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => {
      void getSupabase()
        .from("dispositivos")
        .select("id,apelido,ultimo_contato")
        .eq("id", DISPOSITIVO_ID)
        .maybeSingle()
        .then(({ data, error: err }) => {
          if (active && !err) setDevice(data as Device | null);
        });
    }, 10000);
    const channel = getSupabase()
      .channel("monitor-casa-1")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "leituras",
          filter: `dispositivo_id=eq.${DISPOSITIVO_ID}`,
        },
        (payload) => {
          const row = payload.new as Reading;
          setReadings((old) => [
            ...recentReadings(old, Date.now()).filter((r) => r.id !== row.id),
            row,
          ]);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "eventos",
          filter: `dispositivo_id=eq.${DISPOSITIVO_ID}`,
        },
        (payload) => {
          const row = payload.new as DeviceEvent;
          if (row.tipo === "cancelado_pela_usuaria" || row.tipo === "encerrado_no_dispositivo")
            setClosedNotice(true);
          safeRefresh();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "comandos",
          filter: `dispositivo_id=eq.${DISPOSITIVO_ID}`,
        },
        safeRefresh,
      )
      .subscribe((status) => {
        if (active) {
          setConnected(status === "SUBSCRIBED");
          if (status === "SUBSCRIBED") safeRefresh();
        }
      });
    const onVisible = () => {
      if (document.visibilityState === "visible") safeRefresh();
    };
    window.addEventListener("online", safeRefresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      clearInterval(ticker);
      clearInterval(poll);
      void getSupabase().removeChannel(channel);
      window.removeEventListener("online", safeRefresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);
  return {
    device,
    readings,
    events,
    commands,
    loading,
    error,
    connected,
    closedNotice,
    now,
    refresh,
  };
}
