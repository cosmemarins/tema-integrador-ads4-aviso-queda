// Copie este arquivo para "secrets.h" e preencha com os seus dados.
// O "secrets.h" está no .gitignore e NUNCA deve ir para o GitHub.
#pragma once

// Wi-Fi. No Wokwi use exatamente "Wokwi-GUEST" e senha vazia.
#define WIFI_SSID "Wokwi-GUEST"
#define WIFI_SENHA ""

// Supabase: Project Settings > API (ou Data API).
// Deixe SUPABASE_URL vazio ("") para testar só a parte local, sem internet.
#define SUPABASE_URL ""          // ex.: "https://abcdefgh.supabase.co"
#define SUPABASE_ANON_KEY ""     // chave "anon" / "publishable" (nunca a service_role)

// Identificador deste dispositivo na tabela "dispositivos".
#define DISPOSITIVO_ID "casa-1"

// 1 = Wokwi (janela maior para mover os controles do MPU6050 à mão)
// 0 = placa física
#define MODO_SIMULACAO 1
