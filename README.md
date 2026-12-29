# MuroCero

Bloqueador de anuncios y rastreadores para Safari en iPhone, iPad y Mac, con bypass anti-detección para saltar el muro de «desactiva tu bloqueador». Reglas nativas de Safari, sin proxies, sin cuentas y sin telemetría.

> **Gratis es la app completa.** Bloquea anuncios y rastreadores y supera los muros anti-bloqueador, para siempre. **Plus** es un extra opcional: más reglas, bypass avanzado y actualizaciones prioritarias. Nada de la versión gratis se recorta ni se bloquea en Plus.

![Inicio de MuroCero](docs/shots/02-home.png)

| Tutorial, paso final | Plus (extra opcional) | Inicio en móvil |
| --- | --- | --- |
| ![Tutorial: este proyecto es completamente gratis](docs/shots/07-tutorial-5.png) | ![Hoja de MuroCero Plus](docs/shots/11-plus.png) | ![MuroCero en móvil](docs/shots/15-mobile-home-fold.png) |

## Qué incluye

- **Bloqueo de red nativo** con `declarativeNetRequestWithHostAccess`: anuncios, rastreadores, widgets sociales y molestias. Las reglas se reparten en archivos de **25.000 reglas como máximo**, uno o varios por cada una de las seis extensiones.
- **Userscript anti-detección** (`content/anti-detect.js`, mundo `MAIN`, en `document_start`):
  - neutraliza variables señuelo (`adblock`, `AdBlockDetected`, `canRunAds`, `blockAdBlock`…);
  - retira modales y overlays anti-bloqueador por selector y, con Plus, también por texto en varios idiomas;
  - restaura `overflow` y la posición de scroll cuando el muro desaparece;
  - con Plus, parchea mediciones de elementos señuelo (`offsetWidth`, `getBoundingClientRect`, `getComputedStyle`…) y vigila cambios de `class`/`id` para retirar muros tardíos.
- **Rendimiento cuidado**: un solo `MutationObserver`, CSS cosmético acotado y selectores resueltos por hostname en el background (el content script no carga la base cosmética completa). Cero dependencias en la extensión y cero peticiones externas.
- **App SwiftUI** estilo Apple que aloja la interfaz web local (`MuroCero/WebUI`) en un `WKWebView`. La misma UI se puede abrir en un navegador para diseñarla.
- **Portada oscura 2.0.1**: logo nuevo, iconos de escudo/velocidad/privacidad, interruptor central grande rojo/verde, título «Protección activada/deshabilitada», subtítulo con estado de Safari y DNS, botón verde rápido, seis categorías con su estado y tarjeta DNS.
- **Seis extensiones de Safari independientes** (General, Otros, Personalizado, Privacidad, Redes sociales y Seguridad), cada una con su bundle, manifiesto, lista y reparto de reglas propios. La app detecta si alguna está en «No» en Ajustes → Safari → Extensiones y avisa.
- **DNS de AdGuard integrado a nivel de sistema**: se activa dentro de la app con la extensión de red integrada (`NEDNSSettingsManager`) y una sola confirmación del sistema, sin descargar ni instalar perfiles externos. Incluye sonda real del resolutor y hoja DNS con IPv4/DoH/DoT/Host.
- **Selector de idioma al abrir**: español, inglés, portugués, francés y alemán (cinco idiomas con paridad de claves comprobada por test). La interfaz, las vistas y el popup usan los cinco.
- **Tutorial paso a paso** con botón que abre los ajustes de Safari:
  - macOS: `SFSafariApplication.showPreferencesForExtension`;
  - iOS: no hay enlace público a la pantalla de extensiones de Safari, así que se abre Ajustes de la app (`UIApplication.openSettingsURLString`) y se muestra la ruta Ajustes → Apps → Safari → Extensiones.
  - El último paso dice: **«Este proyecto es completamente gratis».**
