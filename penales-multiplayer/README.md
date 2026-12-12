# Tanda de penales 1 vs 1

Juego multijugador en tiempo real con Node.js, Express y Socket.IO.

## Reglas
- Dos jugadores por sala privada (crear partida / unirse con código).
- Arco dividido en 9 zonas (cuadrícula 3x3).
- Ambos jugadores eligen simultáneamente durante 20 segundos.
- Uno patea y el otro ataja; los roles cambian en cada penal.
- Si el arquero elige la misma zona que el pateador, ataja; si no, es gol.
- Tanda inicial de cinco penales por jugador (10 tiros). Si siguen empatados, muerte súbita por pares de tiros.
- Si alguien no elige a tiempo, el servidor asigna una zona al azar para esa decisión.

## Ejecutar localmente
```bash
npm install
npm start
```
Abrir `http://localhost:3000` en dos navegadores o dispositivos. El primero crea la sala y comparte el código; el segundo se une.

## Render
Build command: `npm install`
Start command: `npm start`


## Selección de clubes y camisetas (Liga Profesional 2026)

Cuando se une el segundo jugador, la sala pasa a la fase de selección de equipos. Cada jugador elige uno de los 30 clubes de Primera División 2026; un club elegido queda bloqueado para el rival. Cuando ambos confirman, comienza la tanda. Las camisetas se representan en el juego con diseños gráficos y colores principales/secundarios inspirados en las equipaciones de cada club.

La lista de 30 participantes sigue el Reglamento de Torneos LPF Primera 2026.
