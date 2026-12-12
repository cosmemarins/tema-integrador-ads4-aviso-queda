# Diário de bordo: Aviso de Queda (Trilha D)

Anote de 3 a 5 linhas a cada sessão de trabalho: o que fez, que erro apareceu e como resolveu. No fim, isso vira o Relatório Técnico (15 pts).

| Data | O que fiz | Problema / erro | Como resolvi |
|---|---|---|---|
| 30/11 | Escolhi a Trilha D (aviso de queda e botão de pânico) para uma pessoa idosa da família (residência adaptada). Escrevi o escopo, o firmware do ESP32 e o banco do Supabase | Trabalho individual e prazo curto | Plano acelerado: Wokwi primeiro, peças em paralelo, sem Edge Functions |
| 10/12 | Prazo mudou para 18/12; plano revisado. Peças encomendadas | | |
| 10/12 | Primeira vez no Wokwi: circuito e firmware rodando; pânico e queda funcionando | Depois de um pânico, o buzzer não parava: nem o botão nem o "c" desligavam, e cada novo toque disparava outro alerta | Firmware ajustado: alerta repetido é ignorado, toque curto no botão silencia o buzzer e "c" no Serial encerra o alerta nos testes |
| 11/12 | Supabase configurado no secrets.h | Com a internet ligada, o buzzer ficava tocando desde a partida e o "c" não respondia: o loop travava esperando cada requisição HTTPS (o TLS é lento no Wokwi) | 1ª tentativa: tarefa separada do FreeRTOS no núcleo 0. Deu reinício em loop (task watchdog: o TLS ocupava o núcleo 0 e o IDLE0 não rodava). Solução final: rede de volta no loop, com conexão TLS reaproveitada, limite de 15 s no handshake e uma requisição por volta do loop |
| 11/12 | Diagnóstico da conexão com o Supabase (sketch separado, etapa por etapa) | 404 "Invalid path": a URL no secrets.h tinha /rest/v1/ no final, e o código somava outro /rest/v1/. Sensor marcava 0 g porque o MPU6050 do Wokwi começava com Z = 0 | Firmware passou a aceitar a URL com ou sem /rest/v1; diagram.json com accelZ = 1. Medido no Wokwi: TLS ~7 s na primeira conexão, ~0,6 s nas seguintes (conexão reaproveitada) |
