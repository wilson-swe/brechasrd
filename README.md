# BrechasRD.com

Registro cívico editorial de incidentes digitales documentados en la República
Dominicana: alertas sobre phishing, estafas y amenazas digitales.

Fase 1 (MVP). El repositorio parte sin registros de incidentes; cuando no
existen registros verificados, el sitio presenta un estado vacío profesional y
no inventa incidentes, estadísticas ni organizaciones afectadas.

## Qué incluye

- **Alertas** — phishing, estafas y amenazas digitales en RD.
- **Estadísticas** — información derivada únicamente de registros reales.
- **Reportar** — acceso al mecanismo privado para comunicar posibles
  incidentes cuando esté configurado.
- **Metodología** — criterios de verificación y publicación.
- **GitHub** — enlace al repositorio cuando esté disponible.

El sitio es mobile-first, responsive, con modo claro y oscuro, accesibilidad
WCAG 2.2 AA, SEO técnico, Open Graph, sitemap y `robots.txt`.

## Stack

- Astro con salida estática (`dist/`).
- TypeScript en modo estricto.
- Tailwind CSS.
- Astro Content Collections o JSON validado mediante esquemas.
- Objetivo de despliegue: Cloudflare Pages (sitio estático, sin adaptador de
  servidor en esta fase).
- GitHub Actions para CI.
- Licencia MIT para el código.

## Desarrollo local

Requiere Node.js 24 y npm.

```bash
npm install # o npm ci cuando exista package-lock.json
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

| Comando | Propósito |
| --- | --- |
| `npm run check` | Comprobación de tipos y del proyecto Astro. |
| `npm test` | Pruebas unitarias y de validación. |
| `npm run build` | Build de producción estático en `dist/`. |
| `npm run test:e2e` | Pruebas Playwright en escritorio y móvil. |

## Variables de entorno opcionales

El sitio puede recibir dos URLs públicas en tiempo de build. Ambas son
opcionales; si faltan, no se debe inventar una URL ni un contacto.

| Variable | Uso |
| --- | --- |
| `PUBLIC_GITHUB_URL` | URL del repositorio del proyecto cuando esté disponible. |
| `PUBLIC_REPORT_URL` | Reservada para una fase futura: el MVP no habilita la recepción aunque se configure. |

```bash
PUBLIC_GITHUB_URL="<url-del-repositorio>" \
npm run build
```

No se deben guardar credenciales ni secretos en estas variables: son URLs
públicas de configuración.

## Cloudflare Pages

El proyecto genera un sitio estático en `dist/` y no incluye despliegue
automático ni credenciales.

Configuración prevista en Cloudflare Pages:

- Comando de build: `npm run build`
- Directorio de salida: `dist`
- Versión de Node.js: 24

`public/_headers` declara cabeceras defensivas no-CSP que Cloudflare Pages
aplica al publicar. No se publica ni se despliega nada desde este repositorio o
su CI sin autorización expresa.

## Integración continua

El workflow `.github/workflows/ci.yml` se ejecuta con Node.js 24 y permisos de
solo lectura. Ejecuta, en orden:

1. `npm run check`
2. `npm test`
3. `npm run build`
4. `npm run test:e2e`

El CI solo verifica. No publica, no despliega y no utiliza credenciales ni
secretos.

## Licencia y datos

- **Código fuente:** MIT. Ver `LICENSE`.
- **Registros públicos, estadísticas y datos:** no cubiertos por MIT; no se
  asume ni concede una licencia de reutilización. Ver `DATA_POLICY.md`.
- **Marca e identidad gráfica:** no cubiertas por MIT; sin licencia de
  reutilización asumida.

El código y los registros públicos están claramente diferenciados en cuanto a
sus condiciones de reutilización.

## Comunidad

- `CONTRIBUTING.md` — cómo contribuir y ejecutar las comprobaciones.
- `CODE_OF_CONDUCT.md` — normas de convivencia y reporte privado.
- `SECURITY.md` — cómo reportar vulnerabilidades de forma privada.
- `DATA_POLICY.md` — verificación, publicación, privacidad y reutilización de
  datos.

No se publican datos personales filtrados ni enlaces de descarga a bases de
datos comprometidas. No se envían posibles incidentes por issues o pull
requests públicos.
