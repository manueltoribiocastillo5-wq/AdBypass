# MuroCero 2.0.4

Bypass anti-detección reforzado en sus 3 capas, DNS integrado con un toque y accesos rápidos en la pantalla principal.

## Novedades

- **Botón «Descargar DNS» en la pantalla principal**: genera dentro de la app el perfil `.mobileconfig` de AdGuard DNS (`94.140.14.14`, `94.140.15.15`, `https://dns.adguard-dns.com/dns-query`, `tls://dns.adguard-dns.com`) y abre directamente la pantalla de instalación del perfil. No descarga nada de internet.
- **«Reiniciar filtros» movido a la pantalla principal**: ahora está junto al botón de DNS, sin entrar en Ajustes. En Ajustes se queda solo «Restablecer ajustes».
- **Corrección de errores**: los toggles ya no vuelven atrás cuando una consulta de estado llega mientras se guarda; los ajustes se reintentan si el guardado falla; las compras y restauraciones ya no caducan a los 8 segundos; la consola de red de AdGuard DNS y el estado del personaje se mantienen sincronizados.
- **Bypass de 3 capas reforzado**:
  - **Red**: nuevas reglas contra redes publicitarias y scripts de detección de bloqueador (EasyList completo + lista curada).
  - **Cosmético**: más selectores genéricos contra muros anti-bloqueador, priorizados en el límite de CSS y repartidos en bloques para que un selector inválido en Safari no los anule.
  - **Userscript (`anti-detect.js`)**: más señuelos (`uBlock`, `adsBlocked`, `adblockInstalled`…), más scripts falsos respondidos con `200 OK`, detección de muros con texto en más idiomas y barrido de overlays genéricos con nombres de clase aleatorios.
- **Filtros**: listas actualizadas para bloquear anuncios reales y retirar el cartel de «desactiva tu bloqueador».

## Descargas

- [MuroCero-2.0.4-ios.ipa](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.4/MuroCero-2.0.4-ios.ipa)
- [MuroCero-2.0.4-macos.dmg](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.4/MuroCero-2.0.4-macos.dmg)
- [MuroCero-2.0.4-dns.mobileconfig](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.4/MuroCero-2.0.4-dns.mobileconfig)

Build 7 · versión 2.0.4.
