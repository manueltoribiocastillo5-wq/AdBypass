# MuroCero 2.0.5

Interfaz moderna que se adapta a iOS o macOS, estadísticas en tiempo real, bypass más fino y una app más rápida y ligera.

## Novedades

- **Interfaz más bonita y adaptada al dispositivo**: diseño limpio, moderno y con buen espaciado, tipografía y sin cortes ni solapes. Tras el menú de idiomas aparece un segundo paso para elegir **iOS (iPhone/iPad)** o **macOS (Mac)**; la interfaz adapta el diseño, los tamaños y los controles (columna compacta y táctil en iOS; panel ancho en dos columnas en macOS; en ventanas estrechas vuelve a una columna). Se puede cambiar en **Ajustes → Plataforma**.
- **Cajita de estadísticas en tiempo real** en la pantalla principal: **anuncios bloqueados, rastreadores, molestias, maliciosos y muros anti-bloqueador**. Los contadores se alimentan de eventos reales (coincidencias de red, filtrado cosmético y retirada de muros), se actualizan en directo y se guardan en el dispositivo al cerrar la app. Se corrigió el reparto de contadores por categoría (antes algunos bloqueos no sumaban en su contador).
- **Bypass anti-detección (3 capas) más cuidado**:
  - **Red**: más reglas anti-bloqueador y de huecos publicitarios (incluidas reglas extra en Plus).
  - **Cosmético**: más selectores de muros anti-bloqueador.
  - **Userscript**: falsifica `canRunAds=true`, `adsbygoogle`, `googletag`, `google_ad_status`, `BlockAdBlock`/`FuckAdBlock`; devuelve `200 OK` en `fetch`/`XMLHttpRequest` para scripts falsos; parchea `offsetHeight`/`offsetWidth`, `getBoundingClientRect`, `getComputedStyle` y `checkVisibility` de los señuelos **sin ocultar los anuncios trampa**, para que la página crea que el anuncio falso sigue ahí. El bloqueo real sigue por red y cosmético.
- **Rendimiento y batería**: el userscript pausa el observador y los temporizadores en pestañas ocultas, limita los barridos genéricos y solo despierta al volver a la página; los contadores usan un recolector programado (alarmas de 1 minuto) y la app solo consulta el estado cuando está visible; menos peticiones al unir el CSS base.
- **Menos peso de descarga**: se eliminaron hojas CSS muertas, iconos grandes duplicados (256 y 512 px) y código de depuración; el IPA y el DMG salen más ligeros.

## Descargas

- [MuroCero-2.0.5-ios.ipa](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.5/MuroCero-2.0.5-ios.ipa)
- [MuroCero-2.0.5-macos.dmg](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.5/MuroCero-2.0.5-macos.dmg)
- [MuroCero-2.0.5-dns.mobileconfig](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.5/MuroCero-2.0.5-dns.mobileconfig)

Build 8 · versión 2.0.5.
