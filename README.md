# FREE-XWING

Combate espacial en 3D con el mundo y las reglas de xwing (bandos, cazas, misiones, entrenamiento, panel de mando) y el control por teclado de [free-wing](../free-wing). Pilotas un caza de la **Alianza Rebelde** o del **Imperio Galáctico** en el espacio, sobre la superficie de una fortaleza orbital o entre las nubes de un gigante gaseoso. Las facciones, los cazas y sus siluetas son los del juego original: X-Wing, A-Wing, Y-Wing y B-Wing contra TIE/LN, TIE Interceptor, TIE Bomber y TIE Advanced.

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
| **[1] Entrenamiento** | De 1 a 3 cazas del bando enemigo pilotados por la IA (eliges cuántos en el hangar). Salen por delante y en tu rumbo, y con O disparan o no (empiezan sin disparar); T trae otros nuevos y, si los derribas a todos, llegan más. También hay un circuito de 10 anillos con récord (G lo reinicia). Torpedos que se recargan y sin muerte. |
| **[2] Duelo 1 vs 1** | Tu caza contra un as enemigo (eliges cuál) al mejor de tres rondas. El as tiene un 15 % más de casco; en difícil apunta como un as. |
| **[3] Batalla 5 vs 5** | Tu escuadrón contra el del otro bando. Si caes, Enter para pilotar a un compañero vivo. |
| **[4] Misiones** | Cinco misiones, con textos y objetivos según tu bando. |
| **[5] Opciones** | Volumen, música, motores, sonido, eje de cabeceo, sensibilidad del teclado, estabilizar al soltar, pilotar con ratón (mira o palanca, sensibilidad y eje), campo de visión, CRT, mapa del panel y pantalla completa. |

### Misiones

| Misión | Objetivo |
|---|---|
| **Patrulla** | Eliminar tres oleadas de cazas con tu escuadrón. |
| **Escolta** | Proteger tres transportes hasta el punto de salto: al menos dos deben llegar. |
| **Asalto** | Destruir los generadores de escudo de una nave capital y después su casco (un destructor estelar imperial, o una fragata y una corbeta de la Alianza). |
| **Defensa** | Resistir 3 minutos de ataques de bombarderos sobre tu estación. |
| **Recuperación** | Recoger cinco contenedores de datos en un campo de asteroides y volver al punto de salto. |

### Controles

