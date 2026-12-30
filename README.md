<div align="center">

# 🛡️ MuroCero

**Bloqueador de anuncios, rastreadores y muros anti-bloqueador para iOS y macOS.**

[![Versión](https://img.shields.io/badge/versi%C3%B3n-v2.0.3-10b981?style=for-the-badge)](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/tag/v2.0.3)
[![Plataformas](https://img.shields.io/badge/plataformas-iOS%20%7C%20macOS-1f2937?style=for-the-badge)](#instalación-y-uso)
[![Licencia](https://img.shields.io/badge/licencia-MIT-3b82f6?style=for-the-badge)](LICENSE)
[![Gratis](https://img.shields.io/badge/precio-100%25%20gratis-22c55e?style=for-the-badge)](#gratis-vs-plus)

[Descargar v2.0.3](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/tag/v2.0.3) · [Categorías](#categorías-de-bloqueo) · [Limitaciones conocidas](#estado-y-limitaciones-conocidas)

</div>

---

## ✨ Qué hace MuroCero

MuroCero es una app **completamente gratis** para Safari en iPhone, iPad y Mac que combina bloqueo declarativo de red, filtrado cosmético, DNS cifrado con AdGuard y protección anti-detección:

- **Bloqueo de red (6 extensiones independientes)**: corta anuncios, rastreadores, scripts maliciosos y widgets antes de que se descarguen.
- **Filtrado cosmético**: limpia contenedores vacíos, banners y overlays molestos dentro de las páginas.
- **DNS de AdGuard (sistema completo)**: configura DNS-over-HTTPS (`https://dns.adguard-dns.com/dns-query`) usando `NEDNSSettingsManager` y `MuroCeroDNSProxy` (`94.140.14.14` / `94.140.15.15`, `tls://dns.adguard-dns.com`).
- **Bypass anti-detección (`anti-detect.js`)**: inyectado en las seis extensiones para falsificar `canRunAds`, `adsbygoogle`, `googletag`, devolver `200 OK` en `fetch`/`XMLHttpRequest` señuelo y parchear `BlockAdBlock`/`FuckAdBlock` y sus medidas.
- **Interfaz limpia y modular**: pantallas separadas para **Inicio**, **DNS**, **Tutorial**, **Ajustes**, **Plus** y **Canjear código Plus** (`renderRedeemSheet`).
- **Plus opcional**: la app principal es 100 % gratuita; Plus solo añade reglas extra opcionales.

---

## 📸 Interfaz

```text
┌────────────────────────────────────────────────────────┐
│  🛡️ MuroCero v2.0.3          [⚙️ Ajustes]  [✨ Plus]   │
│                                                        │
│                  (  🛡️ PROTEGIDO  )                    │
│              Safari activo · DNS AdGuard               │
│                                                        │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐    │
│  │   General    │ │  Privacidad  │ │   Social     │    │
│  ├──────────────┤ ├──────────────┤ ├──────────────┤    │
│  │    Otros     │ │  Seguridad   │ │ Personaliz.  │    │
│  └──────────────┘ └──────────────┘ └──────────────┘    │
│                                                        │
│  [ 🌐 DNS de AdGuard ]        [ 📖 Tutorial guiado ]   │
└────────────────────────────────────────────────────────┘
```

| Inicio (móvil) | DNS de AdGuard | Ajustes |
| :---: | :---: | :---: |
| ![Inicio móvil](docs/shots/16-mobile-home.png) | ![Tutorial](docs/shots/17-mobile-tutorial-1.png) | ![Ajustes móvil](docs/shots/20-mobile-settings.png) |

---

## 🚀 Instalación y uso

### 1. Descargar MuroCero v2.0.3

- **iPhone / iPad (iOS)**: [`MuroCero-2.0.3-ios.ipa`](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.3/MuroCero-2.0.3-ios.ipa) (~3.4 MB)
- **Mac (Apple silicon e Intel)**: [`MuroCero-2.0.3-macos.dmg`](https://github.com/manueltoribiocastillo5-wq/AdBypass/releases/download/v2.0.3/MuroCero-2.0.3-macos.dmg) (~4.8 MB)

### 2. Activar las extensiones en Safari

1. Abre **MuroCero** y sigue el **Tutorial integrado**.
2. Ve a **Ajustes → Safari → Extensiones** (en Mac: **Safari → Ajustes → Extensiones**).
3. Activa las seis extensiones de **MuroCero** y permite el acceso en todos los sitios web.

### 3. Activar AdGuard DNS (2 pasos en iOS)

1. Dentro de MuroCero, abre la tarjeta **DNS de AdGuard** y pulsa **Activar DNS con AdGuard** para guardar la configuración DoH mediante `NEDNSSettingsManager`.
2. Ve a **Ajustes → General → VPN y gestión de dispositivos → DNS** y selecciona **MuroCero**.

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

- **Activación manual del DNS en iOS**: por restricciones de seguridad de Apple, ninguna app puede activar el DNS del sistema silenciosamente con un solo toque. MuroCero guarda la configuración con `NEDNSSettingsManager` y el usuario solo debe seleccionarla en **Ajustes → General → VPN y gestión de dispositivos → DNS**.
- **Detección de estado real**: la app consulta el estado de `NEDNSSettingsManager` y, si está apagado, ejecuta una sonda de resolución para detectar si AdGuard DNS está activo por perfil externo.

---

## 🛠️ Desarrollo y pruebas

```bash
node --test tools/project.test.mjs
```

---

## 🙏 Créditos y referencias

- **AdGuard DNS** (`94.140.14.14` / `94.140.15.15`, `https://dns.adguard-dns.com/dns-query`, `tls://dns.adguard-dns.com`)
- **wBlock** y **Veil** como referencias de arquitectura de bloqueo en Safari
- Listas de filtros documentadas en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## 📄 Licencia

Distribuido bajo la licencia [MIT](LICENSE).
