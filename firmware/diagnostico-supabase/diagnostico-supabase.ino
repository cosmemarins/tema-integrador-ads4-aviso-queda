/*
  Diagnóstico da conexão com o Supabase (roda uma vez e para).
  Usa o mesmo secrets.h e o mesmo circuito. Para usar no Wokwi: cole este código
  no sketch.ino no lugar do firmware, rode, copie o Monitor Serial e depois volte
  o firmware normal (aviso-queda.ino).

  Cada etapa mostra quanto tempo levou, para achar exatamente onde trava:
  1. confere o formato da URL e da chave   4. conexão TCP (porta 443)
  2. Wi-Fi                                 5. conexão segura (TLS)
  3. DNS (nome -> IP)                      6. GET e POST de verdade na tabela leituras
*/
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include "secrets.h"

void etapa(const char* nome) { Serial.printf("\n--- %s ---\n", nome); }

void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println("\n===== DIAGNOSTICO SUPABASE =====");

  etapa("1. URL e chave");
  String url = SUPABASE_URL;
  String chave = SUPABASE_ANON_KEY;
  Serial.printf("URL: [%s]\n", url.c_str());
  Serial.printf("Chave: %d caracteres, comeca com [%s]\n", chave.length(), chave.substring(0, 12).c_str());
  if (!url.startsWith("https://")) Serial.println("PROBLEMA: a URL precisa comecar com https://");
  if (url.endsWith("/")) Serial.println("PROBLEMA: tire a barra / do final da URL");
  if (url.indexOf(".supabase.co") < 0) Serial.println("PROBLEMA: a URL deve ser a Project URL, tipo https://abcd.supabase.co");
  if (url.indexOf("/rest") >= 0 || url.indexOf("dashboard") >= 0) Serial.println("PROBLEMA: use so a Project URL, sem /rest/v1 e sem link do painel");
  if (chave.length() < 40) Serial.println("PROBLEMA: chave curta demais; copie a anon/publishable inteira");
  if (chave.startsWith("sb_secret")) Serial.println("PROBLEMA: essa e a chave SECRETA; use a anon/publishable");

  String host = url;
  host.replace("https://", "");
  int barra = host.indexOf('/');
  if (barra >= 0) host = host.substring(0, barra);
  Serial.printf("Servidor: [%s]\n", host.c_str());

  etapa("2. Wi-Fi");
  unsigned long t = millis();
  WiFi.begin(WIFI_SSID, WIFI_SENHA, 6);
  while (WiFi.status() != WL_CONNECTED && millis() - t < 20000) delay(250);
  if (WiFi.status() != WL_CONNECTED) { Serial.println("FALHOU: sem Wi-Fi"); return; }
  Serial.printf("ok em %lu ms, IP %s\n", millis() - t, WiFi.localIP().toString().c_str());

  etapa("3. DNS");
  IPAddress ip;
  t = millis();
  if (!WiFi.hostByName(host.c_str(), ip)) { Serial.println("FALHOU: nome do servidor nao encontrado (URL errada?)"); return; }
  Serial.printf("ok em %lu ms: %s\n", millis() - t, ip.toString().c_str());

  etapa("4. TCP porta 443");
  WiFiClient tcp;
  t = millis();
  bool okTcp = tcp.connect(ip, 443);
  Serial.printf("%s em %lu ms\n", okTcp ? "ok" : "FALHOU", millis() - t);
  tcp.stop();
  if (!okTcp) return;

  etapa("5. TLS (conexao segura)");
  WiFiClientSecure tls;
  tls.setInsecure();
  tls.setHandshakeTimeout(60);
  t = millis();
  bool okTls = tls.connect(host.c_str(), 443);
  Serial.printf("%s em %lu ms\n", okTls ? "ok" : "FALHOU", millis() - t);
  if (!okTls) {
    char erro[120];
    tls.lastError(erro, sizeof(erro));
    Serial.printf("erro TLS: %s\n", erro);
    return;
  }
  tls.stop();

  etapa("6a. GET leituras");
  HTTPClient http;
  http.setConnectTimeout(30000);
  http.setTimeout(30000);
  t = millis();
  http.begin(tls, url + "/rest/v1/leituras?select=id&limit=1");
  http.addHeader("apikey", chave);
  http.addHeader("Authorization", String("Bearer ") + chave);
  int codigo = http.GET();
  Serial.printf("codigo %d em %lu ms\n", codigo, millis() - t);
  Serial.printf("resposta: %s\n", codigo > 0 ? http.getString().substring(0, 200).c_str() : http.errorToString(codigo).c_str());
  http.end();

  etapa("6b. POST leituras");
  t = millis();
  http.begin(tls, url + "/rest/v1/leituras");
  http.addHeader("apikey", chave);
  http.addHeader("Authorization", String("Bearer ") + chave);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Prefer", "return=minimal");
  codigo = http.POST("{\"dispositivo_id\":\"" DISPOSITIVO_ID "\",\"aceleracao_g\":1.00}");
  Serial.printf("codigo %d em %lu ms (201 = gravou no banco)\n", codigo, millis() - t);
  Serial.printf("resposta: %s\n", codigo > 0 ? http.getString().substring(0, 200).c_str() : http.errorToString(codigo).c_str());
  http.end();

  Serial.println("\n===== FIM: copie tudo acima e mande para o Claude =====");
}

void loop() { delay(1000); }
