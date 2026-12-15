/*
  Aviso de Queda e Botão de Pânico (Trilha D)
  Projeto extensionista ADS IV: Inteligência Artificial e IoT

  Hardware: ESP32 DevKit V1, MPU6050, botão, buzzer, LED vermelho, LED verde.
  Nuvem: Supabase (API REST). Mesmo código no Wokwi e na placa física.

  Funcionamento (botão = "pânico / estou bem"):
  | Situação                  | Toque curto                     | Segurar 2 s           |
  | Normal                    | nada                            | alerta de PÂNICO      |
  | Normal com LED verde      | apaga o verde                   | alerta de PÂNICO      |
  | Possível queda (10 s)     | "estou bem": cancela            | "estou bem": cancela  |
  | Alerta de queda           | "estou bem": encerra o alerta   | vira alerta de PÂNICO |
  | Alerta de pânico          | "estou bem": encerra o alerta   | nada (já é pânico)    |
  Ao encerrar um alerta no botão, o app recebe o evento "encerrado_no_dispositivo".

  Sinais (som e LED vermelho):
  - Possível queda (contagem de 10 s): bipe rápido e LED piscando rápido.
  - Alerta de queda:  bipe lento e LED piscando devagar.
  - Alerta de pânico: bipe duplo ("bi-bip") e LED aceso fixo.
  - Cuidador respondeu ("Ajuda a caminho"): LED verde aceso por 1 minuto.

  Nuvem: a cada 5 s envia uma leitura (pico de aceleração em g) para o gráfico;
  a cada 3 s consulta comandos do app: "reconhecer", "testar", "silenciar".
  Botão, buzzer e LEDs são tratados por um timer de 20 ms, separado do loop,
  para não falharem enquanto o loop espera o Supabase.

  Atalhos no Monitor Serial (para testes e para a demo):
    q = simular queda   p = simular pânico
    c = cancelar a contagem ou encerrar o alerta (igual ao toque curto)
*/

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <ArduinoJson.h>
#include "esp_timer.h"
#include "secrets.h"

// ---------------- Pinos ----------------
const int PINO_BOTAO = 14;          // botão entre GPIO 14 e GND (pull-up interno)
const int PINO_BUZZER = 25;
const int PINO_LED_VERMELHO = 32;
const int PINO_LED_VERDE = 33;
// MPU6050: SDA = GPIO 21, SCL = GPIO 22 (padrão do ESP32)

// ---------------- Parâmetros ----------------
const float GRAVIDADE = 9.80665;
const float LIMIAR_QUEDA_LIVRE_G = 0.4;   // abaixo disso: corpo em queda livre
const float LIMIAR_IMPACTO_G = 2.5;       // acima disso: impacto
const unsigned long MIN_QUEDA_LIVRE_MS = 100;  // ignora leitura isolada perto de 0 g (falha de leitura)
#if MODO_SIMULACAO
const unsigned long JANELA_IMPACTO_MS = 8000;   // no Wokwi os controles são movidos à mão
#else
const unsigned long JANELA_IMPACTO_MS = 1000;   // queda real: impacto logo após a queda livre
#endif
const unsigned long TEMPO_CANCELAR_MS = 10000;  // tempo para "estou bem"
const unsigned long TEMPO_PANICO_MS = 2000;     // segurar o botão
const unsigned long INTERVALO_AMOSTRA_MS = 20;  // 50 leituras por segundo
const unsigned long INTERVALO_LEITURA_MS = 5000;
const unsigned long INTERVALO_COMANDOS_MS = 3000;
const unsigned long INTERVALO_REENVIO_MS = 5000;
const unsigned long INTERVALO_WIFI_MS = 10000;
const unsigned long DURACAO_MAX_ALARME_MS = 120000;  // buzzer para sozinho após 2 min
const unsigned long DURACAO_LED_VERDE_MS = 60000;
const unsigned long DURACAO_TESTE_MS = 2000;
const unsigned int FREQUENCIA_BUZZER = 2000;    // Hz (funciona com buzzer ativo e passivo)

// ---------------- Estado ----------------
enum Estado { NORMAL, CONTAGEM, ALERTA_ENVIADO };
Estado estado = NORMAL;

Adafruit_MPU6050 mpu;
bool mpuOk = false;

