# MuroCero v2.0.1

Descargas: **MuroCero-2.0.1-macos.dmg** (Mac, Apple silicon e Intel) y **MuroCero-2.0.1-ios.ipa** (iPhone y iPad).

## Novedades de interfaz

- **Portada oscura minimalista**: fondo tinta, tarjeta de estado con interruptor central grande que cambia entre **rojo (desactivada)** y **verde (activada)**, iconos de escudo, velocidad y privacidad arriba, título grande «Protección activada / deshabilitada» y subtítulo con el estado real de **Safari** y **DNS**.
- **Botón verde rápido**: se mantiene para encender o pausar todo el bloqueo de un toque, también en el popup de Safari.
- **Popup rediseñado**: mismo lenguaje visual oscuro, interruptor central, estado de Safari/DNS, aviso de extensiones en «No» y categorías con su estado.
- **Logo nuevo**: escudo plateado con arco abierto y punto cian sobre squircle tinta; iconos de app y extensión regenerados.
- **Ajustes y hoja DNS**: filas para las seis categorías y para el DNS del sistema, con el mismo estilo oscuro.

## Seis extensiones de Safari independientes

Cada categoría es ahora una extensión real con su propio bundle, manifiesto, lista y reparto de reglas en bloques de 25.000:

| Extensión | Categoría | Lista base |
| --- | --- | --- |
| MuroCero General | General | `ads.txt` (EasyList) |
| MuroCero Otros | Otros | `annoyances.txt` (Fanboy's Annoyance) |
| MuroCero Personalizado | Personalizado | `custom.txt` (lista curada) + `plus.txt` opcional |
| MuroCero Privacidad | Privacidad | `trackers.txt` (EasyPrivacy) |
| MuroCero Redes sociales | Redes sociales | `social.txt` |
| MuroCero Seguridad | Seguridad | `malicious.txt` |

- **Detección real de «No»**: en macOS se consulta `SFSafariExtensionManager` para las seis extensiones; en iOS cada extensión envía un latido al App Group mientras Safari la ejecuta. Si alguna está en «No» o no da señales, la app lo avisa con la lista de categorías afectadas y un botón para abrir Ajustes, en lugar de decir «Protección activa». Solo se muestra «Protección activada» cuando las seis están activas.
- **Cada extensión inyecta su propio CSS** con un atributo distinto para que no se pisen entre sí. Las seis inyectan `anti-detect.js` (con guarda para ejecutarse una sola vez) y `bridge.js`.
- **Rulesets**: 3 bloques en General, 3 en Privacidad, 1 en cada una de las demás; `plus` se añade solo a Personalizado y sigue desactivado hasta tener Plus.
- **Compatibilidad**: la extensión General conserva una copia en `MuroCeroExtension/Resources/` para rutas antiguas.

## DNS de AdGuard a nivel de sistema

- **Estado real**: sonda nativa `getaddrinfo` sobre dominios publicitarios conocidos; si el sistema los resuelve a `0.0.0.0` o `::`, se considera AdGuard DNS activo. No se simula el estado.
- **Tarjeta en la portada** con el estado y hoja DNS con los datos del servidor y botón para activar o desactivar AdGuard DNS en todo el dispositivo.
- Datos incluidos:
  - IPv4: `94.140.14.14` / `94.140.15.15`
  - DoH: `https://dns.adguard-dns.com/dns-query`
  - DoT: `tls://dns.adguard-dns.com`
  - Host: `dns.adguard-dns.com`
- **Activación integrada**: `NEDNSSettingsManager` + extensión DNS Proxy (`NEDNSProxyProvider`) configuran DNS-over-HTTPS (`https://dns.adguard-dns.com/dns-query`, servidores `94.140.14.14` y `94.140.15.15`). El usuario solo confirma el aviso del sistema; no se descarga ni instala ningún perfil externo.
- **Anti-detección reforzada**: el userscript falsifica `canRunAds`, `adsbygoogle` y `googletag`, responde 200 OK a `fetch`/`XMLHttpRequest` y a etiquetas `<script>` señuelo, parchea BlockAdBlock/FuckAdBlock (incluido `onNotDetected`) y las mediciones de elementos señuelo, para que el DNS bloquee los anuncios reales sin que la página muestre «desactiva tu bloqueador».

## Correcciones

- La app ya no afirma que la protección está activa cuando faltan extensiones o están en «No».
- El estado global solo es activo con las seis extensiones activas; si se pausa un filtro se indica en la portada.
- El popup usa los mismos estados reales que la app y respeta el idioma guardado.
- Las versiones de manifiesto, proyecto Xcode, `Info.plist` y catálogo quedan alineadas en **2.0.1** (compilación 4).
- El teclado de iOS ya no corta la cabecera ni el campo de código de la hoja Plus: la hoja se ancla al viewport visible.
- El flujo de CI comprueba y firma las seis `.appex` de Safari y el proxy DNS.

## Cómo instalar

1. Descarga el archivo para tu dispositivo desde esta versión.
2. **Mac**: abre el `.dmg` y arrastra MuroCero a Aplicaciones. La app está firmada ad-hoc: si Gatekeeper la bloquea, clic derecho → Abrir.
3. **iPhone**: instala el `.ipa` con Xcode (Window → Devices and Simulators) o Apple Configurator, o compila el proyecto con tu equipo de firma.
4. Abre MuroCero → tutorial → activa las **seis** extensiones en Ajustes → Safari → Extensiones y permite el acceso en los sitios.
5. Para el DNS, abre la tarjeta **DNS de AdGuard** → **Activar DNS con AdGuard** y confirma el aviso del sistema.

### Activar el DNS integrado

- **iPhone / iPad y Mac**: pulsa **Activar DNS con AdGuard** y acepta la única confirmación del sistema. No hay que descargar ni instalar ningún perfil.
- Para desactivarlo, pulsa **Desactivar DNS de AdGuard** en la misma hoja o ve a Ajustes → General → VPN y gestión de dispositivos → DNS.
- Vuelve a MuroCero y pulsa **Comprobar** para ver el estado.

### Código Plus gratis

En la hoja Plus, escribe: **Manuel**

Versión de catálogo: **2.0.1**
