# 🎁 Zas! · Juego del Ángel

**Zas!** es la aplicación web para organizar el **Juego del Ángel** (amigo invisible): crea un
evento, invita a tus amigos y deja que el sorteo secreto reparta los regalos sin que nadie descubra
a su ángel.

> El nombre visible del producto es **Zas!**. Como GitHub y npm no admiten `!` en nombres de
> repositorio/paquete, el identificador técnico es `zas` (paquete, repo y ruta de Pages).

- **Frontend:** React 19 + Vite 6 + React Router (`HashRouter`).
- **Backend:** Supabase (Auth + PostgreSQL + Row Level Security).
- **Despliegue:** GitHub Actions → GitHub Pages, con `base` calculada automáticamente.

Cada usuario solo puede leer **su propia asignación** (`angel_id = auth.uid()`). Ni el organizador ni
el resto de participantes pueden consultar la lista completa desde el cliente: el sorteo se ejecuta
en una función `SECURITY DEFINER` y la tabla `assignments` no permite escrituras desde la API.

Opcionalmente existen **administradores globales** (`app_admins`): ven todos los eventos y pueden
emparejar a mano los que aún no se han sorteado. En cuanto hay sorteo, ni siquiera un administrador
puede cambiar el resultado.

---

## Estructura del proyecto

```text
.
├─ .github/workflows/deploy.yml   # CI/CD a GitHub Pages
├─ .env.example                   # plantilla de variables de entorno
├─ .nvmrc                         # Node 22
├─ index.html
├─ package.json
├─ vite.config.js                 # base para GitHub Pages
├─ public/
│  └─ favicon.svg
├─ supabase/
│  ├─ schema.sql                  # tablas + funciones + RLS + permisos
│  └─ email-templates/            # HTML con la marca para los correos de Supabase
│     ├─ confirm-signup.html
│     └─ reset-password.html
└─ src/
   ├─ main.jsx
   ├─ App.jsx                     # HashRouter y rutas
   ├─ styles.css
   ├─ components/
   │  ├─ AddParticipantForm.jsx   # búsqueda de usuarios y alta en el evento
   │  ├─ AdminPairing.jsx         # emparejamiento manual (solo admin, antes del sorteo)
   │  ├─ AdminRoute.jsx           # protege /admin
   │  ├─ Alert.jsx
   │  ├─ AppLayout.jsx            # cabecera, navegación y footer
   │  ├─ EventCard.jsx
   │  ├─ Loader.jsx
   │  ├─ MyAssignment.jsx         # "tu amigo invisible" (solo tu fila)
   │  └─ ProtectedRoute.jsx
   ├─ context/
   │  └─ AuthContext.jsx          # sesión, perfil, recuperación y cambio de contraseña
   ├─ lib/
   │  ├─ api.js                   # consultas a Supabase y RPCs
   │  ├─ errors.js                # errores de Supabase en español
   │  ├─ format.js                # fechas, moneda, iniciales
   │  └─ supabase.js              # cliente de Supabase y persistencia de sesión
   └─ pages/
      ├─ AccountPage.jsx          # perfil y cambio de contraseña (/cuenta)
      ├─ AdminPage.jsx            # panel de administración (todos los eventos)
      ├─ DashboardPage.jsx        # mis eventos (organizados y en los que participo)
      ├─ EventDetailPage.jsx      # participantes, sorteo y asignación
      ├─ ForgotPasswordPage.jsx   # solicitar enlace de recuperación (/recuperar)
      ├─ LoginPage.jsx
      ├─ NewEventPage.jsx
      ├─ NotFoundPage.jsx
      └─ RegisterPage.jsx
```

---

## 1. Crear el proyecto en Supabase

