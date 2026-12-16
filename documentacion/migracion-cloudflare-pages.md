# Publicación institucional en Cloudflare Pages

## Alcance y procedencia

Preparación de infraestructura sobre `mgonzalezimp/mgonzalez-web`, rama `main`,
commit de origen `2c5b58abbbceb7e8ca7fcbb2f09f646cda7abd4c` (29/11/2026).
No modifica el JavaScript funcional, el contenido de los documentos ni Supabase.
No interviene DEV_V2 ni el repositorio de la aplicación HACS_V01.

La raíz contiene la versión actual del sitio. `Portal-web17072026/` contiene una
copia histórica y queda fuera de publicación. `/hacs/` es el portal público de
servicios del sitio institucional: debe conservarse junto con sus páginas de
presupuesto, factura, garantía y reclamación. También se conservan `/validar/`,
`/validar_ncf/`, la privacidad del laboratorio y los recursos estáticos públicos.

## Configuración

| Campo | Origen observado en Git | Cloudflare Pages |
| --- | --- | --- |
| Proyecto | Sitio estático previsto para Netlify | `mgonzalez-web` |
| Rama | `main` | `main`, una vez integrados estos cambios |
| Framework | HTML/CSS/JS sin dependencias de construcción | Ninguno |
| Directorio raíz | Raíz del repositorio | Raíz del repositorio |
| Construcción | No había script raíz | `node scripts/construir-dist.mjs && node scripts/verificar-dist.mjs` |
| Publicación | Configuración remota de Netlify por inventariar | `dist` exclusivamente |
| Node | No fijado en este repositorio | `NODE_VERSION=20.19.0` |
| Temporal | Despliegue Netlify existente | `mgonzalez-web.pages.dev` |
| Definitivo | `mgonzalezimp.com.do` | Mismo dominio después de validar |

El nuevo `netlify.toml` raíz también fija en el origen el mismo comando verificado,
la salida `dist` y Node `20.19.0`. Es una defensa para que una compilación de rama,
PR o producción en Netlify publique exclusivamente la lista pública y no incorpore
los nuevos scripts, esta documentación ni el archivo histórico desde la raíz.
No sustituye el bloqueo de publicaciones automáticas en el panel antes de integrar
el PR. El TOML no duplica reglas `[[headers]]`: los encabezados se toman de
`dist/_headers`. El archivo histórico `validar/netlify.toml` se conserva intacto y
ambos TOML quedan fuera del artefacto. La preparación agrega diez archivos de
infraestructura; no modifica archivos funcionales existentes.

Usar el plan gratuito. No activar Functions ni servicios de pago. Desactivar las
compilaciones automáticas de producción y las ramas de preview en la configuración
de Pages después de la preparación inicial. Cada publicación debe identificar el
commit aprobado, ejecutar construcción/verificación y comprobar el despliegue antes
de cambiar dominios. La rama Git de preparación no debe publicarse por accidente.

## Artefacto y controles

`publicacion/lista_publica.txt` enumera cada archivo autorizado. El constructor
rechaza rutas inseguras, enlaces simbólicos, tipos o ubicaciones ajenos a los
directorios públicos y patrones de credenciales privadas. Solo elimina archivos
ajenos a la lista dentro del `dist` real de este checkout y sobrescribe los archivos
autorizados. Conserva las carpetas para tolerar directorios abiertos o sincronizados
en Windows/OneDrive. No copia el
repositorio completo, README, TOML, documentación, scripts de construcción ni archivo
histórico. Las claves publicables de Supabase existentes permanecen sin cambios.

El verificador exige que los archivos de `dist` coincidan exactamente con la lista y
con los bytes del origen. Compila el JS sin ejecutarlo, verifica recursos y enlaces
locales, anclas, los encabezados y los hashes CSP. Una alteración, omisión o archivo
adicional produce salida no cero e impide publicar mediante el comando indicado.

`404.html` evita que Pages trate el sitio como SPA y responda con el inicio a rutas
inexistentes. No se traslada el rewrite general del TOML histórico de `/validar/`:
no es configuración raíz del sitio y un rewrite amplio podría interceptar recursos
o dar respuestas 200 a rutas restringidas. Los QR que usen rutas con token, en vez de
`?token=`, necesitan validación específica antes de declarar compatibilidad total.