unsigned long ultimaAmostra = 0;
unsigned long ultimaLeituraEnviada = 0;
unsigned long ultimaConsultaComandos = 0;
unsigned long ultimaTentativaWifi = 0;
unsigned long ultimaTentativaReenvio = 0;

float picoAceleracao = 0;          // maior valor desde o último envio
unsigned long inicioQuedaLivre = 0; // 0 = sem queda livre em andamento
unsigned long fimQuedaLivre = 0;    // quando saiu da queda livre (0 = ainda nela)
bool quedaLivreConfirmada = false;  // ficou abaixo do limiar por MIN_QUEDA_LIVRE_MS
unsigned long inicioContagem = 0;
unsigned long inicioAlarme = 0;
bool alarmeSonoro = false;          // buzzer tocando o padrão de alerta
unsigned long verdeAte = 0;
unsigned long testeAte = 0;

// botão: o timer de 20 ms lê o pino e avisa o loop por estes sinais
volatile bool evApertou = false;   // começou a apertar
volatile bool evToqueCurto = false;  // soltou antes de 2 s
volatile bool evSegurou = false;   // completou 2 s apertado
bool ignorarEsteToque = false;     // o aperto já foi usado para cancelar a contagem
volatile bool alertaPanico = false;  // alerta ativo é de pânico (senão, de queda)

// evento que falhou no envio (é reenviado até conseguir)
String eventoPendente = "";

// ---------------- Supabase (API REST) ----------------
bool nuvemConfigurada() {
  return strlen(SUPABASE_URL) > 0 && strlen(SUPABASE_ANON_KEY) > 0;
}

bool nuvemDisponivel() {
  return nuvemConfigurada() && WiFi.status() == WL_CONNECTED;
}

// Endereço base da API. Aceita a Project URL com ou sem "/rest/v1" e barra no final.
String urlApi() {
  static String base = "";
  if (base.length() == 0) {
    base = SUPABASE_URL;
    base.trim();
    while (base.endsWith("/")) base.remove(base.length() - 1);
    if (base.endsWith("/rest/v1")) base.remove(base.length() - 8);
    base += "/rest/v1/";
  }
  return base;
}

// Faz uma requisição e devolve o código HTTP (ou negativo em erro de rede).
int requisicao(const char* metodo, const String& caminho, const String& corpo, String* resposta) {
  // Uma conexão só, reaproveitada: o TLS (uns 7 s no Wokwi) é feito uma vez e
  // não a cada envio. O cliente E o HTTPClient precisam ser os mesmos objetos
  // sempre: quando um HTTPClient é destruído, ele fecha a conexão.
  static WiFiClientSecure* cliente = nullptr;
  static HTTPClient* httpPtr = nullptr;
  if (cliente == nullptr) {
    cliente = new WiFiClientSecure();
    cliente->setInsecure();  // protótipo acadêmico: não valida o certificado TLS
    cliente->setHandshakeTimeout(15);  // segundos (o padrão é 120 s e travaria tudo)
    httpPtr = new HTTPClient();
    httpPtr->setReuse(true);
    httpPtr->setConnectTimeout(10000);
    httpPtr->setTimeout(10000);
  }
  HTTPClient& http = *httpPtr;
  unsigned long t0 = millis();
  Serial.printf("[nuvem] %s %s ...\n", metodo, caminho.substring(0, 20).c_str());
  if (!http.begin(*cliente, urlApi() + caminho)) {
    Serial.println("[nuvem] URL inválida: confira SUPABASE_URL no secrets.h");
    return -1;
  }
  http.addHeader("apikey", SUPABASE_ANON_KEY);
  http.addHeader("Authorization", String("Bearer ") + SUPABASE_ANON_KEY);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Prefer", "return=minimal");

  int codigo;
  if (strcmp(metodo, "GET") == 0) {
    codigo = http.GET();
  } else if (strcmp(metodo, "POST") == 0) {
    codigo = http.POST(corpo);
  } else {
    codigo = http.sendRequest(metodo, corpo);
  }
  if (resposta != nullptr && codigo > 0) {
    *resposta = http.getString();
  }
  if (codigo < 200 || codigo >= 300) {
    Serial.printf("[nuvem] %s -> ERRO %d %s (%lu ms)\n", metodo, codigo,
                  codigo > 0 ? http.getString().c_str() : http.errorToString(codigo).c_str(),
                  millis() - t0);
  } else {
    Serial.printf("[nuvem] %s -> %d ok (%lu ms)\n", metodo, codigo, millis() - t0);
  }
  http.end();
  return codigo;
}

