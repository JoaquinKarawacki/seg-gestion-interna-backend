# CONTEXTO_CLAUDE_CODE.md
# seg-gestion-interna-backend

Documento de referencia obligatorio para Claude Code. Leer completo antes de escribir cualquier línea de código.

> **Para el estado más reciente (al 2026-11-19), ir directo a la sección "Multi-rol, código PI, categorías de OC, exportaciones Excel y ajustes (2026-10-27 → 2026-11-19)"** al final del documento, y para mails/pagos la sección "Pagadores por sector y CC real en los mails (2026-12-18)". Las secciones están en orden cronológico; cuando dos se contradicen, gana la más nueva. Ojo: `Tarea`, `Rubro` y `Proyecto.numero` (#N) ya no existen.

---

## Visión general del sistema

`seg-gestion-interna` es el sistema centralizado de gestión operativa interna de SEG Ingeniería. Reemplaza una serie de archivos Excel que se usan para distintos procesos administrativos. El primero en implementarse es el módulo de **Órdenes de Compra (OC)**. En el futuro se agregarán más módulos (rendición de gastos, etc.) sin modificar lo existente.

El sistema tiene dos repositorios:
- `seg-gestion-interna-backend` — API REST en NestJS (este repo)
- `seg-gestion-interna-frontend` — interfaz en Next.js (repo separado)

Deploy en Railway. Base de datos PostgreSQL 16.

---

## Principios de diseño no negociables

### 1. Alta cohesión, bajo acoplamiento
Cada módulo de NestJS es una caja negra. Encapsula su controller, service, repositorio y DTOs. Los módulos se comunican únicamente a través de interfaces exportadas, nunca importando servicios internos de otro módulo directamente.

### 2. Abierto/cerrado
El sistema debe poder extenderse (nuevo módulo, nuevo tipo de documento, nueva regla de negocio) sin modificar código existente. Usamos patrones de registro (Registry) y eventos (Observer) para esto.

### 3. Clean Code
- Funciones con una sola responsabilidad
- Nombres que describen intención, no implementación
- Sin comentarios que expliquen el qué (el código lo dice). Comentarios solo para el por qué cuando no es obvio
- Máximo 3 niveles de indentación
- Funciones de máximo 20 líneas. Si crece más, extraer
- Sin números mágicos. Todo en constantes nombradas
- Sin lógica en los controllers. Los controllers solo reciben, delegan y responden

### 4. SOLID aplicado
- **S**: cada clase tiene una razón para cambiar
- **O**: extender con nuevas clases, no modificar las existentes
- **L**: las implementaciones son intercambiables por su interfaz
- **I**: interfaces pequeñas y específicas
- **D**: depender de abstracciones, no de implementaciones concretas

---

## Convenciones de nomenclatura

### Idioma
**Todo en español**, sin excepción, salvo los casos listados abajo.

Esto incluye:
- Nombres de variables, funciones, clases, interfaces, enums
- Nombres de archivos y carpetas
- Rutas de la API (`/ordenes-compra`, `/proveedores`, `/compromisos`)
- Nombres de módulos NestJS
- Mensajes de error y respuestas
- Comentarios en el código

Excepciones donde se usa inglés (restricciones técnicas):
- Clases que extienden de Passport (`JwtStrategy`, `JwtGuard`) por restricción del framework
- Decoradores propios de NestJS (`@Module`, `@Controller`, `@Injectable`, etc.)
- Nombres de variables de entorno (`DATABASE_URL`, `JWT_SECRET`, etc.)

**Corrección (decidido en Etapa 2):** los nombres de tablas y columnas en PostgreSQL **NO** van en inglés. Van en español, igual que el resto del código. Se transliteran sin tildes ni `ñ` únicamente para evitar el caracter literal problemático (ej. `contraseña` → `contrasena_hash`, no `password_hash`). Esto se logra con `@map`/`@@map` de Prisma: el modelo y los campos en el schema quedan en español "natural" (con tildes si corresponde en el nombre del campo TypeScript), y el mapeo a la columna real usa la versión sin tildes/ñ en snake_case. Ejemplo real (`prisma/schema.prisma`):

```prisma
model Usuario {
  id             String     @id @default(uuid())
  nombre         String
  email          String     @unique
  contrasenaHash String     @map("contrasena_hash")
  rol            RolUsuario
  activo         Boolean    @default(true)
  sectorId       String?    @map("sector_id")
  sector         Sector?    @relation(fields: [sectorId], references: [id])
  creadoEn       DateTime   @default(now()) @map("creado_en")
  actualizadoEn  DateTime   @updatedAt @map("actualizado_en")

  @@map("usuarios")
}
```

Los valores de enums (`RolUsuario`, `EstadoOC`, etc.) se mantienen en español SCREAMING_SNAKE_CASE sin mapear, tal como se muestra en la sección de enums más abajo.

### Archivos
```
kebab-case para archivos:
  ordenes-compra.controller.ts
  ordenes-compra.service.ts
  ordenes-compra.repositorio.ts
  crear-orden-compra.dto.ts
  orden-compra.entity.ts

Sufijos obligatorios:
  .controller.ts     — controllers
  .service.ts        — services
  .repositorio.ts    — repositorios
  .dto.ts            — DTOs
  .entity.ts         — entidades (si aplica)
  .modulo.ts         — módulos NestJS
  .guardia.ts        — guards
  .estrategia.ts     — strategies (Passport o de negocio)
  .fabrica.ts        — factories
  .evento.ts         — eventos
  .oyente.ts         — event listeners
```

### Clases e interfaces
```typescript
// Clases: PascalCase en español
class OrdenCompraServicio {}
class CrearOrdenCompraDto {}
class OrdenCompraRepositorio {}
class FabricaOrdenCompra {}
class EstrategiaAprobacionOC {}

// Interfaces: PascalCase con prefijo I
interface IOrdenCompraRepositorio {}
interface IEstrategiaAprobacion {}
interface IFabricaDocumento {}

// Enums: PascalCase, valores en SCREAMING_SNAKE_CASE español
enum EstadoOC {
  BORRADOR = 'BORRADOR',
  PENDIENTE = 'PENDIENTE',
  EN_CONSULTA = 'EN_CONSULTA',
  APROBADO = 'APROBADO',
  RECHAZADO = 'RECHAZADO',
  PAGO_OBSERVADO = 'PAGO_OBSERVADO', // Lore detectó discrepancia en la factura
  PAGADO = 'PAGADO',
  ANULADO = 'ANULADO',
}
```

### Variables y funciones
```typescript
// camelCase en español
const ordenCompra = await this.repositorio.buscarPorId(id);
const itemsConIva = calcularItemsConIva(items);

// Funciones: verbo + sustantivo
buscarPorId()
crearOrdenCompra()
calcularTotalConIva()
enviarNotificacionAprobacion()
registrarTransicionEstado()
validarItemsRequeridos()

// Booleanos: prefijo con verbo
const estaAprobada = orden.estado === EstadoOC.APROBADO;
const tieneItems = orden.items.length > 0;
const puedeAprobar = this.verificarPermisoAprobacion(usuario);
```

---

## Estructura de carpetas

```
src/
├── comun/                        # Compartido entre módulos
│   ├── decoradores/
│   │   └── auditable.decorador.ts
│   ├── filtros/
│   │   └── excepcion-global.filtro.ts
│   ├── guardias/
│   │   ├── jwt.guardia.ts
│   │   └── roles.guardia.ts
│   ├── interfaces/
│   │   ├── repositorio-base.interface.ts
│   │   └── estrategia-aprobacion.interface.ts
│   ├── pipes/
│   │   └── validacion.pipe.ts
│   └── tipos/
│       └── respuesta-api.tipo.ts
│
├── auth/
│   ├── auth.modulo.ts
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   ├── jwt.estrategia.ts         # excepción: nombre en inglés por Passport
│   └── dtos/
│       ├── login.dto.ts
│       └── respuesta-auth.dto.ts
│
├── usuarios/
│   ├── usuarios.modulo.ts
│   ├── usuarios.controller.ts
│   ├── usuarios.service.ts
│   ├── usuarios.repositorio.ts
│   └── dtos/
│
├── sectores/
│   ├── sectores.modulo.ts
│   ├── sectores.controller.ts
│   ├── sectores.service.ts
│   └── sectores.repositorio.ts
│
├── proveedores/
│   ├── proveedores.modulo.ts
│   ├── proveedores.controller.ts
│   ├── proveedores.service.ts
│   ├── proveedores.repositorio.ts
│   └── dtos/
│
├── clientes/
│   ├── clientes.modulo.ts
│   ├── clientes.controller.ts
│   ├── clientes.service.ts
│   ├── clientes.repositorio.ts
│   └── dtos/
│
├── proyectos/
│   ├── proyectos.modulo.ts
│   ├── proyectos.controller.ts
│   ├── proyectos.service.ts
│   ├── proyectos.repositorio.ts
│   └── dtos/
│
├── cotizaciones/
│   ├── cotizaciones.modulo.ts
│   ├── cotizaciones.controller.ts
│   ├── cotizaciones.service.ts
│   ├── cotizaciones.repositorio.ts
│   └── dtos/
│
├── ordenes-compra/
│   ├── ordenes-compra.modulo.ts
│   ├── ordenes-compra.controller.ts
│   ├── ordenes-compra.service.ts
│   ├── ordenes-compra.repositorio.ts
│   ├── fabrica-orden-compra.ts
│   ├── aprobacion/
│   │   ├── registro-aprobacion.ts          # Registry
│   │   ├── estrategia-aprobacion-oc.ts     # Strategy concreta
│   │   └── interfaces/
│   │       └── estrategia-aprobacion.interface.ts
│   ├── validaciones/
│   │   ├── cadena-validacion-oc.ts         # Chain of Responsibility
│   │   ├── validar-items.eslabonon.ts
│   │   ├── validar-proveedor.eslabon.ts
│   │   └── validar-monto.eslabon.ts
│   └── dtos/
│       ├── crear-orden-compra.dto.ts
│       ├── actualizar-orden-compra.dto.ts
│       └── respuesta-orden-compra.dto.ts
│
├── comentarios/
│   ├── comentarios.modulo.ts
│   ├── comentarios.controller.ts
│   ├── comentarios.service.ts
│   └── dtos/
│
├── notificaciones/
│   ├── notificaciones.modulo.ts
│   ├── notificaciones.service.ts          # Microsoft Graph
│   └── oyentes/
│       ├── oc-aprobada.oyente.ts              # Observer
│       ├── oc-rechazada.oyente.ts
│       ├── oc-en-consulta.oyente.ts
│       ├── oc-pago-observado.oyente.ts
│       └── cotizacion-proximo-pago.oyente.ts
│
├── almacenamiento/
│   ├── almacenamiento.modulo.ts
│   ├── puertos/
│   │   └── almacenamiento.puerto.ts       # interfaz (port/adapter)
│   └── adaptadores/
│       └── railway-volumen.adaptador.ts   # implementación Railway Volumes
│
├── auditoria/
│   ├── auditoria.modulo.ts
│   └── auditoria.service.ts
│
├── prisma/
│   ├── prisma.modulo.ts
│   └── prisma.service.ts
│
└── main.ts
```

---

## Patrones de diseño

### 1. Strategy + Registry — Motor de aprobación

Usado en: `ordenes-compra/aprobacion/`

Propósito: cada tipo de documento define sus propias transiciones de estado válidas. Agregar un nuevo tipo de documento es registrar una nueva estrategia, sin tocar el código existente.

```typescript
// Interfaz base (en comun/interfaces/)
interface IEstrategiaAprobacion {
  transicionesValidas(): Map<EstadoOC, EstadoOC[]>;
  validarTransicion(desde: EstadoOC, hacia: EstadoOC, rol: RolUsuario): void;
}

// Registry central
class RegistroAprobacion {
  private estrategias = new Map<TipoDocumento, IEstrategiaAprobacion>();

  registrar(tipo: TipoDocumento, estrategia: IEstrategiaAprobacion): void {}
  obtener(tipo: TipoDocumento): IEstrategiaAprobacion {}
}
```

Cuando llegue rendición de gastos: crear `EstrategiaAprobacionRendicion` y registrarla. Nada más.

---

### 2. Observer — Notificaciones y auditoría

Usado en: `notificaciones/oyentes/`, `auditoria/`

Propósito: las transiciones de estado emiten eventos. Los oyentes reaccionan de forma independiente. Agregar una nueva reacción (nuevo mail, nuevo log) es agregar un oyente, sin tocar el flujo principal.

```typescript
// El service emite, no sabe quién escucha
this.emisor.emit('oc.aprobada', { ordenId, aprobadoPor });

// Oyentes independientes
@OnEvent('oc.aprobada')
async manejarOcAprobada(evento: OcAprobadaEvento): Promise<void> {}
```

Usar `@nestjs/event-emitter` (EventEmitter2), consistente con `mvp-control-de-equipos-seg`.

---

### 3. Chain of Responsibility — Validaciones

Usado en: `ordenes-compra/validaciones/`

Propósito: validar una OC antes de enviarla a aprobación. Cada eslabón valida una regla. Si falla, lanza excepción. Si pasa, delega al siguiente.

```typescript
interface IEslabonValidacion {
  establecerSiguiente(eslabon: IEslabonValidacion): IEslabonValidacion;
  validar(orden: OrdenCompra): void;
}
```

Agregar una nueva regla de validación es crear un nuevo eslabón y encadenarlo.

---

### 4. Repository Pattern — Acceso a datos

Usado en: todos los módulos (`*.repositorio.ts`)

Propósito: los services no hablan con Prisma directamente. Hablan con un repositorio que implementa una interfaz. El service no sabe si los datos vienen de Postgres, un mock, o cualquier otra fuente.

```typescript
interface IRepositorioBase<T> {
  buscarPorId(id: string): Promise<T | null>;
  buscarTodos(filtros?: object): Promise<T[]>;
  crear(datos: object): Promise<T>;
  actualizar(id: string, datos: object): Promise<T>;
  eliminar(id: string): Promise<void>;
}
```

---

### 5. Factory — Construcción de documentos

Usado en: `ordenes-compra/fabrica-orden-compra.ts`

Propósito: centralizar la lógica de construcción de una OC según su tipo (SERVICIO vs ARTICULO). El controller no sabe cómo se construye, solo pide a la fábrica.

```typescript
class FabricaOrdenCompra {
  crear(tipo: TipoOC, datos: CrearOrdenCompraDto): OrdenCompraDto {}
}
```

Cuando llegue un nuevo tipo de documento, se crea una nueva fábrica.

---

### 6. Decorator — Auditoría automática

Usado en: métodos de los services que modifican datos

Propósito: registrar automáticamente en `audit_log` sin ensuciar la lógica de negocio.

```typescript
@Auditable('CREAR_OC')
async crearOrdenCompra(dto: CrearOrdenCompraDto): Promise<OrdenCompra> {
  // lógica limpia, sin código de auditoría
}
```

Reglas de auditoría (consistentes con `mvp-control-de-equipos-seg`):
- Solo operaciones de escritura
- Se registra después de que la operación fue exitosa
- Nunca dentro de una `$transaction`
- Siempre en `try/catch` que no relanza

---

## Convenciones de la API

### Rutas en español, kebab-case
```
GET    /ordenes-compra
GET    /ordenes-compra/:id
POST   /ordenes-compra
PATCH  /ordenes-compra/:id
POST   /ordenes-compra/:id/enviar
POST   /ordenes-compra/:id/aprobar
POST   /ordenes-compra/:id/rechazar
POST   /ordenes-compra/:id/comentarios
GET    /ordenes-compra/:id/comentarios
GET    /cotizaciones/:id/ordenes-compra
GET    /proyectos/:id/avance-pago
```

### Respuestas consistentes
```typescript
// Éxito
{
  "datos": { ... },
  "mensaje": "Orden de compra creada correctamente"
}

// Error
{
  "error": "ORDEN_NO_ENCONTRADA",
  "mensaje": "No existe una orden de compra con ese ID"
}

// Lista
{
  "datos": [ ... ],
  "total": 42,
  "pagina": 1,
  "porPagina": 20
}
```

### Códigos HTTP
- `200` — operación exitosa con respuesta
- `201` — recurso creado
- `204` — operación exitosa sin respuesta (DELETE)
- `400` — datos inválidos
- `401` — no autenticado
- `403` — autenticado pero sin permiso
- `404` — recurso no encontrado
- `409` — conflicto de estado (ej: intentar aprobar una OC ya aprobada)
- `422` — datos válidos pero regla de negocio violada

---

## Manejo de fechas

Uruguay es UTC-3. Nunca usar `toISOString()` para construir fechas locales porque desplaza el día.

```typescript
// MAL
const hoy = new Date().toISOString().split('T')[0];

// BIEN
const ahora = new Date();
const hoy = new Date(
  ahora.getFullYear(),
  ahora.getMonth(),
  ahora.getDate()
);
```

---

## Prisma

Versión 7.9.1 instalada. Configuración específica real (verificada, distinta de la documentación genérica de Prisma):

- `url` va en `prisma.config.ts`, no en `schema.prisma`
- El generador `prisma-client` (nuevo, reemplaza a `prisma-client-js`) por defecto emite un cliente **ESM puro** (usa `import.meta.url`), incompatible con este proyecto (NestJS + Jest + ts-jest, todo CommonJS). Por eso el generator lleva `moduleFormat = "cjs"` explícito:

```prisma
// prisma/schema.prisma
generator client {
  provider     = "prisma-client"
  output       = "../generated/prisma"
  moduleFormat = "cjs"
}

datasource db {
  provider = "postgresql"
}
```

- `prisma.config.ts` solo configura la datasource para el CLI (migraciones/introspección). **No** lleva el adaptador ahí — el tipo `Datasource` de `@prisma/config` en esta versión solo acepta `url`/`shadowDatabaseUrl`, no `adapter`:

```typescript
// prisma.config.ts
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
```

- El adaptador `PrismaPg` se instancia al construir `PrismaClient`, no en `prisma.config.ts`. Esto vive en `src/prisma/prisma.service.ts`:

```typescript
const adaptador = new PrismaPg({ connectionString: process.env.DATABASE_URL });
super({ adapter: adaptador });
```

- Después de cada cambio de schema: `npx prisma generate` + reiniciar TS server en VS Code
- **Estrategia de ID en todas las tablas: UUID** (`@id @default(uuid())`), no autoincrement (esto es solo para los `id` — el campo `numero` de `OrdenCompra` sí usa `autoincrement()`, ver más abajo)
- **Scripts que importan el cliente generado (ej. `prisma/seed.ts`) deben ejecutarse con `tsx`, no con `ts-node`.** El cliente generado usa imports internos con extensión `.js` explícita apuntando a archivos `.ts` (convención moderna de TypeScript para `moduleResolution: "nodenext"`). `ts-node` en modo CommonJS no resuelve esa sustitución de extensión y falla con `MODULE_NOT_FOUND`; `tsx` sí. Por eso `package.json` tiene `"seed": "tsx prisma/seed.ts"` en vez de usar `ts-node`.

### Gotcha de `@default(dbgenerated(...))` — resuelto (2026-08-20)

**Historia (ya no aplica, queda como referencia):** el campo `numero` de `OrdenCompra` usaba `@default(dbgenerated("nextval('numero_orden_compra_seq')"))` (una secuencia creada a mano porque en su momento se creyó que Prisma no podía generar el `CREATE SEQUENCE` desde `autoincrement()`). Cada `prisma migrate dev` — tocara o no `OrdenCompra` — volvía a proponer "resetear" ese default, porque Prisma no rastrea bien los `dbgenerated()` entre migraciones. Había que limpiar el SQL a mano en cada migración nueva (procedimiento documentado históricamente en versiones previas de este archivo).

**Resuelto**: se cambió el campo a `numero Int @unique @default(autoincrement())`. Resultó que la secuencia ya existente (`numero_orden_compra_seq`, con su valor actual) es estructuralmente idéntica a lo que Prisma espera de `autoincrement()` — el diff contra la base real quedó **vacío** (`prisma migrate diff --from-config-datasource ... --to-schema ...`), no hizo falta ninguna migración física ni tocar el valor de la secuencia. Confirmado con `prisma migrate dev --create-only` corriendo limpio sin pedir nada, y con una OC de prueba real que siguió numerando correctamente a continuación de la última (`numero: 20`, sin colisión). En el camino también se corrigió el checksum de la migración de Etapa 7 (`_prisma_migrations`, ver "riesgos operacionales" más abajo) — **`prisma migrate dev` ya no está bloqueado**, funciona normal para migraciones futuras.

---

## Auth y roles

JWT + Passport. Dos guardias:
- `JwtGuardia` — verifica token válido
- `RolesGuardia` — verifica que el rol del usuario tenga permiso

```typescript
@UseGuards(JwtGuardia, RolesGuardia)
@Roles(RolUsuario.ENCARGADO, RolUsuario.ADMIN)
@Post(':id/aprobar')
async aprobar() {}
```

Roles del sistema:
- `SOLICITANTE` — crea y consulta sus propias OCs
- `ENCARGADO` — aprueba/rechaza/consulta OCs de su sector
- `PAGOS` — marca OCs como pagadas (Lore en este módulo, puede ser otro en otros)
- `ADMIN` — acceso total

**Actualización Etapa 6:** el JWT ahora incluye `sectorId` (antes solo `{ sub, email, rol }`) — hacía falta para poder chequear en el motor de aprobación que un `ENCARGADO` solo apruebe/rechace/anule OCs de **su propio** sector (`usuario.sectorId === orden.sectorId`), sin ir a buscar el usuario a la base en cada request. Si un usuario cambia de sector vía `PATCH /usuarios/:id`, el cambio no se refleja hasta que vuelve a loguearse (el token viejo sigue teniendo el `sectorId` anterior hasta que expira o se pide uno nuevo).

---

## Modelo de dominio

**Corrección (decidido en Etapa 5, tras revisar `OC Articulos.xlsm` y `OC Servicios.xlsm` reales):** el modelo original de este documento (Ítems detallados con cantidad/precio unitario, Cotización única por Proyecto) no coincide con el proceso real. El modelo vigente:

**Corrección 2 (2026-08-20):** la "Cotización GENERAL" (`tareaId = null`) que describía este diagrama antes ya no existe — se reemplazó por una entidad separada, `PropuestaInversion`. `Cotizacion.tareaId` es obligatorio desde entonces: toda Cotización pertenece a una Tarea.

**Corrección 3 (2026-09-11):** `PropuestaInversion` (agregada en la Corrección 2) **se eliminó por completo** — ver detalle en "Avance de pago por proyecto" más abajo. El diagrama vigente ya no la incluye. `Cotizacion.tareaId` sigue siendo obligatorio (eso no volvió atrás), pero ya no existe ninguna entidad a nivel proyecto — la única fuente de costo/ejecución son las Cotizaciones de tarea y las OC.

```
Cliente
  └── Proyecto (uno o varios)
        └── Tarea (una o varias, ej. "Electricidad", "Construcción")
              └── Cotización DE LA TAREA (una ACTIVA a la vez, versionada
                    independientemente de las otras tareas — `tareaId`
                    obligatorio)
                    ├── Proveedor (el que hace esa tarea puntual)
                    └── Monto total + moneda + ¿incluye IVA?

OC (Orden de Compra)
  ├── Proveedor (siempre obligatorio)
  ├── Sector comprador (siempre obligatorio)
  ├── Cliente / Proyecto / Tarea (opcionales, DERIVADOS automáticamente
  │     de la Cotización vinculada — nunca los manda el cliente HTTP)
  ├── Cotización vinculada (opcional)
  ├── Concepto (texto libre, NO items detallados) + Monto total + Moneda (UYU/USD/EUR)
  ├── Forma de pago, ¿paga IVA?, ¿IVA incluido?
  ├── Factura PDF adjunta (opcional)
  └── Estado → flujo de aprobación

OC suelta (sin Cliente/Proyecto/Tarea/Cotización — ej. artículos de oficina,
el "cliente" conceptual es SEG mismo, no se completa ningún Cliente)
  ├── Proveedor + Sector
  ├── Concepto + Monto + Moneda
  ├── Factura PDF adjunta (opcional)
  └── Estado → flujo de aprobación
```

Las Cotizaciones de cada Tarea del mismo proyecto pueden estar todas `ACTIVA` al mismo tiempo — el versionado (marcar `REEMPLAZADA`) es independiente por cada Tarea.

**Consecuencia aceptada explícitamente (2026-08-20, sigue vigente tras la Corrección 3):** como `Cotizacion.tareaId` es obligatorio, ya no existe el caso "OC a nivel proyecto sin tarea" — toda OC vinculada a una `Cotizacion` (vía `cotizacionId`) va a derivar siempre un `tareaId`. Una OC sigue pudiendo existir "suelta" (sin `cotizacionId`, sin Cliente/Proyecto/Tarea).

### Avance de pago por proyecto

**Estado (2026-08-20): resuelto por otro camino, `GET /proyectos/:id/avance-pago` decidido no implementar por ahora** — ver detalle en el punto 8 de "Bugs confirmados" más abajo. Queda esta sección igual (en vez de borrarla) como referencia de qué iba a calcular ese endpoint, por si en el futuro hace falta retomarlo server-side.

El plan original preveía que el sistema calculara automáticamente para cada proyecto, expuesto en `GET /proyectos/:id/avance-pago`:
- Monto total cotizado (suma de cotizaciones activas)
- Monto pagado hasta ahora (suma de OCs en estado PAGADO vinculadas al proyecto)
- Monto pendiente (diferencia)
- Porcentaje de avance

**Actualización 2026-08-19**: se implementó una versión de esto (tarjeta "Comprometido" del detalle de Proyecto), pero **sin este endpoint** — el cálculo (costo aproximado, honorarios, costo SEG, gastado, margen de equipo) se hace 100% client-side en el frontend (`lib/proyectos/presentacion.ts`, `calcularResumenCostos`), reusando los listados de cotizaciones/OC del proyecto que la pantalla ya trae. Cambios reales de backend para esto:
- ~~`Cotizacion.honorarios` (`Decimal?`) — solo válido en la cotización GENERAL (`tareaId` null)~~ — **reemplazado el 2026-08-20**, ver más abajo.
- ~~`Proyecto.costoSegManual` (`Decimal?`) — override manual de "costo SEG"...~~ — **eliminado el 2026-09-11**, ver más abajo.
- ~~**Actualización 2026-08-20**: ya no es "una cotización general" la fuente de la moneda de referencia...~~ — **superado por la Actualización 2026-09-11**, ver más abajo.

**Actualización 2026-08-19 (mismo día, ajuste posterior)**: se agregó conversión real de moneda — el ítem "Tipo de cambio / conversión de moneda" que estaba pendiente en `contexto-gestion-interna-frontend.md` desde la Fase 2 (con el enfoque ya decidido ahí: lo administra un ADMIN dentro de la app) quedó implementado. Modelo nuevo `TipoCambio { moneda: Moneda @unique, valorEnUyu: Decimal }` — solo tiene filas para `USD`/`EUR` (UYU es la base, tasa 1 implícita, sin fila propia); se seedean en 1 (`prisma/seed.ts`) para que `GET /tipos-cambio` nunca truene antes de que un ADMIN las actualice. Módulo nuevo `src/tipos-cambio/` (mismo patrón que `sectores/`): `GET /tipos-cambio` (cualquier rol autenticado), `PATCH /tipos-cambio/:moneda` (`@Roles(ADMIN)`, rechaza `UYU` con 422 `MONEDA_NO_EDITABLE`). El frontend ahora convierte (no excluye) montos entre monedas usando estas tasas — ver `lib/proyectos/presentacion.ts` en el repo hermano.

**Actualización 2026-08-20 (cambio de modelo: Propuesta de Inversión reemplaza a la cotización general) — histórico, revertido el 2026-09-11, ver "Actualización 2026-09-11" más abajo.** El usuario pidió separar la propuesta comercial que se le pasa al cliente (a nivel de todo el proyecto) de las cotizaciones de proveedores por tarea, que hasta ahora vivían mezcladas en la misma entidad `Cotizacion` (la "cotización general", `tareaId = null`, con su campo `honorarios` opcional). Cambios de backend en su momento:
- `Cotizacion.tareaId` pasa a ser **obligatorio** (antes `String?`, ahora `String`) — ya no se puede crear una cotización sin tarea. Se eliminó la columna `Cotizacion.honorarios` por completo (migración `20260820135933_agregar_propuesta_inversion_y_tarea_obligatoria`, que primero limpia las filas de prueba con `tarea_id IS NULL` — confirmado con el usuario que no había datos reales en juego, solo pruebas propias). Se eliminó también `CotizacionesRepositorio.buscarActivaGeneralPorProyecto()` y la ruta `GET /proyectos/:proyectoId/cotizaciones/activa` (ya no tiene sentido, no hay más cotización a nivel proyecto).
- Módulo nuevo `src/propuestas-inversion/` (mismo patrón de módulo simple y versionado inmutable que `cotizaciones/`, `PropuestasInversionRepositorio.crearNuevaVersion()` versiona solo por `proyectoId`, sin dimensión de tarea). Modelo `PropuestaInversion`: `proyectoId`, `costoTotalAproximado`, `ahorroMensual`, `cantidadMeses` (Int), `porcentajeSeg` (`Decimal(5,2)`, 0-100), `moneda`, `estado` (reusa el enum `EstadoCotizacion`), y tres campos de archivo (`archivoRuta`, `archivoMimeType`, `archivoNombreOriginal`). `honorarios` **no es columna** — se calcula en `PropuestasInversionService.mapearRespuesta()` (`ahorroMensual × cantidadMeses × porcentajeSeg/100`) y se devuelve ya calculado en la respuesta, para no duplicar la fórmula en el frontend.
- **Puramente informativa**: a diferencia de la vieja cotización general, `PropuestaInversion` NO tiene relación con `OrdenCompra` — decisión explícita del usuario. Consecuencia: ya no existe la posibilidad de una OC "a nivel proyecto sin tarea" (ver nota en el diagrama de arriba).
- **Archivo adjunto amplío**: a diferencia de `Cotizacion`/factura de OC (ambas hardcodeadas a `application/pdf` en el `FileTypeValidator` del controller y en el `Content-Type`/nombre de la descarga), `PropuestasInversionController` acepta PDF, Word (`.doc`/`.docx`) e imagen (`jpeg`/`png`) vía un `FileTypeValidator` con regex, y la descarga usa el `mimeType`/nombre de archivo reales guardados en las columnas nuevas — no hardcodea nada. **Gotcha de test confirmado en esta sesión**: el `FileTypeValidator` de esta versión de Nest valida por **número mágico real** (paquete `file-type`, lee los bytes del archivo), no solo por el `Content-Type` que manda el cliente — un archivo `.docx`/`.png` de prueba con contenido falso (texto plano) es rechazado aunque el `Content-Type` del `curl -F` diga lo correcto; hace falta un archivo genuino (magic bytes reales) para que pase, igual que ya pasaba silenciosamente con el `application/pdf` de `Cotizacion` (un PDF real arranca con `%PDF`, sí tiene magic number válido).
- `ProyectosRepositorio` ganó `contarPropuestasInversionAsociadas()`, mismo patrón que `contarCotizacionesAsociadas()` — bloquea `DELETE /proyectos/:id` con 422 `PROYECTO_CON_PROPUESTAS_INVERSION_ASOCIADAS` si el proyecto tiene alguna propuesta cargada.
- `ACCIONES_AUDITORIA` ganó `CREAR_PROPUESTA_INVERSION`.
- Verificado end-to-end con los 4 usuarios de prueba: creación con PDF/Word/imagen genuinos, rechazo de tipo inválido, cálculo de honorarios, versionado (REEMPLAZADA automática), descarga con `Content-Type`/nombre reales, bloqueo de `DELETE`, y filtro de auditoría — todo confirmado contra el backend real, no solo `tsc`/`eslint`.

**Actualización 2026-09-11 (`PropuestaInversion` eliminada, IVA explícito en `Cotizacion`) — modelo vigente.** El usuario decidió sacar la Propuesta de Inversión por completo: la nueva tarjeta de costos del frontend calcula todo a partir de Cotizaciones de tarea y OC pagadas, sin necesitar una entidad comercial separada a nivel proyecto. Cambios reales (commit `b417138`, migración `20260911174559_eliminar_propuesta_inversion_y_agregar_iva_cotizacion`):
- Se borró `src/propuestas-inversion/` entero (controller, service, repositorio, DTOs, interfaz) y `PropuestasInversionModulo` de `app.module.ts`.
- `DROP TABLE propuestas_inversion` (con su FK a `proyectos`) y `Proyecto.costoSegManual` eliminado — ya no existe override manual de costo SEG ni el endpoint `POST /proyectos/:id/recalcular-costo-seg`.
- `Cotizacion` gana `ivaIncluido: Boolean @default(false)` (columna `iva_incluido`) — reemplaza al viejo `honorarios` como el dato que faltaba para calcular montos netos. `CrearCotizacionDto` lo acepta, `RespuestaCotizacionDto` lo devuelve.
- `ACCIONES_AUDITORIA` perdió `CREAR_PROPUESTA_INVERSION` (y las acciones de actualizar/eliminar propuesta si las había).
- **Cálculo de costo/ejecución sigue siendo 100% client-side** (no volvió el endpoint `avance-pago`, sigue la misma decisión de no implementarlo server-side) — ver `lib/proyectos/presentacion.ts` en `contexto-gestion-interna-frontend.md` para la fórmula vigente (neto de IVA, `TASA_IVA_URUGUAY = 0.22` fija).
- **Gotcha de despliegue real de este mismo cambio (2026-09-11 al 2026-09-14)**: esta migración quedó sin aplicar a mano en Railway durante 3 días — mismo patrón que el incidente del 21/08 descrito en "Comandos de Railway" más abajo. Esta vez se resolvió **sin** reactivar `prisma migrate deploy` en el `startCommand`: `railway ssh --service backend` seguido de `npx prisma migrate deploy` **dentro del contenedor ya corriendo** (usa el `DATABASE_URL` interno que el servicio ya tiene configurado, sin exponer nada públicamente ni arriesgar el proceso de arranque). Confirmado funcionando contra prod real. **Este es el método recomendado de acá en adelante** para aplicar migraciones pendientes, en vez de la alternativa de TCP proxy + `DATABASE_PUBLIC_URL` que sugería este documento (ese proyecto de Railway ni siquiera expone una `DATABASE_PUBLIC_URL`, ver más abajo).

### Flujo de aprobación completo

```
BORRADOR
  → PENDIENTE          (solicitante envía, notifica al encargado del sector)
  → EN_CONSULTA        (encargado tiene una duda, notifica al solicitante)
  → PENDIENTE          (solicitante responde, vuelve al encargado)
  → APROBADO           (encargado aprueba, notifica a Lore)
  → RECHAZADO          (encargado rechaza, notifica al solicitante)

APROBADO
  → PAGO_OBSERVADO     (Lore revisa el PDF y el monto no coincide, notifica al solicitante y encargado)
  → PAGADO             (Lore confirma el pago)
  → ANULADO            (en cualquier momento antes de PAGADO, con motivo)
```

### Factura adjunta
- El PDF de factura es **opcional** (decidido en Etapa 5: no todos los proyectos/OCs tienen archivo, sobre todo montos chicos)
- Se sube al momento de crear o después, vía `PATCH /ordenes-compra/:id/factura`
- Lore lo abre y controla visualmente contra el monto de la OC
- Si no coincide, cambia el estado a PAGO_OBSERVADO con una nota
- El PDF se almacena en Railway Volumes (mismo patrón que `mvp-control-de-equipos-seg`)
- Máximo 10MB por archivo
- Solo se aceptan archivos PDF

---

## Variables de entorno requeridas

```env
DATABASE_URL=
JWT_SECRET=
JWT_EXPIRACION=7d
AZURE_CLIENT_ID=
AZURE_CLIENT_SECRET=
AZURE_TENANT_ID=
EMAIL_REMITENTE=Notificaciones@segingenieria.com
EMAILS_EN_COPIA=
NODE_ENV=development
PORT=3000
RUTA_ALMACENAMIENTO=./almacenamiento-local
```

`EMAILS_EN_COPIA` (Etapa 8): lista de emails separados por coma que van en copia en **todas** las notificaciones de OC (Franco Rodríguez, Lorena Albornoz, Natalia Melonio, según la nota de cierre de la Etapa 6). Opcional — si queda vacío, no se agrega ninguna copia.

`RUTA_ALMACENAMIENTO` es el directorio base donde `RailwayVolumenAdaptador` (`src/almacenamiento/`) guarda archivos subidos (PDFs de cotización, y en Etapa 5 la factura de OC). En Railway apunta al path donde se monta el Volume; en desarrollo local es una carpeta del proyecto (gitignored). Si no se define, cae a `./almacenamiento-local` por defecto.

---

## Comandos de Railway

```bash
# Start command real en Railway (railway.json → deploy.startCommand):
npm run start:prod   # = node dist/src/main (ver gotcha de rootDir más abajo)

# Seeds (ejecutar contra DATABASE_PUBLIC_URL desde fuera de Railway):
DATABASE_URL=<public_url> npx tsx prisma/seed.ts
```

**Gotcha de build**: el `tsc`/`nest build` de este repo compila a `dist/src/main.js`, no `dist/main.js`, porque hay archivos `.ts` fuera de `src/` (`prisma.config.ts`, `prisma/seed.ts`) que fuerzan a TypeScript a inferir `rootDir` como la raíz del proyecto. `package.json`'s `start:prod` ya está ajustado a `node dist/src/main`.

**⚠️ Actualización 2026-10-02: las migraciones SÍ corren solas ahora** vía el `CMD` del Dockerfile (`sh -c "npx prisma migrate deploy && npm run start:prod"`) — ver la sección "Fase 2 OC→OP…" → "Deploy" al final del documento. Lo que sigue es el estado histórico previo, cuando había que aplicarlas a mano.

**(Histórico) `prisma migrate deploy` NO corre automáticamente en el boot** (a diferencia de lo que decía antes este documento) — contra el Postgres real de Railway (template `postgres-ssl`), algo en la cadena `npx prisma migrate deploy && npm run start:prod` impide que el server llegue a levantar. Se sacó del `startCommand`. **Cualquier migración nueva de Prisma hay que aplicarla a mano** contra producción.

**Método recomendado (verificado 2026-09-14, ver incidente de `PropuestaInversion` parte 2 abajo)**: `railway ssh --service backend` para entrar al contenedor ya corriendo, y ahí dentro `npx prisma migrate deploy` — usa el `DATABASE_URL` interno que el servicio backend ya tiene seteado, sin exponer la base públicamente ni tocar el `startCommand`. El Postgres de este proyecto (template `postgres-ssl`) **no expone una variable `DATABASE_PUBLIC_URL`** (confirmado con `railway variables --service Postgres`, solo trae `DATABASE_URL`/`PGHOST`/`PGPORT`/etc. internos) — la alternativa de "TCP proxy temporal apuntando a `DATABASE_PUBLIC_URL`" que sugería antes este documento no aplica tal cual a este proyecto salvo que se cree un TCP proxy público a mano (`railway tcp-proxy`) primero. La otra alternativa que sigue existiendo pero es la más riesgosa es reagregar `prisma migrate deploy &&` al `startCommand` por un solo deploy y revertir después — **no usar salvo último recurso**, ver el incidente real más abajo.

**Gotcha de entorno para `railway ssh keys add` en Windows con usuario con tilde** (ej. `Joaquín`): pasar la ruta de la clave pública con `-k <ruta>` falla con `Key not found` por un problema de encoding entre git-bash (MSYS) y el binario nativo de Railway al pasar caracteres acentuados como argumento. Solución: correr `railway ssh keys add` **sin argumentos** (auto-detección, sí encuentra la clave en `~/.ssh/` correctamente por dentro).

**`Host key verification failed` en `railway ssh` no interactivo — resuelto (2026-09-16).** La primera conexión SSH a un service de Railway desde un contexto sin TTY (ej. corrida por un agente) fallaba porque no hay forma de confirmar interactivamente el host key la primera vez. Se resuelve pre-aceptándolo a mano antes de la primera conexión: `railway ssh config --service <nombre> --dry-run` muestra el `HostName` real (`ssh.railway.com` en este proyecto), y `ssh-keyscan -H ssh.railway.com >> ~/.ssh/known_hosts` lo agrega a `known_hosts` sin prompt. Después de eso, `railway ssh --service <nombre> -- <comando>` (modo no interactivo, pasando el comando como argumento en vez de abrir una shell) funciona normal. Ya no hace falta el rodeo de la consola web de Railway para esto.

**Incidente real (2026-08-21) que confirma este riesgo y agrega evidencia nueva**: la migración de `PropuestaInversion` (creada el 2026-08-20, ver `20260820135933_agregar_propuesta_inversion_y_tarea_obligatoria`) nunca se había aplicado a mano a producción — quedó afuera del proceso manual que sí se había seguido para las migraciones anteriores (sector opcional, costo SEG, tipo de cambio). Resultado: `GET /proyectos/:id/propuestas-inversion` y cualquier pantalla que lo usara devolvían `500 ERROR_INTERNO` en producción (la tabla `propuestas_inversion` no existía — confirmado en los logs de Railway: Prisma `P2021`, `relation "public.propuestas_inversion" does not exist`). Reportado por el usuario como "en propuesta de inversión aparece un error inesperado".

Al reagregar `prisma migrate deploy &&` al `startCommand` para aplicar esa migración (el procedimiento que este mismo documento sugiere arriba), la migración se aplicó correctamente (confirmado en logs: "The following migration(s) have been applied") **pero el proceso murió en silencio justo después, sin llegar a imprimir ningún log de `NestFactory`** — mismo síntoma que describe esta sección, con un dato nuevo: no es que `migrate deploy` "quede colgado sin salir nunca", el comando **sí termina** (se ve su output completo) — el problema está *después*, en la transición hacia `npm run start:prod`, y el proceso termina con lo que Railway interpreta como salida exitosa (`status: Completed`, sin reintentos de `restartPolicyType: ON_FAILURE`, que solo dispara ante una salida no-cero). Producción quedó caída (502 en toda la API) hasta revertir el `startCommand` a solo `npm run start:prod`. La migración ya aplicada no se perdió al revertir. **La causa raíz de por qué la cadena `&&` mata el proceso sigue sin diagnosticarse** — queda como deuda para investigar con calma, sin usuarios activos, no en caliente contra producción.

**Incidente real, parte 2 (2026-09-11 al 2026-09-14) — mismo patrón, esta vez sin causar caída**: la migración `20260911174559_eliminar_propuesta_inversion_y_agregar_iva_cotizacion` (ver "Modelo de dominio" → "Avance de pago por proyecto") se pusheó a `main` el 11/09 y quedó sin aplicar a mano durante 3 días — producción devolvió `500 ERROR_INTERNO` en cualquier `GET .../cotizaciones` durante todo ese tiempo (confirmado con curl real: `relation`/columna `iva_incluido` no existía todavía en la base). Esta vez **no se tocó el `startCommand`** — se aplicó con `railway ssh --service backend` → `npx prisma migrate deploy` dentro del contenedor ya corriendo (ver método recomendado más arriba), sin ningún downtime adicional más allá de los 3 días que ya llevaba caído por la migración faltante. Confirmado con curl que producción volvió a `200` inmediatamente después.

**Builder**: Dockerfile propio (`Dockerfile` en la raíz del repo), no Nixpacks — Nixpacks no ofrecía una versión de Node suficientemente nueva para el mínimo de Prisma 7.9.1 (necesita 22.12+). La imagen es `node:22-slim` + `apt-get install openssl` (el motor de Prisma necesita OpenSSL, que la imagen slim no trae por defecto).

### Despliegue actual en producción (Railway)

Un solo proyecto Railway (`gestion-interna-seg`) con 3 servicios: `backend`, `frontend`, `Postgres` (template `postgres-ssl`).

| Servicio | URL |
|---|---|
| Backend | `https://backend-production-dc81.up.railway.app` |
| Frontend | `https://frontend-production-cbe52.up.railway.app` |

`NEXT_PUBLIC_API_URL` (frontend) y `FRONTEND_URL` (backend, usado para CORS) ya están cruzados correctamente entre sí. Ambos servicios tienen auto-deploy en push a `main` de su repo respectivo.

**Credenciales de prueba (mismos 4 usuarios que en local, ya seedeados en la base de Railway)** — contraseña `Cambiar123!` para todos:

| Rol | Email |
|---|---|
| ADMIN | `admin@segingenieria.com` |
| ENCARGADO | `encargado@segingenieria.com` |
| PAGOS | `pagos@segingenieria.com` |
| SOLICITANTE | `solicitante@segingenieria.com` |

**✅ RESUELTO (2026-10) — las notificaciones por mail YA están activas en producción.** Las variables `AZURE_*`/`EMAIL_REMITENTE`/`EMAILS_EN_COPIA` fueron seteadas en Railway y hoy salen mails reales (ver la sección "Fase 2 OC→OP…" → "Mails de notificación"). Lo que sigue es el estado histórico de cuándo estaban apagadas; se deja como referencia del setup de Azure.

**(Histórico) Pendiente — notificaciones por mail no están activas en producción todavía.** El código (`src/notificaciones/`) ya está completo y funciona contra Microsoft Graph (Outlook/365 real, no un mock) vía client credentials de una app de Azure AD, pero en Railway no están seteadas `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `EMAIL_REMITENTE` ni `EMAILS_EN_COPIA`. Sin esas variables, `CorreoService.enviar()` falla silenciosamente (try/catch que solo logea, a propósito no rompe la transición de estado que lo disparó) — hoy no sale ningún mail real. Para activarlo:
1. Alguien con acceso al admin de Azure AD/Microsoft 365 de la empresa tiene que registrar una app con permiso de **aplicación** `Mail.Send` (con consentimiento de admin) y elegir la casilla desde la que se manda.
2. Con tenant id / client id / client secret / casilla remitente, setear esas 4-5 variables en el servicio `backend` de Railway (`railway variable set --service backend ...`).
3. Una vez seteadas, no hace falta tocar código — el disparo ya está armado (cubre exactamente el caso de "el encargado comenta una OC pendiente → EN_CONSULTA → mail al solicitante" y "el solicitante responde → PENDIENTE → mail al encargado del sector", además de aprobar/rechazar/pagar/anular).

### Base de datos local para desarrollo

No se instala Postgres nativo en la máquina de desarrollo; se usa un contenedor Docker:

```bash
docker run -d --name seg-gestion-interna-postgres \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=gestion_interna \
  -p 5432:5432 postgres:16

# Si el contenedor ya existe pero está parado:
docker start seg-gestion-interna-postgres
```

Requiere Docker Desktop corriendo. El `.env` local ya apunta a `postgresql://postgres:postgres@localhost:5432/gestion_interna?schema=public`.

---

## Reglas para Claude Code

1. **Leer este archivo completo antes de escribir cualquier código**
2. **Un cambio a la vez** — nunca modificar más de lo que se pide en el prompt
3. **No tocar archivos fuera del scope del prompt** — si hay algo relacionado que parece necesitar cambio, mencionarlo pero no hacerlo
4. **Siempre verificar que compila** antes de considerar una tarea terminada (`npx tsc --noEmit`)
5. **Respetar la estructura de carpetas** definida en este documento
6. **Respetar los sufijos de archivo** — nunca crear `orden.service.ts`, siempre `ordenes-compra.service.ts`
7. **Nunca lógica en los controllers** — solo recibir, delegar al service, responder
8. **Nunca Prisma en los services** — solo a través del repositorio correspondiente
9. **Siempre DTOs con validación** (`class-validator`) en los endpoints que reciben datos
10. **Los eventos se emiten después de que la operación fue exitosa**, nunca antes
11. **Auditoría siempre en try/catch que no relanza** — un fallo de auditoría no debe romper la operación principal
12. **Español en todo** — si Claude Code introduce una variable en inglés, es un error
13. **Mostrar el código en el chat a medida que se escribe** — el usuario está aprendiendo a desarrollar con este proyecto. No alcanza con crear los archivos: hay que pegar el contenido relevante en la respuesta.
14. **Al cerrar cada etapa, antes de pasar a la siguiente, hacer preguntas de comprensión** sobre el flujo y las decisiones tomadas en esa etapa.

---

## Estado actual (actualizado 2026-08-03, cierre de Etapa 9)

Repo: `github.com/JoaquinKarawacki/seg-gestion-interna-backend`, rama `main`. Se commitea y pushea automáticamente al cerrar cada etapa verificada (tsc + lint + test OK).

- ✅ **Etapa 1 — Scaffolding**: completa. NestJS + Prisma 7 (cjs) + `PrismaModulo` + filtro global + pipe global.
- ✅ **Etapa 2 — Auth**: completa. Modelos `Usuario`, `Sector`, enum `RolUsuario` (ver nota de nombres en español arriba). `JwtStrategy`, `JwtGuardia`, `RolesGuardia`, decorador `@Roles`. Endpoints `POST /auth/login` y `GET /auth/perfil`. Seed (`prisma/seed.ts`, correr con `npm run seed`) crea un usuario por rol con contraseña `Cambiar123!`.
- ✅ **Etapa 3 — Catálogos base**: completa. Decisiones tomadas:
  - **`comun/interfaces/repositorio-base.interface.ts`**: `IRepositorioBase<T, TCrear = Record<string, unknown>, TActualizar = Record<string, unknown>>` — genérico de tres parámetros (no solo `T`) para que cada repositorio concreto tipe fuerte sus entradas de `crear`/`actualizar` en vez de recibir `object` suelto.
  - **`UsuariosModulo`** (completado, no solo el mínimo de Etapa 2): CRUD ADMIN-only (`GET/POST/PATCH/DELETE /usuarios`) + `PATCH /usuarios/mi-contrasena` (cualquier autenticado, cambia su propia contraseña vía `CambiarContrasenaDto`). `eliminar` es **baja lógica** (`activo = false`), nunca DELETE físico — evita romper relaciones futuras (OCs, comentarios) y preserva trazabilidad. El admin fija la contraseña al crear; el propio usuario la cambia después.
  - **`SectoresModulo`**: solo campo `nombre` (único). CRUD ADMIN-only. `eliminar` está **bloqueado explícitamente** (422, `SECTOR_CON_USUARIOS_ASIGNADOS`) si el sector tiene usuarios asignados — la FK real usa `ON DELETE SET NULL`, que dejaría huérfanos silenciosos si no se validara en el service.
  - **Campos de `Cliente`**: `nombre`, `rut` (único, obligatorio), `email` (opcional), `telefono` (opcional).
  - **Campos de `Proveedor`**: `nombre`, `rut` (único, obligatorio), `email` (opcional), `telefono` (opcional), `banco`, `tipoCuenta` (enum `TipoCuentaBancaria`: `CAJA_AHORRO` | `CUENTA_CORRIENTE`), `numeroCuenta` — estos tres últimos **siempre obligatorios**, incluso en el alta rápida desde el formulario de OC.
  - **Permisos `ClientesModulo`**: todos los endpoints (`GET/POST/PATCH/DELETE`) abiertos a cualquier autenticado — decisión revisada luego de construir Etapa 4, ver nota más abajo.
  - **Permisos `ProveedoresModulo`**: `GET` y `POST` abiertos a cualquier autenticado (alta on-the-fly). `PATCH`/`DELETE` siguen restringidos a `ADMIN`, `PAGOS`, `ENCARGADO` (no `SOLICITANTE`) — a diferencia de `Cliente`, acá no se revisó la restricción.
  - `eliminar` en `Cliente`/`Proveedor` es DELETE físico (no baja lógica, sin bloqueo por relaciones) porque hoy no tienen ninguna relación en el schema. Esto se **va a revisar en la Etapa 4/5** cuando `Proyecto`/`OrdenCompra` los referencien — ahí se decide el `onDelete` real y si corresponde un chequeo de negocio como el de `Sectores`.
- ✅ **Etapa 4 — Proyectos y cotizaciones**: completa. Decisiones tomadas:
  - **`Proyecto`**: solo `nombre` + `clienteId` (relación obligatoria a `Cliente`). Permisos: **todos los endpoints abiertos a cualquier autenticado** (ver nota abajo). `crear`/`actualizar` atrapan `P2003` (FK inválida) y devuelven 404 `CLIENTE_NO_ENCONTRADO` en vez de un error crudo de Prisma. `eliminar` está **bloqueado** (422, `PROYECTO_CON_COTIZACIONES_ASOCIADAS`) si tiene cotizaciones — a diferencia de `Cliente`/`Proveedor` en Etapa 3, acá la relación con `Cotización` es inmediata, no diferible.
  - **`Cotización` es versionada e inmutable**: no tiene `PATCH` ni `DELETE`. Un proyecto tiene una única cotización `ACTIVA` a la vez; crear una nueva (`POST /cotizaciones`, abierto a cualquier autenticado) marca automáticamente la anterior como `REEMPLAZADA` dentro de una `$transaction` (evita que queden dos `ACTIVA` simultáneas). Por eso `ICotizacionesRepositorio` **no extiende** `IRepositorioBase<T>` — el contrato genérico de CRUD no aplica a un modelo que es deliberadamente un historial, no una entidad editable.
  - **Nota sobre permisos (revisión posterior)**: originalmente `Proyecto`/`Cotización` habían quedado restringidos a `ADMIN`/`ENCARGADO` (vía una constante `ROLES_GESTION_*` pensada para poder sumar roles fácil). Se decidió después abrirlo a cualquier autenticado — igual que `Cliente` — y se sacaron esas constantes y los `@Roles(...)` de `crear`/`actualizar`/`eliminar` en los tres controllers. `Proveedor` quedó afuera de este cambio a propósito: sigue restringido en `PATCH`/`DELETE`.
  - **Campos de `Cotización`**: `proyectoId`, `proveedorId` (ambos obligatorios), `montoTotal` (`Decimal @db.Decimal(14,2)`, nunca `Float`, para evitar errores de redondeo binario en dinero), `moneda` (enum `Moneda`: `UYU` | `USD`), `estado` (enum `EstadoCotizacion`: `ACTIVA` | `REEMPLAZADA`), `archivoPdfRuta` (opcional — no todos los proyectos tienen PDF de respaldo, sobre todo montos chicos).
  - **`AlmacenamientoModulo`** (`src/almacenamiento/`): puerto `IAlmacenamiento` (`guardar`/`eliminar`/`leer`) + adaptador `RailwayVolumenAdaptador` que en el fondo es solo I/O a un directorio (`RUTA_ALMACENAMIENTO`) — en Railway ese directorio es el Volume montado, en desarrollo es una carpeta local (`./almacenamiento-local`, gitignored). Se construyó en esta etapa (adelantado de la Etapa 5) porque `Cotización` ya necesita subir PDF, y lo reutiliza `OrdenesCompraModulo` para la factura.
  - `POST /cotizaciones` recibe `multipart/form-data` (campos + archivo opcional vía `FileInterceptor('archivo')`). Validación de archivo con `ParseFilePipe` (`FileTypeValidator` solo PDF + `MaxFileSizeValidator` 10MB, `fileIsRequired: false`). Si falla la creación en la base después de guardar el archivo, el service revierte (borra) el archivo ya escrito para no dejar huérfanos en disco.
  - **Retrofit de Etapa 3**: `ClientesService.eliminar` y `ProveedoresService.eliminar` ahora también bloquean (422) si tienen `Proyecto`/`Cotización` asociados, respectivamente — es el mismo patrón de `Sectores`, aplicado porque la relación real recién aparece en esta etapa.
  - **Pendiente explícito para la Etapa 5**: `GET /proyectos/:id/avance-pago` (monto cotizado vs. pagado) no se implementa todavía porque depende de `OrdenesCompra` en estado `PAGADO`, que no existe hasta la próxima etapa.
- ✅ **Etapa 5 — Órdenes de compra (núcleo)**: completa. Se revisaron `OC Articulos.xlsm` y `OC Servicios.xlsm` (las planillas reales) antes de diseñar el schema — cambió varios supuestos del plan original:
  - **Sin Factory**: los dos Excel resultaron ser estructuralmente idénticos (mismas columnas, mismo formulario) — no hay variación real entre "servicio" y "artículo" que amerite un Factory con variantes. `tipo` (`TipoOC`: `ARTICULO` | `SERVICIO`) quedó como un campo descriptivo simple en `OrdenCompra`, igual que `rol` en `Usuario` — no cambia comportamiento ni estructura.
  - **Sin ítems detallados**: la planilla real usa un solo campo `concepto` (texto libre) y un `monto` total único por OC, no una tabla de líneas con cantidad/precio unitario como decía el plan original.
  - **Modelo `Tarea` nuevo** (no estaba planeado): un Proyecto tiene una cotización **general** (`tareaId = null`) y además puede dividirse en Tareas (Electricidad, Construcción, etc.), cada una con su propia cotización versionada independientemente — pueden convivir varias `ACTIVA` a la vez dentro del mismo proyecto, una por tarea. Ver "Modelo de dominio" más arriba.
  - **Campos nuevos descubiertos en el Excel real, agregados a `OrdenCompra`**: `formaPago` (enum `FormaPago`: `CONTADO_CONTRA_ENTREGA` | `TARJETA_CREDITO` | `DIFERIDO` | `GIRO_RED_COBRANZA` | `TRANSFERENCIA_BANCARIA`), `pagaIva`/`ivaIncluido` (booleanos independientes), `sectorId` (obligatorio — el sector que compra, determina a quién se le manda el mail de aprobación en el proceso manual actual).
  - **Retrofit de enums compartidos**: `Moneda` pasa a tener `EUR` además de `UYU`/`USD` (afecta también a `Cotización`, ya creada en Etapa 4). `TipoCuentaBancaria` (en `Proveedor`, Etapa 3) suma `EXTERIOR`.
  - **Diseño "derivar en vez de confiar"**: `OrdenCompra` guarda `clienteId`/`proyectoId`/`tareaId` para poder filtrar/reportar sin joins, pero **el cliente HTTP nunca los manda** — el service los deriva automáticamente navegando desde `cotizacionId` (si viene) hacia `Cotización.proyectoId`/`tareaId` y `Proyecto.clienteId`. Evita la clase entera de bugs de "IDs redundantes que no coinciden entre sí".
  - **Chain of Responsibility real** (`src/ordenes-compra/validaciones/`): dos eslabones con reglas de negocio genuinas (no solo "campo no vacío", eso ya lo hace el DTO):
    1. `ValidarProveedorCoincideCotizacionEslabon`: si hay `cotizacionId`, el `proveedorId` de la OC debe coincidir con el de esa cotización.
    2. `ValidarMontoNoExcedeCotizacionEslabon`: si hay `cotizacionId`, la suma de OCs ya cargadas contra ella (excluyendo `ANULADO`, y excluyéndose a sí misma en un `PATCH`) más el monto nuevo no puede superar `Cotizacion.montoTotal`.
  - **Número correlativo**: secuencia nativa de Postgres (`numero_orden_compra_seq`), no `autoincrement()` de Prisma. Como Prisma no puede generar el `CREATE SEQUENCE` desde el schema, la migración se generó con `--create-only` y se editó a mano para insertar esa línea antes del `CREATE TABLE`. Campo `numero` con `@default(dbgenerated("nextval('numero_orden_compra_seq')"))`.
  - **Factura opcional**: `POST /ordenes-compra` acepta `multipart/form-data` con factura opcional (mismo patrón que `Cotización`). Además hay `PATCH /ordenes-compra/:id/factura` para adjuntar/reemplazar después (borra el archivo viejo del disco si había uno), y `GET /ordenes-compra/:id/factura` / `GET /cotizaciones/:id/archivo` para descargar (usan `StreamableFile` de Nest). Si la creación falla después de guardar el archivo, se revierte (se borra) para no dejar huérfanos.
  - **Permisos**: todo abierto a cualquier autenticado (crear/editar/eliminar en `BORRADOR`), igual que `Cliente`/`Proyecto`/`Cotización`.
  - **Retrofit de eliminar() en cascada**: `Sectores`, `Clientes`, `Proveedores` y `Proyectos` ahora también bloquean (422) si tienen `OrdenCompra` asociadas. `Proyectos` además bloquea si tiene `Tarea` asociadas (relación que apareció recién en esta etapa). `Tareas` (nuevo) bloquea si tiene cotizaciones u OCs asociadas.
  - **Pendiente explícito para la Etapa 6**: `GET /proyectos/:id/avance-pago` sigue sin implementarse — aunque `OrdenCompra` ya existe, el campo `estado` recién se puede transicionar a `PAGADO` cuando se construya el motor de aprobación.
- ✅ **Etapa 6 — Motor de aprobación**: completa. Decisiones tomadas:
  - **Sin Strategy/Registry**: el plan original preveía un `RegistroAprobacion` para poder registrar distintos tipos de documento (OC, y a futuro rendición de gastos) con su propia estrategia de transiciones. Como rendición de gastos todavía no existe ni está diseñada, se simplificó — una tabla de transiciones (`TRANSICIONES_VALIDAS_OC: Record<EstadoOC, EstadoOC[]>`, en `src/ordenes-compra/aprobacion/transiciones-oc.ts`) definida directamente para OC, sin capa de indirección. Se agrega el Registry cuando el segundo tipo de documento exista de verdad — mismo criterio que ya se aplicó con el Factory de `TipoOC` en la Etapa 5.
  - **`HistorialEstadoOC`**: tabla de auditoría específica de transiciones de OC (estado anterior, estado nuevo, usuario que la hizo, motivo opcional, fecha). Se escribe atómicamente junto con el cambio de `estado` de la OC, dentro de un único `$transaction` en `OrdenesCompraRepositorio.cambiarEstado()` (mismo repositorio, no uno separado — la tabla de historial está fuertemente acoplada a `OrdenCompra`, no amerita su propio módulo).
  - **Endpoints de transición** (`OrdenesCompraAprobacionController`, comparte el prefijo `/ordenes-compra` con `OrdenesCompraController` pero es un controller separado — CRUD vs. flujo de aprobación quedan en archivos distintos):
    - `POST /ordenes-compra/:id/enviar` (BORRADOR→PENDIENTE) — cualquier autenticado
    - `POST /ordenes-compra/:id/aprobar` / `rechazar` (PENDIENTE→APROBADO/RECHAZADO) — `ENCARGADO`, y además debe ser del **mismo sector** que la OC (`usuario.sectorId === orden.sectorId`, chequeado en el service, no alcanza con el `@Roles` del guard). `rechazar` exige `motivo`.
    - `POST /ordenes-compra/:id/observar-pago` (APROBADO→PAGO_OBSERVADO, motivo obligatorio) y `confirmar-pago` (→PAGADO) — `PAGOS`
    - `POST /ordenes-compra/:id/resolver-observacion` (PAGO_OBSERVADO→APROBADO, motivo opcional) — `PAGOS`, endpoint nuevo que no estaba en el diagrama original (el diagrama no decía qué pasaba después de `PAGO_OBSERVADO`)
    - `POST /ordenes-compra/:id/anular` (cualquier estado antes de `PAGADO`→ANULADO, motivo obligatorio) — `ADMIN` sin restricción, o `ENCARGADO` también limitado a su sector
    - `GET /ordenes-compra/:id/historial` — cualquier autenticado
  - **`EN_CONSULTA` ↔ `PENDIENTE` ya están en la tabla de transiciones**, pero todavía no tienen un endpoint HTTP propio — se disparan desde el módulo de Comentarios (Etapa 7: crear un comentario pasa a `EN_CONSULTA`, responder vuelve a `PENDIENTE`), que va a llamar al mismo service.
  - **Retrofit de `AuthModulo`**: el JWT ahora lleva `sectorId` (ver nota en "Auth y roles" más arriba) — necesario para el chequeo de sector en `aprobar`/`rechazar`/`anular`.
  - **Nota para la Etapa 8 (Notificaciones)**: en el proceso real, además de a quien corresponda aprobar, siempre hay personas en copia en el mail (coincide con lo visto en la hoja "INSTRUCCIONES DE USO" del Excel: Franco Rodríguez, Lorena Albornoz, Natalia Melonio) — pendiente para cuando se construya ese módulo.
  - **Gotcha de migraciones con `dbgenerated()`**: se repitió el problema de la Etapa 5 con la secuencia de `numero` (ver sección "Prisma" más arriba, ahora con el procedimiento documentado paso a paso).
- ✅ **Etapa 7 — Comentarios**: completa. Decisiones tomadas:
  - **Retrofit necesario, descubierto al diseñar la etapa**: `OrdenCompra` no tenía ningún campo que identificara a quien la creó. Se agregó `solicitanteId` (obligatorio, `@relation` a `Usuario`), derivado automáticamente del usuario autenticado en `OrdenesCompraService.crear()` — igual criterio "derivar en vez de confiar" que ya se usaba para `clienteId`/`proyectoId`/`tareaId` en la Etapa 5. El cliente HTTP nunca lo manda. Esto obligó a que `OrdenesCompraController.crear()` empiece a leer `@Req()` (antes no lo necesitaba).
  - **`Comentario` es inmutable**: sin `PATCH`/`DELETE`, mismo criterio que `Cotización`/`HistorialEstadoOC` — es un hilo de conversación (historial), no una entidad editable. `IComentariosRepositorio` **no extiende** `IRepositorioBase<T>` por la misma razón que `ICotizacionesRepositorio` no lo hace.
  - **La transición automática de estado NO es "cualquier comentario cambia el estado"**: se dispara solo por combinación rol+estado, decidida explícitamente para evitar transiciones no deseadas (ej. un ADMIN opinando no debería mover el flujo de aprobación):
    - OC en `PENDIENTE` + comenta el `ENCARGADO` **del mismo sector** que la OC (`usuario.sectorId === orden.sectorId`, mismo chequeo que en `aprobar`/`rechazar` de la Etapa 6) → pasa a `EN_CONSULTA`.
    - OC en `EN_CONSULTA` + comenta **el solicitante** (por identidad: `usuario.id === orden.solicitanteId`, no por rol) → vuelve a `PENDIENTE`.
    - Cualquier otro comentario (un ADMIN, una segunda pregunta del mismo encargado antes de que respondan, etc.) queda en el hilo sin alterar el estado de la OC.
  - **Se puede comentar en cualquier estado de la OC** (útil para dudas post-aprobación, ej. Lore preguntando algo estando en `PAGO_OBSERVADO`). Solo los dos casos de arriba disparan la transición automática; el resto de los comentarios simplemente se guardan.
  - **Límite de módulo respetado**: `ComentariosModulo` importa `OrdenesCompraModulo` y usa únicamente lo que ese módulo exporta — no importa nada del `aprobacion/` interno directamente (esa carpeta no está exportada como archivos sueltos). Por eso `ComentariosService` compara `orden.estado` directamente contra `EstadoOC.PENDIENTE`/`EstadoOC.EN_CONSULTA` en vez de reusar `TRANSICIONES_VALIDAS_OC` (archivo interno de `ordenes-compra/aprobacion/`, nunca exportado). **Actualizado en la Etapa 8**: para escribir el cambio de estado, `ComentariosService` ya no llama a `cambiarEstado()` del repositorio directamente — ahora `OrdenesCompraModulo` también exporta la clase `OrdenesCompraAprobacionService`, y `ComentariosService` llama a sus métodos públicos `marcarEnConsulta()`/`responderConsulta()`. Sigue siendo comunicación solo por lo que el módulo exporta, ahora son dos cosas exportadas (el token del repositorio + ese service) en vez de una.
  - **Endpoints**: `POST /ordenes-compra/:id/comentarios` y `GET /ordenes-compra/:id/comentarios`, ambos abiertos a cualquier autenticado (igual criterio que el resto del sistema desde la Etapa 4). `ComentariosController` comparte el prefijo `/ordenes-compra` con `OrdenesCompraController` y `OrdenesCompraAprobacionController`, como controller separado (mismo patrón que la Etapa 6).
  - **Probado end-to-end manualmente** (login real + Postgres local): comentario de `ADMIN` en `PENDIENTE` no cambia el estado; comentario del `ENCARGADO` del sector correcto en `PENDIENTE` pasa a `EN_CONSULTA`; comentario del solicitante en `EN_CONSULTA` vuelve a `PENDIENTE`; el hilo lista los 3 comentarios en orden cronológico.
  - **Pendiente explícito para la Etapa 8 (Notificaciones)**: cada comentario nuevo debería notificar a la otra parte (mismo patrón "notifica a X" ya anotado para las transiciones de la Etapa 6) — no se implementó en esta etapa porque el módulo de notificaciones todavía no existe.
- ✅ **Etapa 8 — Notificaciones**: completa. Se revisó primero el repo hermano `mvp-control-de-equipos-seg` para no inventar el patrón (cliente Microsoft Graph vía client-credentials flow, fail-soft; un solo evento genérico emitido desde el service). Decisiones tomadas:
  - **Un solo punto de emisión del evento**: se agregaron los métodos públicos `marcarEnConsulta(id, usuario)` y `responderConsulta(id, usuario)` en `OrdenesCompraAprobacionService` (mismo shape que `enviar()`), y `ComentariosService` los usa en vez de llamar directo a `ordenesCompraRepositorio.cambiarEstado()`. Así **todas** las transiciones —tanto las de los endpoints de aprobación como las disparadas por comentarios— pasan por el mismo `ejecutarTransicion()` privado, que es el único lugar que emite el evento `EVENTOS.ORDEN_COMPRA_ESTADO_CAMBIADO` (`src/ordenes-compra/eventos/`). `OrdenesCompraModulo` ahora exporta también la clase `OrdenesCompraAprobacionService` (antes solo el token del repositorio).
  - **Un solo evento genérico, no uno por transición**: desviación deliberada del plan original de este documento (que preveía 5 archivos `.oyente.ts`, uno por tipo de transición) — se siguió el patrón real y ya probado del repo hermano (`equipo.estado.cambiado`): un evento con `estadoAnterior`/`estadoNuevo` en el payload, y un único oyente que ramifica internamente.
  - **`OrdenCompraEstadoCambiadoOyente`** (`src/notificaciones/oyentes/`): escucha el evento, resuelve destinatarios reales por tipo (`SOLICITANTE`, `ENCARGADO_SECTOR`, `ROL_PAGOS`) usando el nuevo `IUsuariosRepositorio.buscarActivosPorRol(rol, sectorId?)`, les suma la copia fija de `EMAILS_EN_COPIA` (variable de entorno, lista separada por comas — se aplica a **todas** las notificaciones de OC, no solo a las que van al encargado), deduplica y llama a `CorreoService.enviar(...)`.
  - **`plantillas-orden-compra.ts`**: mapea `estadoNuevo` (con un caso especial en `APROBADO`, que además mira `estadoAnterior` porque se llega desde `PENDIENTE` — notifica a `PAGOS` — o desde `PAGO_OBSERVADO` vía `resolverObservacion` — notifica a solicitante+encargado, mismo destinatario que el resto de transiciones sin destinatario definido en el diagrama original, `→PAGADO`/`→ANULADO`, decidido por consistencia) a destinatarios + asunto/cuerpo del mail.
  - **`CorreoService`** (`src/notificaciones/correo.service.ts`): mismo client-credentials flow que el repo hermano, pero usando `ConfigService` inyectado (no `process.env` directo, siguiendo la convención ya usada en `RailwayVolumenAdaptador`) para `AZURE_TENANT_ID`/`AZURE_CLIENT_ID`/`AZURE_CLIENT_SECRET`/`EMAIL_REMITENTE`. Si falla el envío, **loguea con `Logger.error` y no relanza** — un mail caído nunca rompe la operación que lo disparó.
  - **`NotificacionesModulo`** sin controllers ni exports: se conecta con el resto del sistema únicamente a través del evento (Observer), desacoplado a propósito — ningún otro módulo lo importa.
  - **"Notificación de próximo pago de compromiso"** (mencionada en el plan original, con `@nestjs/schedule`): **dejada explícitamente afuera de esta etapa**. No existe ningún campo de fecha de vencimiento en `OrdenCompra` ni `Cotización` que la respalde — construirla habría sido inventar un dato sin proceso real confirmado. `@nestjs/schedule` no se instaló. Si se retoma en el futuro, primero hay que definir y agregar ese campo (candidato: `fechaVencimientoPago` opcional en `OrdenCompra`) confirmando el proceso real con el usuario.
  - **Probado end-to-end manualmente** (login real + Postgres local, sin credenciales reales de Azure AD): se repitió el flujo de comentarios de la Etapa 7 y se confirmó en los logs que el oyente se disparó las 3 veces esperadas (enviar→PENDIENTE, comentario del encargado→EN_CONSULTA, respuesta del solicitante→PENDIENTE), intentó pedir el token de Azure, falló (esperado, `AZURE_TENANT_ID` vacío) y quedó logueado como error **sin romper ninguna respuesta HTTP** — confirma el comportamiento fail-soft.
  - **Pendiente para más adelante (no es de esta etapa)**: cargar `AZURE_CLIENT_ID`/`AZURE_CLIENT_SECRET`/`AZURE_TENANT_ID` reales (permiso `Mail.Send` en Azure AD) y `EMAILS_EN_COPIA` con los emails reales de Franco Rodríguez, Lorena Albornoz y Natalia Melonio, para poder probar el envío real.
- ✅ **Etapa 9 — Auditoría**: completa. Se revisó primero el repo hermano `mvp-control-de-equipos-seg` para no inventar el patrón. Decisiones tomadas:
  - **Sin decorator `@Auditable`**: desviación deliberada del plan original (que preveía un decorator envolviendo los métodos del service, ver sección "Decorator — Auditoría automática" más arriba). Un decorator de método TypeScript se aplica sobre el prototipo de la clase, **antes** de que exista la instancia con las dependencias inyectadas por Nest — no hay forma limpia de que alcance una instancia de `AuditoriaService` sin un registro estático global, que rompe el patrón de DI. El repo hermano tenía el mismo decorator en su plan en papel, pero en la implementación real tampoco existe: cada service llama explícitamente `await this.auditoriaService.registrar({...})` justo después de que la escritura tuvo éxito. Se siguió ese patrón real y probado, mismo criterio que ya se usó para desviarse del plan en la Etapa 6 (sin Strategy/Registry) y la Etapa 8 (un solo evento genérico, no 5 oyentes).
  - **Alcance: todas las escrituras del sistema**, no solo lo crítico de OC — se audita crear/actualizar/eliminar en `Usuarios`, `Sectores`, `Proveedores`, `Clientes`, `Proyectos`, `Tareas`, `Cotizaciones` (solo `crear`, es inmutable), `OrdenesCompra` (crear/actualizar/eliminar/adjuntar factura), las 9 transiciones de `OrdenesCompraAprobacionService` y `crear` de `Comentarios`. Retrofit grande: hubo que agregar `@Req()` a varios controllers que antes no lo necesitaban (`usuarios`, `sectores`, `proveedores`, `clientes`, `proyectos`, `tareas`, `cotizaciones`, `ordenes-compra`) para poder pasar el `UsuarioAutenticado` hasta el service.
  - **Modelo `Auditoria`**: a diferencia del hermano (que usa `usuarioId` nullable sin relación FK, más `usuarioEmail` como snapshot), aquí `usuarioId` es **obligatorio con relación FK** a `Usuario` — en este sistema toda escritura pasa por `JwtGuardia`, siempre hay un usuario autenticado, no hace falta nullable. Se mantiene `usuarioEmail` como snapshot igual que el hermano, porque `PATCH /usuarios/:id` puede cambiar el email después y el registro de auditoría debe reflejar el email tal como era en el momento de la acción, no el actual. Sin `PATCH`/`DELETE` (es un log de auditoría, inmutable) — `IAuditoriaRepositorio` no extiende `IRepositorioBase<T>`, mismo criterio que `Comentario`/`Cotizacion`/`HistorialEstadoOC`.
  - **`AuditoriaModulo` es `@Global()`**: mismo criterio que `PrismaModulo` — como casi todos los módulos de escritura necesitan `AuditoriaService`, se declaró global para no tener que agregar el módulo al `imports` de cada uno.
  - **`ACCIONES_AUDITORIA`**: constante única con todas las acciones auditables (evita strings sueltos con typos), en `src/auditoria/acciones-auditoria.constantes.ts`.
  - **`GET /auditoria`**: solo `ADMIN` (definido así desde el plan original, a diferencia del hermano que lo deja abierto a cualquier autenticado), con filtros opcionales por query params (`accion`, `entidad`, `usuarioEmail`), mismo envoltorio `{datos, total, pagina, porPagina}` que el resto de los listados (sin paginación real todavía).
  - **La auditoría nunca rompe la operación que la dispara**: `AuditoriaService.registrar()` tiene su propio `try/catch` que solo loguea con `Logger.error` y nunca relanza — mismo patrón fail-soft que `CorreoService` en la Etapa 8.
  - **Gotcha nuevo de migraciones**: `npx prisma migrate dev` quedó bloqueado con `The migration <etapa7> was modified after it was applied` — consecuencia de haber editado a mano esa migración después de aplicada, en la Etapa 7. La migración de esta etapa se generó sin pasar por `migrate dev`: `npx prisma migrate diff --from-config-datasource prisma.config.ts --to-schema prisma/schema.prisma --script` para obtener el SQL (recortando las líneas espurias de la secuencia `numero_orden_compra_seq`, mismo gotcha ya documentado), y se aplicó con `npx prisma migrate deploy` (que no hace la validación de historial que sí hace `migrate dev`). **Si se necesita volver a generar una migración nueva más adelante, usar este mismo camino** (`migrate diff` + `migrate deploy`) en vez de `migrate dev`, que seguirá bloqueado mientras no se corrija el checksum de la migración de Etapa 7 en `_prisma_migrations`.
  - **Probado end-to-end manualmente** (login real + Postgres local): flujo completo solicitante→enviar→comentario del encargado (a `EN_CONSULTA`)→intento de aprobar fallido (409, correctamente **sin** registro de auditoría, confirma que solo se audita después de éxito)→respuesta del solicitante (a `PENDIENTE`)→aprobar. Los 7 registros esperados aparecieron en orden en `GET /auditoria?entidad=OrdenCompra`. Se confirmó también que `SOLICITANTE` recibe 403 al intentar `GET /auditoria`.

---

## Auditoría de QA y arquitectura (post-Etapa 9, 2026-08-03)

Pase de revisión independiente (no una etapa nueva de funcionalidad) hecho con dos agentes en paralelo: uno de QA haciendo pruebas dinámicas contra el servidor real + revisión estática, otro haciendo una revisión de arquitectura senior sobre todo el código y este documento. Los hallazgos críticos e importantes fueron verificados manualmente en el código antes de quedar acá — no son solo la palabra del agente. Instalado también el paquete de skills `superpowers` (`github.com/obra/superpowers`) como referencia de proceso de QA/revisión, clonado en `.agents/vendor/superpowers/` y enlazado en `.claude/skills/`.

### Bugs confirmados — pendientes de arreglo

**Crítico:**
1. ~~**Un usuario dado de baja lógica conserva acceso completo con su JWT viejo hasta que expire (hasta 7 días, `JWT_EXPIRACION`).** `JwtStrategy.validate()` (`src/auth/jwt.estrategia.ts:18`) solo decodifica el payload del token, nunca consulta la base para chequear `activo`.~~ — **descartado, no se va a arreglar (decisión explícita del usuario, reconfirmada 2026-08-21)**: SEG Ingeniería es una empresa chica (~35 empleados que se conocen entre sí, sin usuarios externos ni maliciosos esperados). El escenario de riesgo es un ex-empleado dado de baja abusando de un token viejo durante hasta 7 días — se considera un riesgo teórico, no uno real a mitigar en este contexto. Queda documentado acá para que no se vuelva a levantar como pendiente en una futura revisión; solo reabrir si cambia el contexto (empresa crece, se agregan usuarios externos, etc.).

**Importante:**
2. **`OrdenesCompraService.actualizar()`/`eliminar()` no verifican `orden.estado === BORRADOR`**, contradiciendo lo ya documentado en Etapa 5 ("editar/eliminar en BORRADOR"). Confirmado en vivo: se pudo `PATCH` el `concepto` de una OC ya `PAGADA` sin ningún bloqueo. Sumado al punto siguiente, esto significa que hoy el control de quién puede tocar una OC depende del frontend, no del backend.
3. **`OrdenesCompraController` no tiene ningún chequeo de pertenencia** (el solicitante dueño, o un rol que justifique ver/editar todas) en `GET`/`PATCH`/`DELETE` — cualquier autenticado ve y puede intentar modificar OCs de cualquier sector. Mismo patrón que ya usa `validarEncargadoDelSector` en el service de aprobación, pero nunca se replicó en el CRUD normal de OC.
4. **`crear`/`actualizar`/`eliminar` de `OrdenCompra` no atrapan `P2003`** (FK inválida) como sí lo hacen `ProyectosService`/`CotizacionesService` — dan 500 `ERROR_INTERNO` en vez de 404, en un camino de uso normal (ej. `sectorId` con formato válido pero inexistente). Peor: `DELETE` sobre cualquier OC que ya tenga una fila en `HistorialEstadoOC` (o sea, cualquiera que salió de `BORRADOR`) falla con 500 por la FK `ON DELETE RESTRICT` en vez de un 409/422 limpio.
5. ~~**`POST /cotizaciones` no valida que `tareaId` pertenezca al `proyectoId` enviado** — se puede crear una cotización con `proyectoId` de un proyecto y `tareaId` de una tarea de otro proyecto distinto, corrompiendo la jerarquía Cliente→Proyecto→Tarea documentada en "Modelo de dominio".~~ — **resuelto (2026-08-21)**: `CotizacionesService.crear()` ahora llama a `validarTareaPerteneceAlProyecto()` (nuevo método privado) antes de crear, que busca la `Tarea` por `tareaId` (vía `TAREAS_REPOSITORIO`, inyectado ahora en `CotizacionesModulo` importando `TareasModulo`) y rechaza con `422 TAREA_NO_PERTENECE_AL_PROYECTO` si `tarea.proyectoId !== dto.proyectoId`. Mismo patrón/estilo que `ValidarProveedorCoincideCotizacionEslabon` de OC (`UnprocessableEntityException` con código `X_NO_COINCIDE_CON_Y`). Si la tarea no existe directamente, sigue cayendo en el manejo de `P2003` ya existente (404), sin duplicar esa lógica.
6. ~~**`OrdenCompraEstadoCambiadoOyente.cuandoCambiaEstadoOrdenCompra`** (`src/notificaciones/oyentes/`) solo es fail-soft en el envío del mail (`CorreoService.enviar()`) — la resolución de destinatarios (consultas a `UsuariosRepositorio`) no tiene su propio `try/catch`. Como el evento se emite con `emit()` (no `emitAsync()`) y no hay handler global de `unhandledRejection` en `main.ts`, un fallo ahí podría tumbar el proceso completo, no solo esa notificación — contradice el criterio fail-soft que el resto del sistema sí respeta.~~ — **resuelto (2026-08-21)**: todo el cuerpo de `cuandoCambiaEstadoOrdenCompra()` (resolución de destinatarios + envío) quedó envuelto en un único `try/catch` que loguea y no relanza, extendiendo el fail-soft que antes solo cubría `CorreoService.enviar()` a la resolución de destinatarios también.

**Menor/cosmético:**
7. `ParseFilePipe` (subida de factura/PDF) devuelve el mensaje de `FileTypeValidator` aunque el fallo real sea de tamaño (`MaxFileSizeValidator`) — confuso para debugging, es comportamiento del propio Nest al combinar validators.
8. ~~`GET /proyectos/:id/avance-pago`, descrito en presente en la sección "Modelo de dominio" de este documento, **nunca se implementó**~~ — **resuelto por otro camino (2026-08-20, rediseñado 2026-09-11)**: la necesidad de negocio (monto cotizado vs. pagado, avance) quedó cubierta por la tarjeta **"Costos y ejecución"** de `/proyectos/[id]` (frontend), que calcula todo 100% client-side en `lib/proyectos/presentacion.ts` (`calcularResumenCostos`/`calcularDesglosePorTarea`) reusando los listados de cotizaciones/OC que la pantalla ya trae, sin este endpoint (la tarjeta se llamó "Comprometido" y después "Costos y rentabilidad" en versiones anteriores — nombre y campos vigentes desde 2026-09-11 tras eliminar `PropuestaInversion`). Se decide **no implementarlo por ahora** — se deja esta nota como referencia si en el futuro hiciera falta el cálculo server-side (ej. otro cliente además de este frontend, o necesidad de mayor precisión/consistencia que un cálculo hecho en el navegador no puede garantizar).

### Confirmado como correcto (cobertura exhaustiva, sin hallazgos)

Probado en vivo con casos límite reales (no solo happy path): derivación server-side de `solicitanteId`/`clienteId`/`proyectoId`/`tareaId` (rechaza con 400 si el cliente intenta mandarlos, gracias a `whitelist`/`forbidNonWhitelisted` del `ValidacionPipe` global), la tabla completa de transiciones válidas/inválidas de OC, las validaciones de monto/proveedor contra cotización (incluidos límites exactos con decimales, sin errores de redondeo binario), autorización por sector en aprobar/rechazar/anular, la transición automática de Comentarios (las combinaciones exactas rol+estado y solo esas), toda la auditoría de la Etapa 9 (registros correctos, nada se audita en operaciones fallidas, `GET /auditoria` es ADMIN-only), baja lógica de `Usuario` vs. baja física de `Cliente`/`Proveedor`, y ausencia total de `toISOString()` en construcción de fechas (la regla de UTC-3 de este mismo documento se respeta).

### Revisión de arquitectura senior — fortalezas señaladas

"Derivar en vez de confiar" bien resuelto; repositorios que no extienden `IRepositorioBase<T>` para entidades inmutables (`Cotizacion`/`Comentario`/`HistorialEstadoOC`/`Auditoria`) es la decisión correcta, no algo a "unificar"; un único punto de emisión de eventos (`ejecutarTransicion()`); las tres desviaciones deliberadas del plan (sin Strategy/Registry en Etapa 6, un evento genérico en vez de 5 oyentes en Etapa 8, sin decorator `@Auditable` en Etapa 9) fueron la decisión madura, no un atajo; cero Prisma fuera de repositorios en todo el proyecto; `ValidacionPipe` global bloquea mass assignment por diseño; dinero manejado con `Decimal(14,2)` en todo lado, nunca `Float`.

### Riesgos operacionales/de producción señalados (no son bugs de comportamiento, son huecos)

- **Sin CORS configurado** (`main.ts` no llama `enableCors()`) — va a bloquear al frontend Next.js separado.
- **Sin rate limiting en `/auth/login`** — vulnerable a fuerza bruta.
- ~~**El parche de migraciones de esta etapa (`migrate diff` + `migrate deploy` a mano) es deuda, no solución permanente** — `migrate dev` sigue bloqueado indefinidamente por el checksum de la migración de Etapa 7.~~ — **resuelto (2026-08-20)**: se corrigió a mano el checksum de la migración de Etapa 7 en `_prisma_migrations` (el archivo en disco no coincidía con el que quedó registrado como aplicado con éxito — confirmado sin drift real contra la base, `prisma migrate status` ya venía limpio). `migrate dev` funciona normal de nuevo. También se resolvió el gotcha de `numero` de OC (ver sección "Prisma" más arriba) — de ahora en más las migraciones nuevas se pueden generar con el flujo estándar (`migrate dev`), sin el atajo manual `migrate diff` + `migrate deploy`.
- **Cero tests automatizados** sobre el motor de aprobación — si hay que priorizar con tiempo limitado: (1) tabla de transiciones válidas/inválidas, (2) `validarEncargadoDelSector`/guards de rol, (3) los eslabones de validación de monto/proveedor, (4) un e2e del flujo completo enviar→consulta→responder→aprobar→pagar.
- Condición de carrera de baja probabilidad en `ValidarMontoNoExcedeCotizacionEslabon` (lee-calcula-compara sin transacción/lock — dos OCs creadas casi simultáneamente contra la misma cotización podrían ambas pasar la validación).
- Sin health check real que verifique conexión a la base, sin índices en `Auditoria` (agregar cuando el volumen lo justifique), sin CI, sin `enableShutdownHooks()`, sin estrategia de backup de la base documentada.

**Antes de arrancar la Etapa 10 (seed real + deploy), priorizar arreglar los puntos 1-4 de "Bugs confirmados"** — son los que definen si el control de acceso real está en el backend o depende de que el frontend no muestre ciertos botones.

### Fixes aplicados post-auditoría (2026-08-17)

Se arreglaron los puntos 2, 3 y 4 de "Bugs confirmados". El punto 1 (JWT de usuario dado de baja sigue vigente hasta que expira) se decidió **no arreglarlo**: es una empresa chica donde todos se conocen, el escenario de un ex-usuario abusando de un token viejo durante hasta 7 días no se considera un riesgo real a mitigar ahora.

- **Punto 2 (editar/eliminar fuera de `BORRADOR`)**: `OrdenesCompraService.actualizar()`/`eliminar()` ahora llaman a `validarEsBorrador()`, que tira `ConflictException` (409, `ORDEN_COMPRA_NO_ES_BORRADOR`) si `orden.estado !== BORRADOR`.
- **Punto 3 (pertenencia)**: se agregó `validarPertenencia()` en `OrdenesCompraService`, usada en `actualizar()`/`eliminar()` (no en `GET`, que se decidió dejar abierto a cualquier autenticado, mismo criterio ya documentado para `Cliente`/`Proyecto`/`Cotización`). Puede editar/eliminar una OC en `BORRADOR`: el solicitante que la creó, cualquier usuario de su mismo sector (`usuario.sectorId === orden.sectorId`), o `ADMIN`. Decisión tomada con el usuario: se prefirió "mismo sector" en vez de "solo el dueño" para permitir que un compañero del sector complete un borrador cargado por otro. Tira `ForbiddenException` (403, `SIN_PERMISO_SOBRE_ORDEN_COMPRA`) si no se cumple ninguna condición.
- **Punto 4 (FK inválida y `DELETE` roto por historial)**:
  - `crear()`/`actualizar()` ahora envuelven la escritura en `ejecutarOMapearReferenciaInvalida()` (mismo patrón que `ProyectosService`/`CotizacionesService`), que atrapa `P2003` y devuelve 404 `PROVEEDOR_O_SECTOR_NO_ENCONTRADO` en vez de 500 — cubre `sectorId`/`proveedorId`, los únicos FKs de `OrdenCompra` que llegan directo del cliente sin haber sido ya validados (`cotizacionId` ya se valida en `derivarJerarquia`, y `solicitanteId`/`clienteId`/`proyectoId`/`tareaId` se derivan server-side).
  - El `DELETE` roto por la FK `ON DELETE RESTRICT` de `HistorialEstadoOC` quedó resuelto como efecto secundario del punto 2: como toda fila de `HistorialEstadoOC` se crea al salir de `BORRADOR` (`cambiarEstado()`), y ahora `eliminar()` exige `estado === BORRADOR`, nunca puede existir una fila de historial para una OC eliminable.
  - Se encontró un segundo camino de 500 no listado explícitamente en la auditoría: `Comentario` sí se puede crear en cualquier estado, incluido `BORRADOR` (`ComentariosService` no restringe por estado), así que una OC en `BORRADOR` con comentarios también rompía el `DELETE` por la misma razón (`ON DELETE RESTRICT`). Se agregó `contarComentariosAsociados()` a `IOrdenesCompraRepositorio`/`OrdenesCompraRepositorio` (mismo patrón de conteo cross-módulo que ya usa `ProyectosRepositorio` contra `Cotizacion`/`Tarea`/`OrdenCompra`), y `eliminar()` bloquea con `UnprocessableEntityException` (422, `ORDEN_COMPRA_CON_COMENTARIOS_ASOCIADOS`) si hay comentarios cargados.
- Verificado: `tsc --noEmit`, `eslint` y `jest` sin errores sobre los archivos tocados (`ordenes-compra.service.ts`, `ordenes-compra.repositorio.ts`, `interfaces/ordenes-compra-repositorio.interface.ts`). No se agregaron tests nuevos — sigue pendiente la deuda de "cero tests automatizados" ya señalada en la auditoría.

### Testing exhaustivo end-to-end (2026-08-20/21)

Pase de testing completo pedido por el usuario ("probá absolutamente todo"), con el criterio explícito de ignorar bugs que requieran un usuario malicioso o con conocimientos técnicos (software interno, 35 personas que se conocen). Claude in Chrome no conectó (mismo problema de siempre, ver `gestion-interna-frontend`) — todo se hizo con ~108 aserciones reales de API (script Node con `fetch` nativo, sin dependencias, logueando los 4 roles de prueba contra el backend local) más lectura de código. Cobertura: catálogos y sus reglas de unicidad/bloqueo de borrado, jerarquía Cliente→Proyecto→Tarea→Cotización, Propuesta de Inversión (cálculo de honorarios, validaciones de rango), ciclo de vida completo de una OC con las 7 transiciones y los permisos por rol/sector (incluidos los negativos: rol equivocado, sector equivocado, estado equivocado), comentarios disparando `EN_CONSULTA`/`PENDIENTE` exactamente en las combinaciones documentadas, auditoría (filtros + paginación real), tipos de cambio, monedas UYU/USD/EUR, montos borde (cero/negativo), archivos reales (PDF con magic number válido, adjuntar/reemplazar factura, rechazo de PDF falso), y manejo de FK inválida (`P2003`). **Resultado: todo el comportamiento coincidió con lo documentado, no se encontró ningún bug nuevo en el backend.**

Confirmado releyendo el código (no solo la palabra del audit anterior) que los puntos **5 y 6** de "Bugs confirmados" seguían sin arreglar en ese momento, sin cambios desde el audit original — **ambos resueltos el 2026-08-21, ver el detalle en esa sección**:
- Punto 5 (`POST /cotizaciones` no valida que `tareaId` pertenezca a `proyectoId`): reproducido con `curl`/API directa (201 en vez de un rechazo). No era explotable por la UI real — `ModalCotizacion.tsx` del frontend solo ofrece tareas ya scopeadas al proyecto actual, así que ningún usuario normal podía armar esta combinación sin llamar la API a mano. Igual se decidió arreglarlo en el backend, no dejarlo solo cubierto por la UI.
- Punto 6 (`OrdenCompraEstadoCambiadoOyente.resolverEmails`/`buscarUsuariosPorTipo` sin `try/catch` propio): confirmado en el código de ese momento (`src/notificaciones/oyentes/orden-compra-estado-cambiado.oyente.ts`), sin cambios hasta el fix.

**Hallazgo nuevo (infraestructura de testing, no de negocio):** `npm run test:e2e` (`test/app.e2e-spec.ts`) **no llega a bootear la aplicación** — falla con `MODULE_NOT_FOUND` al importar `AppModule`→`PrismaModulo`→el cliente Prisma generado (`generated/prisma/client.ts`), porque ese cliente usa imports internos con extensión `.js` explícita (convención `moduleResolution: "nodenext"`, ver sección "Prisma" más arriba) y `ts-jest` (configurado en `package.json`, sin `moduleNameMapper` para esa sustitución de extensión) no los resuelve — mismo gotcha ya documentado para `ts-node` vs `tsx` en scripts sueltos, pero nunca se había verificado que también rompe el harness de e2e. `npm test` (unit, `rootDir: "src"`) sí corre, pero solo hay un `.spec.ts` en todo el repo (el scaffold default de Nest bajo `test/`, que además está roto por lo mismo) — la deuda "cero tests automatizados" señalada en el audit es, en la práctica, "cero tests automatizados y el harness de e2e no arranca". Si se decide pagar esa deuda (prioridad ya sugerida en el audit: transiciones, `validarEncargadoDelSector`, eslabones de validación, e2e del flujo completo), hay que resolver primero este bloqueo de configuración (agregar un `moduleNameMapper` en la config de Jest que mapee `(\\.{1,2}/.*)\\.js$` → `$1`, patrón estándar para proyectos ESM/NodeNext bajo ts-jest).

**Hallazgo menor (cosmético):** `eslint` sobre `src/**` reporta 6 errores, todos de `prettier/prettier` (wrap de argumentos multilínea), sin ningún error de lógica — en `auditoria.controller.ts`, `ordenes-compra.controller.ts`, `tipos-cambio.repositorio.ts`, `tipos-cambio.service.ts`. Corregibles con `npx eslint --fix`, no se tocaron porque no se pidió.

**Nota de sincronización de este documento:** `GET /ordenes-compra` también tiene paginación real (`pagina`/`porPagina`, default 50/máx 200, igual patrón que `/auditoria` documentado en la sección de Fase 4 del contexto del frontend) — no estaba mencionado en este documento como si solo aplicara a Auditoría. El frontend ya lo maneja bien (`useOrdenesCompraPaginadas`, mismo patrón "Cargar más" que Auditoría), así que no es un bug, solo un gap de documentación que quedaba pendiente de corregir acá.

---

## Etapa 10 — Seed de datos reales (en curso)

**10a) Catálogos reales (2026-09-14, commit `d13de8f`+siguientes).** Se importaron clientes/proveedores/sectores/usuarios reales desde un Excel del historial de SEG: `prisma/datos-reales/{clientes,proveedores,sectores,usuarios}.json` + `prisma/importar-datos-reales.ts` (script standalone con `PrismaClient`+`PrismaPg`, `upsert` por `rut`/`email`, sin pasar por Nest/HTTP — no dispara eventos, notificaciones ni auditoría). Contraseña inicial de los usuarios nuevos: `Cambiar123!`. Se cargaron 503 clientes y 99 proveedores reales (con `banco`/`tipoCuenta`/`numeroCuenta` reales — **dato sensible en texto plano en el repo**, tenerlo presente si el repo cambia de visibilidad). `prisma/limpiar-datos-demo.ts` (mismo día) borró el dataset de demo/QA que había hasta entonces (proyectos "Edificio Torres del Puerto"/"Golf"/"Puerto", cliente "Constructora Bulevar SRL", 2 proveedores de prueba) — identificado por IDs fijos a propósito, no por nombre, para no arriesgar borrar datos reales por coincidencia.