Se aplican HSTS de un año sin `includeSubDomains` ni `preload`, `nosniff`,
`SAMEORIGIN`, `Referrer-Policy: no-referrer` y `no-store` en rutas de servicios y
validación. La CSP aplicada limita `base-uri`, `frame-ancestors`, `object-src` y
actualiza solicitudes a HTTPS. La política completa de orígenes y hashes se deja en
`Content-Security-Policy-Report-Only` hasta validar los flujos dinámicos. Sus hashes
cubren los dos scripts inline y los dos manejadores `onclick` existentes; no se
añaden `unsafe-inline` ni `unsafe-eval` para scripts. El estilo inline se contempla
en la política observada porque el sitio ya lo utiliza. No se limita `form-action`:
los canales de contacto y las acciones existentes se conservan.

Report-Only no bloquea scripts ni sustituye una validación funcional. No hay un
endpoint nuevo de recolección de informes. Al cambiar scripts inline o manejadores,
recalcular sus hashes sobre texto con saltos LF y revisar la política antes de
publicar. No habilitar la política completa como bloqueo sin pruebas de navegador.

Los encabezados `noindex` para `pages.dev` evitan indexación; no son autenticación.
La protección real de temporales/previews debe verificarse con Cloudflare Access o
un control equivalente antes de declararlos protegidos. Mantener MFA de las cuentas.

## Incidencias anteriores y pruebas pendientes

- `WEB-L01`: `/hacs/cotizacion/`, enlazado desde el portal, no existe en el commit
  de origen. El verificador muestra una advertencia para esa referencia específica.
  No se inventa un destino ni se altera la lógica para ocultar la incidencia.
- `WEB-L02`: el botón de garantía apuntaba a `/hacs/garantia-reclamo/`, inexistente.
  Se agrega un alias temporal 302 a `/hacs/reclamacion/`, formulario público existente
  para la misma acción. Verificar en Pages que conserva el parámetro de token.
- `WEB-P01`: comprobar inicio, 37 imágenes del inicio, galería/filtros, menú móvil,
  navegación/anclas, favicon, WhatsApp, correo y teléfonos sin enviar mensajes.
- `WEB-P02`: comprobar las validaciones de factura, presupuesto y garantía con un
  token de prueba autorizado y confirmar los estados de token ausente/inválido.
  No consultar documentos de clientes para completar una prueba técnica.
- `WEB-P03`: no enviar reclamaciones durante pruebas de migración. La acción llama
  `fn_registrar_reclamacion`. Descargar NCF llama
  `registrar_descarga_control_gastos_exp_ncf`; no ejecutar esa acción como prueba
  no destructiva sin autorización para la transacción de prueba correspondiente.
- `WEB-P04`: revisar encabezados efectivos, HTTPS/certificados, respuestas 404 y
  denegación de SQL, README, scripts, TOML, documentación y rutas de archivo histórico.
- `WEB-P05`: verificar temporales/previews, caché, aliases y posible diferencia de
  normalización de `.html`, barras finales y QR frente a Netlify antes del corte DNS.

## Reversión

Antes del corte, registrar el commit/despliegue y los valores exactos, TTL y estado
proxy de los registros web actuales en Netlify/Cloudflare. Exportar el DNS existente
y registrar el estado DNSSEC y SSL/TLS. No cambiar MX, TXT de correo, otros servicios,
nameservers ni DNSSEC para realizar esta migración de alojamiento.

Conservar el proyecto Netlify y su último despliegue publicado e historial. Para
revertir, restaurar únicamente los registros web modificados a los valores del
respaldo; esperar el TTL y verificar certificado, resolución y contenido de ambos
dominios. Si el problema está en una publicación posterior de Pages, usar rollback
al despliegue anterior conocido. No borrar despliegues ni reconstruir una versión
distinta como sustituto del rollback registrado.

La eliminación de compilaciones innecesarias y el cambio de plan Netlify solo deben
hacerse después de confirmar estabilidad y compatibilidad del consumo de DEV_V2.
Este cambio de repositorio no aplica cambios remotos de planes, DNS ni otros
servicios. La configuración raíz de Netlify protege las próximas compilaciones
del repositorio; su estado remoto de publicación se controla desde el panel.

## Validación local de esta preparación (16/12/2026)

El comando exacto de construcción y verificación terminó con código 0: 101 archivos
autorizados, 8 archivos JS compilados sin ejecutar, 4 scripts/manejadores inline
comprobados, 94 referencias locales válidas y 37 imágenes distintas del inicio.
La única advertencia de enlace es `WEB-L01`, presente en el commit de origen.

Dos pruebas negativas rechazaron un archivo SQL agregado a `dist` y un cambio de
bytes en `dist/index.html`. Ambos artefactos de prueba se retiraron/restauraron, y
la verificación final volvió a terminar con código 0. No se ejecutó SQL ni se
accedió a Supabase. Estas pruebas locales no verifican un despliegue remoto.
