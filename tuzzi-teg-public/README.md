# TUZZI TEG — sitio web y servidor propio

Esta versión no usa Claude, Cloud Game ni Firebase. La interfaz es `public/index.html` y el servidor propio Node.js + Socket.IO coordina las salas de dos jugadores.

## Ejecutar en tu computadora
1. Instala Node.js 20 o superior.
2. Abre una terminal dentro de esta carpeta.
3. Ejecuta `npm install`.
4. Ejecuta `npm start`.
5. Abre `http://localhost:3000`.

Para probar dos jugadores, abre la dirección en dos navegadores o dispositivos conectados a la misma red.

## Publicar gratis en Render
Render permite publicar Web Services gratuitos. El plan gratuito se duerme tras 15 minutos sin tráfico y puede tardar alrededor de un minuto en reactivarse. Las partidas guardadas en memoria se pierden si el servidor se reinicia o duerme; no uses esta configuración para torneos con partidas que deban persistir.

1. Crea una cuenta en GitHub y sube el contenido de esta carpeta a un repositorio.
2. En Render, elige **New → Web Service** y conecta el repositorio.
3. Configura:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Instance Type: `Free`
4. Pulsa **Deploy Web Service**. Render te dará una dirección pública `https://...onrender.com`.

Documentación oficial: https://render.com/docs/free y https://render.com/docs/your-first-deploy

## Reglas y contenido
- 2 jugadores, sala con código, listo de ambos, 15 segundos de inicio y 20 minutos de juego.
- 60 segundos para responder.
- Respuesta escrita: 4 puntos; usando opciones: 2 puntos.
- Territorio especial: 8 puntos escrito y 4 con opciones; cada dos turnos propios suma 2 puntos por cada territorio especial que ese jugador tenga conquistado.
- Disputa numérica: los dos envían en privado; el servidor compara cercanía. En empate conserva el territorio el defensor.
- Lista de clubes: Betis y Valencia no están incluidos.

**Limitación de contenido:** el banco de preguntas incluido es inicial y no llega todavía a 100 preguntas verificadas por club. Las preguntas de respaldo son sencillas y se deben ampliar y revisar antes de usarlo como versión competitiva definitiva.