**10b) Primer lote de datos transaccionales reales (2026-09-16).** Hasta este punto no existía ningún `Proyecto`/`Tarea`/`Cotizacion`/`OrdenCompra` real en la base. Se cargó el primer lote desde `Resumen_Proyectos_Osmosis_y_Bombas_de_Calor.xlsx` (carpeta padre `gestion-interna-seg/`, no versionado): 7 Proyectos (Osmosis×{CAMDEL,SOFITEL,UAM}, Bombas de Calor×{BSE,CAMDEL,COMTA,SOFITEL}), 14 Tareas (una por ítem de compra/Ref del Excel — nunca se agrupó más de un Ref bajo la misma Tarea, porque solo puede haber una Cotización `ACTIVA` por Tarea a la vez), 14 Cotizaciones (una por Tarea, `ivaIncluido: true`) y 30 OrdenCompra creadas **directamente en estado `PAGADO`** (una por pago real registrado, con su fila de `HistorialEstadoOC` fechada con la fecha real del pago) — no se simuló el flujo completo enviar→aprobar→confirmar-pago, es carga histórica. Total cargado: `2.330.542,52`, verificado exacto contra la hoja "Detalle de Pagos" del Excel antes de escribir nada.

Detalle relevante para no repetir el análisis:
- **La hoja "Resumen" del Excel tiene datos desactualizados** (Pagado/Saldo de CAMDEL y COMTA de "Bombas de Calor" no coinciden con la hoja de detalle ni con "Detalle de Pagos", que sí cuadran entre sí al centavo) — **no se usó como fuente de montos**, solo su columna Moneda (consistente) para saber qué iba en UYU vs. USD.
- **SOFITEL y UAM son clientes nuevos** que no existían en los datos reales de 10a — se crearon con RUT provisorio (`PENDIENTE-SOFITEL`/`PENDIENTE-UAM`, decisión del usuario) porque el Excel no trae RUT y es campo obligatorio/único. **Pendiente: reemplazar por el RUT real cuando se consiga.**
- Decisiones tomadas con el usuario para completar campos que el Excel no trae: `sectorId` = **AE** en Proyecto y en cada OrdenCompra; `solicitanteId` = usuario ADMIN (Joaquín Karawacki) en todas las OC; `formaPago` = `TRANSFERENCIA_BANCARIA` (asunción, no viene en el Excel, es solo descriptivo y no afecta ningún cálculo).
- `OS-SOFITEL-2` ("NAPA SOFITEL") se modeló como una segunda Tarea dentro del Proyecto "Osmosis" de SOFITEL (no como proyecto aparte), siguiendo el agrupamiento real de la hoja de detalle en vez de la fila suelta "NAPA" de la hoja Resumen.
- Tareas/Cotizaciones sin ningún pago registrado (`BC-CAMDEL-2`, nota de crédito de CIR todavía no emitida) **no generan ninguna OrdenCompra** — el saldo pendiente queda reflejado solo por la diferencia entre `Cotizacion.montoTotal` y la suma de OC, que es exactamente cómo la tarjeta "Costos y ejecución" del frontend ya calcula Costo SEG vs. Ejecución.
- Como `ivaIncluido: true` en todo lo cargado, la tarjeta "Costos y ejecución" va a mostrar estos montos **netos de IVA** (÷1.22), no los totales "IVA inc." tal cual figuran en el Excel — comportamiento normal ya vigente de `calcularResumenCostos`, no un bug de la carga.
- Scripts nuevos: `prisma/datos-reales/proyectos-osmosis-bombas-calor.json` (dataset ya transformado y validado) + `prisma/importar-proyectos-osmosis-bombas-calor.ts` (mismo patrón que 10a: resuelve clientes/proveedores por `rut`, guards de idempotencia por nombre antes de crear Proyecto/Tarea/Cotización, cada OC+historial en su propia `$transaction`) + `prisma/verificar-importacion-osmosis-bombas-calor.ts` (solo lectura, recalcula y compara contra el dataset; escrito pero **todavía no commiteado/corrido**, queda disponible si hace falta re-chequear algo puntual).
- Corrido directo contra producción vía `railway ssh --service backend -- npx tsx prisma/importar-proyectos-osmosis-bombas-calor.ts` (sin pasar primero por local — Docker Desktop no estaba levantado en esa sesión). Confirmado visualmente por el usuario en el sistema real.
- **Pendientes explícitos**: RUT real de SOFITEL/UAM; confirmar si CIR ya emitió la Nota de Crédito de `BC-CAMDEL-2` (para entonces sí cargar su OC de pago); número de factura real de `BC-SOFITEL-2` (figura como "***" en el Excel original).