bool enviarEvento(const String& tipo) {
  if (!nuvemDisponivel()) return false;
  String corpo = "{\"dispositivo_id\":\"" DISPOSITIVO_ID "\",\"tipo\":\"" + tipo + "\"}";
  int codigo = requisicao("POST", "eventos", corpo, nullptr);
  bool ok = codigo >= 200 && codigo < 300;
  Serial.printf("[nuvem] evento %s %s\n", tipo.c_str(), ok ? "enviado" : "FALHOU");
  return ok;
}

// Eventos de queda e pânico não podem se perder: se falhar, fica pendente e é reenviado.
void registrarEvento(const String& tipo) {
  if (!enviarEvento(tipo)) {
    if (tipo == "queda" || tipo == "panico") {
      eventoPendente = tipo;
      ultimaTentativaReenvio = millis();
    }
  }
}

void enviarLeitura() {
  if (!nuvemDisponivel()) return;
  char corpo[96];
  snprintf(corpo, sizeof(corpo), "{\"dispositivo_id\":\"%s\",\"aceleracao_g\":%.2f}",
           DISPOSITIVO_ID, picoAceleracao);
  int codigo = requisicao("POST", "leituras", corpo, nullptr);
  if (codigo >= 200 && codigo < 300) {
    Serial.printf("[nuvem] leitura enviada (%.2f g)\n", picoAceleracao);
  }
  picoAceleracao = 0;
}

// ---------------- Atuadores ----------------
bool buzzerLigado = false;

void buzzer(bool ligar) {
  if (ligar == buzzerLigado) return;
  buzzerLigado = ligar;
  if (ligar) {
    tone(PINO_BUZZER, FREQUENCIA_BUZZER);
  } else {
    noTone(PINO_BUZZER);
    digitalWrite(PINO_BUZZER, LOW);
  }
}

// Liga/desliga em ciclos: devolve true na metade "ligada" do ciclo.
bool piscar(unsigned long periodoMs) {
  return (millis() / periodoMs) % 2 == 0;
}

void atualizarAtuadores() {
  unsigned long agora = millis();
  bool vermelho = false;
  bool verde = agora < verdeAte;
  bool som = false;

  if (agora < testeAte) {
    // comando "testar": tudo pisca junto
    bool fase = piscar(250);
    vermelho = fase;
    verde = fase;
    som = fase;
  } else if (estado == CONTAGEM) {
    // possível queda, contagem para "estou bem": bipe rápido, LED piscando rápido
    vermelho = piscar(150);
    som = vermelho;
  } else if (estado == ALERTA_ENVIADO) {
    if (alarmeSonoro && agora - inicioAlarme > DURACAO_MAX_ALARME_MS) {
      alarmeSonoro = false;
    }
    if (alertaPanico) {
      // pânico: LED fixo e bipe duplo "bi-bip" a cada 1 s
      vermelho = true;
      unsigned long fase = agora % 1000;
      som = alarmeSonoro && (fase < 120 || (fase >= 240 && fase < 360));
    } else {
      // queda: LED piscando devagar e bipe lento junto
      vermelho = piscar(500);
      som = alarmeSonoro && vermelho;
    }
  }

  digitalWrite(PINO_LED_VERMELHO, vermelho ? HIGH : LOW);
  digitalWrite(PINO_LED_VERDE, verde ? HIGH : LOW);
  buzzer(som);
}

void amostrarBotao();  // definida mais abaixo

// chamada pelo timer de 20 ms (ver setup)
void tickAtuadores(void*) {
  amostrarBotao();
  atualizarAtuadores();
}

// ---------------- Lógica do alerta ----------------
void iniciarContagem() {
  if (estado != NORMAL) return;
  Serial.println("[queda] possível queda! Aperte o botão em 10 s se estiver tudo bem.");
  estado = CONTAGEM;
  inicioContagem = millis();
  verdeAte = 0;
}

