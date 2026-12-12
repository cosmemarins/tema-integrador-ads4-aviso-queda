export type EventType = "queda" | "panico" | "cancelado_pela_usuaria" | "encerrado_no_dispositivo";
export type Action = "reconhecer" | "testar" | "silenciar";
export interface Device {
  id: string;
  apelido: string;
  ultimo_contato: string | null;
}
export interface Reading {
  id: number;
  dispositivo_id: string;
  aceleracao_g: number;
  criado_em: string;
}
export interface DeviceEvent {
  id: number;
  dispositivo_id: string;
  tipo: EventType;
  criado_em: string;
  reconhecido_por: string | null;
  reconhecido_em: string | null;
}
export interface Command {
  id: number;
  dispositivo_id: string;
  acao: Action;
  status: "pendente" | "executado";
  criado_em: string;
}
export const eventLabels: Record<EventType, string> = {
  queda: "Queda",
  panico: "Pânico",
  cancelado_pela_usuaria: "Cancelado pela usuária",
  encerrado_no_dispositivo: "Encerrado no dispositivo",
};
export const actionLabels: Record<Action, string> = {
  reconhecer: "Ajuda a caminho",
  testar: "Teste do dispositivo",
  silenciar: "Silenciar dispositivo",
};
export const HISTORY_PAGE_SIZE = 50;
export const commandPayload = (dispositivo_id: string, acao: Action) => ({ dispositivo_id, acao });
export const recognitionPayload = (userId: string, now: number) => ({
  reconhecido_por: userId,
  reconhecido_em: new Date(now).toISOString(),
});
export function openAlerts(events: DeviceEvent[], now: number) {
  const cutoff = now - 24 * 60 * 60 * 1000;
  return events.filter(
    (e) =>
      (e.tipo === "queda" || e.tipo === "panico") &&
      !e.reconhecido_em &&
      Date.parse(e.criado_em) >= cutoff &&
      !events.some(
        (later) =>
          later.dispositivo_id === e.dispositivo_id &&
          (later.tipo === "cancelado_pela_usuaria" || later.tipo === "encerrado_no_dispositivo") &&
          Date.parse(later.criado_em) > Date.parse(e.criado_em),
      ),
  );
}
export function signalStatus(
  reading: string | null | undefined,
  contact: string | null | undefined,
  now: number,
) {
  const stamps = [reading, contact]
    .filter((v): v is string => Boolean(v))
    .map(Date.parse)
    .filter(Number.isFinite);
  const latest = stamps.length ? Math.max(...stamps) : null;
  const seconds = latest === null ? null : Math.max(0, Math.floor((now - latest) / 1000));
  return { online: latest !== null && now - latest < 30000, seconds };
}
export function recentReadings(readings: Reading[], now: number) {
  return readings
    .filter((r) => Date.parse(r.criado_em) >= now - 600000)
    .sort((a, b) => Date.parse(a.criado_em) - Date.parse(b.criado_em));
}
export function formatTime(value: string, seconds = false) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
  }).format(new Date(value));
}
export function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}
export function periodStart(period: string, now: number) {
  if (period === "hoje") {
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(now));
    return new Date(`${day}T00:00:00-03:00`).toISOString();
  }
  return new Date(now - (period === "7" ? 7 : 30) * 86400000).toISOString();
}
