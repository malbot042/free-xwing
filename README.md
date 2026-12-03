# FREE-XWING

Combate espacial en 3D con el mundo y las reglas de xwing (bandos, cazas, misiones, entrenamiento, panel de mando) y el control por teclado de [free-wing](../free-wing). Pilotas un caza de la **Coalición Libre** o del **Dominio de Kaar** en el espacio, sobre la superficie de una fortaleza orbital o entre las nubes de un gigante gaseoso. Todos los bandos, cazas, naves y lugares son originales de este juego.

**Juega en el navegador:** https://malbot042.github.io/free-xwing/

![Menú principal](docs/screenshots/menu.jpg)

HTML y JavaScript con [three.js](https://threejs.org) (r187, incluido en `vendor/three/`, licencia MIT). Sin compilación ni dependencias que instalar.

## Cómo jugar

El juego usa módulos de JavaScript, así que hay que servirlo por http (abrir `index.html` con doble clic no funciona):

```bash
python3 -m http.server 8000
# y abre http://localhost:8000
```

También funciona tal cual en GitHub Pages. El sonido y la música arrancan con la primera tecla que pulses.

**Menú → hangar → combate.** En el menú eliges modo con las flechas y Enter (o con 1 a 5). En el hangar eliges bando, nave, rival o misión, escenario y dificultad, y despegas con Enter. Al terminar, Enter vuelve al hangar, R repite y Esc va al menú. Todo se maneja con el teclado y las elecciones se recuerdan.

| | |
|---|---|
| ![Hangar](docs/screenshots/hangar.jpg) | ![Combate](docs/screenshots/combate.jpg) |

### Modos

| Modo | Descripción |
|---|---|
| **[1] Entrenamiento** | Dianas fijas y móviles (T nuevas, O armarlas), circuito de 10 anillos con récord (G lo reinicia), torpedos que se recargan y sin muerte. |
| **[2] Duelo 1 vs 1** | Tu caza contra un as enemigo (eliges cuál) al mejor de tres rondas. El as tiene un 15 % más de casco; en difícil apunta como un as. |
| **[3] Batalla 5 vs 5** | Tu escuadrón contra el del otro bando. Si caes, Enter para pilotar a un compañero vivo. |
| **[4] Misiones** | Cinco misiones, con textos y objetivos según tu bando. |
| **[5] Opciones** | Volumen, música, motores, sonido, eje de cabeceo, pilotar con ratón (y su eje), campo de visión, CRT, mapa del panel y pantalla completa. |

### Misiones

| Misión | Objetivo |
|---|---|
| **Patrulla** | Eliminar tres oleadas de cazas con tu escuadrón. |
| **Escolta** | Proteger tres transportes hasta el punto de salto: al menos dos deben llegar. |
| **Asalto** | Destruir los generadores de escudo de una nave capital y después su casco (un acorazado del Dominio, o una fragata y una corbeta de la Coalición). |
| **Defensa** | Resistir 3 minutos de ataques de bombarderos sobre tu estación. |
| **Recuperación** | Recoger cinco contenedores de datos en un campo de asteroides y volver al punto de salto. |

### Controles

| Tecla | Acción |
|---|---|
| ↑ / ↓ | Subir / bajar el morro (por defecto como un joystick; se invierte en Opciones). Se pueden hacer rizos completos |
| ← / → | Girar: la nave se ladea un poco hacia el giro |
| A / D | Voltear la nave sobre su eje, sin límite: al soltar se asienta derecha o boca abajo, en la más cercana |
| Q / E | Tonel de esquiva a izquierda o derecha (gasta energía; durante el giro los láseres no te tocan) |
| W / S | Acelerar / frenar (sin tocar nada, velocidad de crucero) |
| Espacio (mantener) | Láser. Con un blanco cerca de la línea del morro, los cañones apuntan solos a su punto de anticipación (la mira se pone roja: ENFOCADO) |
| M o F | Torpedo o misil: con el blanco blocado lo persigue |
| Mayúsculas | Turbo |
| R · Tab · Y | Fijar el enemigo más cercano al morro · el siguiente · el que te ataca. Sin blanco, se fija solo el que tengas delante |
| 1 · 2 · 3 | Órdenes a la escuadra: atacar mi blanco · cubrirme · libre |
| Z · N | Campo de visión · sonido |
| P o Esc | Pausa: continuar, reiniciar, opciones, hangar, menú |
| Enter | Pilotar a un compañero cuando caes |
| Ratón (opcional) | Con **Pilotar con ratón** en Opciones: la distancia del puntero al centro de la vista mueve el morro, como una palanca; clic izquierdo láser, clic derecho torpedo. Se combina con el teclado |

Las teclas de dirección entran de forma progresiva: un toque corto es una corrección fina y mantenerlas lleva al giro completo; la respuesta es suave cerca del centro para apuntar con precisión.

## Bandos y cazas

| Coalición Libre | | Dominio de Kaar | |
|---|---|---|---|
| **Lanza** | Caza polivalente: 4 cañones, escudos y torpedos | **Espina** | Caza de línea: ágil, sin escudos |
| **Vencejo** | Interceptor, el más rápido de la Coalición | **Aguijón** | Interceptor con cuatro cañones, el más rápido del Dominio |
| **Albatros** | Cazabombardero lento y duro, con artillero de cola automático | **Mazo** | Bombardero en ala volante, con bombas de plasma |
| **Martillo** | Caza de asalto blindado, con mucha potencia de fuego | **Cuchilla** | Caza de élite con escudos |

Los cazas de la Coalición tienen escudos; los del Dominio no, pero giran mejor y aguantan más. Las armas secundarias (torpedos de plasma, misiles de impacto, bombas de plasma) se recargan solas.

## Escenarios

| Escenario | Qué hay |
|---|---|
| Espacio profundo | Nebulosas, estrellas lejanas y asteroides dispersos |
| Gigante de Vael | Un gigante gaseoso naranja con anillos y su luna selvática |
| Kharim | Un planeta desértico debajo y su luna roja |
| Sistema Ícaro | El planeta helado y un campo de asteroides muy denso |
| Ondra | La luna forestal y su gigante gaseoso azul |
| Ciudadela | A ras de una fortaleza orbital: paneles, torres y una trinchera por la que se puede volar (paredes y suelo sólidos) |
| Atmósfera de Vael | Cielo anaranjado y un mar de nubes sin fondo |
| Ícaro (superficie) | Llanuras heladas con rocas y nieve |

| | |
|---|---|
| ![Asalto a un acorazado](docs/screenshots/asalto.jpg) | ![Dentro de la trinchera de la Ciudadela](docs/screenshots/trinchera.jpg) |
| ![Entrenamiento: anillos y dianas](docs/screenshots/entrenamiento.jpg) | ![Atmósfera de Vael](docs/screenshots/nubes.jpg) |

## Panel de mando

El salpicadero de xwing, con pantallas empotradas: **NAVE** (esquema con el anillo de escudos y los impactos), **SISTEMAS** (velocímetro, escudo, casco, energía y altímetro), **ARMAS** (condensadores del láser, tubos de torpedos, tonel y orden de la escuadra), **RADAR**, **MAPA**, **BLANCO** (monitor con la imagen del blanco, escudo, casco y blocaje) y **MISIÓN** (objetivos, reloj y fuerzas). En la vista: escala de cabeceo, corchetes y arco de blocaje, rombo de anticipación, flechas hacia objetivos fuera de la vista y avisos de amenaza (te marca, te están blocando, te han blocado, misil).

## Código

| Archivo | Contenido |
|---|---|
| `js/main.js` | Bucle principal, estados y entrada de teclado |
| `js/xw/data.js` | Bandos, cazas, armas, naves capitales, modos, misiones, dificultad y escenarios |
| `js/xw/sim.js` | Simulación portada de xwing: vuelo, armas, daño, naves capitales, asteroides, IA, modos y misiones; control por teclado |
| `js/xw/view.js` | La simulación en three.js: cielo, suelo, cazas, naves, asteroides, disparos, partículas y cámara de persecución |
| `js/xw/models.js` | Modelos 3D originales de los cazas, dianas, naves capitales y asteroides |
| `js/xw/cockpit.js` | HUD y panel de mando |
| `js/xw/menus.js` | Menú, hangar, pausa, opciones y resultado |
| `js/xw/audio.js` | Efectos y música sintetizados |
| `js/sky.js`, `js/fx.js`, `js/post.js`, `js/camera.js` | Cielo y planetas, capas de efectos, antialiasing y resplandor, cámara |
| `js/storage.js` | Opciones guardadas en el navegador |

El HUD es un canvas 2D encima del canvas WebGL, y las líneas de barrido del CRT son una capa CSS.
