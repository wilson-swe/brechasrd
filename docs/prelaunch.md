# Preparación de lanzamiento de BrechasRD

El artefacto estático puede validarse sin red antes de autorizar el despliegue.
Esta preparación **no despliega, no modifica DNS ni habilita el canal de
reportes**; solo comprueba el catálogo fuente y el build que se subirá a
Cloudflare Pages. La autorización escrita del operador y las aprobaciones
aplicables se obtienen antes de fusionar el PR a `main`: ese merge puede
activar el despliegue.
La carga manual y los cambios de DNS conservan su autorización separada.

Para publicar una versión aprobada en `brechasrd.com`, sigue el
[procedimiento de despliegue de producción en Cloudflare Pages](deploy-cloudflare.md).

## Ruta rápida

Ejecutar desde la raíz del repositorio con Node.js 24 (`>=24 <25`):

```bash
npm ci
npm run build
node scripts/check-release.mjs
```

Resultado esperado: salida `release-check: OK` y código `0`. Si devuelve `1`,
el artefacto no es publicable; si devuelve `2`, los argumentos son inválidos.
No corregir un fallo del catálogo incorporando borradores al build. El
preflight exige el esquema del catálogo público y no reemplaza la revisión
editorial de fichas verificadas ni de señales.

Ayuda y rutas alternativas:

```bash
node scripts/check-release.mjs --help
node scripts/check-release.mjs --source src/data/incidents.json --dist dist
```

| Opción | Valor por defecto | Uso |
| --- | --- | --- |
| `--source <ruta>` | `src/data/incidents.json` | Catálogo que se va a publicar. |
| `--dist <ruta>` | `dist` | Build estático generado por `npm run build`. |
| `--help` | — | Muestra el uso y los códigos de salida sin comprobar archivos. |

## Qué comprueba el preflight offline

| Área | Comprobación |
| --- | --- |
| Catálogo fuente | JSON válido conforme al esquema de incidentes; los estados admitidos son `verificado`, `en-verificacion` y `no-verificado`. |
| Páginas esperadas | `/`, `/alertas/`, `/estadisticas/`, `/metodologia/`, `/privacidad/`, `/aviso-legal/` y `/reportar/` existen en `dist/`. |
| Origen de producción | `canonical` y `og:url` de cada página usan exactamente `https://brechasrd.com` con barra final. |
| Páginas informativas | `/reportar/` indica el canal por correo `aviso@brechasrd.com`, advierte que no es anónimo ni cifrado y no contiene `form`, `input` ni `textarea`; privacidad, metodología y aviso legal identifican al responsable o indican el canal de rectificación, según corresponda. |
| `robots.txt` y sitemap | `robots.txt` permite el rastreo y apunta a `https://brechasrd.com/sitemap-index.xml`; el índice y sus sitemaps referencian solo el origen de producción e incluyen las páginas esperadas. |
| `_headers` | Existe en `dist/` y el bloque `/*` conserva las cabeceras defensivas esperadas, incluida HSTS con `includeSubDomains`. |
| Activos | `huella.svg` y `huella-social.png` están presentes. |

Límites deliberados del preflight:

- `_headers` es un archivo de configuración de Cloudflare Pages: se valida su
  contenido local, no que Cloudflare lo aplique en el borde.
- No comprueba DNS, TLS, dominio personalizado, redirecciones, caché ni
  despliegues de vista previa.
- El preflight no comprueba la CSP. Tras `npm run build`, comprueba los hashes
  del artefacto y la aplicación de la política con
  `npm run test:e2e -- tests/csp.spec.ts`. La prueba aplica localmente la cabecera
  de `_headers` porque Astro Preview no la sirve.

## Cloudflare Pages: subir el artefacto exacto

La vía recomendada es **Direct Upload** del `dist/` que acaba de pasar
`node scripts/check-release.mjs`, desde el mismo commit verificado. Así
Cloudflare no reconstruye ni publica automáticamente código distinto.

