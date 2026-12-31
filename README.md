<p align="center">
  <img src="public/huella.svg" width="96" height="120" alt="Huella oficial de BrechasRD">
</p>

<h1 align="center">brechasrd.com</h1>

<p align="center">
  <strong>Registro público de brechas de datos e incidentes de ciberseguridad en República Dominicana.</strong>
</p>

<p align="center">
  <a href="https://brechasrd.com"><img src="https://img.shields.io/badge/sitio-brechasrd.com-002d62" alt="Sitio en vivo"></a>
  <a href="https://github.com/wilson-swe/brechasrd/actions/workflows/ci.yml"><img src="https://github.com/wilson-swe/brechasrd/actions/workflows/ci.yml/badge.svg?branch=main" alt="Estado de CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/c%C3%B3digo-MIT-002d62" alt="Licencia MIT para el código"></a>
  <img src="https://img.shields.io/badge/Node.js-24-5FA04E" alt="Node.js 24">
  <img src="https://img.shields.io/badge/Astro-7-BC52EE" alt="Astro 7">
</p>

<p align="center">
  <a href="https://brechasrd.com"><strong>Visitar brechasrd.com →</strong></a> · <a href="docs/README.en.md">English overview</a> · <a href="#instalación-y-desarrollo">Instalación</a> · <a href="#arquitectura">Arquitectura</a> · <a href="CONTRIBUTING.md">Contribuir</a>
</p>

---

## Propósito

**BrechasRD** es un registro cívico editorial que documenta alertas, phishing,
estafas y amenazas digitales con impacto en la República Dominicana. El registro
verificado incluye únicamente incidentes sustentados por fuentes públicas
verificables; «En verificación» muestra señales no confirmadas por separado.
El sitio evita exponer datos personales y separa los datos del código.

La evidencia de las fichas verificadas y las salvedades editoriales constan en
[`docs/incident-verification.md`](docs/incident-verification.md).
Si no existen registros verificados, las vistas de fichas verificadas muestran
un estado vacío profesional. El sitio **no inventa incidentes, estadísticas ni
organizaciones afectadas**.
El canal de reportes es por correo a aviso@brechasrd.com y no es anónimo ni cifrado.

## Características

