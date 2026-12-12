import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
export function useAlarm(alertId: number | undefined) {
  const [enabled, setEnabled] = useState(false);
  const [preferred, setPreferred] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const lastNotified = useRef<number | undefined>(undefined);
  useEffect(() => {
    setPreferred(localStorage.getItem("aviso-som") === "on");
    return () => {
      void audio.current?.close();
    };
  }, []);
  const enable = async () => {
    try {
      audio.current ??= new AudioContext();
      await audio.current.resume();
      if (audio.current.state !== "running") throw new Error("audio");
      setEnabled(true);
      setPreferred(true);
      localStorage.setItem("aviso-som", "on");
      if ("Notification" in window && Notification.permission === "default")
        await Notification.requestPermission();
    } catch {
      toast.error("Não foi possível ativar o som. Toque novamente para tentar.");
    }
  };
  const disable = () => {
    setEnabled(false);
    setPreferred(false);
    localStorage.setItem("aviso-som", "off");
  };
  useEffect(() => {
    if (alertId === undefined) {
      lastNotified.current = undefined;
      return;
    }
    if (lastNotified.current === alertId) return;
    lastNotified.current = alertId;
    if ("vibrate" in navigator) navigator.vibrate([300, 100, 300]);
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification("Aviso de Queda", {
          body: "Um alerta do dispositivo precisa de atenção.",
          tag: "aviso-queda",
        });
      } catch {
        /* Mobile browsers may only support service-worker notifications. */
      }
    }
  }, [alertId]);
  useEffect(() => {
    const ctx = audio.current;
    if (alertId === undefined || !enabled || !ctx) return;
    let high = false;
    const oscillators = new Set<OscillatorNode>();
    const beep = () => {
      if (ctx.state !== "running") return;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = high ? 880 : 660;
      high = !high;
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.02);
      gain.gain.setValueAtTime(0.12, ctx.currentTime + 0.26);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.32);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillators.add(oscillator);
      oscillator.onended = () => {
        oscillators.delete(oscillator);
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.34);
    };
    beep();
    const interval = setInterval(beep, 550);
    return () => {
      clearInterval(interval);
      oscillators.forEach((o) => {
        try {
          o.stop();
        } catch {
          /* Already stopped. */
        }
      });
    };
  }, [alertId, enabled]);
  return { enabled, preferred, enable, disable };
}