---

## Un ENCARGADO puede aprobar más de un sector (2026-09-22, commit `c4cc5b7`)

**Esta sección reemplaza** las menciones de `usuario.sectorId === orden.sectorId` documentadas más arriba para Etapa 6 (líneas ~551, ~812, ~818), Etapa 7 (~825) y la auditoría QA (~867, ~900) — quedaron desactualizadas por este cambio, no se reescribieron línea por línea para no perder el historial de esas decisiones.

**Motivo:** se creó el sector "SEG EMOVE" y el usuario pidió que sus OC las apruebe `baccino@segingenieria.com`, que ya era `ENCARGADO` de VENTAS. El modelo hasta acá (`Usuario.sectorId`, uno a uno) no lo permitía sin hacerle perder VENTAS.

**Cambio de modelo:** se agregó `Usuario.sectoresEncargado ↔ Sector.encargados` (muchos a muchos, tabla implícita `_SectorEncargados`, `A`=sector/`B`=usuario). **`sectorId` no se tocó** — sigue siendo el sector de perfil/valor por defecto (formularios, filtros). `sectoresEncargado` es ahora la **única fuente de verdad** para "¿qué sectores puede aprobar/gestionar este usuario?", usada en los 4 lugares que antes comparaban `usuario.sectorId === orden.sectorId`:
- `ordenes-compra/aprobacion/ordenes-compra-aprobacion.service.ts` (`validarEncargadoDelSector`, aprobar/rechazar/anular)
- `comentarios/comentarios.service.ts` (`esEncargadoDelSector`, dispara la transición automática a `EN_CONSULTA`)
- `ordenes-compra/ordenes-compra.service.ts` (`validarPertenencia`, ver/editar una OC ajena)
- `usuarios/usuarios.repositorio.ts` (`buscarActivosPorRol`, a quién notificar por mail como `ENCARGADO_SECTOR`)

