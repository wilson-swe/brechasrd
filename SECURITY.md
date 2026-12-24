# Política de seguridad

## Alcance

Esta política cubre el código del sitio BrechasRD.com, sus dependencias y su
configuración de build. El tratamiento de datos de incidentes y la recepción de
posibles incidentes se rigen por `DATA_POLICY.md`.

No se aceptan ni se tramitan datos personales filtrados, credenciales reales,
volcados de bases de datos comprometidas ni enlaces de descarga a esos volcados
como parte de un reporte de seguridad.

## Cómo reportar una vulnerabilidad

Este repositorio no publica una dirección de correo ni un contacto inventado.

Cuando el repositorio de GitHub esté disponible, utiliza el reporte privado de
vulnerabilidades de GitHub (por ejemplo, la sección Security del repositorio)
si está habilitado. No abras un issue público con detalles explotables antes de
que los mantenedores puedan evaluar el reporte.

Un reporte útil incluye:

- Componente o ruta afectada y versión o commit aproximado.
- Descripción del impacto y pasos de reproducción sin datos reales sensibles.
- Sugerencia de corrección, si la tienes.

No incluyas secretos, tokens, credenciales ni datos personales en el reporte,
los issues, los pull requests o los registros de CI.

## Prácticas del proyecto

- El CI de GitHub Actions solo ejecuta comprobaciones con permisos de lectura;
  no publica, no despliega y no usa credenciales.
- El proyecto no publica ni despliega sin autorización expresa.
- Las cabeceras defensivas del sitio se declaran en `public/_headers`.
- Cualquier dependencia nueva debe justificarse y revisarse antes de su uso.

## Respuesta

Los mantenedores revisarán el reporte y coordinarán la corrección y la
divulgación cuando corresponda. No se garantiza un plazo de respuesta
específico.
