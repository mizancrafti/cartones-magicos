# App de pruebas de la colección

Para que Miguel pruebe la colección en el móvil, instalada como una app más, mientras se hace. La app oficial y la de Marcos no se tocan.

| | Oficial | Pruebas |
|---|---|---|
| Rama | `main` | `miguel/coleccion` |
| Web en el portátil | `localhost:8088` | `localhost:8089` |
| Datos | — | PocketBase propio, en `deploy/pruebas/pb_data` |
| Dirección (ejemplo) | la actual | `pruebas.soroban.sarl` |

## Poner en marcha (una vez)

```bash
git clone -b miguel/coleccion https://github.com/mizancrafti/cartones-magicos.git cartones-pruebas
cd cartones-pruebas/deploy/pruebas
docker compose up -d --build
curl -I http://localhost:8089            # 200
curl http://localhost:8089/api/health    # {"code":200,...}
```

1. **Cuenta de administrador de PocketBase:** abrir `http://localhost:8091/_/` en el portátil y crearla. El panel no sale por el túnel.
2. **Usuarios de prueba:** en el panel, colección `users` → crear el de Miguel (correo, contraseña y `display_name`).
3. **Túnel:** añadir `pruebas.soroban.sarl` → `http://localhost:8089`, igual que la oficial.
4. **Actualización automática:** el mismo temporizador de systemd que la oficial, pero ejecutando `deploy/pruebas/actualizar.sh` en esta carpeta. Si cambian las tablas (`deploy/pocketbase/`), reinicia PocketBase para aplicarlas.

## Qué hay

- La dirección de pruebas abre directamente `app/coleccion/` (Mi colección). Se instala en el móvil como "Cartones (pruebas)".

- `../pocketbase/Dockerfile`: PocketBase en un contenedor (versión 0.40.6).
- `../pocketbase/pb_migrations/`: las tablas, con los nombres de `docs/NORMAS.md`. Cada usuario solo ve y cambia lo suyo (probado: otro usuario no ve, no crea ni borra copias ajenas).
- `pb_data/` guarda los datos de prueba y **no se sube a GitHub**.