La migración (`20260922191857_agregar_sectores_encargado`) hace backfill: todo `ENCARGADO` existente quedó con su `sectorId` de entonces ya cargado en `sectoresEncargado`, así nadie perdió permisos. Aplicada en producción **antes** de que terminara de desplegar el código nuevo (vía `railway ssh --service backend -- npx prisma migrate deploy`, service todavía sirviendo la versión vieja) — evita la ventana en la que el código nuevo consultaría una tabla que todavía no existe.

**JWT:** viaja `sectoresEncargado: string[]` junto a `sectorId`, igual patrón (`jwt.estrategia.ts` hace `payload.sectoresEncargado ?? []` por si quedara algún token viejo sin el campo — no rompe con tokens emitidos antes de este cambio).

**API de usuarios:** `POST/PATCH /usuarios` acepta `sectoresEncargadoIds: string[]` (reemplaza la lista completa en `PATCH`, no hace merge). `GET /ordenes-compra?sectorId=` ahora también acepta una lista separada por comas (`{ in: [...] }` en Prisma) — lo usa el dashboard del frontend para contar "pendientes de mi aprobación" sumando todos los sectores del encargado, no solo uno.

**Pendiente**: asignar "SEG EMOVE" a Baccino quedó para hacerse desde la UI (Usuarios → editar → tildar el sector nuevo en "Sectores que puede aprobar"), no se scripteó.

