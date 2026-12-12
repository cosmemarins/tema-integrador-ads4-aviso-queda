Este app foi gerado no Lovable e agora é mantido neste repositório (o Lovable não sincroniza mais com ele).
Não coloque chaves secretas (service_role, sb_secret) no código: só a chave publishable do Supabase.

## App architecture
- Connect to the existing external service only through a lazy browser-side client; this application must never change external schema or infrastructure.
- Keep the public login at `/` and private content under a client-only pathless route that revalidates users; browser sessions are unavailable during SSR.
- Keep monitoring rules in a pure shared module and test them independently; time windows and alert closure must agree across views.
- Restrict command inserts and event updates to their explicitly granted columns; the external database enforces authentication and authorization through RLS.
