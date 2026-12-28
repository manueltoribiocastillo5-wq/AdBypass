# Avisos de terceros

MuroCero usa listas de filtros públicas para construir sus reglas nativas de Safari. Esas listas conservan sus propias licencias y su atribución debe mantenerse al redistribuir el proyecto o las reglas generadas.

## Listas de filtros

| Archivo fuente | Lista | Origen | Licencia |
| --- | --- | --- | --- |
| `filter-sources/ads.txt` | EasyList | https://easylist.to/ · https://github.com/easylist/easylist | GPLv3 y CC BY-SA 3.0 (doble licencia) |
| `filter-sources/trackers.txt` | EasyPrivacy | https://easylist.to/ · https://github.com/easylist/easyprivacy | GPLv3 y CC BY-SA 3.0 (doble licencia) |
| `filter-sources/annoyances.txt` | Fanboy's Annoyance List | https://easylist.to/ · https://github.com/easylist/fanboy-addon | GPLv3 y CC BY-SA 3.0 (doble licencia) |

Copias incluidas en este repositorio (descargadas el 27 de diciembre de 2026):

- EasyList: versión `202612271734`, commit `170b332a07e801fe678681c037a170f198e4ecce`.
- EasyPrivacy: versión `202612271731`, commit `287b42ea4f43c5a1c21a214071a11474d8f9542d`.
- Fanboy's Annoyance List: versión `202612271741`, commit `482ab7d33a2e48cdce29f21b34011eed5c905f2f`.

Enlaces a las licencias y a las condiciones de uso:

- Licencia de EasyList: https://easylist.to/pages/licence.html
- Texto de GPLv3: https://www.gnu.org/licenses/gpl-3.0.html
- Texto de CC BY-SA 3.0: https://creativecommons.org/licenses/by-sa/3.0/legalcode

Los archivos generados por `tools/build-rules.mjs` a partir de esas listas (`MuroCeroExtension/Resources/rules/ads_*.json`, `trackers_*.json`, `annoyances_*.json`, `generated/cosmetic-data.js` y los índices asociados) son obras derivadas y se distribuyen bajo las mismas licencias de las listas de origen. La licencia MIT del proyecto no sustituye a esas licencias.

## Listas propias

- `filter-sources/social.txt`: lista curada de MuroCero (MIT).
- `filter-sources/plus.txt`: lista curada de MuroCero para el extra opcional Plus (MIT).

## Código y diseño

El código Swift, JavaScript, HTML y CSS de MuroCero, la interfaz y los iconos propios están bajo la licencia MIT incluida en `LICENSE` (© 2026 manueltoribiocastillo5-wq).

MuroCero no incluye código de uBlock Origin, AdGuard ni Adblock Plus. El convertidor de sintaxis de filtros es propio y solo lee el formato de texto de los filtros.


La lista de sitios maliciosos (`filter-sources/malicious.txt`) se deriva de la Online Malicious URL Blocklist de URLhaus (malware-filter) y de Dandelion Sprout's Anti-Malware List. Consulta sus licencias y atribuciones en sus páginas de origen.
