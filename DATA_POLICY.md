# Política de datos de BrechasRD

BrechasRD.com es un registro cívico editorial de incidentes digitales
documentados en la República Dominicana: phishing, estafas y amenazas
digitales. Esta política describe qué se publica, cómo se verifica y cómo se
reutiliza.

## Principios

- No se inventan incidentes, estadísticas ni organizaciones afectadas. Si no
  existen registros verificados, las vistas de fichas verificadas muestran un
  estado vacío profesional.
- No se publican datos personales filtrados, credenciales, volcados de bases de
  datos comprometidas ni enlaces de descarga a esos volcados.
- La página de estadísticas (`/estadisticas/`) solo cuenta fichas verificadas.
  Las gráficas de portada pueden contar fichas verificadas y señales en
  verificación o no verificadas, distinguiéndolas con colores y etiquetas.
  Su suma se presenta como total de fichas y señales, no como total verificado.
- Los registros públicos describen el incidente con el mínimo de información
  necesario y sin exponer a personas afectadas.

## Qué se publica

Cada registro público contiene metadatos de un incidente documentado: fecha,
sector, tipo de incidente, estado de verificación, descripción pública y
referencias a evidencia pública verificable.

No se publica:

- Datos personales de víctimas, denunciantes o personas ajenas al incidente.
- Credenciales, correos, teléfonos, documentos de identidad ni datos de
  contacto privados.
- Contenido de bases de datos filtradas, listados de cuentas o enlaces de
  descarga a material comprometido.
- Afirmaciones no contrastadas, rumores ni atribuciones sin evidencia **como hechos verificados**; nunca se incluyen en el registro verificado. Las fichas de señales solo pueden mostrarse en la sección separada «En verificación» con su estado y fuentes. El RSS se limita a los datos indicados a continuación.

### Señales en verificación

El sitio puede mostrar una sección pública separada llamada «En verificación» con
señales y reclamaciones que todavía no cumplen los criterios de verificación.
Estas señales:

- Se etiquetan como `En verificación` o `No verificado` y nunca como
  `Verificado`.
- No forman parte del registro verificado, de los casos graves ni de las
  estadísticas de `/estadisticas/`. En las gráficas de portada solo cuentan
  como señales no confirmadas, incluso cuando se incluyen en el total combinado.
- El RSS de alertas por correo solo difunde su título, su estado explícito, un
  enlace al registro general y un identificador opaco. No incluye la ficha,
  su dirección individual ni otros campos, y no altera las demás restricciones
  editoriales.
- Deben indicar la fuente pública y, cuando exista, la negativa o aclaración de
  la institución.
- No incluyen datos personales, credenciales, volcados ni enlaces de descarga.
- Se actualizan o retiran cuando cambie la evidencia.

Un pull request público puede proponer señales para esta sección solo si la
alegación ya es pública, pasó revisión editorial y la ficha está redactada sin
material sensible. El pull request no sustituye ninguna aprobación vigente ni
autoriza su publicación.

## Criterios de verificación y publicación

La metodología pública del sitio detalla el proceso completo. Como mínimo, una
ficha solo se publica en el registro verificado cuando:

1. Existe evidencia pública y verificable del incidente o de la alerta.
2. La fecha, el sector, el tipo de incidente y el estado de verificación están
   respaldados por esa evidencia.
3. La redacción evita reproducir datos personales o material comprometido.
4. Se ofrece corrección o derecho de réplica cuando corresponda, y se actualiza
   el estado de verificación si aparece evidencia nueva.
5. Un registro puede corregirse, rebajarse a no verificado o retirarse si no
   cumple estos criterios.

## Cómo reportar un posible incidente

El canal de reportes es por correo a `aviso@brechasrd.com`. **No es anónimo ni
cifrado**: revela la dirección del remitente y puede incluir metadatos técnicos.
No hay formulario ni envío automático desde el sitio. Los avisos se usan para
evaluar posibles incidentes y no se publican automáticamente.

- Usa únicamente el canal de correo indicado para enviar avisos nuevos o
  alegaciones no públicas. No los envíes por issues, pull requests ni
  discusiones públicas de GitHub, ni uses esos espacios para compartir
  evidencia sensible o datos personales.
- No envíes ni publiques datos personales filtrados, credenciales, volcados ni
  enlaces a bases de datos comprometidas.
- Contacto público para correcciones y privacidad: contacto@brechasrd.com. Para
  seguridad técnica también está disponible el reporte privado de GitHub.

## Correcciones, retiro y privacidad

Las solicitudes de corrección o retiro que impliquen datos personales deben
canalizarse en privado escribiendo a contacto@brechasrd.com o mediante el
reporte privado del repositorio de GitHub. No incluyas datos personales en un
issue público.

## Reutilización: código, datos y marca

Las condiciones de reutilización están separadas de forma explícita:

| Material | Condiciones |
| --- | --- |
| Código fuente | Licencia MIT. Ver `LICENSE`. |
| Registros públicos, estadísticas y datasets | No cubiertos por la licencia MIT. No se asume ni concede una licencia abierta de reutilización. |
| Marca e identidad gráfica (`images/logo huella.png`, `public/huella.svg`, `public/huella-social.png`) | No cubiertos por la licencia MIT. Sin licencia de reutilización asumida. |
| Materiales de terceros | Se rigen por sus propias condiciones. |

La licencia MIT del código no concede permiso para reutilizar, redistribuir o
construir bases de datos derivadas de los registros públicos ni para usar la
identidad gráfica del proyecto. Cualquier reutilización de esos materiales
requiere autorización expresa de los mantenedores.

## Seguridad

Para vulnerabilidades del código, consulta `SECURITY.md`. Los reportes de
seguridad tampoco deben incluir datos personales filtrados ni volcados de
bases de datos comprometidas.