| Tecla | Acción |
|---|---|
| ↑ / ↓ | Subir / bajar el morro (por defecto como un joystick; se invierte en Opciones). Se pueden hacer rizos completos |
| ← / → | Girar: la nave se ladea hacia el giro, con un balanceo de alas al entrar y salir |
| A / D | Girar el avión sobre su eje (sin virar); al soltar vuelve a nivel si «Estabilizar al soltar» está activo |
| Q / E | Tonel de esquiva a izquierda o derecha, más amplio y suave (gasta energía; durante el giro los láseres no te tocan) |
| W / S | Subir / bajar el motor; al soltar se mantiene la velocidad elegida |
| Espacio (mantener) | Láser. Con un blanco cerca de la línea del morro, los cañones apuntan solos a su punto de anticipación (la mira se pone roja: ENFOCADO) |
| M o F | Torpedo o misil: con el blanco blocado lo persigue |
| Mayúsculas | Turbo |
| R · Tab · Y | Fijar el enemigo más cercano al morro · el siguiente · el que te ataca. Sin blanco, se fija solo el que tengas delante |
| 1 · 2 · 3 | Órdenes a la escuadra: atacar mi blanco · cubrirme · libre |
| Z · N | Campo de visión · sonido |
| C · V | Vista del objetivo del radar · vista frontal del caza (cámara delante, mirando atrás) |
| P o Esc | Pausa: continuar, reiniciar, opciones, hangar, menú |
| Enter | Pilotar a un compañero cuando caes |
| Ratón | Con **Pilotar con ratón** (activado por defecto): modo **Mira** o **Palanca**, con sensibilidad ajustable. Clic izquierdo láser, clic derecho torpedo. Ver [Ratón](#ratón) |

Las teclas de dirección entran de forma progresiva: un toque corto es una corrección fina y mantenerlas lleva al giro completo; la respuesta es suave cerca del centro para apuntar con precisión.

## Vuelo y mandos

Cómo se comporta la nave, qué hace cada mando y cómo se llama cada cosa en la jerga del vuelo y de los simuladores.

### Ejes y actitud

La orientación de la nave (su **actitud**) se describe con tres ángulos:

| Eje | Nombre | Qué es | Mando |
|---|---|---|---|
| Vertical | **Guiñada** (*yaw*) / rumbo | Hacia dónde apunta el morro en horizontal | ← / → |
| Transversal | **Cabeceo** (*pitch*) | Morro arriba o abajo | ↑ / ↓ |
| Longitudinal | **Alabeo** (*roll*) | Giro sobre el eje de la nave | A / D |

El vuelo es libre en los tres ejes: se puede hacer un rizo completo y volar boca abajo. Pasada la vertical (medio rizo), la simulación reescribe la actitud de forma equivalente: rumbo +180°, cabeceo reflejado y alabeo +180°. Así el rumbo siempre apunta hacia donde va el morro, y el radar, el mapa, los cañones y la formación no se invierten. Es la forma habitual de evitar el problema de los ángulos de Euler cerca de la vertical (*gimbal lock*). A / D gira la nave sobre su eje sin cambiar el rumbo; al soltar, si «Estabilizar al soltar» está activo, vuelve sola a la horizontal.

El modelo de vuelo es **arcade**, no física de alas:
- La nave va hacia donde apunta el morro, con algo de derrape en las curvas.
- Subir cuesta velocidad y picar la da.
- Los virajes cerrados frenan.
- W y S suben o bajan la potencia del motor y, al soltar, la nave **mantiene** la velocidad elegida; Mayúsculas es el **turbo**.

### Mandos de velocidad angular

Las flechas no fijan un ángulo: piden una **velocidad de giro**. En inglés es un mando *rate command*: mientras mantienes la tecla la nave sigue girando, y al soltarla deja de girar. Tres cosas suavizan la respuesta:

- **Entrada progresiva** (*rampa*): un toque es una corrección fina y mantener la tecla lleva al giro máximo.
- **Curva de respuesta** (*expo*): suave cerca del centro, para apuntar con precisión, y fuerte en los extremos.
- **Inercia**: el morro entra y sale de los giros con suavidad, no de golpe.

Además, sin mando y cerca del nivel, la nave se nivela sola despacio (**autonivelado**).

**Sensibilidad del teclado** (Opciones → Sensibilidad teclado, de 10 a 100; por defecto 50): multiplica a la vez el giro máximo de las flechas, lo rápido que entra y la velocidad del alabeo con A / D (×0,62 a 10, ×1 a 50, ×1,82 a 100). A 100 se gira tan rápido como con el ratón en xwing. La tabla de la IA de más abajo está calculada a 50: si la subes, le ganarás el giro con más facilidad.

### Alabeo en el viraje y balanceo de alas

Al girar con ← / → (o con el ratón), la nave **se ladea hacia el giro**, como un avión en un **viraje coordinado** (*banked turn*). La inclinación depende de lo fuerte que gires y puede pasar de los 60°.

El ladeo va sobre un **muelle subamortiguado**: al entrar y salir del giro las alas se pasan un poco y vuelven, el **balanceo de alas** (*wing wobble*). Es solo visual y no cambia hacia dónde apunta la nave. El ladeo se calcula con el giro tal como lo ve el piloto, así que también es correcto boca abajo.

### Maniobras

| Maniobra | Cómo | Qué es |
|---|---|---|
| **Rizo** (*loop*) | Mantener ↑ o ↓ | Una vuelta completa en vertical |
| **Medio rizo** | Mantener ↑ o ↓ media vuelta | Quedar boca abajo, o volver a nivel completando el rizo |
| **Alabeo axial** | Mantener A / D | Girar sobre el eje sin virar; al soltar vuelve a nivel si «Estabilizar al soltar» está activo |
| **Tonel de esquiva** (*barrel roll* / *jink*) | Q / E | Un giro rápido con desplazamiento lateral. Gasta energía y durante el giro los láseres no te tocan |

### Armas y apuntado

- **Cañones orientables** (*gimbaled guns*): los láseres pueden desviarse unos ±13° de la línea del morro.
- **Apuntado automático**: con un blanco dentro de ese cono, los cañones disparan solos a su **punto de anticipación** (*lead*), donde estará el blanco cuando llegue el disparo. La mira se pone roja: ENFOCADO.
- **Convergencia**: todos los cañones apuntan al mismo punto, a la distancia del blanco.
- **Blocaje** (*lock-on*): los torpedos y misiles persiguen al blanco blocado.

### Ratón

Con **Pilotar con ratón** activado (lo está por defecto), al hacer clic en el juego el puntero queda capturado (*pointer lock*), así que el ratón nunca choca con el borde de la pantalla. Se suelta al pausar o con Esc. Clic izquierdo dispara el láser y clic derecho el torpedo. El teclado se puede usar a la vez.

Hay dos modos, que se eligen en **Opciones → Modo del ratón**:

| Modo | En la jerga | Cómo funciona |
|---|---|---|
| **Mira** (por defecto) | Apuntado con ratón (*mouse aim*), o "instructor virtual" en algunos simuladores | El ratón mueve una **mira fija en el espacio**, y la nave gira sola hasta poner el morro sobre ella y se para ahí. Los láseres van hacia la mira: dentro del cono de los cañones disparan justo a ella y fuera, lo más cerca que pueden mientras la nave termina de girar. La mira no se aleja más de unos 34° del morro, para que no se salga de la pantalla. Una línea tenue une el morro con la mira. Si giras con las flechas, mandan ellas y la mira acompaña al morro. **El ratón solo manda mientras lo usas**: cuando lleva un momento quieto (0,6 s) y el morro ha llegado a la mira, esta vuelve a ir sobre el morro (se ve atenuada) y la nave vuela exactamente como con el teclado, con su inercia, el autonivelado y el apuntado automático. Si la mira está cerca de un blanco enfocado, manda el apuntado automático |
| **Palanca** | **Palanca virtual** (*virtual joystick*), con mando de velocidad angular como las flechas | El ratón empuja una palanca que **se queda donde la dejas**: desplazado a la derecha, la nave sigue girando a la derecha hasta que lo devuelves al centro, y cuanto más lejos, más rápido gira. Tiene una pequeña **zona muerta** (*dead zone*) en el centro para dejarla quieta con facilidad. En pantalla se ven el tope (círculo grande), el centro y la posición de la palanca. Los láseres van hacia el morro, con el apuntado automático |

**Sensibilidad** (Opciones → Sensibilidad ratón, de 10 a 100; por defecto 50): la escala es exponencial y cada 25 puntos la sensibilidad se duplica o se divide entre dos (75 = ×2, 100 = ×4, 25 = ×½, 10 ≈ ×0,3). En modo Mira cambia cuánto se mueve la mira por centímetro de ratón; en modo Palanca, cuánto hay que mover el ratón para llevarla al tope (unos 250 píxeles a sensibilidad 50).

**Ratón arriba** elige si subir el ratón levanta o baja el morro (eje normal o invertido) y vale para los dos modos.

### Energía: motores, láseres y escudos

La potencia que va a los motores o a los láseres sale de los escudos (en los simuladores, **gestión de energía**: *power management*). La regla vale para todos los cazas con escudos, el tuyo y los de la IA: los cuatro de la Alianza y el TIE Advanced.

| Qué haces | Efecto en los escudos |
|---|---|
| **Acelerar** (W) | Quedan limitados al **75 %** de su máximo; si están por encima, bajan hasta ahí |
| **Disparar muy seguido** (láser mantenido) | Límite un **10 %** más bajo: 90 %, o 65 % si además aceleras. Los disparos sueltos no cuentan: lo mide el calor del láser |
| **Turbo** (Mayúsculas) | Bajan un **12 % por segundo** y, al soltarlo, no se recargan hasta que la nave vuelve a la velocidad de crucero o más despacio |

Al dejar de acelerar o de disparar, el límite desaparece y los escudos se recargan como siempre: un 5 % por segundo, 5 s después del último impacto.

En el panel SISTEMAS, una marca naranja en la columna **E** señala el límite. La columna parpadea en naranja mientras los escudos bajan y se ve en azul oscuro mientras, tras el turbo, no pueden recargarse.

### La IA y la dificultad

Los cazas de la IA tienen un **giro máximo** menor que el tuyo con el teclado, para que puedas cerrarles el giro y colocarte a su cola (*ganar la cola*, *get on their six*). Además entran y salen de los virajes despacio, con arcos amplios. La dificultad cambia cuánto giran, la puntería, la reacción, la cadencia de fuego, el daño y el número de enemigos:

| | Fácil | Normal | Difícil |
|---|---|---|---|
| Giro de un TIE/LN frente a tu X-Wing (teclado) | ~60 % | ~80 % | ~100 % |
| Error de puntería | 0,16 rad | 0,08 rad | 0,035 rad |
| Reacción (cambiar de blanco, esquivar) | 55 % | 80 % | 100 % |
| Cadencia de fuego | 60 % | 85 % | 100 % |
| Daño que recibes | ×0,55 | ×1 | ×1,35 |
| Daño que haces | ×0,85 | ×1 | ×1,15 |
| Número de enemigos | ×0,75 | ×1 | ×1,3 |

Los ases (el rival del duelo) giran como en difícil. Con el ratón en modo Mira giras más rápido que con el teclado, así que la IA te resultará más fácil de seguir.

### Choques

Un choque destruye la nave: explota al chocar contra otro caza (explotan los dos), un asteroide (que se rompe), una nave capital o un transporte, el suelo sólido (Estrella de la Muerte, superficie de Hoth) o las paredes de la zanja. Un roce suave, de menos de 10 m/s, solo la hace rebotar, así que se puede volar a ras del suelo o por la zanja. En **entrenamiento**, que es sin muerte, chocar daña y rebota.

## Bandos y cazas

| Alianza / Rebeldes | | Imperio / Nuevo Orden | |
|---|---|---|---|
| **X-WING** | Caza polivalente: 4 cañones, escudos y torpedos de fotones | **TIE/LN** | Caza de línea: ágil, sin escudos |
| **A-WING** | Interceptor, el más rápido de la Alianza | **TIE INTERCEPTOR** | Interceptor con cuatro cañones, el más rápido del Imperio |
| **Y-WING** | Cazabombardero lento y duro, con artillero de cola automático | **TIE BOMBER** | Bombardero con doble casco y bombas de fotones |
| **B-WING** | Caza de asalto blindado, con mucha potencia de fuego | **TIE ADVANCED** | Caza de élite con escudos |

Los cazas de la Alianza tienen escudos; los del Imperio no, pero giran mejor y aguantan más. Las armas secundarias (torpedos de fotones, misiles de conmoción, bombas de fotones) se recargan solas. El menú y el hangar identifican cada bando con su nombre completo y su emblema: el ave estelar rebelde y el engranaje imperial.

## Escenarios

| Escenario | Qué hay |
|---|---|
| Espacio profundo | Nebulosas, estrellas lejanas y asteroides dispersos |
| Yavin | El gigante gaseoso naranja con anillos y su cuarta luna selvática |
| Tatooine | El planeta desértico debajo y su luna roja |
| Sistema Hoth | El planeta helado y un campo de asteroides muy denso |
| Endor | La luna forestal y su gigante gaseoso azul |
| Estrella de la Muerte | A ras de la estación: paneles, torres y la zanja por la que se puede volar (paredes y suelo sólidos) |
| Bespin (atmósfera) | Cielo anaranjado y un mar de nubes sin fondo |
| Hoth (superficie) | Llanuras heladas con rocas y nieve |

| | |
|---|---|
| ![Asalto a un destructor estelar](docs/screenshots/asalto.jpg) | ![Dentro de la zanja de la Estrella de la Muerte](docs/screenshots/trinchera.jpg) |
| ![Entrenamiento: anillos](docs/screenshots/entrenamiento.jpg) | ![Atmósfera de Bespin](docs/screenshots/nubes.jpg) |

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