---

## Orden de Compra (entidad nueva) — Fase 1 (2026-09-30)

Cambio grande de dominio: se introduce una entidad NUEVA **"Orden de Compra" (OC)**, distinta y **previa** a la que hasta ahora existía. Para evitar confusión de nombres:

| Concepto de negocio | Modelo de código | Tabla | Rutas | Etiqueta UI |
|---|---|---|---|---|
| Orden de **Pago** (la que ya existía) | `OrdenCompra` | `ordenes_compra` | `/ordenes-compra` | "Orden de Pago" |
| Orden de **Compra** (NUEVA, previa al pago) | `SolicitudCompra` | `solicitudes_compra` | `/solicitudes-compra` | "Orden de Compra" |

**Cardinalidad**: `Proyecto → (N) Orden de Compra → 1 Cotización → (N) Órdenes de Pago`. Cada OC crea **su propia** cotización independiente (1:1). Una cotización admite varias OP (pagos parciales), acotadas por su monto vía el eslabón `ValidarMontoNoExcedeCotizacion` ya existente (base de la futura alarma de Fase 2).

**Modelo (`schema.prisma`, migración `20260930190806_agregar_rubro_y_solicitud_compra`, aditiva):**
- `enum EstadoSolicitudCompra { BORRADOR, PENDIENTE, APROBADO, RECHAZADO, ANULADO }` (máquina reducida, sin estados de pago).
- `model Rubro` — catálogo global (`id, nombre @unique, activo`). Semilla en `seed.ts`: **Equipos, Instalación, Monitoreo**. "Otros" NO se seedea: es una opción de UI que crea un rubro personalizado por nombre (findOrCreate en el flujo de OC).
- `model SolicitudCompra` — `numero autoincrement`, `tipo (TipoOC)`, `fecha default(now())`, `solicitanteId`, `sectorId` (OC **lleva sector**, se aprueba por sector), `proveedorId`, `clienteId?` (derivado del proyecto), `proyectoId`, `rubroId`, `tareaId` (auto), `cotizacionId @unique` (auto, 1:1), `moneda`, `monto`, `concepto`, `pagaIva`, `ivaIncluido`, `observaciones?`, `archivoPdfRuta` (**obligatorio**), `estado @default(BORRADOR)`. Nota: la OC **no** tiene `formaPago` (eso es de la OP).
- `model HistorialEstadoSolicitudCompra` — espejo de `HistorialEstadoOC`.
- `OrdenCompra` (OP) gana `solicitudCompraId String?` (FK nullable) para enlazar OP↔OC en Fase 2. Sin uso todavía.

