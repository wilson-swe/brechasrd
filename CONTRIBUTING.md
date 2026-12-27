# Contribuir a BrechasRD

Gracias por contribuir a BrechasRD.com. El proyecto es un sitio estático de
Astro para documentar alertas, phishing, estafas y amenazas digitales en la
República Dominicana.

## Requisitos

- Node.js 24 (línea LTS/actual soportada por el proyecto).
- npm.
- Playwright para las pruebas de extremo a extremo.

## Configuración local

```bash
npm ci # o npm install si todavía no existe package-lock.json
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

El build es estático y genera la salida en `dist/`. No se debe versionar `dist/`
ni artefactos de pruebas.

## Scripts del proyecto

| Comando | Propósito |
| --- | --- |
| `npm run check` | Comprobación de tipos y del proyecto Astro en modo estricto. |
| `npm test` | Pruebas unitarias y de validación. |
| `npm run build` | Build de producción estático en `dist/`. |
| `npm run test:e2e` | Pruebas Playwright en escritorio y móvil. |

## Variables de entorno opcionales

El sitio admite dos URLs públicas de configuración en tiempo de build. Son
opcionales: si no están definidas, el sitio no debe inventar ni mostrar una URL
ficticia.

| Variable | Uso |
| --- | --- |
| `PUBLIC_GITHUB_URL` | URL del repositorio del proyecto cuando esté disponible. |
| `PUBLIC_REPORT_URL` | Reservada para una fase futura: el MVP no habilita la recepción aunque se configure. |

Ejemplo con marcadores (sustitúyelos por las URLs reales proporcionadas por los
mantenedores, nunca por dominios inventados):

```bash
PUBLIC_GITHUB_URL="<url-del-repositorio>" \
npm run build
```

No incluyas secretos, tokens, credenciales ni datos personales en estas
variables ni en el repositorio. Los valores solo deben ser URLs públicas.

## Reglas de contenido y datos

- No inventes incidentes, estadísticas ni organizaciones afectadas. Si no hay
  registros verificados, se muestra un estado vacío profesional.
- No publiques datos personales filtrados, credenciales, volcados de bases de
  datos comprometidas ni enlaces de descarga a esos volcados.
- Los registros deben validar contra los esquemas del proyecto y respetar los
  criterios de `DATA_POLICY.md`.
- Envía avisos nuevos o alegaciones no públicas únicamente al canal privado
  indicado en `DATA_POLICY.md`, nunca por issues ni pull requests públicos.
- Un pull request público puede proponer, solo para «En verificación», señales
  ya públicas que hayan pasado revisión editorial y estén redactadas sin
  material sensible. No se incorporan al registro verificado ni se omite
  ninguna aprobación vigente.

## Alcance de licencias

El código fuente se distribuye bajo MIT (`LICENSE`). Los registros públicos y la
marca no están cubiertos por MIT y no tienen una licencia de reutilización
asumida (`DATA_POLICY.md`). Al contribuir, no incorpores material de terceros
sin condiciones compatibles y no traslades código a datos o marca.

## Antes de enviar un pull request

- Ejecuta `npm run check`, `npm test`, `npm run build` y `npm run test:e2e`.
- Mantén el sitio mobile-first, responsive, accesible (WCAG 2.2 AA), con modo
  claro/oscuro y respeto por `prefers-reduced-motion`.
- Actualiza la documentación cuando cambies comandos, variables de entorno o
  comportamiento visible.
- Incluye en la descripción la evidencia de las comprobaciones ejecutadas.
- No incluyas credenciales, configuración de publicación ni cambios de
  despliegue. El CI solo verifica; no publica ni despliega.
- No se publica ni despliega el proyecto sin autorización expresa de los
  responsables.

Al participar, aceptas el `CODE_OF_CONDUCT.md`. Para vulnerabilidades, sigue
`SECURITY.md`.
