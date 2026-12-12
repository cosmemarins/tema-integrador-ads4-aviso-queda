# App web do Aviso de Queda

App do cuidador: login, painel em tempo real com alerta sonoro, gráfico da aceleração, comandos para o dispositivo (reconhecer, testar, silenciar) e histórico de ocorrências. Gerado inicialmente no Lovable e mantido aqui.

Tecnologias: React 19, TanStack Start (Vite), Tailwind, shadcn/ui e Supabase (Auth, banco e Realtime).

## Configuração

A conexão com o Supabase está em `src/lib/config.ts`. Usa a Project URL e a chave **publishable**, que é pública por natureza (a proteção é feita pelas regras RLS do banco). Nunca coloque aqui a chave `service_role` / `sb_secret`.

Opcionalmente, dá para sobrescrever pelas variáveis de ambiente `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`. Sem elas, vale o que está no arquivo.

## Rodar no computador

Precisa do [Bun](https://bun.sh) (o projeto usa `bun.lock`).

```sh
cd app
bun install
bun run dev      # abre em http://localhost:8080 (ou a porta indicada)
bun run test     # testes das regras de monitoramento
bun run build    # gera .vercel/output
```

## Publicar na Vercel

O `vite.config.ts` já usa o preset `vercel`, então o build gera a pasta `.vercel/output` que a Vercel publica direto.

1. Em https://vercel.com, entre com o GitHub e importe o repositório `tema-integrador-ads4-aviso-queda`.
2. **Root Directory:** `app`.
3. **Framework Preset:** `Other` (não precisa mudar comandos; a Vercel detecta o `bun.lock` e roda `bun install` e `bun run build`).
4. Não precisa de variáveis de ambiente.
5. Clique em **Deploy**.
6. No Supabase, em **Authentication > URL Configuration**, coloque a URL da Vercel em **Site URL** e em **Redirect URLs**.
