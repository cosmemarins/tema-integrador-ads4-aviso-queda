import { describe, expect, it } from "vitest";
import {
  openAlerts,
  signalStatus,
  recentReadings,
  periodStart,
  commandPayload,
  recognitionPayload,
  HISTORY_PAGE_SIZE,
  type DeviceEvent,
} from "@/lib/device";
const now = Date.parse("2026-12-12T00:00:00Z");
const event = (
  id: number,
  tipo: DeviceEvent["tipo"],
  minutes: number,
  other: Partial<DeviceEvent> = {},
): DeviceEvent => ({
  id,
  tipo,
  dispositivo_id: "casa-1",
  criado_em: new Date(now - minutes * 60000).toISOString(),
  reconhecido_em: null,
  reconhecido_por: null,
  ...other,
});
describe("Regras do dispositivo", () => {
  it("envia apenas as duas colunas permitidas ao criar comandos", () => {
    expect(commandPayload("casa-1", "silenciar")).toEqual({
      dispositivo_id: "casa-1",
      acao: "silenciar",
    });
    expect(commandPayload("casa-1", "reconhecer")).toEqual({
      dispositivo_id: "casa-1",
      acao: "reconhecer",
    });
    expect(commandPayload("casa-1", "testar")).toEqual({
      dispositivo_id: "casa-1",
      acao: "testar",
    });
  });
  it("reconhecimento envia apenas usuário atual e horário", () => {
    expect(recognitionPayload("usuario-logado", now)).toEqual({
      reconhecido_por: "usuario-logado",
      reconhecido_em: "2026-12-12T00:00:00.000Z",
    });
  });
  it("histórico usa páginas de 50 eventos", () => {
    expect(HISTORY_PAGE_SIZE).toBe(50);
  });
  it("fica online somente com sinal de menos de 30 segundos", () => {
    expect(signalStatus(new Date(now - 29000).toISOString(), null, now).online).toBe(true);
    expect(signalStatus(new Date(now - 30000).toISOString(), null, now).online).toBe(false);
  });
  it("usa o contato mais recente ou a última leitura", () => {
    expect(
      signalStatus(new Date(now - 60000).toISOString(), new Date(now - 5000).toISOString(), now),
    ).toEqual({ online: true, seconds: 5 });
    expect(signalStatus(null, null, now)).toEqual({ online: false, seconds: null });
  });
  it("considera somente quedas e pânicos não reconhecidos nas últimas 24 horas", () => {
    expect(
      openAlerts(
        [
          event(1, "queda", 5),
          event(2, "panico", 10),
          event(3, "queda", 1441),
          event(4, "panico", 1, { reconhecido_em: new Date(now).toISOString() }),
        ],
        now,
      ).map((e) => e.id),
    ).toEqual([1, 2]);
  });
  it("cancelamento posterior encerra o alerta do mesmo dispositivo", () => {
    expect(
      openAlerts([event(1, "queda", 5), event(2, "cancelado_pela_usuaria", 2)], now),
    ).toHaveLength(0);
    expect(
      openAlerts(
        [event(1, "queda", 5), event(2, "cancelado_pela_usuaria", 2, { dispositivo_id: "outra" })],
        now,
      ),
    ).toHaveLength(1);
  });
  it("encerramento posterior no dispositivo encerra todos os alertas anteriores", () => {
    expect(
      openAlerts(
        [
          event(1, "queda", 5),
          event(2, "panico", 4),
          event(3, "encerrado_no_dispositivo", 2),
          event(4, "queda", 1),
        ],
        now,
      ).map((e) => e.id),
    ).toEqual([4]);
  });
  it("cancelamento anterior não encerra um novo alerta", () => {
    expect(
      openAlerts([event(1, "cancelado_pela_usuaria", 5), event(2, "queda", 2)], now).map(
        (e) => e.id,
      ),
    ).toEqual([2]);
  });
  it("gráfico mantém apenas as leituras dos últimos dez minutos", () => {
    expect(
      recentReadings(
        [
          {
            id: 1,
            dispositivo_id: "casa-1",
            aceleracao_g: 1,
            criado_em: new Date(now - 600000).toISOString(),
          },
          {
            id: 2,
            dispositivo_id: "casa-1",
            aceleracao_g: 2.5,
            criado_em: new Date(now - 600001).toISOString(),
          },
        ],
        now,
      ).map((r) => r.id),
    ).toEqual([1]);
  });
  it("hoje começa à meia-noite de São Paulo", () => {
    expect(periodStart("hoje", now)).toBe("2026-12-11T03:00:00.000Z");
  });
  it("períodos de 7 e 30 dias usam os intervalos solicitados", () => {
    expect(periodStart("7", now)).toBe("2026-12-05T00:00:00.000Z");
    expect(periodStart("30", now)).toBe("2026-11-12T00:00:00.000Z");
  });
});
