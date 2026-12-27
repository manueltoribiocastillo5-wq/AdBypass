# MuroCero

Bloqueador de anuncios y rastreadores para Safari en iPhone, iPad y Mac, con bypass anti-detección para saltar el muro de «desactiva tu bloqueador». Reglas nativas de Safari, sin proxies, sin cuentas y sin telemetría.

> **Gratis es la app completa.** Bloquea anuncios y rastreadores y supera los muros anti-bloqueador, para siempre. **Plus** es un extra opcional: más reglas, bypass avanzado y actualizaciones prioritarias. Nada de la versión gratis se recorta ni se bloquea en Plus.

![Inicio de MuroCero](docs/shots/02-home.png)

| Tutorial, paso final | Plus (extra opcional) | Inicio en móvil |
| --- | --- | --- |
| ![Tutorial: este proyecto es completamente gratis](docs/shots/07-tutorial-5.png) | ![Hoja de MuroCero Plus](docs/shots/11-plus.png) | ![MuroCero en móvil](docs/shots/15-mobile-home-fold.png) |

## Qué incluye

- **Bloqueo de red nativo** con `declarativeNetRequestWithHostAccess`: anuncios, rastreadores, widgets sociales y molestias. Las reglas se reparten en archivos de **50.000 reglas como máximo**.
- **Userscript anti-detección** (`content/anti-detect.js`, mundo `MAIN`, en `document_start`):
  - neutraliza variables señuelo (`adblock`, `AdBlockDetected`, `canRunAds`, `blockAdBlock`…);
  - retira modales y overlays anti-bloqueador por selector y, con Plus, también por texto en varios idiomas;
  - restaura `overflow` y la posición de scroll cuando el muro desaparece;
  - con Plus, parchea mediciones de elementos señuelo (`offsetWidth`, `getBoundingClientRect`, `getComputedStyle`…) y vigila cambios de `class`/`id` para retirar muros tardíos.
- **Rendimiento cuidado**: un solo `MutationObserver`, CSS cosmético acotado y selectores resueltos por hostname en el background (el content script no carga la base cosmética completa). Cero dependencias en la extensión y cero peticiones externas.
- **App SwiftUI** estilo Apple que aloja la interfaz web local (`MuroCero/WebUI`) en un `WKWebView`. La misma UI se puede abrir en un navegador para diseñarla.
- **Selector de idioma al abrir**: español, inglés, portugués, francés y alemán (216 claves por idioma, con paridad comprobada por test).
- **Tutorial paso a paso** con botón que abre los ajustes de extensiones de Safari:
  - macOS: `SFSafariApplication.showPreferencesForExtension`;
  - iOS 26.2 o posterior: `SFSafariSettings.openExtensionsSettings(forIdentifiers:)`;
  - iOS anterior a 26.2: fallback a los ajustes de la app (`UIApplication.openSettingsURLString`) y ruta manual.
  - El último paso dice: **«Este proyecto es completamente gratis».**
