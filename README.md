<div align="center">

# 🛡️ MuroCero

**Bloqueador de anuncios, rastreadores y muros anti-bloqueador para iOS y macOS.**

[![Versión](https://img.shields.io/badge/versi%C3%B3n-v2.0.5-10b981?style=for-the-badge)](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/tag/v2.0.5)
[![Plataformas](https://img.shields.io/badge/plataformas-iOS%20%7C%20macOS-1f2937?style=for-the-badge)](#instalación-y-uso)
[![Licencia](https://img.shields.io/badge/licencia-MIT-3b82f6?style=for-the-badge)](LICENSE)
[![Gratis](https://img.shields.io/badge/precio-100%25%20gratis-22c55e?style=for-the-badge)](#gratis-vs-plus)

[Descargar v2.0.5](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/tag/v2.0.5) · [Categorías](#categorías-de-bloqueo) · [Limitaciones conocidas](#estado-y-limitaciones-conocidas)

</div>

---

## ✨ Qué hace MuroCero

MuroCero es una app **completamente gratis** para Safari en iPhone, iPad y Mac que combina bloqueo declarativo de red, filtrado cosmético, DNS cifrado con AdGuard y protección anti-detección:

- **Bloqueo de red (6 extensiones independientes)**: corta anuncios, rastreadores, scripts maliciosos y widgets antes de que se descarguen.
- **Filtrado cosmético**: limpia contenedores vacíos, banners y overlays molestos dentro de las páginas.
- **DNS de AdGuard (sistema completo)**: botón **Descargar DNS** en la pantalla principal. Genera dentro de la app el perfil `.mobileconfig` de AdGuard DNS (`94.140.14.14` / `94.140.15.15`, `https://dns.adguard-dns.com/dns-query`, `tls://dns.adguard-dns.com`) y abre directo la pantalla de instalación. También se puede activar con `NEDNSSettingsManager`.
- **Bypass anti-detección en 3 capas** (2.0.5: más señuelos, `google_ad_status`, scripts falsos con `200 OK`, parches de medición de señuelos sin ocultarlos, y reglas nuevas): red (EasyList + reglas curadas anti-bloqueador), cosmético (selectores genéricos priorizados y CSS de muros) y userscript (`anti-detect.js`) con señuelos, `200 OK` en scripts falsos, parches de medición y retirada de muros por texto y overlay.
- **Interfaz moderna adaptada al dispositivo**: diseño limpio y espacioso, pensado para iPhone/iPad y Mac sin cortes ni solapes. Tras elegir el idioma, un segundo paso elige **iOS** o **macOS** y la interfaz adapta el diseño, los tamaños y los controles (una columna compacta en iOS, panel ancho en dos columnas en macOS). Se puede cambiar en **Ajustes → Plataforma**.
- **Estadísticas en tiempo real**: cajita en la pantalla principal con **anuncios, rastreadores, molestias, maliciosos y muros anti-bloqueador** bloqueados. Los contadores salen de eventos reales (red, cosmético y retirada de muros), se actualizan en directo y se guardan en el dispositivo al cerrar la app.
- **Más rápido y más ligero**: el userscript pausa observador y temporizadores en pestañas ocultas para no gastar batería; la app solo consulta el estado cuando está visible; se eliminaron CSS muerto e iconos grandes duplicados y se redujo el peso de descarga.
- **Interfaz limpia y modular**: pantalla principal con **Descargar DNS** y **Reiniciar filtros** siempre a mano, más **DNS**, **Tutorial**, **Ajustes**, **Plus** y **Canjear código Plus** (`renderRedeemSheet`).
- **Plus opcional**: la app principal es 100 % gratuita; Plus solo añade reglas extra opcionales.

---

## 📸 Interfaz

```text
┌──────────────────────────────────────────────────────────┐
│  🛡️ MuroCero v2.0.5                  [⚙️ Ajustes]  [✨ Plus] │
│                                                          │
│  ┌────────────────────────────┐ ┌──────────────────────┐ │
│  │  [Escudo] [Velocidad] [Ojo]│ │  🌐 DNS de AdGuard   │ │
│  │         ( ⏻  )             │ │  ⬇️ Descargar DNS    │ │
│  │      PROTEGIDO             │ │  🔄 Reiniciar filtros│ │
│  │  Safari: activo · DNS: …   │ │                      │ │
│  │  [Activo] [DNS] [Tutorial] │ │                      │ │
│  └────────────────────────────┘ └──────────────────────┘ │
│                                                          │
│  ┌ Estadísticas en directo  ● EN VIVO ────── [Gratis ▸] ┐ │
│  │ Anuncios │ Rastreadores │ Molestias │ Maliciosos │ Muros│ │
│  └───────────────────────────────────────────────────────┘ │
│  Categorías de bloqueo                        [Reiniciar] │
│  [General] [Otros] [Personalizado] [Privacidad] [Social]  │
│  [Seguridad]                                              │
└──────────────────────────────────────────────────────────┘
```

En iOS la pantalla es una columna compacta. En macOS el panel se abre en dos columnas (hero a la izquierda, DNS y accesos rápidos a la derecha).

| Elegir idioma | Elegir dispositivo | Inicio (iOS) |
| :---: | :---: | :---: |
| ![Elegir idioma](docs/shots/onboarding-language.png) | ![Elegir dispositivo](docs/shots/onboarding-platform.png) | ![Inicio iOS](docs/shots/home-ios.png) |

| Inicio (macOS) | DNS de AdGuard | Tutorial |
| :---: | :---: | :---: |
| ![Inicio macOS](docs/shots/home-macos.png) | ![DNS de AdGuard](docs/shots/dns-adguard.png) | ![Tutorial](docs/shots/tutorial.png) |

| Ajustes | Plus |
| :---: | :---: |
| ![Ajustes](docs/shots/settings.png) | ![Plus](docs/shots/plus.png) |

---

## 🚀 Instalación y uso

### 1. Descargar MuroCero v2.0.5

- **iPhone / iPad (iOS)**: [`MuroCero-2.0.5-ios.ipa`](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.5/MuroCero-2.0.5-ios.ipa) (~3.2 MB)
- **Mac (Apple silicon e Intel)**: [`MuroCero-2.0.5-macos.dmg`](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.5/MuroCero-2.0.5-macos.dmg) (~3.9 MB)
- **Perfil DNS de AdGuard**: [`MuroCero-2.0.5-dns.mobileconfig`](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.5/MuroCero-2.0.5-dns.mobileconfig) (también se genera dentro de la app)

### 2. Activar las extensiones en Safari

1. Abre **MuroCero** y sigue el **Tutorial integrado**.
2. Ve a **Ajustes → Safari → Extensiones** (en Mac: **Safari → Ajustes → Extensiones**).
3. Activa las seis extensiones de **MuroCero** y permite el acceso en todos los sitios web.

### 3. Descargar DNS de AdGuard (integrado)

1. En la pantalla principal de MuroCero pulsa **Descargar DNS**. La app genera el perfil `.mobileconfig` con AdGuard DNS (`94.140.14.14`, `94.140.15.15`, `https://dns.adguard-dns.com/dns-query`, `tls://dns.adguard-dns.com`) sin descargar nada de internet y abre la pantalla de instalación del perfil.
2. Confirma la descarga y toca **Instalar** en Ajustes.

También se puede usar la configuración gestionada con `NEDNSSettingsManager` desde la tarjeta **DNS de AdGuard**: se guarda y se activa en **Ajustes → General → VPN y gestión de dispositivos → DNS**.

Al volver a la app, el estado se comprueba automáticamente y cambia a **DNS activado**.

---

## 🆓 Gratis vs Plus

> **MuroCero es completamente gratis.** No necesitas pagar para bloquear anuncios, rastreadores, sitios maliciosos ni para usar AdGuard DNS o el bypass anti-detección.

| Función | Gratis | Plus (opcional) |
| :--- | :---: | :---: |
| 6 extensiones de Safari | ✅ | ✅ |
| Bloqueo de red y cosmético | ✅ | ✅ |
| DNS de AdGuard (DoH/DoT) | ✅ | ✅ |
| Anti-detección (`anti-detect.js`) | ✅ | ✅ |
| Tutorial y ajustes completos | ✅ | ✅ |
| Reglas extra opcionales | — | ✅ |

---

## 🗂️ Categorías de bloqueo

| Categoría | Qué bloquea |
| :--- | :--- |
| **General** | Anuncios de display, pop-ups, overlays y scripts publicitarios |
| **Otros** | Elementos molestos, banners de cookies y avisos innecesarios |
| **Personalizado** | Reglas propias y excepciones de MuroCero |
| **Privacidad** | Rastreadores, analítica intrusiva y telemetría |
| **Redes sociales** | Botones sociales, embeds y widgets de seguimiento |
| **Seguridad** | Dominios maliciosos, estafas y phishing |

---

## ⚠️ Estado y limitaciones conocidas

- **Confirmación del sistema para el DNS**: Apple exige que el usuario confirme la instalación del perfil `.mobileconfig` o la configuración de `NEDNSSettingsManager` en Ajustes. MuroCero genera el perfil en el dispositivo y abre la pantalla de instalación directamente.
- **Detección de estado real**: la app consulta el estado de `NEDNSSettingsManager` y, si está apagado, ejecuta una sonda de resolución para detectar si AdGuard DNS está activo por perfil externo.

---

## 🛠️ Desarrollo y pruebas

```bash
node --test tools/build-rules.test.mjs tools/project.test.mjs
node tools/make-mobileconfig.mjs out/MuroCero-2.0.5-dns.mobileconfig 2.0.5
```

---

## 🙏 Créditos y referencias

- **AdGuard DNS** (`94.140.14.14` / `94.140.15.15`, `https://dns.adguard-dns.com/dns-query`, `tls://dns.adguard-dns.com`)
- **wBlock** y **Veil** como referencias de arquitectura de bloqueo en Safari
- Listas de filtros documentadas en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## 📄 Licencia

Distribuido bajo la licencia [MIT](LICENSE).