**Módulos nuevos:**
- `src/rubros/` — CRUD catálogo (molde de `Sector`). `GET /rubros` (cualquier autenticado), `POST/PATCH/DELETE` ADMIN. Repo con `buscarPorNombre` (para el findOrCreate) y `contarSolicitudesAsociadas` (protege el delete).
- `src/solicitudes-compra/` — entidad + flujo + submódulo `aprobacion/`. Importa `AlmacenamientoModulo, ProyectosModulo, RubrosModulo`.
  - **Creación transaccional** (`crearConCotizacionYTarea` en el repo): guarda el PDF fuera de la tx (rollback manual en `catch`), y en **una sola `$transaction`**: findOrCreate `Tarea` del proyecto cuyo `nombre = rubro.nombre` (se reutiliza entre OC del mismo rubro; no se crean tareas extra) → `create` de la Cotización independiente (sin versionado `REEMPLAZADA`) → `create` de la `SolicitudCompra`. Deriva `clienteId` del proyecto. Rubro: `rubroId` o `rubroNombre` (findOrCreate).
  - **PDF obligatorio**: `ParseFilePipe({ fileIsRequired: true, ... })` (mismo validador built-in de Nest, por `mimetype`, que la OP).
  - **Aprobación** (`aprobacion/`): espejo de la OP. `transiciones-solicitud-compra.ts`, CAS `cambiarEstado` + historial, `validarEncargadoDelSector` (usa `usuario.sectoresEncargado.includes(oc.sectorId)`), auditoría por transición, y emisión de evento. Endpoints: `POST :id/enviar` (cualquier autenticado), `/aprobar` y `/rechazar` `@Roles(ENCARGADO)`, `/anular` `@Roles(ADMIN, ENCARGADO)`, `GET :id/historial`.
  - **Borrado**: `DELETE :id` solo en BORRADOR; borra también su Cotización (1:1) en una tx, conserva la Tarea.
- **Notificación**: evento genérico `SOLICITUD_COMPRA_ESTADO_CAMBIADO` + oyente nuevo en `notificaciones/` (fail-soft, un solo mail por transición), plantillas en `plantillas-solicitud-compra.ts` (destinatarios SOLICITANTE / ENCARGADO_SECTOR). Mismo `CorreoService` (Graph, inactivo en prod sin credenciales Azure).

**Cotizaciones — cambios:**
- Se **eliminó** el endpoint público `POST /cotizaciones` (y `CotizacionesService.crear` + el DTO de creación): una cotización solo nace desde el flujo de OC. Los `GET` de lectura se mantienen.
- Nuevo `GET /cotizaciones` (listado global enriquecido para la búsqueda/reutilización): devuelve `proyectoNombre`, `proveedorNombre`, `rubroNombre` (= `tarea.nombre`), para que el frontend busque sin N+1.

**Auditoría**: acciones nuevas en `acciones-auditoria.constantes.ts` (CREAR/ACTUALIZAR/ELIMINAR_RUBRO, CREAR/ELIMINAR_SOLICITUD_COMPRA, ENVIAR/APROBAR/RECHAZAR/ANULAR_SOLICITUD_COMPRA).

**Verificado (2026-09-30)**: `build` + `lint` limpios; la app bootea con todas las rutas mapeadas; **prueba E2E por API real (Node fetch): 26/26 checks OK** — creación OC→Cotización+Tarea, reutilización de tarea con cotización independiente, enviar→aprobar por encargado del sector, historial/auditoría, 403 por rol, 409 transición inválida, `POST /cotizaciones` → 404, búsqueda global con nombres, y control de saldo OP>monto → 422.

**Decisiones tomadas con el usuario**: nombre de código `SolicitudCompra` (no renombrar la OP); OC con sector (reuso total de permisos + notificaciones); cada OC su propia cotización (sin versionado); aprobación reusando el mecanismo actual; `POST /cotizaciones` cerrado.