- **Ajustes completos**: bloques por categoría, bypass, modales, scroll, contadores, idioma, tema (automático/claro/oscuro), animaciones, sincronización, restaurar ajustes y estado de Plus.
- **Modelo Gratis / Plus sin desigualdad**: ver [Gratis y Plus](#gratis-y-plus).

## Estructura del proyecto

```text
MuroCero.xcodeproj/                 Proyecto Xcode (app + extensión, esquema compartido)
MuroCero/
  Info.plist
  App/
    MuroCeroApp.swift               Punto de entrada SwiftUI
    ContentView.swift               Contenedor de la UI
    WebView.swift                   WKWebView que carga WebUI/
    NativeBridge.swift              Puente JS → Swift (estado, ajustes, ajustes de Safari, compras)
    StoreKitManager.swift           Compra y restauración de Plus (StoreKit 2)
    SharedConfig.swift              IDs y claves compartidas (se compila en ambos targets)
    Assets.xcassets/                AppIcon (iOS + macOS) y AccentColor
    MuroCero-iOS.entitlements
    MuroCero-macOS.entitlements
  WebUI/
    index.html
    base.css, sheets.css, panels.css
    catalog.js                      Copia generada del catálogo de reglas
    locales/                        es, en, pt, fr, de
    icons.js
    views-home.js, views-language.js, views-tutorial.js, views-settings.js, views-plus.js
    app.js                          Estado, i18n, puente nativo y render
MuroCeroExtension/
  Info.plist                        NSExtensionPointIdentifier: com.apple.Safari.web-extension
  SafariWebExtensionHandler.swift   Mensajes nativos: getConfig, saveSettings, syncStats
  MuroCeroExtension-iOS.entitlements
  MuroCeroExtension-macOS.entitlements
  Resources/                        Recursos de la extensión web (se copian a la raíz del .appex)
    manifest.json
    background.js
    content/anti-detect.js          Userscript anti-detección (mundo MAIN)
    content/bridge.js               Puente aislado: configuración, CSS cosmético, contadores
    popup/                          Popup de Safari
    _locales/es, _locales/en
    generated/                      Índice de reglas, datos cosméticos y catálogo (generados)
    rules/                          Reglas DNR divididas en archivos de ≤ 50.000
    icons/                          Iconos 16…512
filter-sources/                     Listas de filtros de origen (EasyList, EasyPrivacy, Fanboy, social, plus)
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

- Mac con **Xcode 26.2 o posterior** (la API `SFSafariSettings.openExtensionsSettings` se usa con `if #available(iOS 26.2, *)`; el SDK debe incluir iOS 26.2).
- macOS 15.0+ y iOS/iPadOS 18.0+ como destinos mínimos.
- Safari 18+ para content scripts en el mundo `MAIN` y `declarativeNetRequest` MV3.
- Node.js 20+ y Python 3 solo para regenerar reglas, iconos, proyecto y ejecutar tests. La app no necesita Node.

## Abrir y ejecutar en Xcode

1. Abre `MuroCero.xcodeproj` y espera a que Xcode resuelva el proyecto.
2. Selecciona el target **MuroCero** → *Signing & Capabilities* → elige tu **Team**.
3. Ajusta los identificadores si no son tuyos:
   - App: `com.murocero.app`
   - Extensión: `com.murocero.app.extension`
   - App Group: `group.com.murocero.shared`
   - Producto Plus (StoreKit): `com.murocero.app.plus`

   Si los cambias, actualiza `MuroCero/App/SharedConfig.swift`, los cuatro archivos `.entitlements` y el producto en App Store Connect.
4. Comprueba que ambos targets tienen la capability **App Groups** con `group.com.murocero.shared` (los entitlements ya la declaran; el perfil de aprovisionamiento debe incluirla).
5. Elige el esquema **MuroCero** y ejecuta en *My Mac* o en un iPhone/iPad.
6. En la app, pulsa **Activar en Safari** y sigue el tutorial. El botón **Abrir Ajustes de Safari** lleva a la pantalla correcta:
   - **macOS:** Safari → Ajustes → Extensiones → activa **MuroCero**.
   - **iOS 26.2+:** se abre directamente Ajustes → Safari → Extensiones con MuroCero seleccionada.
   - **iOS anterior a 26.2:** se abre Ajustes de la app; sigue la ruta Ajustes → Apps → Safari → Extensiones → MuroCero.
7. Activa la extensión y permite el acceso en los sitios que quieras (en Safari: icono de MuroCero → *Permitir en todos los sitios web* o permisos por web).

Notas de empaquetado:

- `MuroCero/WebUI` es una **folder reference** en el target de la app. Si mueves o renombras la carpeta, vuelve a añadirla como referencia de carpeta para que `WebView.swift` encuentre `WebUI/index.html`.
- `MuroCeroExtension/Resources` se copia a la raíz del `.appex`: `manifest.json` y `background.js` sueltos, y las carpetas `rules/`, `content/`, `generated/`, `icons/`, `popup/` y `_locales/` al mismo nivel. No lo conviertas en un grupo con copia plana ni en una carpeta anidada.
- No hay que añadir `App Groups` a mano en Xcode si los entitlements ya están seleccionados; Xcode los aplica por SDK (`iphone*` y `macosx*`).
- La compilación con Xcode no se ha ejecutado en el entorno donde se generó este repositorio (Linux, sin Xcode). Los tests de Node y la vista previa web sí se ejecutaron; revisa la compilación en tu Mac.

## Gratis y Plus

| | **Gratis** | **Plus** (extra opcional) |
| --- | --- | --- |
| Bloqueo de anuncios, rastreadores, widgets sociales y molestias | Completo | Completo + reglas extra |
| Reglas activas | **130.814** | **130.814 + 370 = 131.184** |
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

`tools/build-rules.mjs` lee `filter-sources/*.txt` y genera `MuroCeroExtension/Resources/rules/*.json`, `generated/*`, `MuroCero/WebUI/catalog.js` y actualiza `rule_resources` en `manifest.json`.

- **Sintaxis de entrada:** red con prefijos `||`, `|`, `^`, `*`, regex `/.../`, excepciones `@@`, opciones `$third-party`, `$first-party`, `$domain=a|~b`, `$script`, `$image`, `$xmlhttprequest`, `$subdocument`, `$document`, `$important`, `$match-case`, etc. Cosmética `##`, `#@#` con dominios.
- **Salida:** reglas `block`, `allow` y `allowAllRequests` (para `$document`), con `priority` 1–5, `urlFilter` o `regexFilter`, `domainType`, `resourceTypes`, `initiatorDomains`, `excludedInitiatorDomains`.
- **Límite de 50.000:** `chunkRules` parte cada categoría en archivos de como máximo 50.000 reglas y `numberRulesetChunks` reinicia los `id` en 1 en cada archivo. Cada archivo se valida con `validateRule` antes de escribirse.
- **Cosmética:** los selectores se agrupan por dominio y los genéricos se aplican a todos. Para no penalizar la carga se conservan como máximo **2.500 selectores genéricos** y **6.000 específicos** por categoría (en orden de origen). El background resuelve los selectores del hostname de la pestaña y el bridge inyecta un único `<style>` con `display:none !important`.
- **Lo que Safari no puede expresar** se omite en lugar de traducirse mal: `$csp`, `$redirect`, `$removeparam`, `$popup`, `$badfilter`, `$elemhide`, filtros procedimentales (`:has-text`, `:xpath`, `+js(...)`), sintaxis extendida de AdGuard, etc. El convertidor cuenta cada motivo en `skipped` (se muestra al ejecutarlo).

Resultado actual (`node tools/build-rules.mjs`):

| Categoría | Red | Cosmética | Archivos | Incluida en |
| --- | ---: | ---: | ---: | --- |
| `ads` (EasyList) | 57.387 | 8.500 | 2 | Gratis |
| `trackers` (EasyPrivacy) | 53.994 | 2 | 2 | Gratis |
| `social` (curada) | 24 | 15 | 1 | Gratis |
| `annoyances` (Fanboy's Annoyance) | 2.392 | 8.500 | 1 | Gratis |
| `plus` (curada) | 330 | 40 | 1 | Plus (opt-in) |
| **Total** | **114.127** | **17.057** | **7** | Gratis 130.814 · Plus 370 |

Los archivos de `rules/` ocupan unos 18 MB en total (el mayor, `ads_1.json`, tiene 50.000 reglas de red; el límite es por archivo, no por categoría). La app y la extensión pesan poco; el catálogo de la UI es de ~1 KB.

### Regenerar reglas, iconos y proyecto

```bash
node tools/build-rules.mjs      # reglas DNR, cosmética, índices, catálogo y manifest
node --test tools/build-rules.test.mjs tools/project.test.mjs
python3 tools/make-icons.py     # iconos de la app y de la extensión
python3 tools/make-xcodeproj.py # project.pbxproj + esquema compartido
```

`build-rules.mjs` es idempotente: borra los `rules/*_N.json` antiguos y reescribe `rule_resources` en el manifest sin tocar el resto del manifest. Si añades o actualizas una lista, sustituye el `.txt` correspondiente en `filter-sources/` y vuelve a ejecutarlo.

## Extensión: arquitectura y mensajes

- **`background.js`** (service worker):
  - carga `generated/rules-index.js` y `generated/cosmetic-data.js` con `importScripts`;
  - lee ajustes y Plus del contenedor nativo con `runtime.sendNativeMessage("application.id", { type: "getConfig" })` y usa `storage.local` como respaldo;
  - activa o desactiva rulesets con `declarativeNetRequest.updateEnabledRulesets` según los toggles (los rulesets gratis están activados por defecto; `plus_1` solo con Plus);
  - resuelve cosmética por hostname (`getConfig` desde el content script) con topes de 4.000 selectores por página y 2.200 genéricos;
  - recoge contadores anónimos en el dispositivo (bloqueos recientes con `getMatchedRules`, muros retirados, scroll restaurado) y los envía a la app con `syncStats`.
- **`content/bridge.js`** (mundo aislado): pide la configuración al background, la reenvía al mundo de página por `window.postMessage` (`murocero-bridge` → `murocero-main`), inyecta el CSS cosmético y agrupa la telemetría (máximo 50 eventos por mensaje, envío diferido 1,8 s).
- **`content/anti-detect.js`** (mundo de página): guarda referencias nativas antes de que la página las toque, instala señuelos y parches, observa el DOM y retira muros/restaura scroll. Todo va envuelto en `try/catch` para no romper nunca la página.
- **Mensajes nativos** (`SafariWebExtensionHandler.swift`): `getConfig`, `saveSettings`, `syncStats`; validan tamaño y JSON antes de escribir en el App Group.
- **Puente de la app** (`NativeBridge.swift`): `getState`, `refreshState`, `saveSettings`, `openSafariSettings`, `purchasePlus`, `restorePurchases`. Responde con `window.__muroceroNative.receive(id, json)`.
- **Claves del App Group** (`group.com.murocero.shared`): `murocero.settings`, `murocero.stats`, `murocero.plus`.

En un navegador normal la UI funciona con `Native.available = false`: muestra «Lista para activar en Safari», los botones de compra dan un aviso informativo y el estado se guarda en `localStorage`.

## Privacidad

- No hay cuentas, analítica ni servidores de MuroCero.
- Los contadores (bloqueos recientes, muros retirados, scroll restaurado) viven solo en el dispositivo y se comparten entre app y extensión por el App Group.
- La extensión no envía datos de navegación a ninguna parte; las reglas de red las aplica Safari localmente.
- La UI web local no carga scripts, fuentes ni estilos remotos.

## Idiomas

La UI de la app está en `es`, `en`, `pt`, `fr` y `de` (`MuroCero/WebUI/locales/`). El popup de la extensión usa `_locales/es` y `_locales/en`. Al abrir la app se muestra el selector de idioma; se puede cambiar en Ajustes. Un test comprueba que los cinco idiomas tienen exactamente las mismas claves y que no falta ninguna clave usada por las vistas.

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

21 tests que cubren:

- el convertidor: filtros de red, opciones, excepciones, `$document`, regex, cosmética, topes, partición en 50.000, IDs y validación DNR;
- los artefactos generados: manifest MV3, `rule_resources`, todos los archivos de reglas (≤ 50.000, IDs únicos y secuenciales, esquema válido), totales del catálogo, datos cosméticos, iconos y recursos;
- la UI: paridad de claves i18n, claves usadas, orden de scripts y ausencia de recursos remotos;
- el proyecto Xcode: IDs únicos y referencias completas en `project.pbxproj`, plists, entitlements, esquema, AppIcon y claves compartidas.

Además se revisó la UI en Chromium (Playwright) a 1280×800 y 390×844: selector de idioma, inicio, los cinco pasos del tutorial, ajustes, Plus y cierre de hojas, sin errores de consola. **No se ha compilado ni ejecutado la app en Xcode/macOS/iOS en este entorno**, así que la compilación Swift, la firma, StoreKit y la carga real en Safari quedan por comprobar en un Mac.

## Limitaciones conocidas

- Safari no admite todas las opciones de uBO/AdGuard/ABP; las no soportadas se omiten a propósito (ver arriba).
- El bloqueo por DOM (cosmética) usa topes para mantener el rendimiento; algunas páginas con selectores muy específicos fuera del tope pueden conservar algún anuncio.
- La detección de muros por texto y los parches avanzados son heurísticos: no conocen el código de cada web. Si una web cambia su muro, puede requerir actualizar reglas o parches.
- El deep link a la pantalla de extensiones de Safari en iOS necesita iOS 26.2+ y SDK 26.2+; en versiones anteriores se abre Ajustes de la app.
- El popup de la extensión está en español e inglés; la app en cinco idiomas.
- No hay sincronización en la nube ni compra familiar más allá de lo que gestione App Store Connect.

## Licencia

Código, UI e iconos propios: MIT (ver `LICENSE`). Las reglas derivadas de EasyList/EasyPrivacy/Fanboy's Annoyance conservan sus licencias (GPLv3 / CC BY-SA 3.0): ver `THIRD_PARTY_NOTICES.md`.