| Ajuste | Valor y procedencia |
| --- | --- |
| Tipo de proyecto | Cloudflare Pages con carga directa de archivos; Pages no reconstruye desde Git. |
| Directorio raíz | Raíz del repositorio. |
| Comando de build | `npm run build` (definido en `package.json`). |
| Directorio de salida | `dist` (configuración de Astro en `astro.config.mjs`). |
| Versión de Node | 24 (`package.json` declara `>=24 <25`; CI usa Node 24). |
| Gestor de paquetes | npm con `package-lock.json` versionado. |
| Verificación previa | `node scripts/check-release.mjs` con salida `release-check: OK` y código `0`. |

Una vez configurados los secretos del entorno `production`, GitHub Actions
hace Direct Upload únicamente para un `push` a `main` que GitHub confirme como
resultado de un PR fusionado y que pase todas las comprobaciones, incluido
este preflight. Se usa el `dist/` de esa misma
ejecución; no conectar una segunda integración de despliegue desde Git en
Pages. Consulta la [configuración y el respaldo manual](deploy-cloudflare.md).

### Vista previa: indexación y acceso

Los despliegues de vista previa de Cloudflare Pages (`*.pages.dev` y alias de
vista previa) pueden ser accesibles públicamente si no se protegen. El
`robots.txt` público permite el rastreo y `_headers` no añade `X-Robots-Tag:
noindex`. Aunque el canonical apunta a `https://brechasrd.com`, no compartas
enlaces de vista previa ni los presentes como producción; si hace falta una
vista previa, restringe el acceso con Cloudflare Access antes de compartirla.

## Canónico y DNS son decisiones separadas

El origen canónico `https://brechasrd.com` está fijado en el código
(`astro.config.mjs` y `src/layouts/Base.astro`), en `robots.txt` y en el
sitemap. Subir el artefacto a un dominio `*.pages.dev` no cambia esas URLs y no
convierte la vista previa en el sitio canónico.

El dominio personalizado y los registros DNS son una operación aparte de
Cloudflare que necesita autorización explícita. Antes de tocarlos, confirmar:

- Qué proyecto de Pages recibe `brechasrd.com` y qué ocurre con `www`.
- Que el certificado TLS emitirá correctamente para el dominio y subdominios.
- Que HSTS `includeSubDomains` es seguro para todos los subdominios reales.
- Que cualquier cambio DNS tiene responsables y una vía de reversión.

No cambiar el origen canónico a una URL de vista previa para «probar» el
despliegue.

## Aprobaciones y revisiones operativas pendientes

El sitio y el canal de correo ya están publicados. Esta lista conserva controles
pendientes para su operación y cambios futuros; su publicación no demuestra que
se hayan completado. Estos puntos requieren decisión humana y no pueden
resolverse solo con código. Basado en `docs/legal-research.md` y en los textos
provisionales publicados:

- [ ] **Operador y responsable legal:** el aviso y la política publicados
      identifican al operador y una ubicación general. Confirmar con asesoría los
      datos y la identificación del responsable de privacidad que correspondan.
- [ ] **Canal privado de rectificación y derechos:** canal atendido, responsable
      de revisión, procedimiento y plazos de respuesta; sustituir los avisos de
      «pendiente» por información verificada.
- [ ] **Encargados, datos y retención:** revisar Cloudflare Pages (IP, logs
      técnicos, regiones, subencargados y contrato), cualquier proveedor de
      correo o formularios, plazos de retención por categoría, respaldos y
      política de privacidad definitiva. El sitio es estático, pero el
      proveedor puede tratar registros técnicos.
- [ ] **Revisión legal dominicana:** solapamiento penal/medios digitales,
      rectificación, privacidad, transferencias y texto final de aviso legal y
      privacidad. El análisis existente no es un dictamen jurídico.
- [ ] **Nombre, marca e identidad:** búsqueda de signos en ONAPI, uso del
      nombre BrechasRD, titularidad y derechos de autoría/vectorización de la
      huella, y confirmación de ausencia de afiliación con Brechas.es.