| Área | Qué ofrece |
| --- | --- |
| **Registro** | Portada con pestañas Brechas, Empresas e Instituciones, búsqueda y filtros por fecha, sector, tipo de incidente y estado de verificación. |
| **Incidentes destacados** | La portada destaca hasta cuatro incidentes verificados de riesgo alto o muy alto, sin límite de 30 días. Si no hay ninguno de ese nivel, muestra hasta cuatro de los últimos incidentes verificados con otro título. Si no hay fichas verificadas, omite el bloque. Las señales sin confirmar se muestran por separado. |
| **Fichas** | Página individual por incidente con metadatos, datos afectados y referencias públicas cuando existan registros publicados. |
| **Alertas** | Suscripción opcional en [`/alertas/`](https://brechasrd.com/alertas/) para recibir por correo avisos verificados y no verificados, identificados por estado. Follow.it recibe la dirección de correo y gestiona el envío y las bajas. |
| **Estadísticas** | La portada distingue por color y etiqueta las fichas verificadas de las señales en verificación o no verificadas y muestra el total de fichas y señales. La página `/estadisticas/` solo cuenta fichas verificadas. |
| **Metodología** | Criterios públicos de verificación, corrección y retiro de registros. |
| **Reportar** | Canal por correo a aviso@brechasrd.com; advierte que el correo no es anónimo ni cifrado y no incluye formulario de envío automático. |
| **Experiencia** | Mobile-first, responsive, tema oscuro por defecto y tema claro, con foco visible, transiciones animadas y respeto por `prefers-reduced-motion`. En móvil, el menú se cierra con Escape, al tocar fuera o al mover el foco fuera de él. |
| **App instalable** | Acceso desde la pantalla de inicio; requiere conexión y no envía notificaciones. |
| **Accesibilidad y SEO** | Objetivo WCAG 2.2 AA, HTML semántico, Open Graph, sitemap, `robots.txt` y cabeceras defensivas. |
| **RSS** | El canal público [`/rss.xml`](https://brechasrd.com/rss.xml) incluye todos los estados. Para señales no verificadas solo difunde título, estado explícito, enlace al registro general e ID opaco. |
| **Privacidad** | Sin cuentas de usuario; el tema se guarda localmente. No se publican datos personales filtrados ni enlaces a bases comprometidas. |

## Capturas de pantalla

Capturas de la interfaz actual, con el registro de incidentes verificados y el
footer del sitio publicado en [brechasrd.com](https://brechasrd.com).

| Portada de escritorio · tema oscuro | Portada móvil · tema oscuro |
| --- | --- |
| ![Portada de BrechasRD en escritorio con tema oscuro](docs/media/home-desktop-dark.png) | ![Portada de BrechasRD en móvil con tema oscuro](docs/media/home-mobile-dark.png) |

<details>
<summary>Ver tema claro</summary>

![Portada de BrechasRD en escritorio con tema claro](docs/media/home-desktop-light.png)

</details>

La imagen de Social Preview de GitHub (1280 × 640 px) está en
[`docs/media/social-preview.png`](docs/media/social-preview.png).

## Arquitectura

Sitio estático generado por Astro, sin base de datos ni servidor de aplicación
en esta fase. Los incidentes viven en un JSON versionado que se valida al
compilar; si no hay registros, la interfaz renderiza los estados vacíos.

```text
brechasrd/
├── src/
│   ├── components/   RegistryMasthead, RegistryTable, RegistryRecent, BrandMark
│   ├── data/         incidents.json (catálogo público validado)
│   ├── layouts/      Base.astro (metadatos, navegación, tema)
│   ├── lib/          incidents.ts (esquema y filtros), public-links.ts
│   ├── pages/        registro, alertas, estadísticas, metodología, reportar, legales
│   └── styles/       registry.css y site.css (tokens visuales)
├── public/           huella.svg, huella-social.png, robots.txt, _headers
├── tests/            pruebas unitarias de datos/registro y E2E Playwright
├── docs/             documentación de apoyo y recursos de presentación
└── .github/          workflow de CI y plantillas de contribución
```

| Capa | Responsabilidad |
| --- | --- |
| **Datos** | `src/data/incidents.json` se valida con esquemas estrictos en `src/lib/incidents.ts`. |
| **Presentación** | Componentes Astro y estilos con tokens de color, tipografía editorial y modo claro/oscuro. |
| **Publicación** | Build estático en `dist/`. Tras configurar el entorno de producción, GitHub Actions sube el artefacto validado a Cloudflare Pages. |
| **Calidad** | Pruebas unitarias con `node --test` y pruebas de navegador con Playwright + axe-core. |
| **CI** | GitHub Actions ejecuta `check`, pruebas, build y E2E con permisos de solo lectura. |

## Tecnologías

- **Astro 7** con salida estática.
- **TypeScript** en modo estricto.
- **React 19 con islas de Astro** para los controles de shadcn/ui del registro.
- **Tailwind CSS 4** mediante el plugin de Vite, combinado con los estilos propios del registro.
- **Datos JSON validados** con esquemas propios, sin servicio externo.
- **Playwright** y `@axe-core/playwright` para pruebas de extremo a extremo y accesibilidad.
- **GitHub Actions** para integración continua.
- **Cloudflare Pages** para servir el sitio estático, con secretos de despliegue fuera del repositorio.
- **Licencia MIT** únicamente para el código fuente.

## Instalación y desarrollo

### Instalar BrechasRD en tu dispositivo

Cuando el navegador ofrece la instalación, elige **Instalar la app** en la barra
lateral (dentro de **Menú** en pantallas pequeñas). En iPhone o iPad, abre el
sitio en Safari, toca **Compartir** y elige **Agregar a pantalla de inicio**.
La app necesita conexión para consultar el registro.

### Desarrollo local

Requisitos: **Node.js 24** (rango `>=24 <25`) y **npm**.

```bash
npm ci
npm run dev
```

Comprobaciones del proyecto:

```bash
npm run check     # Astro check y tipos
npm test          # Pruebas unitarias de validación y registro
npm run build     # Build de producción en dist/
npx playwright install chromium
npm run test:e2e  # Pruebas E2E en escritorio y móvil
```

Las herramientas editoriales privadas requieren `.ingest/sources.json` y nunca
publican solas: `npm run ingest` solo guarda pistas privadas, `npm run review`
abre el panel local enlazado a `127.0.0.1` y `npm run lead -- --source=editorial-research --title="..." --url="https://..."`
agrega una pista manual ya investigada y verificada.

También puedes previsualizar el build con `npm run preview`.

### Variables de entorno opcionales

Ambas son URLs públicas de configuración en tiempo de build. Si faltan, el
sitio no inventa una URL ni un contacto.

| Variable | Uso |
| --- | --- |
| `PUBLIC_GITHUB_URL` | URL del repositorio del proyecto cuando esté disponible. |
| `PUBLIC_REPORT_URL` | Reservada para una fase futura: el MVP no habilita la recepción. |

```bash
PUBLIC_GITHUB_URL="https://github.com/wilson-swe/brechasrd" npm run build
```

No guardes secretos, tokens ni credenciales en estas variables.

## Integración continua

El workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) se ejecuta en
`push` a `main`, en pull requests y de forma manual. Usa Node.js 24, permisos de
solo lectura y ejecuta en orden:

1. `npm run check`
2. `npm test`
3. `npm run build`
4. `npm run test:e2e`

Los pull requests y las ejecuciones manuales de CI solo verifican; no acceden
a los secretos de Cloudflare ni despliegan. Solo un `push` a `main` cuyo commit
GitHub confirme como resultado de un PR fusionado puede publicar. Con la
autorización escrita del operador registrada antes del merge, el workflow
valida y sube el mismo `dist/` al proyecto existente `brechasrd`.
La automatización no está activa hasta que el responsable configure el entorno
y sus secretos en GitHub. Consulta la [configuración de producción y la vía
manual de respaldo](docs/deploy-cloudflare.md).

## Contribuciones

Las contribuciones son bienvenidas, especialmente mejoras de accesibilidad,
pruebas, documentación y datos verificables que cumplan la política del
proyecto.

- Lee [`CONTRIBUTING.md`](CONTRIBUTING.md) antes de abrir un pull request.
- Sigue [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
- Reporta vulnerabilidades en privado según [`SECURITY.md`](SECURITY.md).
- Para correcciones, privacidad o contacto editorial escribe a
  [contacto@brechasrd.com](mailto:contacto@brechasrd.com).
- Envía avisos nuevos o alegaciones no públicas únicamente al canal privado
  [aviso@brechasrd.com](mailto:aviso@brechasrd.com), nunca por issues ni pull
  requests públicos.
- Un pull request público puede proponer, solo para «En verificación», señales
  ya públicas que hayan pasado revisión editorial y estén redactadas sin
  material sensible, conforme a [`DATA_POLICY.md`](DATA_POLICY.md) y sin omitir
  ninguna aprobación vigente.
- No incluyas datos personales filtrados, credenciales, volcados de bases de
  datos comprometidas ni enlaces de descarga a esos volcados.

Antes de enviar cambios, verifica con `npm run check`, `npm test`,
`npm run build` y `npm run test:e2e`, y adjunta la evidencia en la descripción.

## Datos, marca y licencia

| Material | Condiciones |
| --- | --- |
| **Código fuente** | Licencia MIT. Ver [`LICENSE`](LICENSE). |
| **Registros públicos, estadísticas y datasets** | No cubiertos por MIT; no se concede una licencia abierta de reutilización. Ver [`DATA_POLICY.md`](DATA_POLICY.md). |
| **Marca e identidad gráfica** | No cubiertas por MIT; sin licencia de reutilización asumida. |

La política completa de verificación, publicación, privacidad y reutilización
está en [`DATA_POLICY.md`](DATA_POLICY.md). BrechasRD es un registro editorial
independiente y no está afiliado a Brechas.es, autoridades ni organizaciones
mencionadas.
