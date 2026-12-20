# Notas para Claude

## Versión de la app

- La versión está en `package.json` (`"version"`) y la app la muestra en el menú lateral y al final de Ajustes.
- **En cada commit, sube la versión** con `npm version <nueva> --no-git-tag-version` (actualiza también `package-lock.json`) e inclúyela en el mismo commit. Pon la versión al principio del mensaje del commit, p. ej. `v1.0.2: …`.
- Qué número subir (x.y.z):
  - **z (1.0.x)**: correcciones y retoques pequeños.
  - **y (1.x.0)**: funciones nuevas (z vuelve a 0).
  - **x (x.0.0)**: cambios grandes que cambian la forma de trabajar o los datos (y y z vuelven a 0).

## Publicar

- La rama de producción es `claude/wizardly-goldberg-yy6l1w`; pasar cambios ahí solo cuando el usuario lo pida.
- `npm run deploy` publica la web y las reglas de Firestore (`firestore.rules`).