- [ ] **Aprobación editorial:** para cada ficha nueva o actualizada, revisar las
      fuentes, la corroboración cuando corresponda, la oportunidad de respuesta y
      el titular, resumen y metadatos sociales. El sitio ya publica señales no
      confirmadas en una sección separada; no forman parte del registro verificado.
      El RSS de alertas solo difunde el título, el estado explícito, el enlace
      al registro general y un identificador opaco para estas señales.
      Confirmar con asesoría los criterios para conservar señales nominativas.
- [ ] **Canal de reportes:** el canal actual es por correo a
      `aviso@brechasrd.com`, sin cifrado ni anonimato; no habilitar formularios
      ni recepción automática hasta aprobar gobernanza, aviso previo, control
      de acceso, retención y prueba de supresión.

## Seguimientos de HSTS y CSP antes del despliegue real

- **HSTS:** `public/_headers` incluye
  `Strict-Transport-Security: max-age=31536000; includeSubDomains`. Antes de
  servir producción, confirmar que todos los subdominios reales y previstos
  funcionan por HTTPS; valorar si se necesita `preload` solo tras decisión
  expresa. El preflight solo verifica el texto del archivo, no la respuesta TLS.
- **CSP:** `public/_headers` define una política de bloqueo por defecto con
  hashes SHA-256 para los bloques inline de scripts y estilos. Si un build
  cambia esos bloques, actualiza los hashes y repite la prueba de CSP. Los
  atributos `style` se permiten para las visualizaciones y las barras de
  estadísticas. `form-action` conserva los envíos del propio sitio y permite
  solo la URL exacta del formulario público de Follow.it como destino externo.

## Lista de verificación y reversión

### Antes de desplegar

- [ ] Registrar la autorización escrita del operador y las aprobaciones
      aplicables antes de fusionar el PR a `main` o realizar una carga manual.
- [ ] Confirmar que el commit exacto tenga los checks y preflight en verde,
      no solo el del PR. En GitHub Actions se comprueban antes de la carga;
      para el respaldo manual, seguir el procedimiento con checkout limpio y
      Node.js 24 de [`deploy-cloudflare.md`](deploy-cloudflare.md).
- [ ] Usar el mismo `dist/` validado y confirmar el proyecto `brechasrd` en
      Cloudflare Pages, sin una segunda integración de despliegue.

### Smoke test tras el despliegue autorizado

- [ ] `https://brechasrd.com/` y cada ruta esperada responden `200` por HTTPS y
      conservan canonical y `og:url` con el origen de producción.
- [ ] `/reportar/` no muestra formulario ni campos de entrada.
- [ ] `/robots.txt`, `/sitemap-index.xml` y los sitemaps responden y usan
      `https://brechasrd.com`; las páginas esperadas aparecen en el sitemap.
- [ ] Las cabeceras respondidas incluyen las directivas defensivas de
      `_headers`; comprobar HSTS y confirmar que Cloudflare sirve la política
      aprobada en `Content-Security-Policy`.
- [ ] Confirmar que `/alertas/` ofrece la suscripción y enlaza `/rss.xml`;
      verificar que el canal incluye todos los estados y no expone campos
      adicionales de las señales. Las pruebas locales simulan el POST y no
      envían correo real.
- [ ] Vista previa y `*.pages.dev` tienen el acceso previsto; no se comparten
      como URL pública de producción.
- [ ] Comportamiento de `www` y del dominio personalizado coincide con la
      decisión de DNS aprobada.

### Reversión

1. Si el problema aparece tras un despliegue de Pages, usar el historial de
   despliegues de Cloudflare para volver a la implementación anterior conocida
   como buena, o volver a subir el `dist/` validado de un commit anterior.
2. Repetir el smoke test anterior y purgar caché de Cloudflare si el contenido
   anterior sigue sirviéndose.
3. Si el incidente vino de un cambio de DNS, revertir únicamente ese cambio
   con autorización y verificar propagación y TLS.
4. No borrar historial ni usar comandos destructivos de Git; documentar el
   incidente, el artefacto o commit revertido y la hora.
