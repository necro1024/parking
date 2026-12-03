# Parking UTP - Backend

API REST desarrollada con Node.js, Express, TypeScript y PostgreSQL.

## Desarrollo local

1. Instalar Node.js 20 o superior.
2. Entrar a la carpeta `backend`.
3. Ejecutar `npm install`.
4. Copiar `.env.example` a `.env` y configurar `DATABASE_URL`.
5. Ejecutar `database/schema.sql` en PostgreSQL.
6. Ejecutar `npm run dev`.

## Railway

Configurar el servicio para desplegar desde la raíz del repositorio con:

- Root Directory: `/backend`
- Build Command: `npm install && npm run build`
- Start Command: `npm start`
- Variable: `DATABASE_URL` (referenciar la variable del servicio PostgreSQL)
- Variable: `CORS_ORIGIN` (URL pública del frontend)

Añadir PostgreSQL al proyecto Railway. Ejecutar manualmente el contenido de `database/schema.sql` en el Query del servicio PostgreSQL antes de usar la API.

## Rutas principales

- `GET /api/health`
- `GET /api/parking/summary`
- `GET /api/parking/zones`
- `GET /api/parking/records?status=EN_CURSO`
- `POST /api/parking/entries`
- `POST /api/parking/records/:id/exit`
- `PATCH /api/parking/records/:id/zone`
- `GET/PUT /api/parking/config`
- `GET/POST /api/parking/incidents`
- `PATCH /api/parking/incidents/:id/resolve`

Los cuerpos JSON de ingreso usan `plate`, `role`, `vehicleType` y `zoneId). La API valida las reglas de autorización y la capacidad de las zonas en el servidor.

## Importante

Esta rama incorpora el backend y el script SQL. El frontend Angular aún utiliza su servicio local; debe adaptarse para consumir estos endpoints en una tarea posterior. No configurar secretos en GitHub: usar las variables de entorno de Railway.