**Diferido a propósito en Fase 1**: la **edición** de una OC (editaría/desincronizaría la cotización enlazada) — se usa eliminar+recrear en BORRADOR.

**Fase 2 (próxima sesión, no implementada)**: OC aprobada → botón "Crear Orden de Pago" con datos precargados (vía el FK `solicitudCompraId`); "Pago único" (crear OC+OP en un flujo, caso SEG eMove); **alarma monto OP > monto OC** (advertencia/confirmación/bloqueo, a decidir).

---

## Fase 2 OC→OP, rename físico OC/OP, y ajustes (2026-10-01 → 2026-10-19)

Continuación directa de la sección anterior (Orden de Compra, Fase 1). Documenta **todo lo posterior al 2026-09-30**. Varias cosas de la sección Fase 1 y de secciones más viejas quedaron superadas acá — **cuando haya conflicto, esta sección gana.**

### Rename físico OC/OP — la confusión de nombres de Fase 1 ya no existe (2026-10-02, commit `b3bd806`, migración `20261002190000_rename_oc_op_swap`)

Se hizo el swap físico de nombres que la Fase 1 había evitado. **La tabla "para evitar confusión de nombres" de la sección anterior YA NO APLICA** — ahora el código coincide con el negocio:

| Concepto de negocio | Modelo | Tabla | Rutas | Carpeta backend | Enum estado |
|---|---|---|---|---|---|
| **Orden de Compra** (OC, previa al pago) | `OrdenCompra` | `ordenes_compra` | `/ordenes-compra` | `src/ordenes-compra/` | `EstadoOC` (BORRADOR/PENDIENTE/APROBADO/RECHAZADO/ANULADO) |
| **Orden de Pago** (OP, el pago) | `OrdenPago` | `ordenes_pago` | `/ordenes-pago` | `src/ordenes-pago/` | `EstadoOP` (los 8 de siempre, con PAGO_OBSERVADO/PAGADO) |

- La migración es **solo renombres, preserva datos** (orden anti-colisión: primero `ordenes_compra`(OP)→`ordenes_pago`, recién ahí `solicitudes_compra`→`ordenes_compra`). Renombró además enums (`estado_oc`→`estado_op`, `estado_solicitud_compra`→`estado_oc`), historiales (`historial_estado_oc`→`historial_estado_op`, `historial_estado_solicitud_compra`→`historial_estado_oc`) y FKs (`ordenes_pago.orden_compra_id` ex `solicitud_compra_id`; `comentarios.orden_pago_id`; `historial_estado_oc.orden_compra_id`).
- Carpetas: el módulo rico que era `ordenes-compra` (con `aprobacion/`, `validaciones/`, `oyentes/`, `eventos/`) pasó a `src/ordenes-pago/`; lo que era `solicitudes-compra` pasó a `src/ordenes-compra/`. Mismo swap espejo en el frontend (ver su contexto).
- **Ojo al leer código o doc viejos**: de acá en adelante "OC" = orden de compra de verdad; "OP" = la que antes se llamaba OC.

### OP nace de una OC aprobada (commits `6ceeb19`/`39b6d77`/`ed66237`)

Cambió el modelo de creación de la Orden de Pago: **toda OP nace de una OC APROBADA**, ya no se crea suelta ni eligiendo cotización a mano.
- `CrearOrdenPagoDto` solo lleva: `ordenCompraId` (obligatorio), `fecha`, `monto`, `concepto`, `formaPago`, `pagaIva`, `observaciones?`, `confirmarExcesoMonto?`. **Todo lo demás se hereda server-side de la OC**: `tipo`, `sectorId`, `proveedorId`, `moneda`, `ivaIncluido` y la `cotizacionId` (y de la cotización, `proyectoId`/`clienteId`/`tareaId`). El usuario solo ajusta lo que varía pago a pago.
- Varias OP pueden colgar de la misma OC/cotización (pagos parciales), acotadas por el eslabón de monto (ver "Alarma de monto").

### Pago único (commit `39b6d77`, migración `20261002181510_agregar_pago_unico`)

Caso SEG eMove: una OC que se paga de una sola vez, sin armar la OP a mano.
- `OrdenCompra` gana `esPagoUnico: Boolean @default(false)` y `pagoUnicoFormaPago: FormaPago?`. `CrearOrdenCompraDto` los acepta; el service exige la forma de pago cuando `esPagoUnico` (422 `FORMA_PAGO_REQUERIDA_PAGO_UNICO`).
- **Auto-generación por evento** — `OrdenCompraAprobadaOyente` (`src/ordenes-pago/oyentes/orden-compra-aprobada.oyente.ts`): al pasar la OC a `APROBADO`, si es pago único, crea sola la OP por el total con `pagoUnicoFormaPago` y la deja **APROBADA** (desde 2026-11-23, rama `pago-unico-auto-aprobar`; antes quedaba en PENDIENTE y el encargado tenía que aprobar dos veces). Recorrido: BORRADOR → PENDIENTE **sin mail** (`enviar(..., { notificar: false })`) → APROBADO a nombre de quien aprobó la OC (`evento.usuarioId`, cargado de DB con sus sectores encargado/suplente; pasa por la misma validación que la aprobación manual) → sale el mail normal a PAGOS con datos bancarios. Si el aprobador ya no es encargado/suplente del sector, la OP queda PENDIENTE **con** el mail normal al encargado. Idempotencia: solo cuentan OPs **no anuladas** (si se anula la OP, se edita la OC y se re-aprueba, se genera una nueva). Patrón Observer sobre el evento de transición de la OC (igual que las notificaciones).
  - **Fail-soft**: todo en try/catch que loguea y no relanza (el `emit()` es síncrono, una excepción tumbaría el proceso). Si falla, queda el fallback del botón manual "Crear Orden de Pago" de la OC aprobada.
  - **Idempotente**: antes de crear, cuenta OP existentes por `ordenCompraId`; si ya hay, no genera otra (protege contra reproceso del evento).
  - El **autor** de la OP generada es el solicitante de la OC.

### Alarma de monto OP > saldo de la cotización (commit `6ceeb19`) — resuelve el "a decidir" de Fase 1

El eslabón `ValidarMontoNoExcedeCotizacion` pasó de bloqueo duro a **bloqueo con override explícito**: si el monto de la OP supera el saldo disponible de la cotización, el backend responde 422 `MONTO_EXCEDE_COTIZACION`; el frontend muestra la advertencia y **reenvía con `confirmarExcesoMonto: true`** para confirmar y dejar pasar. La suma sigue excluyendo OP en estado `ANULADO`.

### Mails de notificación — enriquecidos y ACTIVOS en producción (commits `fc5edf8`/`c3090de`)

- Los mails ahora llevan **la orden completa en el cuerpo** y un **asunto identificable** (número + concepto), para OC y OP. Plantillas separadas: `plantillas-orden-compra.ts` y `plantillas-orden-pago.ts` (`src/notificaciones/`), con `plantilla-base.ts` y `etiquetas-correo.ts` compartidas. Un oyente por entidad en `notificaciones/oyentes/` (`orden-compra-estado-cambiado.oyente.ts`, `orden-pago-estado-cambiado.oyente.ts`).
- **Las notificaciones por mail YA funcionan en producción** (confirmado por el usuario, 2026-10): las variables `AZURE_*`/`EMAIL_REMITENTE`/`EMAILS_EN_COPIA` están seteadas en Railway y `CorreoService.enviar()` manda mails reales vía Microsoft Graph. **Esto supersede la nota "Pendiente — notificaciones por mail no están activas" de la sección "Despliegue actual en producción".**

### Proyecto: número secuencial #N (commit `f21e73c`, migración `20261007120000_agregar_numero_proyecto`)

`Proyecto` gana `numero Int @unique @default(autoincrement())` (secuencia `proyectos_numero_seq`). La migración backfillea los existentes 1..N determinísticamente por `creado_en` y deja la secuencia posicionada después del máximo. Se usa como código visible `#N` (el frontend lo muestra en tabla, detalle y en los selectores de OC/OP).

### Seed: taxonomía real de rubros (commit `5f37257`)

`RUBROS_BASE` en `seed.ts` dejó de ser el placeholder Equipos/Instalación/Monitoreo de Fase 1 y pasó a la taxonomía real de SEG (11): **Climatización, Agua, Energía térmica, Aire comprimido, Iluminación, Motores, Efluentes, Transporte, Monitoreo, Equipos, Instalación**. "Otros" sigue sin seedearse (es la opción de UI que crea un rubro por nombre, findOrCreate desde el flujo de OC).

### GET /usuarios abierto a cualquier autenticado (commit `ca1dc55`)

`GET /usuarios` dejó de ser `@Roles(ADMIN)` — ahora lo lista cualquier usuario autenticado, porque los historiales de OC/OP necesitan resolver nombres y antes los roles no-ADMIN recibían 403. El resto del CRUD de usuarios sigue ADMIN-only. **Esto invalida el gotcha de `useMapaUsuarios()` → 403 documentado en el contexto del frontend (Fase 3).**

### Deploy: las migraciones ahora corren solas vía el CMD del Dockerfile (commits `2060f99`/`8bf81cb`)

**Cambió el procedimiento de migraciones en Railway** (supersede la sección "Comandos de Railway" que decía "aplicar a mano"): se **removió** el `startCommand` de `railway.json` y el `Dockerfile` ahora tiene `CMD ["sh", "-c", "npx prisma migrate deploy && npm run start:prod"]`. Correr la cadena `&&` desde el CMD del Dockerfile (con `sh -c`) **sí funciona** — el síntoma histórico de "el proceso muere después del `&&`" era específico del `startCommand` de Railway, no del CMD del contenedor. Con esto **cada deploy aplica las migraciones pendientes automáticamente**; ya no hace falta el rodeo de `railway ssh --service backend` + `migrate deploy` salvo para tapar un gap puntual. Si un deploy futuro volviera a fallar por esto, el fallback sigue siendo el método ssh documentado más arriba.

---

## Multi-rol, código PI, categorías de OC, exportaciones Excel y ajustes (2026-10-27 → 2026-11-19)