void dispararAlerta(const String& tipo) {
  if (estado == ALERTA_ENVIADO) {
    if (tipo == "panico" && !alertaPanico) {
      // pânico durante um alerta de queda: a pessoa está consciente e pedindo ajuda.
      // É mais urgente, então vira pânico, o som volta e o cuidador recebe o novo evento.
      Serial.println("[alerta] panico durante o alerta de queda: alerta passa a ser de panico");
      alertaPanico = true;
      alarmeSonoro = true;
      inicioAlarme = millis();
      registrarEvento("panico");
      return;
    }
    // mesmo tipo: não repete o evento nem reinicia o alarme
    Serial.println("[alerta] já existe um alerta ativo, aguardando o cuidador");
    return;
  }
  Serial.printf("[alerta] %s\n", tipo.c_str());
  alertaPanico = (tipo == "panico");
  estado = ALERTA_ENVIADO;
  alarmeSonoro = true;
  inicioAlarme = millis();
  verdeAte = 0;
  registrarEvento(tipo);
}


void encerrarAlertaLocal(const char* origem) {
  if (estado != ALERTA_ENVIADO) return;
  estado = NORMAL;
  alarmeSonoro = false;
  alertaPanico = false;
  Serial.printf("[alerta] encerrado %s: a usuaria indicou que esta bem\n", origem);
  registrarEvento("encerrado_no_dispositivo");  // o app sabe que o alerta acabou
}

// Depois do "Ajuda a caminho" o LED verde fica aceso 1 min; um toque apaga antes.
// (o alerta já foi reconhecido pelo cuidador, então não precisa avisar o app)
void apagarVerde() {
  if (millis() >= verdeAte) return;
  verdeAte = 0;
  Serial.println("[led] verde apagado pela usuaria");
}

void cancelarContagem() {
  if (estado != CONTAGEM) return;
  Serial.println("[queda] cancelado: a usuária indicou que está bem.");
  estado = NORMAL;
  registrarEvento("cancelado_pela_usuaria");
}

// ---------------- Sensores ----------------
void lerAcelerometro() {
  if (!mpuOk) return;
  sensors_event_t a, g, temp;
  mpu.getEvent(&a, &g, &temp);
  float ax = a.acceleration.x / GRAVIDADE;
  float ay = a.acceleration.y / GRAVIDADE;
  float az = a.acceleration.z / GRAVIDADE;
  float total = sqrt(ax * ax + ay * ay + az * az);
  if (total > picoAceleracao) picoAceleracao = total;

  if (estado != NORMAL) {
    inicioQuedaLivre = 0;  // já há um alerta em andamento
    fimQuedaLivre = 0;
    quedaLivreConfirmada = false;
    return;
  }
  unsigned long agora = millis();

  if (total < LIMIAR_QUEDA_LIVRE_G) {
    fimQuedaLivre = 0;  // ainda (ou de novo) em queda livre: a janela do impacto não corre
    if (inicioQuedaLivre == 0) {
      inicioQuedaLivre = agora;
    } else if (!quedaLivreConfirmada && agora - inicioQuedaLivre >= MIN_QUEDA_LIVRE_MS) {
      quedaLivreConfirmada = true;
      Serial.printf("[queda] queda livre detectada (%.2f g). Esperando impacto acima de %.1f g\n",
                    total, LIMIAR_IMPACTO_G);
    }
  } else if (inicioQuedaLivre != 0) {
    if (!quedaLivreConfirmada) {
      inicioQuedaLivre = 0;  // durou pouco demais: leitura falha ou tranco, ignora
    } else if (total > LIMIAR_IMPACTO_G) {
      Serial.printf("[queda] impacto detectado (%.2f g)\n", total);
      inicioQuedaLivre = 0;
      fimQuedaLivre = 0;
      quedaLivreConfirmada = false;
      iniciarContagem();
    } else {
      // A janela do impacto conta a partir do FIM da queda livre, e não do início.
      // Assim, ficar parado em 0 g (por exemplo, com a simulação pausada) não faz
      // o impacto chegar "atrasado".
      if (fimQuedaLivre == 0) fimQuedaLivre = agora;
      if (agora - fimQuedaLivre > JANELA_IMPACTO_MS) {
        Serial.printf("[queda] sem impacto em %lu s depois da queda livre: ignorado\n",
                      JANELA_IMPACTO_MS / 1000);
        inicioQuedaLivre = 0;
        fimQuedaLivre = 0;
        quedaLivreConfirmada = false;
      }
    }
  }
}

