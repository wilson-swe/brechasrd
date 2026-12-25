# Laboratorio local de rendimiento

Medición de laboratorio, solo local, para observar tiempos de navegación y
métricas de pintado en Chromium mediante el Playwright ya instalado en el
proyecto. No añade dependencias, no usa red externa, telemetría, cuentas ni
datos de usuarios reales, y no mide Core Web Vitals de campo.

## Comando

Ejecutar desde la raíz del repositorio con Node.js 24 (`>=24 <25`) y Chromium
de Playwright disponible localmente:

```bash
npm ci
npm run build
npm run test:e2e -- tests/performance.spec.ts
```

Las pruebas recorren `/` y `/alertas/` en los proyectos `desktop` y `mobile`
definidos en `playwright.config.ts`. El servidor de vista previa lo levanta
Playwright contra el build estático local (`127.0.0.1:46182`).

Para ejecutar solo un proyecto:

```bash
npm run test:e2e -- tests/performance.spec.ts --project=desktop
npm run test:e2e -- tests/performance.spec.ts --project=mobile
```

## Qué se observa

La instrumentación se registra con `page.addInitScript` antes de navegar,
usando `PerformanceObserver` con `buffered: true`:

- **Navigation Timing:** entrada `navigation` del documento. Se conserva la
  entrada final con tiempos de carga completos y se reportan `duration`,
  `domContentLoadedEventEnd`, `loadEventEnd`, `responseStart`, `responseEnd`
  y tamaños de transferencia y cuerpo. La prueba comprueba que la entrada
  corresponde a la URL pública solicitada y que los hitos son coherentes.
- **LCP de laboratorio:** entradas `largest-contentful-paint`; se reporta el
  último candidato observado con `startTime` como `valueMs`, tamaño y
  descriptor del elemento (etiqueta e `id`, sin texto ni contenido del nodo).
- **CLS de laboratorio:** entradas `layout-shift`; se excluyen las entradas
  con `hadRecentInput` y se calcula la ventana de sesión estándar (hueco
  máximo de 1 s y ventana máxima de 5 s). Si no hubo desplazamientos, el valor
  es `0`; si el tipo de entrada no está soportado o el observador falla, la
  métrica queda como no disponible.
- **INP:** no se mide ni se estima. No se simulan interacciones representativas
  y no se inventan umbrales.

Cada ejecución adjunta un reporte JSON al resultado de Playwright mediante
`testInfo.attach`, con `kind: "medicion-laboratorio-local"`, ruta, proyecto,
viewport, tipos soportados, errores del observador y los valores observados.
El reporte incluye una nota explícita de que LCP y CLS son observaciones de
laboratorio, no Core Web Vitals de campo. Si una métrica no está disponible,
su campo `available` es `false` y su valor es `null`; no se rellena con ceros
ni valores inventados.

Las pruebas también inyectan un desplazamiento de layout sintético en la
página local para comprobar que el observador `layout-shift` captura entradas,
y verifican el cálculo de CLS por ventana de sesión y el trato de métricas no
disponibles. No hay umbrales máximos de rendimiento ni comparaciones que
oculten regresiones: solo se comprueba que la instrumentación observó las
entradas esperadas y que los valores son válidos.

## Límites y advertencias

- Es una medición de laboratorio en Chromium headless contra una vista previa
  local sin latencia de red, CDN, caché de borde, CPU lenta ni condiciones
  reales de dispositivos. No representa el rendimiento de producción ni el
  percentil 75 de usuarios reales.
- LCP y CLS de laboratorio no son Core Web Vitals de campo. Tampoco se mide
  INP, TBT ni métricas de interacción; no deben presentarse como tales.
- Los valores pueden variar entre ejecuciones y máquinas. Para comparar
  cambios hay que mantener el mismo entorno, build y proyectos; este
  laboratorio no define un presupuesto de rendimiento.
- Los reportes son artefactos locales de prueba. No se envían a ningún
  servicio, no contienen datos personales y no deben publicarse como
  estadísticas del sitio.
- La disponibilidad de LCP y CLS depende de `PerformanceObserver` en el
  navegador. Las pruebas fallan de forma visible si falta una entrada esperada
  en Chromium, pero el reporte distingue la ausencia de soporte de una métrica
  observada para no etiquetar valores inexistentes.