1. Entra en [supabase.com](https://supabase.com) y crea un proyecto nuevo. Puedes llamarlo
   **Zas!** en el panel; el nombre es solo una etiqueta y no afecta al código.
2. Cuando termine de aprovisionarse, copia en **Project Settings → API**:
   - `Project URL` → será `VITE_SUPABASE_URL`.
   - `anon public key` → será `VITE_SUPABASE_ANON_KEY`.
3. Abre **SQL Editor → New query**, pega el contenido completo de
   [`supabase/schema.sql`](supabase/schema.sql) y pulsa **Run**.

> Renombrar el proyecto de Supabase a **Zas!** (o a cualquier otro nombre) es solo cosmético: no
> cambia la URL del proyecto, ni la base de datos, ni las variables `.env`. Si creas un proyecto
> nuevo, actualiza `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` y vuelve a ejecutar el SQL.

El script crea:

| Objeto | Para qué sirve |
| --- | --- |
| `profiles` | Perfil público (`id`, `username`). **No guarda el email.** |
| `events` | Evento, organizador, fecha, monto y moneda. |
| `event_participants` | Relación N:M usuario ↔ evento. |
| `assignments` | Resultado del sorteo (`angel_id` → `giftee_id`). |
| `app_admins` | Administradores globales (se gestionan desde el SQL Editor). |
| `run_draw(event_id)` | Sorteo en ciclo cerrado; solo el organizador. |
| `admin_set_pairs(event_id, pairs)` | Emparejamiento manual; solo admin y solo antes del sorteo. |
| `is_admin()` | Indica si el usuario actual es administrador. |
| `search_profiles(query)` | Busca por username o email y devuelve solo `username`. |
| `username_available(username)` | Comprobación antes de registrarse. |
| `ensure_profile()` | Repara cuentas sin perfil. |
| Triggers | Crean el perfil al registrarse y añaden al organizador al evento. |

### Reglas de seguridad que aplica el SQL

- `assignments`: `SELECT` únicamente cuando `angel_id = auth.uid()`.
  Sin políticas de `INSERT`/`UPDATE`/`DELETE` y sin permisos de escritura: nadie puede crear ni leer
  asignaciones ajenas desde el cliente.
- `events`: visibles solo para el organizador y sus participantes.
- `event_participants`: el organizador añade o quita gente **solo antes** del sorteo; cualquier
  participante puede salir antes del sorteo.
- `events.drawn_at` no se puede modificar con la API (grant por columnas): solo lo cambia la función
  del sorteo.
- `app_admins` no tiene políticas RLS ni permisos para `anon`/`authenticated`: solo se puede leer a
  través de `is_admin()` (`SECURITY DEFINER`). Los admins ven todos los eventos, pero **no** pueden
  leer `assignments` ajenas y `admin_set_pairs()` rechaza cualquier cambio si `drawn_at` no es `null`.
- Los emails viven en `auth.users` y nunca se devuelven; la búsqueda por email es una función
  `SECURITY DEFINER` que solo retorna el `username`.

---

## 2. Configurar la autenticación

En el panel de Supabase:

1. **Authentication → Providers → Email**: deja el proveedor habilitado.
2. **Authentication → URL Configuration**:
   - `Site URL`: `https://aldairgomez.github.io/Zas/`
   - `Redirect URLs`: añade la misma URL y `http://localhost:5173/`.
3. **Confirmación de correo**:
   - Para probar rápido puedes desactivarla en **Authentication → Providers → Email**.
   - En producción déjala activada. La app avisa de que hay que abrir el enlace del correo y el
     registro usa el flujo **PKCE**, compatible con `HashRouter`.
4. Si quieres correos propios, configura SMTP en **Authentication → SMTP Settings**.

> El registro guarda el `username` en los metadatos del usuario y un trigger crea la fila de
> `profiles` automáticamente. Si el username ya existe, el trigger añade un sufijo único.

### Personalizar los correos

Supabase envía correos genéricos si no cambias las plantillas. En `supabase/email-templates/` hay
dos plantillas con la marca de Zas! listas para pegar:

| Archivo | Cuándo se envía | Plantilla en el panel |
| --- | --- | --- |
| `confirm-signup.html` | Al registrarse, para confirmar la cuenta | **Confirm signup** |
| `reset-password.html` | Al pedir «¿Olvidaste tu contraseña?» | **Reset password** |

Para aplicarlas:

1. Abre **Authentication → Emails** (o **Email Templates**) en el panel de Supabase.
2. Elige la plantilla, borra el contenido y pega el HTML del archivo correspondiente.
3. Mantén el asunto que prefieras (por ejemplo `Confirma tu cuenta en Zas!` y
   `Recupera tu contraseña de Zas!`).
4. Pulsa **Save**.

> No borres las variables `{{ .ConfirmationURL }}` ni `{{ .Token }}`: son las que insertan el
> enlace y el código reales. Los archivos solo cambian el diseño, no el flujo.

Para que los correos salgan desde tu propio dominio (y no desde `noreply@mail.app.supabase.io`),
configura **Authentication → SMTP Settings** con un proveedor como Resend, Brevo o Amazon SES.
Sin SMTP propio, el correo integrado de Supabase tiene un límite de envíos por hora.

### Sesión, contraseña y recuperación

- **Mantener la sesión iniciada**: la casilla del login decide dónde se guarda la sesión.
  - Marcada (por defecto): `localStorage`, así no hay que volver a entrar al cerrar el navegador.
  - Desmarcada: `sessionStorage`, la sesión se borra al cerrar la pestaña.
  - Los verificadores PKCE se guardan siempre en `localStorage` para que los enlaces de los
    correos funcionen aunque se abran en otra pestaña.
- **Cambiar contraseña**: en `/#/cuenta` (enlace **Cuenta** en la cabecera). Pide la contraseña
  actual antes de guardar la nueva.
- **Recuperar contraseña**: en `/#/recuperar` (enlace «¿Olvidaste tu contraseña?» del login).
  Envía un correo con un enlace que abre la app en modo recuperación; allí solo hay que escribir la
  contraseña nueva. El enlace caduca en 1 hora.


---

## 3. Ejecutar en local

Necesitas **Node 20+** (recomendado 22).

```bash
npm install
```

Copia la plantilla de entorno y rellena tus credenciales:

```bash
# Linux / macOS
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-public-key
```

Arranca el servidor:

```bash
npm run dev
```

Abre `http://localhost:5173`. Verás un aviso si falta el `.env`.

> La `anon key` es pública por diseño; la seguridad real está en RLS. **Nunca** pongas la
> `service_role key` en el frontend.

### Probar el flujo completo

1. Crea 3 cuentas (usa ventanas de incógnito o cierra sesión entre registros).
2. Con la cuenta A crea un evento.
3. En el detalle del evento, busca por **username o email** a B y C y agrégalos.
4. Pulsa **Realizar sorteo**.
5. Entra con B y C: cada uno verá únicamente el nombre de la persona a la que regala. A (organizador)
   también participa y ve solo su propia asignación.

---

## 4. Subir el proyecto a GitHub

> ⚠️ GitHub **no permite `!`** en el nombre del repositorio. La marca es **Zas!**, pero el repo
> se llama `Zas` (sin `!`). El nombre del repo determina la subruta de Pages, que en este caso es
> `/Zas/` (**distingue mayúsculas**).

Repositorio: <https://github.com/AldairGomez/Zas>

```bash
git init -b main
git add .
git commit -m "Zas! · Juego del Ángel con React, Vite y Supabase"
git remote add origin https://github.com/AldairGomez/Zas.git
git push -u origin main
```

El archivo `.env` está en `.gitignore`, así que tus credenciales locales no se suben.

---

## 5. Desplegar en GitHub Pages

1. En el repositorio: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. En **Settings → Secrets and variables → Actions → pestaña Variables**, crea:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

   (También funcionan como *Secrets*: el workflow usa `vars.*` y cae a `secrets.*` si no existen).
3. Ve a la pestaña **Actions** y ejecuta el workflow **Deploy a GitHub Pages**, o haz cualquier
   `push` a `main`.
4. Cuando termine, la URL será:

   ```text
   https://aldairgomez.github.io/Zas/
   ```

5. Vuelve a Supabase → **Authentication → URL Configuration** y pon esa URL como `Site URL`
   (y añádela a `Redirect URLs` si no lo hiciste).

### Cómo se resuelve la subruta de Pages

`vite.config.js` calcula la base así:

```js
const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'zas'
const pagesBase = process.env.VITE_BASE_PATH ?? `/${repoName}/`
```

En GitHub Actions, `GITHUB_REPOSITORY` vale `usuario/repo`, por lo que los assets se compilan con
`/<repo>/` automáticamente. En desarrollo se usa `/`. Si compilas a mano para otro repositorio:

```bash
VITE_BASE_PATH=/mi-repo/ npm run build
```

Si usas un dominio propio o un repositorio de usuario (`usuario.github.io`), la base debe ser `/`:

```bash
VITE_BASE_PATH=/ npm run build
```

### Por qué no hay 404 al recargar

La app usa `HashRouter`: las rutas son `https://…/Zas/#/events/123`. GitHub Pages siempre
entrega `index.html` y el enrutado ocurre en el navegador, así que recargar o compartir un enlace
funciona sin configurar redirecciones en el servidor.

---

## 6. Comandos disponibles

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo en `http://localhost:5173`. |
| `npm run build` | Genera `dist/` con la base de GitHub Pages. |
| `npm run preview` | Sirve `dist/` en `http://localhost:4173/Zas/`. |

---

## 7. Problemas frecuentes

| Síntoma | Causa / solución |
| --- | --- |
| Pantalla en blanco en Pages | `base` incorrecta. Comprueba que `dist/index.html` referencia `/<repo>/assets/...`. El workflow lo calcula solo; si desplegaste a mano, exporta `VITE_BASE_PATH`. |
| 404 al recargar | Debe usarse `HashRouter` (ya configurado) o un `404.html` que reenvíe a `index.html`. |
| `new row violates row-level security policy` | No has ejecutado `supabase/schema.sql`, el usuario no tiene perfil o intentas añadir participantes después del sorteo. |
| `Could not find the function public.run_draw` | Falta ejecutar el SQL completo o no se concedieron permisos de `EXECUTE`. |
| `Could not find the function public.is_admin` / `admin_set_pairs` | Tienes una versión antigua del esquema: vuelve a ejecutar `supabase/schema.sql`. |
| No aparece el enlace **Admin** | El usuario no está en `app_admins` (ver sección 9) o falta reejecutar el SQL. |
| El enlace del correo lleva a `localhost` | Configura `Site URL` y `Redirect URLs` en Supabase con la URL de Pages. |
| El registro no inicia sesión | Confirmación de email activada: abre el enlace del correo. Para pruebas, desactívala temporalmente. |
| «Falta configurar Supabase» | No existen `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` en el entorno de build. |
| No encuentra usuarios al buscar por email | El usuario debe haberse registrado y el email debe coincidir parcialmente (mínimo 2 caracteres). |

---

## 8. Detalles del sorteo

`public.run_draw(p_event)`:

1. Comprueba que quien llama es el organizador.
2. Carga los participantes en orden aleatorio.
3. Exige al menos 2 participantes.
4. Borra asignaciones anteriores del evento (permite volver a sortear).
5. Genera un **ciclo cerrado**: `participante[i] → participante[i+1]`, y el último regala al primero.
6. Marca `events.drawn_at`.

Esto garantiza que nadie se saque a sí mismo, que todos regalen y reciban exactamente una vez, y
que el reparto no forme parejas sueltas sino un único círculo.

---

## 9. Administración

El panel vive en `/#/admin` y el enlace **Admin** solo aparece en la cabecera si el usuario es
administrador global.

### Nombrar administrador

1. Registra la cuenta normalmente en la app (o créala en **Authentication → Users**).
2. En **SQL Editor** ejecuta, cambiando el email:

```sql
insert into public.app_admins (user_id)
select id from auth.users where email = 'admin@ejemplo.com'
on conflict (user_id) do nothing;
```

Para revocar el rol:

```sql
delete from public.app_admins
 where user_id = (select id from auth.users where email = 'admin@ejemplo.com');
```

> `app_admins` no es accesible desde la API. Para consultar quién es admin, hazlo desde el
> SQL Editor.

### Qué puede hacer un administrador

| Acción | Admin |
| --- | :---: |
| Ver cualquier evento y su lista de participantes | ✅ |
| Añadir o quitar participantes | ❌ (lo hace el organizador) |
| Emparejar a mano si el evento no se ha sorteado | ✅ |
| Cambiar parejas después del sorteo | ❌ (bloqueado en la base de datos) |
| Leer las asignaciones ajenas desde la API | ❌ |
| Ejecutar el sorteo aleatorio | Solo si organiza ese evento |

Al guardar un emparejamiento manual se valida que estén todos los participantes, sin repetir a
nadie y sin que alguien se regale a sí mismo. Después se cierran las inscripciones y el sorteo
(`drawn_at`), y cada participante sigue viendo únicamente su propia pareja.

### Actualizar una base de datos ya existente

Si ya habías ejecutado `schema.sql` antes de esta versión, **vuelve a ejecutarlo completo**. Es
idempotente (`create ... if not exists`, `create or replace`, `drop policy if exists`): no borra
eventos, participantes ni asignaciones.

---

Hecho con cariño para repartir ilusión. ✨
