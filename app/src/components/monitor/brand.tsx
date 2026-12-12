import { HeartPulse } from "lucide-react";
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-icon">
        <HeartPulse strokeWidth={1.8} />
      </span>
      <div>
        <span className="brand-name">
          Aviso de Queda<span className="brand-dot">.</span>
        </span>
        {!compact && <span className="brand-caption">CUIDADO QUE CONECTA</span>}
      </div>
    </div>
  );
}
export function Disclaimer() {
  return (
    <footer className="disclaimer">
      Protótipo acadêmico. Não substitui serviço médico.
      <br className="mobile-break" /> Emergência: <a href="tel:192">SAMU 192.</a>
    </footer>
  );
}
