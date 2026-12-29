# MuroCero v2.0.0

Descargas: **MuroCero-2.0.0-macos.dmg** (Mac, Apple silicon e Intel) y **MuroCero-2.0.0-ios.ipa** (iPhone y iPad).

## Correcciones de esta compilación

- **Bypass anti-detección**: quita el cartel, el fondo oscuro y restaura el scroll; engaña con canRunAds=true, responde 200 OK a scripts señuelo (adsbygoogle y detectores) y parchea BlockAdBlock/FuckAdBlock/adsbygoogle. Los anuncios reales se bloquean por red.
- **Bloqueo de anuncios**: reglas con identificadores únicos en todos los archivos (el reparto en 50.000 ya no repite ids) y filtros cosméticos con dominio comodín ya no se cuelan como reglas de red.
- **Botones instantáneos**: los interruptores del popup y de Ajustes responden al momento (UI optimista) y el popup ya no espera a la app contenedora.
- **Plus**: código gratis **Manuel**, safe area/Dynamic Island, scroll sin solapamientos, y botones Activar y Restaurar compras con aviso claro; la X cierra al instante y el contenido ya no se traspasa.
- **Idioma**: se guarda y ya no vuelve a preguntar en cada apertura; errores visibles si la app nativa no responde.
- **Contadores reales y persistentes**: «Bloqueos recientes» y «Muros retirados» ya no salen en 0. Se alimentan de eventos reales (elementos cosméticos ocultados, reglas de red cuando Safari las informa, muros y fondos retirados, scroll restaurado) y muestran anuncios, rastreadores, maliciosos y muros. Se guardan en el dispositivo y sobreviven al cierre.
- **Bloqueo más potente**: 126.298 reglas de red (incluye 12.443 dominios maliciosos verificados) y 85.351 filtros cosméticos; reglas curadas para DoubleClick, Google Ads, Taboola, Outbrain, Criteo y otras redes; sin duplicados ni conflictos; archivos divididos en bloques de 25.000 para que Safari no descarte ninguno.
- **Anuncios dinámicos**: el userscript usa un MutationObserver para retirar anuncios que aparecen después de cargar la página, sin tocar los señuelos vacíos; el CSS cosmético se inyecta en bloques pequeños para que un selector inválido no anule el resto.
- **Plus sin trabas**: hoja rediseñada con cabecera fija, botón X grande y siempre pulsable, scroll independiente y canje de código en el sitio (sin repintar ni saltar); la encuesta de estado ya no repinta hojas abiertas.
- **Portada del bloqueador**: diseño más limpio y directo, con estado, botón verde, contadores y acciones reales; fuera el arte decorativo, las tarjetas de marketing y la pantalla simulada del tutorial.
- **Bypass en tres capas**: señuelos y scripts falsos con 200 OK, retirada de muro/fondo oscuro/scroll, y refuerzo continuo con CSS preventivo de muros y observador/barridos tardíos.
- **Botón verde rápido**: en la portada y en el popup apaga o enciende todo el bloqueo al instante.
- **UI compacta y optimista**: tarjetas, ajustes y hojas más compactas; los interruptores y el botón verde responden en el mismo toque sin esperar a la app.
- **Plus**: código **Manuel** con aviso en línea, Restaurar compras con estado visible, scroll cómodo, safe area/Dynamic Island y teclado que no tapa el campo.
- **Estado y persistencia**: «Extensión no detectada» se actualiza solo al activar la extensión (consulta periódica y al volver a la app); contadores, interruptores, idioma y Plus se conservan al cerrar y abrir.
- **Robustez**: modo claro/oscuro revisado, foco visible, objetivos táctiles más grandes, menos movimiento si se pide, errores visibles si fallan las reglas o no hay conexión, sin ajustes internos ni registros de depuración y traducciones completas en los cinco idiomas.

## Novedades 2.0.0

- **Interfaz restaurada**: la v1.0.2 se publicó con las hojas de estilo a medias y la portada ni siquiera llegaba a renderizarse. En 2.0.0 la app vuelve a verse como debe (portada, ajustes, tutorial y Plus) y el tutorial completo funciona.
- **Idiomas**: el popup de la extensión de Safari ahora habla los cinco idiomas (español, inglés, portugués, francés y alemán); antes solo español e inglés. El menú de idioma ya no aparece en cada apertura: solo la primera vez, o si activas "Preguntar idioma al abrir".
- **Plus**: la compra queda cerrada mientras no haya cuenta de cobro. Plus se activa gratis con un código de creador y se queda activado para siempre. Código: **Manuel** (válido en mayúsculas, minúsculas, espacios o guiones).
- **Filtros**: dos acciones nuevas en la portada — **Activar/Pausar filtros** (todo el bloqueo de golpe) y **Reiniciar filtros** (listas recomendadas y reglas recargadas, sin tocar idioma, Plus ni contadores). El botón de Ajustes ya funciona de verdad.
- **Modo de vista**: el selector Auto / Móvil / Escritorio ahora funciona y se guarda; fuerza cómo se ven las webs si una página se empeña en verse como en un ordenador. Y ya no se activa "modo computadora" por accidente al alejar con el dedo en la app.
- **Bypass**: señuelos y detectores falsos con nombres correctos (indetectables por `Function.name`), más variables señuelo cubiertas, más patrones de muro (peticiones de whitelist incluidas) y más selectores anti-muro. Sigue siendo cero dependencias y un solo observador del DOM.
- **Rendimiento**: la interfaz agrupa los repintados en un solo pase por acción, y la extensión ya no consulta al app contenedora en cada carga de página (solo cuando sus ajustes pueden haber cambiado).

## Cómo instalar en iPhone / Mac

1. Descarga el archivo para tu dispositivo desde esta versión.
2. **Mac**: abre el `.dmg` y arrastra MuroCero a Aplicaciones. La app está firmada ad-hoc: si Gatekeeper la bloquea, clic derecho → Abrir.
3. **iPhone**: el `.ipa` se instala con Xcode (Window → Devices and Simulators) o con Apple Configurator; también puedes compilar el proyecto tú mismo con tu equipo de firma.
4. Abre MuroCero → tutorial → **Activar en Safari** → "Permitir en todos los sitios web".

### Código Plus gratis
En la hoja Plus, escribe: **Manuel**

Versión de catálogo: **2.0.0** (misma versión 2.00, compilación actualizada)
