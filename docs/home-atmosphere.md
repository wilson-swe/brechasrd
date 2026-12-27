# Fondo atmosférico de la portada

La portada incluye una capa decorativa detrás del registro con un mapa
estilizado de República Dominicana en SVG, extrusión en perspectiva, red
neuronal, retícula de puntos, línea de escaneo y etiquetas HUD en gris de bajo
contraste adaptadas al tema claro/oscuro.

- `src/components/RegistryAtmosphere.astro` construye el SVG decorativo y
  actualiza `--atmos-scroll` con `requestAnimationFrame` durante el scroll.
- `src/styles/home-atmosphere.css` define las transformaciones 3D, las
  animaciones y el respeto por `prefers-reduced-motion`.
- La capa lleva `aria-hidden="true"` y `pointer-events: none`; permanece detrás
  del contenido y no altera el layout ni la lectura.

Con `prefers-reduced-motion: reduce` se desactivan las animaciones y el mapa
conserva una pose 3D estática.
