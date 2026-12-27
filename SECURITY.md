# Política de Seguridad

## Alcance
`mcp-creawebes` es un portal estático informativo sin cuentas de usuario, sin base de datos y sin recopilación de datos personales. Solo sirve documentación pública, un catálogo JSON tipado y comprobaciones de estado (`/status/<slug>`) hacia endpoints públicos de salud de CREAWEBES.

## Reporte de vulnerabilidades
Si detectas un problema de seguridad (por ejemplo, en cabeceras HTTP, configuración Nginx, validación de rutas estáticas o dependencias de desarrollo), abre un aviso privado en GitHub Security Advisories o un issue sin incluir credenciales ni exploits activos:

- Repositorio: https://github.com/20Luisma/mcp-creawebes/security

## Garantías técnicas
- Política `Content-Security-Policy` estricta (`default-src 'self'`, sin `unsafe-inline`).
- Sin `innerHTML`, sin dependencias de runtime y sin claves de API en código o cliente.
- Verificación continua mediante GitHub Actions e ITV de Código (7 estaciones).
