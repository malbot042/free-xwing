# Alas Libres: Frontera (free-xwing)

Simulador de vuelo arcade en 3D con la jugabilidad de [free-wing](../free-wing): pilotas el **Vencejo**, un caza de ataque, solo con el teclado, sobre planetas, la superficie de una fortaleza orbital y un cinturón de asteroides. Cumples misiones de ataque con láser, misiles, bombas y cohetes, esquivas las defensas con señuelos y aterrizas en la base para repostar y rearmar.

**Juega en el navegador:** https://malbot042.github.io/free-xwing/

![Título al atardecer sobre Vharis](docs/screenshots/titulo.jpg)

HTML y JavaScript con [three.js](https://threejs.org) (r187, incluido en `vendor/three/`, licencia MIT). Sin compilación ni dependencias que instalar.

## Cómo jugar

El juego usa módulos de JavaScript, así que hay que servirlo por http (abrir `index.html` con doble clic no funciona):

```bash
python3 -m http.server 8000
# y abre http://localhost:8000
```

También funciona tal cual en GitHub Pages.

En el título eliges el mundo con **1** a **5** (o con las flechas) y pulsas **Espacio**. El sonido arranca con la primera tecla que pulses.

| Tecla | Acción |
|---|---|
| Flecha abajo / arriba | Subir / bajar el morro (como un joystick; se puede invertir en Opciones) |
| Flecha izquierda / derecha | Alabear: al ladearse, el caza gira |
| W / S | Más / menos motor (en tierra, S frena) |
| Espacio (mantener) | Cañones láser |
| M | Disparar el arma secundaria |
| X | Cambiar de arma secundaria: misiles, bombas, cohetes |
| Tab | Cambiar de blanco fijado |
| F | Soltar señuelos |
| C | Cámara de persecución o cámara de arma |
| I | Mostrar u ocultar instrumentos, radar y minimapa |
| N | Activar o silenciar el sonido |
| O | Opciones (en el título y en pausa) |
| P o Esc | Pausa (Q en pausa: volver al menú) |
| R | Salir con el siguiente caza tras estrellarte |

## Mundos

1. **Vharis:** planeta desértico con dunas, mesetas de paredes sólidas y salinas con cristales. Un gigante gaseoso anillado en el cielo. Objetivos: una refinería, torres de extracción y blindados.
2. **Ícaro:** mundo helado con lagos congelados y rocas, dos lunas en el cielo. Objetivos: un generador de escudo, radares, orugas de asalto y depósitos.
3. **Ondra:** luna selvática con bosques, lagos y colinas, bajo un enorme gigante gaseoso. Objetivos: búnkeres, convoyes, depósitos y una torre de comunicaciones.
4. **Ciudadela:** la superficie metálica de una fortaleza orbital, cruzada por trincheras de 120 m de profundidad. Las paredes son sólidas y te cubren del fuego enemigo. Objetivos: respiraderos térmicos y depósitos en el fondo de las trincheras, radares y torres arriba.
5. **Cinturón de Kessa:** espacio profundo entre asteroides (sólidos). La base es la cubierta de vuelo de un portanaves. Objetivos: contenedores de carga, una estación minera y una antena, sobre plataformas flotantes.

## Capturas

| | |
|---|---|
| ![Ataque con misiles y cohetes a la refinería de Vharis, con un misil enemigo persiguiéndote](docs/screenshots/ataque-vharis.jpg) | ![Virando sobre los bosques y lagos de Ondra](docs/screenshots/ondra.jpg) |
| **Vharis:** ataque a la refinería mientras un lanzamisiles te persigue | **Ondra:** bosques, lagos y nubes |
| ![Vuelo rasante dentro de una trinchera de la Ciudadela](docs/screenshots/ciudadela.jpg) | ![Aproximación al portanaves en el cinturón de Kessa](docs/screenshots/kessa.jpg) |
| **Ciudadela:** dentro de una trinchera | **Cinturón de Kessa:** aproximación al portanaves |
| ![Ícaro de noche, con ventisca](docs/screenshots/icaro-noche.jpg) | |
| **Ícaro:** de noche y con ventisca | |

## Jugabilidad (la de free-wing)

- **Misiones** de 10 objetivos, incluidas sus defensas; al destruirlos todos, 1.000 puntos más un extra por rapidez y empieza la siguiente con más defensas.
- **Cazas por partida:** 5 en fácil, 4 en normal, 3 en difícil. **Récord** por mundo y dificultad, guardado en el navegador.
- **Armas:** láser (1.200 disparos), 6 misiles que se fijan solos al blanco más centrado, 6 bombas con mira **CCIP** y 38 cohetes en ráfagas de 4.
- **Defensas:** torretas antiaéreas (flak que estalla cerca de ti) y lanzamisiles que te persiguen; los **señuelos (F)** los desvían. La zona de la base es segura.
- **Base:** aterriza (o posa el caza en la cubierta del portanaves) y frena hasta pararte para repostar, rearmar y reparar. Guía de aproximación tipo ILS y luces PAPI.
- **Vuelo:** el modelo arcade de free-wing: subir cuesta velocidad, picar la da, en los virajes cerrados se pierde altura y por debajo de unos 210 km/h entras en pérdida.

## Opciones

Dificultad, volumen, eje de cabeceo, distancia de visión, momento del día (día, atardecer, noche), clima (despejado, niebla, tormenta: lluvia, nieve o arena según el mundo), pantalla completa, instrumentos y efecto monitor CRT. En Ciudadela y Kessa la luz es siempre la del espacio.

## Código

| Archivo | Contenido |
|---|---|
| `js/config.js` | Constantes: vuelo, armas, defensas, misiones, dificultad |
| `js/scenarios.js` | Los cinco mundos: relieve, colores, decorado, base y objetivos |
| `js/world.js` | Mundo procedural por casillas, alturas y colisiones |
| `js/terrain.js` | Terreno y decorado en three.js, por bloques alrededor de la cámara |
| `js/sky.js`, `js/atmosphere.js` | Cielo, sol, planetas, estrellas, niebla y luces |
| `js/models.js` | Modelos hechos con primitivas: el caza, los objetivos, la base y el portanaves |
| `js/plane.js`, `js/weapons.js`, `js/enemies.js` | Modelo de vuelo, armas y defensas (lógica de free-wing) |
| `js/fx.js` | Humo, fuego, restos, disparos y misiles |
| `js/post.js` | Antialiasing y resplandor del efecto CRT |
| `js/hud.js`, `js/instruments.js`, `js/radar.js`, `js/menu.js` | Interfaz en un canvas 2D sobre la escena |
| `js/sound.js`, `js/storage.js` | Sonido sintetizado, ajustes y récords |
| `js/game.js` | Estados, cámara, entrada y bucle principal |

El HUD es un canvas 2D encima del canvas WebGL, y las líneas de barrido, las franjas de fósforo y el viñeteado del CRT son una capa CSS: así no hay que subir el HUD a la GPU en cada fotograma.