// Chamada pelo timer de 20 ms: lê o pino com filtro de trepidação (40 ms estável)
// e só levanta sinais; quem decide o que fazer é o loop (lerBotao).
void amostrarBotao() {
  static bool estavel = false, ultimoBruto = false, segurouAvisado = false;
  static uint8_t iguais = 0;
  static unsigned long inicio = 0;
  bool bruto = digitalRead(PINO_BOTAO) == LOW;
  if (bruto == ultimoBruto) {
    if (iguais < 255) iguais++;
  } else {
    iguais = 0;
    ultimoBruto = bruto;
  }
  if (iguais == 2 && bruto != estavel) {
    estavel = bruto;
    if (estavel) {
      inicio = millis();
      segurouAvisado = false;
      evApertou = true;
    } else if (!segurouAvisado) {
      evToqueCurto = true;
    }
  }
  if (estavel && !segurouAvisado && millis() - inicio >= TEMPO_PANICO_MS) {
    segurouAvisado = true;
    evSegurou = true;
  }
}

void lerBotao() {
  if (evApertou) {
    evApertou = false;
    ignorarEsteToque = false;
    if (estado == CONTAGEM) {
      cancelarContagem();       // qualquer toque durante a contagem = "estou bem"
      ignorarEsteToque = true;  // a soltura ou os 2 s deste mesmo aperto não contam
    }
  }
  if (evSegurou) {
    evSegurou = false;
    if (!ignorarEsteToque) dispararAlerta("panico");
  }
  if (evToqueCurto) {
    evToqueCurto = false;
    if (!ignorarEsteToque) {
      if (estado == ALERTA_ENVIADO) encerrarAlertaLocal("no botao");
      else apagarVerde();
    }
  }
}

void lerSerial() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == 'q') iniciarContagem();
    else if (c == 'p') dispararAlerta("panico");
    else if (c == 'c') {
      if (estado == CONTAGEM) cancelarContagem();
      else if (estado == ALERTA_ENVIADO) encerrarAlertaLocal("pelo Monitor Serial");
      else if (millis() < verdeAte) apagarVerde();
      else Serial.println("[teste] nada para cancelar: não há contagem nem alerta");
    }
  }
}

// ---------------- Comandos do app ----------------
void executarComando(const String& acao) {
  Serial.printf("[comando] %s\n", acao.c_str());
  if (acao == "reconhecer") {
    // cuidador viu o alerta: "ajuda a caminho"
    estado = NORMAL;
    alertaPanico = false;
    alarmeSonoro = false;
    verdeAte = millis() + DURACAO_LED_VERDE_MS;
  } else if (acao == "silenciar") {
    alarmeSonoro = false;
  } else if (acao == "testar") {
    testeAte = millis() + DURACAO_TESTE_MS;
  }
}

void consultarComandos() {
  if (!nuvemDisponivel()) return;
  String resposta;
  String caminho = "comandos?select=id,acao&dispositivo_id=eq." DISPOSITIVO_ID
                   "&status=eq.pendente&order=criado_em.asc&limit=5";
  int codigo = requisicao("GET", caminho, "", &resposta);
  if (codigo != 200) return;

  JsonDocument doc;
  if (deserializeJson(doc, resposta)) return;
  for (JsonObject cmd : doc.as<JsonArray>()) {
    long id = cmd["id"];
    String acao = cmd["acao"].as<String>();
    executarComando(acao);
    requisicao("PATCH", "comandos?id=eq." + String(id), "{\"status\":\"executado\"}", nullptr);
  }
}

// ---------------- Wi-Fi ----------------
void conectarWifi() {
  if (!nuvemConfigurada()) return;
  Serial.printf("[wifi] conectando em %s", WIFI_SSID);
#if MODO_SIMULACAO
  WiFi.begin(WIFI_SSID, WIFI_SENHA, 6);  // canal 6 acelera a conexão no Wokwi
#else
  WiFi.begin(WIFI_SSID, WIFI_SENHA);
#endif
  unsigned long inicio = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - inicio < 15000) {
    delay(250);
    Serial.print(".");
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? " conectado!" : " sem conexão (segue funcionando localmente)");
}

