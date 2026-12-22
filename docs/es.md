# Knocki

Knocki convierte cualquier superficie (una mesa, una pared, una puerta) en un mando a distancia: dé golpecitos siguiendo un patrón y se inicia una escena de Gladys. Esta integración conecta Gladys con su cuenta Knocki a través de la nube de Knocki y recibe cada gesto en tiempo real.

## Antes de empezar

- Un sensor Knocki, configurado con la app móvil **Knocki**.
- En la app, a cada gesto que Gladys deba recibir, añádale una acción **Home Assistant** (Gladys usa el mismo relé que Home Assistant). Cada una de estas _tareas_ se convierte en un dispositivo en Gladys, con el nombre de la tarea.
- Una conexión a Internet: Knocki no tiene API local, cada gesto pasa por la nube de Knocki.

## Instalación

1. En Gladys, abra **Integraciones** y después la tienda de integraciones externas.
2. Busque **Knocki** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

1. Abra la pestaña **Configuración** de la integración.
2. Introduzca el **correo** y la **contraseña** de su cuenta Knocki y guarde.
3. Haga clic en **Probar la conexión**: la integración indica cuántas tareas ha encontrado.

El estado de conexión en la parte superior de la pantalla indica si la nube de Knocki ha aceptado las credenciales. Si el enlace en tiempo real con Knocki se pierde más de un minuto, el estado lo indica hasta que vuelve.

## Dispositivos

Abra la pestaña **Descubrimiento**: cada tarea Knocki aparece como un dispositivo con una función **Knock** (un botón). Añada las que quiera. Cada vez que alguien hace el gesto, el dispositivo recibe un clic: úselo en una escena con el disparador estándar **Estado de un dispositivo**, o con los disparadores Knocki de abajo.

Una tarea añadida en la app Knocki aparece sola (o tras **Actualizar** la pestaña Descubrimiento). Renombrar una tarea conserva el mismo dispositivo.

## Escenas y paneles

Disparadores de escena:

- **Gesto Knocki tocado**: alguien ha hecho el gesto de una tarea. Filtre por una tarea o deje vacío para todas. Variables: el nombre de la tarea y el identificador del sensor Knocki.
- **Tarea Knocki modificada**: se ha añadido, renombrado o eliminado una tarea en la app Knocki. Filtre por el tipo de cambio.
- **Conexión con la nube de Knocki modificada**: el enlace en tiempo real con Knocki se perdió más de un minuto, o ha vuelto.

Acciones de escena:

- **Actualizar las tareas Knocki**: vuelve a leer la lista de tareas. Resultado: el número de tareas.
- **Obtener el último toque Knocki**: cuándo se tocó por última vez una tarea (o cualquiera). Resultados: si se ha detectado un toque, el nombre de la tarea y los segundos desde el toque (-1 si no hay ninguno).

Widget de panel **Knocki**: los toques de las últimas 24 horas, el número de tareas, las tareas con la fecha de su último toque, la conexión con la nube de Knocki y un botón **Actualizar**.

## Privacidad

Su contraseña de Knocki solo se envía a la nube de Knocki, para iniciar sesión. La fecha del último toque de cada tarea se guarda en el volumen de datos de la integración para que el widget sobreviva a un reinicio.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-knocki/issues).
