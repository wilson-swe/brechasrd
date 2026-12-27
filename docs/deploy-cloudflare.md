# Despliegue de producción de BrechasRD

Publicación **manual** por Direct Upload en Cloudflare Pages: subir `dist/` al
proyecto **`brechasrd`**, rama de producción **`main`**, para servir
**https://brechasrd.com**. [GitHub Actions](../.github/workflows/ci.yml) verifica
el código, pero no despliega. Este procedimiento no cambia DNS, dominios ni la
configuración de Pages.

## 1. Confirmar qué se va a publicar

- Obtener autorización explícita y escrita del operador para publicar ese commit en
  producción y confirmar las aprobaciones aplicables del [preflight](prelaunch.md).
- Trabajar desde la raíz del repositorio, con un checkout limpio del commit
  exacto de `main` aprobado para publicar. `git status --short` debe quedar
  vacío y `git rev-parse HEAD` debe coincidir con el SHA aprobado. Confirmar que
  el CI de **ese SHA** está en verde (no basta el CI del PR). Completar los
  controles de seguridad del candidato: Gitleaks y Semgrep sobre el rango de
  cambios con la base prevista para la publicación.
- Usar el acceso de Cloudflare ya autorizado para ese proyecto. Si falta
  acceso, si el destino no coincide o si falla una comprobación, detenerse antes
  de subir nada. Nunca guardar credenciales ni secretos en Git, en `dist/`, en
  este documento ni en logs.

## 2. Construir y validar el artefacto

Con **Node.js 24**, ejecutar desde la raíz, en orden:

```bash
npm ci
npm run build
node scripts/check-release.mjs
npx --no-install wrangler --version
```

Continuar solo si todos los comandos terminan con código `0` y el preflight
muestra `release-check: OK`. Wrangler debe estar disponible de antemano en el
entorno del operador (la versión usada en el despliegue de referencia fue
`4.177.0`). Si no está disponible, detenerse; no quitar `--no-install` ni
aceptar una instalación implícita. Subir el mismo `dist/` que pasó el preflight,
sin editarlo ni reconstruirlo entre la comprobación y la carga.

## 3. Subir a Cloudflare Pages

```bash
npx --no-install wrangler pages deploy dist --project-name=brechasrd --branch=main
```

Guardar el SHA, la versión de Wrangler, la hora y el identificador o URL de
`pages.dev` que devuelve la carga. Esa URL identifica el despliegue para
verificarlo; no sustituye al dominio de producción ni se comparte como tal.

## 4. Comprobar lo que realmente quedó publicado

- Abrir la URL devuelta por Wrangler y comprobar por separado
  `https://brechasrd.com/` y `https://brechasrd.com/en-verificacion/`: deben
  responder `200` por HTTPS. Un éxito de Wrangler por sí solo no demuestra que
  el dominio público esté sirviendo el nuevo despliegue.
- Verificar en el dominio público al menos un cambio visible de **esa** release,
  en la ruta que corresponda. Por ejemplo, en el despliegue del commit
  `1889ef85b98970be727bd08109c408e3b749a793` se comprobó el nuevo pie con
  «Wilson» y la señal «VIVA + Santiago» en «En verificación». Usar una señal
  propia de la próxima release, no esos textos como requisito permanente.
- Completar el [smoke test de prelaunch](prelaunch.md#smoke-test-tras-el-despliegue-autorizado)
  y registrar el resultado junto al SHA y al identificador del despliegue.

Si falla la comprobación en producción, no dar el despliegue por bueno. Con
aprobación del operador, usar el historial de despliegues de Cloudflare Pages
para volver al último despliegue de producción conocido como bueno y repetir
el smoke test en `brechasrd.com`. Registrar qué despliegue se restauró y cuándo.
La [reversión de Pages](prelaunch.md#reversión) no requiere tocar DNS.

## Referencia: publicación del 27 de diciembre de 2026 (UTC)

- Commit publicado: `1889ef85b98970be727bd08109c408e3b749a793`.
- Wrangler: `4.177.0`; comando ejecutado:
  `npx wrangler pages deploy dist --project-name=brechasrd --branch=main`.
- Despliegue: https://71bb9814.brechasrd.pages.dev.
- Se comprobó HTTP 200 en `/` y `/en-verificacion/`, tanto en esa URL como en
  `https://brechasrd.com`, y se observaron en las respuestas el pie «Wilson» y
  las señales VIVA y Santiago. Estas comprobaciones no registran por sí solas
  un smoke test completo.