// ---------------- Setup e loop ----------------
void setup() {
  Serial.begin(115200);
  pinMode(PINO_BOTAO, INPUT_PULLUP);
  pinMode(PINO_BUZZER, OUTPUT);
  pinMode(PINO_LED_VERMELHO, OUTPUT);
  pinMode(PINO_LED_VERDE, OUTPUT);

  Wire.begin(21, 22);
  mpuOk = mpu.begin();
  if (mpuOk) {
    mpu.setAccelerometerRange(MPU6050_RANGE_8_G);  // 2 G satura e esconde o impacto
    mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
    delay(100);  // espera a primeira amostra com a nova configuração
    sensors_event_t a, g, temp;
    mpu.getEvent(&a, &g, &temp);
    float repouso = sqrt(a.acceleration.x * a.acceleration.x + a.acceleration.y * a.acceleration.y +
                         a.acceleration.z * a.acceleration.z) / GRAVIDADE;
    Serial.printf("[mpu] MPU6050 pronto, em repouso: %.2f g (o normal é perto de 1.00)\n", repouso);
    if (repouso < 0.5) {
      Serial.println("[mpu] ATENCAO: sensor marcando quase 0 g parado. No Wokwi, clique no MPU6050 e deixe a aceleracao Z em 1");
    }
  } else {
    Serial.println("[mpu] MPU6050 NAO encontrado: confira SDA (21), SCL (22), VCC e GND");
  }

  if (!nuvemConfigurada()) {
    Serial.println("[nuvem] Supabase não configurado em secrets.h: modo só local");
  }
  conectarWifi();

  // sinal de "ligado": tudo pisca uma vez
  testeAte = millis() + 500;

  // Buzzer e LEDs são atualizados por um timer a cada 20 ms, separado do loop.
  // Assim o bipe sai regular mesmo enquanto o loop espera a resposta do Supabase.
  esp_timer_create_args_t argsTimer = {};
  argsTimer.callback = tickAtuadores;
  argsTimer.name = "atuadores";
  esp_timer_handle_t timerAtuadores;
  esp_timer_create(&argsTimer, &timerAtuadores);
  esp_timer_start_periodic(timerAtuadores, 20000);  // microssegundos
  Serial.println("Pronto. Atalhos: q = queda, p = pânico, c = cancelar/encerrar alerta");
}

unsigned long ultimoSinalDeVida = 0;

void loop() {
  unsigned long agora = millis();

  // diagnóstico: mostra a cada 10 s que o loop está rodando
  if (agora - ultimoSinalDeVida >= 10000) {
    ultimoSinalDeVida = agora;
    Serial.printf("[vivo] %lu s | estado %d | wifi %s | memoria livre %u\n", agora / 1000, (int)estado,
                  WiFi.status() == WL_CONNECTED ? "ok" : "desconectado", (unsigned)ESP.getFreeHeap());
  }

  lerBotao();
  lerSerial();

  if (agora - ultimaAmostra >= INTERVALO_AMOSTRA_MS) {
    ultimaAmostra = agora;
    lerAcelerometro();
  }

  // (millis() de novo: "agora" foi lido antes do "q"/botão e daria conta negativa)
  if (estado == CONTAGEM && millis() - inicioContagem >= TEMPO_CANCELAR_MS) {
    dispararAlerta("queda");
  }

  // (buzzer e LEDs: ver o timer criado no setup)

  // rede
  if (nuvemConfigurada() && WiFi.status() != WL_CONNECTED && agora - ultimaTentativaWifi >= INTERVALO_WIFI_MS) {
    ultimaTentativaWifi = agora;
    WiFi.reconnect();
  }
  // no máximo UMA requisição por volta do loop, e só depois do bipe de partida,
  // para o botão e o Monitor Serial continuarem respondendo entre os envios
  // eventos primeiro; entre comandos e leituras, alterna para um não "esfomear" o outro
  if (agora >= testeAte && nuvemDisponivel()) {
    static bool vezDaLeitura = false;
    bool comandoVencido = agora - ultimaConsultaComandos >= INTERVALO_COMANDOS_MS;
    bool leituraVencida = agora - ultimaLeituraEnviada >= INTERVALO_LEITURA_MS;
    if (eventoPendente.length() > 0 && agora - ultimaTentativaReenvio >= INTERVALO_REENVIO_MS) {
      ultimaTentativaReenvio = agora;
      if (enviarEvento(eventoPendente)) eventoPendente = "";
    } else if (leituraVencida && (vezDaLeitura || !comandoVencido)) {
      ultimaLeituraEnviada = agora;
      vezDaLeitura = false;
      enviarLeitura();
    } else if (comandoVencido) {
      ultimaConsultaComandos = agora;
      vezDaLeitura = true;
      consultarComandos();
    }
  }

  delay(5);
}
