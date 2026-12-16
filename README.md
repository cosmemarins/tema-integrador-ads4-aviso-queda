# Aviso de Queda e Botão de Pânico (IoT, Trilha D)

Dispositivo com ESP32 que detecta queda (acelerômetro MPU6050) ou o acionamento de um botão de pânico e avisa o cuidador em tempo real por um aplicativo web, com aviso sonoro e histórico de ocorrências. O cuidador responde pelo app ("ajuda a caminho"), e o dispositivo desliga o alarme e acende um LED verde na casa.

Tema Integrador de ADS IV (projeto extensionista de Inteligência Artificial e IoT), Trilha D. Alinhado às ODS 9 e 11. Este repositório reúne firmware, app web, banco de dados e toda a documentação do projeto.

> Protótipo acadêmico. Não substitui dispositivo médico, teleassistência ou o SAMU (192).

## Links

| O quê | Link |
|---|---|
| Simulação no Wokwi | https://wokwi.com/projects/483064906577759233 |
| App publicado | https://tema-integrador-ads4-aviso-queda.vercel.app/ |
| Código do app web | [`app/`](app/) (gerado no Lovable, mantido aqui) |
| Vídeo da demonstração (13/12) | https://drive.google.com/file/d/1p_FAq4gUdHxnTd2emGZ7R129CXxIWXbe/view?usp=sharing |
| Post no LinkedIn | https://lnkd.in/p/dfuTbFB2 |

## Estrutura

```
firmware/aviso-queda/       código do ESP32 (no Wokwi: sketch.ino), circuito e bibliotecas
firmware/diagnostico-supabase/  teste da conexão com o Supabase, etapa por etapa
app/                        app web do cuidador (React + TanStack Start), publicado na Vercel
supabase/                   tabelas, permissões, tempo real e migrações
docs/                       entregas: visão, diário de bordo, relatório, termo, fotos, apresentação
```

Mapa das entregas da rubrica: [`docs/README.md`](docs/README.md).

## Circuito

| Componente | Pino do ESP32 |
|---|---|
| MPU6050 SDA / SCL | GPIO 21 / GPIO 22 |
| MPU6050 VCC / GND | 3V3 / GND |
| Botão (pânico / "estou bem") | GPIO 14 e GND (pull-up interno) |
| Buzzer (+) | GPIO 25 (−) no GND |
| LED vermelho | GPIO 32 → resistor 220 Ω → LED → GND |
| LED verde | GPIO 33 → resistor 220 Ω → LED → GND |

## Passo 1: rodar no Wokwi (sem internet ainda)

1. Entre em https://wokwi.com, faça login e crie um projeto novo **ESP32**.
2. Na aba `sketch.ino`, apague tudo e cole o conteúdo de `aviso-queda.ino`.
3. Na aba `diagram.json`, apague tudo e cole o conteúdo do `diagram.json` daqui.
4. Clique na seta ao lado das abas > **New file...** > `libraries.txt` e cole o conteúdo do arquivo.
5. Crie também o arquivo `secrets.h` e cole o conteúdo de `secrets.example.h` (deixe `SUPABASE_URL` vazio por enquanto).
6. Clique em **Play** e teste:
   - **Pânico:** segure o botão vermelho por 2 segundos. LED vermelho aceso fixo e bipe duplo ("bi-bip").
   - **Queda:** no Monitor Serial digite `q` (ou, no MPU6050, ponha X, Y e Z em 0 e, em até 8 s, no máximo). Começa a contagem de 10 s: bipe rápido e LED piscando rápido. Sem toque no botão, vira **alerta de queda**: bipe lento e LED piscando devagar.
   - **"Estou bem":** um toque curto no botão durante a contagem cancela; durante um alerta, encerra o alerta (o app recebe `encerrado_no_dispositivo`).
   - **Atalhos:** no Monitor Serial, `q` (queda), `p` (pânico), `c` (igual ao toque curto).

   | Situação | Toque curto | Segurar 2 s |
   |---|---|---|
   | Normal | nada | alerta de pânico |
   | Normal com LED verde aceso (depois do "Ajuda a caminho") | apaga o verde | alerta de pânico |
   | Possível queda (10 s) | "estou bem": cancela | "estou bem": cancela |
   | Alerta de queda | "estou bem": encerra | vira alerta de pânico |
   | Alerta de pânico | "estou bem": encerra | nada |

7. Salve o projeto no Wokwi e guarde o link: ele vai no README e no relatório.

Se o MPU6050 não for encontrado, a mensagem aparece no Monitor Serial.

## Passo 2: criar o banco no Supabase

1. Crie uma conta e um projeto em https://supabase.com (plano gratuito).
2. Vá em **SQL Editor** > **New query**, cole todo o `supabase/schema.sql` e clique em **Run**.
3. Em **Project Settings > API** (ou **Data API**), copie a **Project URL** e a chave **anon / publishable**. Nunca use a chave `service_role` no ESP32.
4. No `secrets.h` do Wokwi, preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY` e rode de novo. A URL é só a Project URL, no formato `https://abcd.supabase.co` (o firmware também aceita com `/rest/v1/` no final). Se a conexão falhar, rode `firmware/diagnostico-supabase/diagnostico-supabase.ino` no lugar do firmware: ele testa cada etapa e aponta o problema.
5. No Supabase, em **Table Editor**, confira:
   - `leituras` recebendo uma linha a cada 5 segundos;
   - `eventos` recebendo `panico`, `queda` ou `cancelado_pela_usuaria`.
6. **Testar um comando sem o app:** na tabela `comandos`, insira uma linha com `dispositivo_id = casa-1` e `acao = testar`. Em até 2 segundos o buzzer e os LEDs piscam, e o `status` vira `executado`.

## Passo 3: placa física

Monte o circuito como na tabela acima, instale na IDE do Arduino o pacote de placas **esp32** (Espressif) e as bibliotecas do `libraries.txt`. Copie `secrets.example.h` para `secrets.h` dentro da pasta `firmware/aviso-queda/`, coloque o Wi-Fi de casa e mude `MODO_SIMULACAO` para `0`. Placa: **ESP32 Dev Module**.

**Montagem para uso:** todo o circuito vai numa caixinha plástica (tipo Patola) com clipe de cinto, usada pela pessoa no dia a dia. Alimentação por power bank de ~5.000 mAh com modo de baixa corrente, ligado ao ESP32 pelo cabo USB. Botão e LEDs ficam na tampa, à vista. O MPU6050 fica bem preso ao fundo da caixa, para o acelerômetro acompanhar o movimento do corpo.

## Passo 4: app web

O app do cuidador está em [`app/`](app/): login, painel com alerta sonoro, gráfico da aceleração, comandos para o dispositivo e histórico. Instruções para rodar e publicar na Vercel em [`app/README.md`](app/README.md).

## Segurança e LGPD

- `secrets.h` está no `.gitignore`: senha do Wi-Fi e chaves não vão para o GitHub.
- A chave `anon` é pública por natureza. As regras do banco (RLS) só deixam o ESP32 **inserir** leituras e eventos e **marcar comandos como executados**. Ele não consegue ler os eventos nem alterar comandos.
- Só cuidadores logados leem os dados e enviam comandos. Cada comando registra quem acionou e quando.
- O dispositivo é identificado por um apelido, sem nome, endereço ou CPF.
- Limitação conhecida: quem tiver a chave `anon` consegue inserir eventos falsos. Melhoria futura: Edge Function com chave própria por dispositivo.
