import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Radio,
  GraduationCap,
  LoaderCircle,
  HeartPulse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Brand, Disclaimer } from "@/components/monitor/brand";
import { useAuth } from "@/components/monitor/auth";
import { getSupabase } from "@/lib/external-supabase";
import { isConfigured } from "@/lib/config";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Entrar | Aviso de Queda" },
      {
        name: "description",
        content: "Acesso da cuidadora ao monitoramento de quedas e alertas do dispositivo.",
      },
      { property: "og:title", content: "Aviso de Queda — Cuidado que conecta" },
      {
        property: "og:description",
        content: "Acompanhe o dispositivo e seus alertas em tempo real.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Login,
});
function Login() {
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (ready && user) void navigate({ to: "/painel", replace: true });
  }, [ready, user, navigate]);
  const login = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error: err } = await getSupabase().auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (err) {
        setError(
          err.code === "invalid_credentials"
            ? "E-mail ou senha incorretos. Confira e tente novamente."
            : "Não foi possível entrar. Verifique sua conexão ou fale com o administrador.",
        );
        return;
      }
      const { data, error: verifyError } = await getSupabase().auth.getUser();
      if (verifyError || !data.user) {
        setError("Não foi possível confirmar o acesso. Tente novamente.");
        return;
      }
      await navigate({ to: "/painel", replace: true });
    } catch {
      setError("Sem conexão. Verifique sua internet e tente novamente.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="login-page">
      <header className="login-header">
        <Brand />
        <span className="academic-badge">
          <GraduationCap size={14} />
          Projeto acadêmico
        </span>
      </header>
      <main className="login-layout">
        <section className="login-intro">
          <div className="intro-eyebrow">PRESENTE, MESMO À DISTÂNCIA</div>
          <h1>
            Mais tranquilidade.
            <br />
            <span>Mais perto de cuidar.</span>
          </h1>
          <p className="intro-copy">
            Acompanhe o dispositivo em tempo real e receba um aviso quando sua atenção fizer a
            diferença.
          </p>
          <div className="device-art" aria-hidden="true">
            <svg viewBox="0 0 450 170" fill="none">
              <path
                d="M0 85H80L95 85L107 65L120 108L135 41L153 125L170 85H195M300 85H328L341 66L351 101L363 82H450"
                stroke="currentColor"
                strokeWidth="1.5"
                opacity=".25"
              />
              <circle cx="248" cy="85" r="72" stroke="currentColor" opacity=".08" />
              <circle cx="248" cy="85" r="58" stroke="currentColor" opacity=".14" />
              <rect
                x="210"
                y="36"
                width="76"
                height="99"
                rx="24"
                fill="var(--card)"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <rect x="231" y="30" width="34" height="8" rx="3" fill="var(--primary)" />
              <circle cx="248" cy="78" r="24" fill="var(--secondary)" />
              <path
                d="M230 78H240L245 68L251 89L257 78H266"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="248" cy="117" r="3" fill="var(--success)" />
              <path
                d="M294 52Q306 65 294 78M302 43Q324 65 302 87"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                opacity=".45"
              />
            </svg>
          </div>
          <div className="intro-features">
            <span>
              <Radio />
              Monitoramento em tempo real
            </span>
            <span>
              <ShieldCheck />
              Conexão segura
            </span>
          </div>
        </section>
        <section className="login-form" aria-labelledby="login-heading">
          <p className="form-overline">ESPAÇO DA CUIDADORA</p>
          <h2 id="login-heading">Bem-vinda de volta</h2>
          <p className="form-copy">
            Entre para acompanhar o dispositivo
            <br />e os avisos de cuidado.
          </p>
          {!isConfigured ? (
            <div className="form-error" role="alert">
              Falta configurar a chave de conexão. Solicite ao administrador a chave do projeto.
            </div>
          ) : (
            <form onSubmit={(e) => void login(e)}>
              <label className="field-label" htmlFor="email">
                E-mail
              </label>
              <div className="field-wrap">
                <Mail />
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  placeholder="seuemail@exemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={busy}
                />
              </div>
              <label className="field-label" htmlFor="password">
                Senha
              </label>
              <div className="field-wrap">
                <LockKeyhole />
                <Input
                  id="password"
                  className="password-input"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Digite sua senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={busy}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="password-toggle"
                  onClick={() => setShow(!show)}
                  aria-label={show ? "Ocultar senha" : "Mostrar senha"}
                  title={show ? "Ocultar senha" : "Mostrar senha"}
                >
                  {show ? <EyeOff /> : <Eye />}
                </Button>
              </div>
              {error && (
                <div className="form-error" role="alert">
                  {error}
                </div>
              )}
              <Button type="submit" className="login-submit" disabled={busy || !ready}>
                {busy ? (
                  <>
                    <span>Entrando…</span>
                    <LoaderCircle className="spin" />
                  </>
                ) : (
                  <>
                    <span>Acessar painel</span>
                    <ArrowRight />
                  </>
                )}
              </Button>
            </form>
          )}
          <p className="secure-note">
            <ShieldCheck />
            Seus dados protegidos em uma conexão segura
          </p>
          <div className="admin-note">
            <strong>Ainda não tem acesso?</strong>
            <br />
            As contas são criadas pelo administrador do projeto.
          </div>
        </section>
      </main>
      <Disclaimer />
    </div>
  );
}