- **Ajustes completos**: bloques por categoría, bypass, modales, scroll, contadores, idioma, tema (automático/claro/oscuro), animaciones, sincronización, DNS, restaurar ajustes y estado de Plus.
- **Modelo Gratis / Plus sin desigualdad**: ver [Gratis y Plus](#gratis-y-plus).

## Estructura del proyecto

```text
MuroCero.xcodeproj/                 Proyecto Xcode (app + seis extensiones, esquema compartido)
MuroCero/
  Info.plist
  App/
    MuroCeroApp.swift               Punto de entrada SwiftUI
    ContentView.swift               Contenedor de la UI
    WebView.swift                   WKWebView que carga WebUI/
    NativeBridge.swift              Puente JS → Swift (estado, ajustes, ajustes de Safari, compras)
    StoreKitManager.swift           Compra y restauración de Plus (StoreKit 2)
    SharedConfig.swift              IDs y claves compartidas (se compila en ambos targets)
    DNSController.swift             Activa/desactiva AdGuard DNS con NEDNSSettingsManager
    Assets.xcassets/                AppIcon (iOS + macOS) y AccentColor
    MuroCero-iOS.entitlements
    MuroCero-macOS.entitlements
  WebUI/
    index.html
    base.css, sheets.css, panels.css
    catalog.js                      Copia generada del catálogo de reglas
    locales/                        es, en, pt, fr, de
    icons.js
    views-home.js, views-language.js, views-tutorial.js, views-settings.js, views-plus.js, views-dns.js
    app.js                          Estado, i18n, puente nativo y render
MuroCeroDNSProxy/
  DNSProxyProvider.swift            Extensión DNS Proxy (NEDNSProxyProvider)
  Info.plist                        NSExtensionPointIdentifier: com.apple.networkextension.dns-proxy
  MuroCeroDNSProxy-iOS.entitlements
  MuroCeroDNSProxy-macOS.entitlements
MuroCeroExtension/
  Info.plist                        NSExtensionPointIdentifier: com.apple.Safari.web-extension
  SafariWebExtensionHandler.swift   Mensajes nativos: getConfig, saveSettings, syncStats, heartbeat
  MuroCeroExtension-iOS.entitlements
  MuroCeroExtension-macOS.entitlements
  Extensions/<id>/Resources/        Recursos propios de cada extensión (manifest, generated/, rules/)
    general, other, custom, privacy, social, security
  Resources/                        Runtime compartido + copia de compatibilidad de General
    background.js
    content/anti-detect.js          Userscript anti-detección (mundo MAIN, solo General)
    content/bridge.js               Puente aislado: configuración, CSS por categoría, contadores, latido
    popup/                          Popup oscuro de Safari
    _locales/es, _locales/en
    generated/                      Índice, datos cosméticos y catálogo de General (generados)
    rules/                          Reglas DNR de General divididas en archivos de ≤ 25.000
    icons/                          Iconos 16…512
filter-sources/                     Listas de filtros de origen (EasyList, EasyPrivacy, Fanboy, social, malicious, custom, plus)
tools/
  build-rules.mjs                   Convertidor uBO/AdGuard/ABP → DNR + cosmética + índice
  build-rules.test.mjs              Tests del convertidor
  project.test.mjs                  Tests de integridad del proyecto y de la UI
  make-icons.py                     Genera todos los PNG (sin dependencias externas)
  make-xcodeproj.py                 Regenera project.pbxproj y el esquema
docs/shots/                         Capturas de la interfaz (escritorio y móvil)
THIRD_PARTY_NOTICES.md              Licencias y atribución de las listas
```

## Requisitos

- Mac con **Xcode 16 o posterior** (proyecto generado con targets de app y seis app extensions).
- macOS 15.0+ y iOS/iPadOS 18.0+ como destinos mínimos.
- Safari 18+ para content scripts en el mundo `MAIN` y `declarativeNetRequest` MV3.
- Node.js 20+ y Python 3 solo para regenerar reglas, iconos, proyecto y ejecutar tests. La app no necesita Node.

## Abrir y ejecutar en Xcode

1. Abre `MuroCero.xcodeproj` y espera a que Xcode resuelva el proyecto.
2. Selecciona el target **MuroCero** → *Signing & Capabilities* → elige tu **Team**.
3. Ajusta los identificadores si no son tuyos:
   - App: `com.murocero.app`
   - Extensiones: `com.murocero.app.extension.general`, `.other`, `.custom`, `.privacy`, `.social`, `.security`
   - App Group: `group.com.murocero.shared`
   - Producto Plus (StoreKit): `com.murocero.app.plus`

   Si los cambias, actualiza `MuroCero/App/SharedConfig.swift`, `tools/make-xcodeproj.py`, los archivos `.entitlements` y el producto en App Store Connect.
4. Comprueba que la app y los seis targets de extensión tienen la capability **App Groups** con `group.com.murocero.shared` (los entitlements ya la declaran; el perfil de aprovisionamiento debe incluirla). La app (`com.murocero.app`) y el proxy DNS (`com.murocero.app.dnsproxy`) necesitan la capability **Network Extensions** activada; sus entitlements declaran `dns-settings` y `dns-proxy-provider`.
5. Elige el esquema **MuroCero** y ejecuta en *My Mac* o en un iPhone/iPad.
6. En la app, pulsa **Activar en Safari** y sigue el tutorial. El botón **Abrir Ajustes de Safari** lleva a la pantalla correcta:
   - **macOS:** Safari → Ajustes → Extensiones → activa las seis extensiones **MuroCero**.
   - **iOS:** se abre Ajustes de la app; sigue la ruta Ajustes → Apps → Safari → Extensiones y activa las seis extensiones MuroCero.
7. Activa las seis extensiones y permite el acceso en los sitios que quieras. La app comprueba su estado y avisa de cuáles están en «No».
8. Para el DNS, abre la tarjeta **DNS de AdGuard** → **Activar DNS con AdGuard** y confirma el aviso del sistema. Se aplica a todo el dispositivo sin instalar ningún perfil.

Notas de empaquetado:

- `MuroCero/WebUI` es una **folder reference** en el target de la app. Si mueves o renombras la carpeta, vuelve a añadirla como referencia de carpeta para que `WebView.swift` encuentre `WebUI/index.html`.
- Cada target de extensión copia `MuroCeroExtension/Extensions/<id>/Resources` a la raíz de su `.appex` (`manifest.json`, `generated/` y `rules/` propios), más el runtime compartido (`background.js`, `content/`, `popup/`, `_locales/`, `icons/`). No los conviertas en grupos con copia plana ni en carpetas anidadas.
- No hay que añadir `App Groups` a mano en Xcode si los entitlements ya están seleccionados; Xcode los aplica por SDK (`iphone*` y `macosx*`).
- La compilación con Xcode no se ha ejecutado en el entorno donde se generó este repositorio (Linux, sin Xcode). Los tests de Node y la vista previa web sí se ejecutaron; revisa la compilación en tu Mac.

## Gratis y Plus

| | **Gratis** | **Plus** (extra opcional) |
| --- | --- | --- |
| Bloqueo de anuncios, rastreadores, widgets sociales y molestias | Completo | Completo + reglas extra |
| Reglas activas | **211.368** | **211.368 + 356 = 211.724** |
| Bypass anti-detección | Básico completo: señuelos, modales por selector, scroll | Básico + avanzado: parches de medición, detección por texto multiidioma, observación de `class`/`id` |
| Ajustes, idiomas, tema, tutorial, contadores | Todos | Todos |
| Restricciones o prueba que caduque | Ninguna | — |
| Actualizaciones prioritarias | Estándar | Prioritarias |

- El modelo de datos lo garantiza: la lista `plus.txt` solo tiene reglas que **no** están en las listas gratis, y el ruleset `plus_1` solo se activa con derecho Plus. Si Plus se revoca o nunca se compra, todo lo gratis sigue activo.
- El **bypass avanzado** solo se aplica si `plusActive && bypassAdvanced`; la versión gratis mantiene siempre el bypass básico.
- En la UI, el inicio, el tutorial y la hoja de Plus dicen explícitamente que Gratis es la app completa y que Plus es un extra.
- La compra es un producto **no consumible** `com.murocero.app.plus` (pago único) gestionado con StoreKit 2. El derecho se guarda en el App Group (`murocero.plus`) y la extensión lo lee con el mensaje nativo `getConfig`.
- **Sin producto configurado:** la UI muestra «Plus no está disponible todavía» o similar; Gratis sigue funcionando. Para probar en local, crea un *StoreKit Configuration File* en Xcode con el producto `com.murocero.app.plus` y selecciónalo en *Product → Scheme → Edit Scheme → Run → Options → StoreKit Configuration*.
- Restaurar compras usa `AppStore.sync()` y `Transaction.currentEntitlements`.

## Cómo funcionan las reglas

`tools/build-rules.mjs` lee `filter-sources/*.txt` y genera, para cada una de las seis extensiones, `MuroCeroExtension/Extensions/<id>/Resources/rules/*.json`, `generated/*` y `manifest.json`; también genera `MuroCero/WebUI/catalog.js` y actualiza la copia de compatibilidad en `MuroCeroExtension/Resources/`.

- **Sintaxis de entrada:** red con prefijos `||`, `|`, `^`, `*`, regex `/.../`, excepciones `@@`, opciones `$third-party`, `$first-party`, `$domain=a|~b`, `$script`, `$image`, `$xmlhttprequest`, `$subdocument`, `$document`, `$important`, `$match-case`, etc. Cosmética `##`, `#@#` con dominios.
- **Salida:** reglas `block`, `allow` y `allowAllRequests` (para `$document`), con `priority` 1–5, `urlFilter` o `regexFilter`, `domainType`, `resourceTypes`, `initiatorDomains`, `excludedInitiatorDomains`.
- **Límite de 25.000:** `chunkRules` parte cada categoría en archivos de como máximo 25.000 reglas; `numberRulesetChunks` mantiene los `id` únicos y secuenciales dentro de cada extensión (cada una empieza en 1). Cada archivo se valida con `validateRule` antes de escribirse.
- **Cosmética:** los selectores se agrupan por dominio y los genéricos se aplican a todos. Se conservan hasta **6.000 genéricos** y **6.000 específicos** por categoría (en orden de origen). El background resuelve los selectores del hostname y el bridge de cada extensión inyecta su propio `<style>` con `display:none !important` y un atributo `data-mc-style-<categoría>` distinto.
- **Lo que Safari no puede expresar** se omite en lugar de traducirse mal: `$csp`, `$redirect`, `$removeparam`, `$popup`, `$badfilter`, `$elemhide`, filtros procedimentales (`:has-text`, `:xpath`, `+js(...)`), sintaxis extendida de AdGuard, etc. El convertidor cuenta cada motivo en `skipped` (se muestra al ejecutarlo).

Resultado actual (`node tools/build-rules.mjs`):

| Extensión / categoría | Red | Cosmética | Archivos | Incluida en |
| --- | ---: | ---: | ---: | --- |
| `general` (ads, EasyList) | 57.174 | 29.434 | 3 | Gratis |
| `other` (annoyances) | 2.453 | 55.860 | 1 | Gratis |
| `custom` (curada) | 16 | 62 | 1 | Gratis |
| `privacy` (trackers, EasyPrivacy) | 53.885 | 2 | 3 | Gratis |
| `social` (curada) | 24 | 15 | 1 | Gratis |
| `security` (malicious) | 12.443 | 0 | 1 | Gratis |
| `plus` (curada, solo en Personalizado) | 316 | 40 | 1 | Plus (opt-in) |
| **Total** | **126.311** | **85.413** | **11** | Gratis 211.368 · Plus 356 |

Los archivos de reglas por extensión ocupan unos 23 MB en total; el mayor bloque ronda las 25.000 reglas (el límite es por archivo, no por extensión). La app pesa poco y el catálogo de la UI es de ~2 KB.

### Regenerar reglas, iconos y proyecto

```bash
node tools/build-rules.mjs      # reglas DNR, cosmética, índices, catálogo y manifest
node --test tools/build-rules.test.mjs tools/project.test.mjs
python3 tools/make-icons.py     # iconos de la app y de la extensión
python3 tools/make-xcodeproj.py # project.pbxproj + esquema compartido
```

`build-rules.mjs` es idempotente: borra los `rules/*_N.json` antiguos de cada extensión y reescribe `rule_resources` en su manifest. Si añades o actualizas una lista, sustituye el `.txt` correspondiente en `filter-sources/` y vuelve a ejecutarlo.

## Extensión: arquitectura y mensajes

- **`background.js`** (service worker, uno por extensión):
  - carga `generated/rules-index.js` y `generated/cosmetic-data.js` con `importScripts`;
  - lee ajustes y Plus del contenedor nativo con `runtime.sendNativeMessage("application.id", { type: "getConfig" })` y usa `storage.local` como respaldo;
  - activa o desactiva rulesets con `declarativeNetRequest.updateEnabledRulesets` según los toggles (los rulesets de cada categoría están activados por defecto; `plus_1`, solo en Personalizado, se activa con Plus);
  - resuelve cosmética por hostname (`getConfig` desde el content script) con topes de 4.000 selectores por página y 2.200 genéricos;
  - recoge contadores anónimos en el dispositivo (bloqueos recientes con `getMatchedRules`, muros retirados, scroll restaurado) y los envía a la app con `syncStats`.
- **`content/bridge.js`** (mundo aislado): pide la configuración al background, la reenvía al mundo de página por `window.postMessage` (`murocero-bridge` → `murocero-main`), inyecta el CSS cosmético y agrupa la telemetría (máximo 50 eventos por mensaje, envío diferido 1,8 s).
- **`content/anti-detect.js`** (mundo de página): guarda referencias nativas antes de que la página las toque, instala señuelos y parches, observa el DOM y retira muros/restaura scroll. Todo va envuelto en `try/catch` para no romper nunca la página.
- **Mensajes nativos** (`SafariWebExtensionHandler.swift`): `getConfig`, `saveSettings`, `syncStats` y `heartbeat`; validan tamaño y JSON antes de escribir en el App Group y guardan un latido por categoría.
- **Puente de la app** (`NativeBridge.swift`): `getState`, `refreshState`, `saveSettings`, `openSafariSettings`, `enableDns`, `disableDns`, `purchasePlus`, `restorePurchases`. Responde con `window.__muroceroNative.receive(id, json)`.
- **Claves del App Group** (`group.com.murocero.shared`): `murocero.settings`, `murocero.stats.<categoría>`, `murocero.plus`, `murocero.lastActive.<categoría>`, `murocero.extensionStates`, `murocero.dnsActive`.

En un navegador normal la UI funciona con `Native.available = false`: muestra «Protección deshabilitada», Safari y DNS como «sin comprobar», un aviso de vista previa y guarda el estado en `localStorage`.

## Privacidad

- No hay cuentas, analítica ni servidores de MuroCero.
- Los contadores (bloqueos recientes, muros retirados, scroll restaurado) viven solo en el dispositivo y se comparten entre app y extensión por el App Group.
- La extensión no envía datos de navegación a ninguna parte; las reglas de red las aplica Safari localmente.
- La UI web local no carga scripts, fuentes ni estilos remotos.

## Idiomas

La UI de la app y el popup de la extensión están en `es`, `en`, `pt`, `fr` y `de` (`MuroCero/WebUI/locales/` y `MuroCeroExtension/Resources/popup/popup.js`). Al abrir la app se muestra el selector de idioma; se puede cambiar en Ajustes. Un test comprueba que los cinco idiomas de la app tienen exactamente las mismas claves y que no falta ninguna clave usada por las vistas.

## Vista previa de la UI en el navegador

```bash
cd MuroCero/WebUI
python3 -m http.server 3000
# abre http://localhost:3000
```

Es la misma interfaz que carga la app, sin el puente nativo. Para ver el inicio, elige idioma y pulsa «Continuar». Capturas en `docs/shots/` (escritorio y móvil).

## Tests y verificación

```bash
node --test tools/build-rules.test.mjs tools/project.test.mjs
```

23 tests que cubren:

- el convertidor: filtros de red, opciones, excepciones, `$document`, regex, cosmética, topes, partición en 25.000, IDs y validación DNR;
- los artefactos generados: seis manifests MV3, `rule_resources` por extensión, todos los archivos de reglas (≤ 25.000, IDs únicos y secuenciales por extensión, esquema válido), totales del catálogo, datos cosméticos, iconos y recursos;
- la UI: paridad de claves i18n, claves usadas, orden de scripts (incluida `views-dns.js`) y ausencia de recursos remotos;
- el proyecto Xcode: IDs únicos y referencias completas en `project.pbxproj`, seis targets de extensión Safari y el proxy DNS, plists 2.0.1, entitlements de Network Extension, esquema, AppIcon y claves compartidas;
- el puente nativo: IDs de las seis extensiones, detección de estados, activación DNS integrada, sonda DNS, heartbeat, antidetect y popup.

Además se revisó la UI en Chromium (Playwright) a 1280×800 y 390×844: selector de idioma, inicio, los cinco pasos del tutorial, ajustes, Plus y cierre de hojas, sin errores de consola. **No se ha compilado ni ejecutado la app en Xcode/macOS/iOS en este entorno**, así que la compilación Swift, la firma, StoreKit y la carga real en Safari quedan por comprobar en un Mac.

## Limitaciones conocidas

- Safari no admite todas las opciones de uBO/AdGuard/ABP; las no soportadas se omiten a propósito (ver arriba).
- El bloqueo por DOM (cosmética) usa topes para mantener el rendimiento; algunas páginas con selectores muy específicos fuera del tope pueden conservar algún anuncio.
- La detección de muros por texto y los parches avanzados son heurísticos: no conocen el código de cada web. Si una web cambia su muro, puede requerir actualizar reglas o parches.
- En iOS no existe un enlace público a la pantalla de extensiones de Safari; el botón abre Ajustes de la app y el tutorial muestra la ruta exacta. La detección en iOS se basa en latidos de cada extensión, así que puede tardar hasta 10 minutos en reflejar que una extensión se apagó.
- El estado del DNS se deduce del resolutor del sistema; si otro bloqueador responde también con `0.0.0.0`, la sonda lo marcará como activo. No se simula ni se cambia el DNS.
- No hay sincronización en la nube ni compra familiar más allá de lo que gestione App Store Connect.

## Licencia

Código, UI e iconos propios: MIT (ver `LICENSE`). Las reglas derivadas de EasyList/EasyPrivacy/Fanboy's Annoyance conservan sus licencias (GPLv3 / CC BY-SA 3.0): ver `THIRD_PARTY_NOTICES.md`.