Continuación de la sección anterior. Documenta **todo lo posterior al 2026-10-27**. Todo está mergeado a `main` y deployado en Railway (último deploy: 2026-11-19, back `c5f45c0`). **Cuando haya conflicto con secciones anteriores, esta sección gana.** Lo que queda superado:
- **`Tarea` y `Rubro` ya no existen** (modelos, tablas, módulos, endpoints, acciones de auditoría, seed). Todo lo que se diga más arriba sobre tareas, rubros, `RUBROS_BASE` o "Tarea auto-creada" es historia.
- **`Proyecto.numero` (#N) ya no existe**: lo reemplazó `codigoInversion` (PI).
- **`Usuario.rol` pasó a `Usuario.roles: RolUsuario[]`**.
- **`EMAILS_EN_COPIA` global ya no se usa**: la copia de los mails es por sector.

### Multi-rol (commits `7495afe`/`1992ce1`, migración `20261027120000_usuario_roles_multiples`)

- Motivo: el sector ADMINISTRACION no tenía ENCARGADO (sus usuarios eran todos PAGOS), así que nadie recibía los mails ni podía aprobar. Hacía falta que una persona fuera ENCARGADO **y** PAGOS a la vez.
- Schema: `Usuario.roles RolUsuario[]`. La migración, escrita a mano, agrega `roles`, hace backfill `roles = [rol]` y borra `rol`.
- Helpers `tieneRol` / `tieneAlgunRol` en `src/comun/autorizacion/roles.util.ts`. `RolesGuardia` autoriza por **intersección**: alcanza con tener uno de los roles pedidos.
- `roles` viaja en el JWT. La estrategia acepta tokens viejos (con `rol` suelto lo convierte a `[rol]`).

### Código de inversión (PI) en Proyecto (commit `c93f613`, migración `20261028120000_agregar_codigo_inversion_proyecto`)

- `Proyecto.codigoInversion String @unique @map("codigo_inversion")`, **obligatorio**. Se **eliminó `numero`**. Es el único identificador visible del proyecto: lo usan los mails de OC/OP, los Excel y los selectores.
- Viene del "Generador de códigos", la otra app del usuario (PI = `{OPC}PI{NN}`, ej. `26002PI01`). Por ahora se carga **a mano**.
- El DTO de alta valida `^\d{5}PI\d{2}$` y normaliza a mayúsculas. **No se puede editar después de crear**: no está en `ActualizarProyectoDto`. El service mapea P2002 a 409 `CODIGO_INVERSION_DUPLICADO`.
- El import histórico osmosis/bombas de calor asigna códigos sintéticos `99999PIxx`.
- `b754e89` borró una copia duplicada de esta migración que había quedado con otro timestamp.

### Categoría de OC y baja de Tarea/Rubro (commit `59157f9`, migración `20261105120000_agregar_categoria_orden_compra`, DESTRUCTIVA)

- Enum `CategoriaOrdenCompra` + campo obligatorio `OrdenCompra.categoria`. Valores actuales: `PROYECTOS_ESCO`, `PRODUCTOS_STOCK`, `INTERNO_SEG`, `OTROS`, `SEG_GREENPOWER`, `SEG_HELIOTEC`. Ver más abajo la baja de `PRODUCTOS_REPOSICION`.
- `src/ordenes-compra/ordenes-compra.constantes.ts`:
  - `CATEGORIAS_CON_PROYECTO`: hoy solo `PROYECTOS_ESCO`. Para que otra categoría lleve proyecto alcanza con sumarla ahí. Solo las categorías de esa lista llevan proyecto y cliente; en el resto, `proyectoId`/`clienteId` quedan en null.
  - `UMBRAL_PDF_USD = 1000`.
  - `TASA_IVA = 0.22` y `calcularMontoNeto`.
- **PDF adjunto obligatorio solo si el monto neto (sin IVA), convertido a USD, es ≥ 1000.** Para convertir usa `tipos-cambio`; si falta el tipo de cambio devuelve 422. Por debajo del umbral el PDF es opcional.
- **La Cotización cuelga directo de la OC (1:1) y del proyecto**, sin nivel intermedio, y se crea siempre junto con la OC. `Cotizacion.proyectoId`, `OrdenCompra.proyectoId` y `OrdenCompra.archivoPdfRuta` pasaron a ser nullable.
- La migración **borra** las tablas `rubros` y `tareas` y las columnas `tarea_id` (cotizaciones, ordenes_pago, ordenes_compra) y `rubro_id`. Se pierde el vínculo histórico a la tarea; se aceptó porque no estaba en uso.

### Baja de la categoría "Productos - Reposición" (2026-11-19, commit `e8b396a`, migración `20261119120000_quitar_categoria_productos_reposicion`)

- Las OC que tenían `PRODUCTOS_REPOSICION` pasan a `PRODUCTOS_STOCK`. Después se **recrea el enum** `categoria_orden_compra` sin ese valor, porque Postgres no permite borrar un valor de un enum: rename a `_old`, create, `ALTER COLUMN ... TYPE ... USING categoria::text::...`, y drop del viejo.
- Verificado en prod: crear una OC con esa categoría da 400 `DATOS_INVALIDOS`.

### Editar una orden aprobada y reenviarla a aprobación (commit `348a68d`)

- Transición nueva **APROBADO → PENDIENTE** en OC y en OP.
- **OC**: `PATCH /ordenes-compra/:id` (`ModificarOrdenCompraDto`; no permite cambiar categoría, proyecto ni sector).
  - Devuelve **409 si la OC ya tiene OP no anuladas**. Las de pago único no se pueden editar porque ya tienen su OP automática.
  - Re-valida el adjunto según el monto nuevo.
- **OP**: `PATCH /ordenes-pago/:id/modificar`. El monto **no** se edita. Si cambia el proveedor, lo re-valida contra la cotización.
- Pueden editar: el solicitante, el encargado del sector o un ADMIN.
- Edición y reaprobación van en **una transacción con compare-and-swap** sobre el estado (`updateMany where estado = APROBADO`) y registran el historial. Al volver a PENDIENTE se dispara el evento de siempre, así que el aprobador recibe la notificación otra vez.

### Aprobador suplente de sector (commit `1f48f67`, migración `20261109120000_agregar_sectores_suplente`)

- Relación N-N `Usuario.sectoresSuplente ↔ Sector`.
- Para **aprobar o rechazar** OC y OP alcanza con ser **encargado O suplente** del sector (`validarPuedeAprobarSector`). **Anular** sigue siendo solo del encargado.
- **El suplente no necesita el rol ENCARGADO** (2026-12-22, rama `suplente-sin-rol-encargado`). Antes `@Roles(ENCARGADO)` en `aprobar`/`rechazar` le daba 403 aunque el front le mostrara el botón. Esos endpoints ya **no llevan `@Roles`**: el permiso depende de la orden y lo valida el service (OC: `validarPuedeAprobarSector`, que ahora exige el rol ENCARGADO al encargado; OP: `AprobadorOrdenPagoService`). Criterio: si depende solo del rol, `@Roles`; si depende de la relación con la orden, el service. Se descartó un rol `SUPLENTE` porque duplicaría lo que ya dice `sectoresSuplente`. Specs en `ordenes-compra-aprobacion.service.spec.ts`, `roles.guardia.spec.ts` y `comentarios.service.spec.ts`.
- El suplente **no recibe notificaciones**: los destinatarios siguen siendo los encargados. Es un respaldo, por ejemplo si el encargado está de licencia, y aprueba desde la lista de pendientes.
- `sectoresSuplente` viaja en el JWT (acepta tokens viejos). El ABM de usuarios maneja `sectoresSuplenteIds`.

### La OP la aprueba quien aprobó la OC (2026-11-23, rama `op-aprueba-quien-aprobo-oc`)

- Regla nueva para **aprobar/rechazar una OP**, centralizada en `AprobadorOrdenPagoService` (`src/ordenes-pago/aprobacion/aprobador-orden-pago.service.ts`, con tests unitarios en el `.spec.ts` de al lado): puede **quien aprobó la OC de origen** o **un suplente del sector**. Otros encargados del sector, no (403 `NO_ES_APROBADOR_DE_LA_ORDEN`). La OC sigue con la regla de antes (encargado o suplente).
- "Quien aprobó la OC" = el último paso a APROBADO de `historial_estado_oc` (`IOrdenesCompraRepositorio.buscarUltimoAprobador`); si la OC se editó y se re-aprobó, cuenta el más reciente. No hay columna nueva ni migración.
- **Vuelve a la regla del sector** (cualquier encargado o suplente) si no hay aprobador asignado: OP sin OC (históricas), o quien aprobó la OC está inactivo o ya no es encargado/suplente de ese sector.
- El mail de **PENDIENTE** va solo al aprobador asignado (si no hay, a todos los encargados del sector, como antes). Los otros mails a `ENCARGADO_SECTOR` (pagado, anulado, observado) no cambiaron.
- Comentar una OP PENDIENTE la pasa a EN_CONSULTA solo si quien comenta puede aprobarla con esta regla (desde 2026-12-22 no se exige además el rol ENCARGADO, para incluir al suplente que no lo tiene).
- `GET /ordenes-pago/:id` devuelve `aprobadorAsignadoId` (solo el detalle, no el listado).

### Tipo de orden "Otros" (commit `ae8ad76`, migración `20261109130000_agregar_tipo_oc_otros`)

`TipoOC` suma `OTROS` (`ALTER TYPE ... ADD VALUE`). Aplica a OC y OP, que comparten el enum.

### Proveedor con cuentas en pesos y en dólares (commit `b1e3a8e`, migración `20261109140000_proveedor_cuentas_por_moneda`)

- `numeroCuenta` se reemplazó por `numeroCuentaPesos` y `numeroCuentaDolares`. Las dos son opcionales, pero el service exige **al menos una**. `banco` y `tipoCuenta` siguen siendo compartidos.
- La migración pasó la cuenta existente a pesos.
- **Cuenta según la moneda de la OP** (2026-12, commit `b599ad5`): el mail de OP y el Excel de pagos usan `cuentaSegunMoneda` (`src/proveedores/cuenta-segun-moneda.ts`). UYU usa la cuenta en pesos; USD/EUR la cuenta en dólares. Si al proveedor le falta la cuenta de esa moneda, se avisa ("FALTAN DATOS" en el Excel) en vez de mostrar la otra.

### ADMIN anula OC y OP de cualquier sector (2026-12, commit `f19a5eb`)

Con multi-rol, un usuario ADMIN + ENCARGADO caía en el chequeo de sector del encargado y recibía 403 `SIN_PERMISO_SOBRE_SECTOR` al anular órdenes de otros sectores. Ahora el chequeo de sector al anular solo aplica si el usuario **no** es ADMIN (en `ordenes-compra-aprobacion.service.ts` y `ordenes-pago-aprobacion.service.ts`).

### Notificaciones (mails)

- **Copia por sector** (commits `990f067`, `b4bef06`, `9bf6dc8`): `src/notificaciones/emails-copia-por-sector.ts` define `obtenerEmailsEnCopiaPorSector(nombreSector)`.
  - Busca por nombre de sector normalizado (trim + mayúsculas) y tiene tres grupos: "Gestión" (AE, ECR, ISO, CONSULTING, SEG EMOVE/EMOVE, RENOVABLES - ESCO, ADMINISTRACION, VENTAS), HELIOTEC y SEG GREEN POWER.
  - 2026-12-10: en HELIOTEC se sumó `garfinkel@` y se sacó `albornoz@` (que igual sigue recibiendo el mail de OP aprobada por tener rol PAGOS). Lista actual de HELIOTEC: garfinkel, rodriguez, acosta.
  - ~~Ojo: no es CC real.~~ Desde 2026-12-18 (rama `pagadores-por-sector`) **sí es CC real**: ver la sección "Pagadores por sector y CC real" más abajo. Cambiar la lista requiere deploy.
  - Si el sector no tiene lista (por ejemplo INDICADORES), el mail sale sin copia. El encargado no está en estas listas porque se le notifica aparte.
- **Datos bancarios del proveedor en el mail de OP para PAGOS** (commit `2b73b4b`): cuando la forma de pago es transferencia, el mail de la OP aprobada incluye banco, tipo y número de cuenta. Si faltan, agrega un aviso para completarlos.
- **Total con IVA en el mail de OC y OP** (commit `db309a0`): helper `calcularMontoConIva`. Suma el IVA solo si la orden paga IVA y el monto es neto.

### Exportaciones a Excel (todas con `exceljs`; devuelven `StreamableFile`, sin el envelope `{datos, mensaje}`)

Hay cuatro módulos con el mismo patrón: `fila-*.ts` (mapeo puro, sin exceljs, se puede testear aparte) + `construir-excel-*.ts` (encabezado gris en negrita y fijo, autofiltro, formato de número) + service + controller + módulo que importa el módulo dueño del repositorio. Todos son **de solo lectura**: no cambian estados ni mandan mails.

| Endpoint | Quién | Qué trae | Commit |
|---|---|---|---|
| `GET /exportacion-pagos` | solo `PAGOS` | OP en `APROBADO` listas para pagar, con datos bancarios (en rojo "FALTAN DATOS" si no están) y quién la aprobó (del historial PENDIENTE→APROBADO) | `78d10b4` |
| `GET /exportacion-compras` | cualquier autenticado | OC vigentes (sin BORRADOR/ANULADO) | `d73eabe` |
| `GET /exportacion-ordenes-pago` | cualquier autenticado | OP vigentes (sin BORRADOR/ANULADO): estado, proveedor, concepto, monto sin IVA, paga IVA, total con IVA, forma de pago, tipo, proyecto (PI - nombre), cliente, sector, solicitante, OC de origen | `3fca3e4` (2026-11-19) |
| `GET /exportacion-cotizaciones` | cualquier autenticado | todas las cotizaciones: OC de origen + su estado y categoría, proyecto, cliente, proveedor, sector, monto total, IVA incluido, **comprometido en OP** (suma de las OP no anuladas, igual criterio que `sumarMontoPorCotizacion`), **saldo** (en rojo si es negativo) | `3fca3e4` (2026-11-19) |

- **Total con IVA** (2026-12-11, commit `77587c1`): el monto de OC/OP se carga siempre **sin IVA** (el front manda `ivaIncluido: false`) y aparte está el check `pagaIva`. Los Excel de **pagos, OP y OC** muestran tres columnas: **Monto sin IVA | Paga IVA | Total con IVA**. El total sale de `calcularMontoConIvaRedondeado` (`src/ordenes-compra/ordenes-compra.constantes.ts`, misma cuenta que los mails): monto × 1,22 si paga IVA y es neto; el monto tal cual si no paga IVA o si ya lo incluye; redondeado a centavos. En el Excel de pagos el total va en negrita (es lo que se transfiere). El de **cotizaciones no cambió**: la cotización no tiene `pagaIva` y su comprometido/saldo comparan netos contra neto. Specs unitarios en `fila-pago.spec.ts`, `fila-orden-pago.spec.ts` y `fila-compra.spec.ts`.
- Repositorios: `buscarAprobadasParaPago()` y `buscarParaExportar()` en OP; `buscarParaExportar()` en OC y en Cotizaciones. Cada uno trae todas las relaciones en una sola query.
- Deuda menor aceptada: el builder y `fechaArchivo()` están copiados en los cuatro módulos. Si aparece un quinto, conviene sacarlos a un helper común.

### Datos: reorganización de sectores Green Power / Renovables - ESCO (commit `f2ed372`, migración `20261110120000_reorg_sectores_green_power`)

- Es una migración **de datos**, idempotente: busca todo por nombre o email y no depende de los UUID locales.
  - Renombra RENOVABLES a "Renovables - ESCO".
  - Crea "SEG Green Power".
  - Crea `mgonzalez` como ADMIN si no existe.
  - Reasigna las pertenencias y los encargados: piedracueva queda como encargado de Green Power y mgonzalez como único encargado de Renovables - ESCO.
- Patrón a seguir para cambios de datos que tienen que quedar iguales en local y en prod. En local, si se aplicó a mano, se marca con `migrate resolve --applied`.

### Migraciones: estado y gotchas (al 2026-11-19)

- Hay 26 migraciones. **Todas las posteriores al 2026-10-07 están escritas a mano**, porque **`prisma migrate dev` está roto**: la migración `20261007120000_agregar_numero_proyecto` hace `setval(seq, COALESCE(MAX,0))` y en la shadow DB vacía falla con `22003` (setval 0).
  - Workaround: escribir el SQL a mano (o generarlo con `prisma migrate diff --from-schema/--to-schema`) y dejarlo como `prisma/migrations/<timestamp>_<nombre>/migration.sql`.
  - Fix posible, todavía no aplicado: `setval(seq, COALESCE(MAX,1), (SELECT COUNT(*) FROM proyectos) > 0)` y reconciliar el checksum.
- **En prod** se aplican solas con `migrate deploy` en cada deploy (CMD del Dockerfile).
- **En local** `migrate deploy` también suele fallar por el historial inconsistente de la base local. Se corre el SQL directo contra el contenedor `seg-gestion-interna-postgres` (postgres:16) y después `npx prisma migrate resolve --applied <nombre>`. Ojo: hay otro contenedor `seg-postgres` (postgres:18) que no es el de este proyecto.

### Pendientes y deuda conocidos (al 2026-12-11)

- **Tests pocos**: además del default de Nest hay specs unitarios de `AprobadorOrdenPagoService` y de los mapeos de los Excel de pagos/OP/OC (jest unitario corre bien). `test:e2e` no arranca (problema de `ts-jest` con los imports `.js` del client de Prisma bajo `nodenext`). Toda la verificación se hace contra la API. Lo prioritario para cubrir: transiciones de estado de OC/OP y permisos (encargado, suplente, multi-rol).
- **Condición de carrera en `ValidarMontoNoExcedeCotizacionEslabon`**: hace check-then-act sin lock, así que dos OP creadas a la vez podrían superar juntas la cotización. Es poco probable. Además, su mensaje dice "orden de compra" cuando debería decir "orden de pago".
- `prisma/datos-reales/*.json` tiene RUTs y datos bancarios reales trackeados en git. Está bien mientras el repo sea privado.
- Prod ya tiene datos reales (desde el 2026-11-20). Los Excel no se volvieron a verificar en prod tras el cambio de total con IVA; el cálculo de las filas está cubierto por los specs.
- Backend sin rate limiting ni helmet (el login no tiene throttle).

---

## Pagadores por sector y CC real en los mails (2026-12-18, rama `pagadores-por-sector`)

**Motivo:** HELIOTEC paga sus OP por su cuenta. El mail de "lista para pago" les llegaba a todos los usuarios PAGOS (albornoz, soto, marichal, rodriguez, de Administración) y no a quienes pagan HELIOTEC. Además a acosta (HELIOTEC) se le dio rol PAGOS, con lo que empezaba a recibir los pagos de todos los sectores. Y la copia de los mails iba mezclada en "Para".

### Regla: quién paga cada sector

- `src/ordenes-pago/pagadores/pagadores-orden-pago.service.ts` (`PagadoresOrdenPagoService`, mismo patrón que `AprobadorOrdenPagoService`: `@Injectable`, depende de `IUsuariosRepositorio` por token, lo exporta `OrdenesPagoModulo`). Es la **única fuente** de la regla: la usan el mail y el Excel de pagos, para que nadie reciba aviso de una OP que no ve en su Excel o al revés.
- Configuración en `sectores-con-pago-propio.constantes.ts` (clave = nombre de sector normalizado, igual que `emails-copia-por-sector.ts`; cambiarla requiere deploy). Hoy solo **HELIOTEC**: `pagadores` acosta y rodriguez, `copiaListaParaPago` garfinkel. Tipos en `pagadores/interfaces/pagadores-orden-pago.interface.ts`.
- Regla (`pagaSector`, privada):
  - Sector con pago propio → lo pagan solo sus `pagadores`.
  - Sector normal → lo paga cualquier PAGOS activo, **salvo** los que pertenecen (`Usuario.sectorId`) a un sector con pago propio. Por eso acosta (sector HELIOTEC) paga solo HELIOTEC; rodriguez (ADMINISTRACION, listado en HELIOTEC) paga todo; albornoz/soto/marichal todo menos HELIOTEC.
  - Siempre se parte de los usuarios **activos con rol PAGOS** (`IUsuariosRepositorio.buscarActivosPorRolConSector`, nuevo): un mail listado sin rol PAGOS o inactivo se ignora.
- Métodos: `buscarEmailsPagadores(nombreSector)` (Para del mail), `obtenerCopiaListaParaPago(nombreSector)` (null si lo paga Administración), `filtrarOrdenesQuePaga(usuarioId, ordenes)` (Excel). Specs en el `.spec.ts` de al lado.

### Mail de "lista para pago" (OP → APROBADO, el único que va a `ROL_PAGOS`)

- Para = `buscarEmailsPagadores(sector de la OP)`. CC = `copiaListaParaPago` si el sector paga por su cuenta; si no, la copia del sector de siempre (`resolverCopia` en `orden-pago-estado-cambiado.oyente.ts`).
- HELIOTEC: Para acosta + rodriguez, CC garfinkel. Resto: Para albornoz, soto, marichal, rodriguez; CC la copia del sector.
- Incluye la OP de pago único (sale por el mismo mail). Los demás mails de OP/OC no cambiaron de destinatarios.
- Refactor sin cambio de comportamiento en ese oyente: `buscarUsuariosPorTipo` → `buscarEmailsPorTipo` (devuelve emails) y el bloque "pendiente va al aprobador asignado" pasó a `buscarEncargados`.

### CC real en todos los mails de OC y OP

- `CorreoService.enviar(para, asunto, cuerpo, copia = [])` manda `ccRecipients` a Graph. Los dos oyentes pasan la copia del sector como `copia` en vez de mezclarla en Para.
- `src/notificaciones/separar-destinatarios.ts` (función pura + spec): saca repetidos (sin importar mayúsculas), quien está en Para no se repite en CC, y **si Para queda vacío la copia pasa a Para** (antes iban todos juntos en Para, así nadie deja de recibir un mail que recibía).

### Excel de pagos (`GET /exportacion-pagos`)

- El controller pasa el usuario logueado; el service filtra las OP aprobadas con `filtrarOrdenesQuePaga`. acosta baja solo HELIOTEC; rodriguez todo; albornoz/soto/marichal todo menos HELIOTEC. Query, filas y formato sin cambios; el frontend no cambió.

### Pendiente / fuera de alcance

- ~~Permiso de confirmar/observar pago por sector~~ y ~~tarjetas y listado "para pagar" con todos los sectores~~ — **resueltos el 2026-12-22**, ver la sección siguiente.
- Verificado con `tsc`, `eslint`, `jest` (36/36) y arranque de la app (DI ok). **No** se probó un mail ni un Excel reales en local (Docker no estaba levantado) — probar antes de mergear, con el envío de mails desactivado (el `.env` local manda mails reales).

### Solo paga el sector quien le corresponde (2026-12-22, rama `pagar-solo-sectores-propios`)

- `confirmar-pago`, `observar-pago` y `resolver-observacion` exigen, además del rol PAGOS (`@Roles`), que al usuario le toque pagar el sector de la OP: `validarPuedePagar` en `OrdenesPagoAprobacionService` → `PagadoresOrdenPagoService.puedePagar`. Si no, 403 `NO_PAGA_ESTE_SECTOR`, sin cambio de estado ni mails.
- `GET /pagadores/mis-sectores` (rol PAGOS): ids de los sectores que paga el usuario logueado. Lo usa el front para no copiar la regla. Va en su propio controller porque bajo `/ordenes-pago` lo capturaría `GET /ordenes-pago/:id`.
- `PagadoresOrdenPagoService` ahora también depende de `ISectoresRepositorio` (la OP trae `sectorId` y la configuración es por nombre). El usuario se lee de la base, no del token.
- **Decisión: sin respaldo de ADMIN.** Un ADMIN sin rol PAGOS no paga, y HELIOTEC lo pagan solo acosta y rodriguez; sumar a alguien es cambiar `SECTORES_CON_PAGO_PROPIO` y deployar.
- Specs: `pagadores-orden-pago.service.spec.ts` y `ordenes-pago-aprobacion.service.spec.ts`.

### La factura de una OP pagada no se reemplaza (2026-12-22, rama `factura-op-pagada`)

- `PATCH /ordenes-pago/:id/factura` responde 409 `FACTURA_DE_ORDEN_PAGADA` si la OP está PAGADO **y ya tiene factura** (reemplazarla borraba el PDF anterior). Una OP pagada **sin** factura sí permite adjuntarla, porque puede llegar después del pago. En los demás estados no cambia. Spec en `ordenes-pago.service.spec.ts`.

---

## Plan de etapas

### Etapa 1 — Scaffolding y configuración base
Inicializar proyecto NestJS. Configurar Prisma 7 con adaptador PrismaPg. Configurar Jest. Configurar variables de entorno. Estructura de carpetas base. Módulo `PrismaModulo`. Filtro global de excepciones. Pipe global de validación.

### Etapa 2 — Auth
Módulo `AuthModulo` completo. JWT + Passport. `JwtGuardia` y `RolesGuardia`. Decorator `@Roles`. Endpoints: `POST /auth/login`, `GET /auth/perfil`. Seed con usuarios de prueba por rol.

### Etapa 3 — Catálogos base
Módulos `UsuariosModulo`, `SectoresModulo`, `ProveedoresModulo`, `ClientesModulo`. CRUD completo con repositorios e interfaces. Alta on-the-fly de proveedores y clientes desde el formulario de OC.

### Etapa 4 — Proyectos y cotizaciones
Módulos `ProyectosModulo` y `CotizacionesModulo`. Un proyecto pertenece a un cliente, tiene varias cotizaciones (pueden cambiar con el tiempo). Una cotización tiene proveedor, monto total y moneda. El sistema calcula automáticamente el avance de pago por proyecto sumando las OCs pagadas contra el monto cotizado.

### Etapa 5 — Órdenes de compra (núcleo)
Módulo `OrdenesCompraModulo`. Factory, Repository, Chain of Responsibility para validaciones. CRUD. Número correlativo con secuencia PostgreSQL. Relaciones con proveedor, cliente, proyecto, cotización (todas opcionales salvo proveedor). Upload de factura PDF con almacenamiento en Railway Volumes (puerto/adaptador igual que `mvp-control-de-equipos-seg`). Validación: solo PDF, máximo 10MB.

### Etapa 6 — Motor de aprobación
Strategy + Registry. Transiciones de estado incluyendo `PAGO_OBSERVADO`. Historial de estados. Endpoints de transición (`/enviar`, `/aprobar`, `/rechazar`, `/observar-pago`, `/confirmar-pago`, `/anular`). Validación de rol por transición: solo `PAGOS` puede transicionar a `PAGO_OBSERVADO` y `PAGADO`.

### Etapa 7 — Comentarios
Módulo `ComentariosModulo`. Hilo por OC. Crear comentario cambia estado a `EN_CONSULTA`. Responder del solicitante vuelve a `PENDIENTE`.

### Etapa 8 — Notificaciones
Módulo `NotificacionesModulo`. Microsoft Graph. Oyentes Observer por evento. Mails en cada transición de estado. Notificación de próximo pago de compromiso con `@nestjs/schedule`.

### Etapa 9 — Auditoría
Decorator `@Auditable`. `AuditoriaServicio`. Endpoint `GET /auditoria` solo para ADMIN.

### Etapa 10 — Seed de datos reales y ajustes finales
Seed con sectores, usuarios reales (sin contraseñas reales), proveedores del historial Excel. Migración de historial de OCs existente. Deploy en Railway.
