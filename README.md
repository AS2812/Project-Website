# Aura Store – Full Stack App (Express + SQL Server)

This repo turns the provided HTML/CSS and SQL schema into a working store application. It uses **Express + EJS** on the server, **SQL Server** for persistence, and REST APIs for authentication, products, cart, checkout, and order history.

## Project Structure

- `src/server.js` – Express bootstrap, view engine, routing, middleware.
- `src/routes/api.js` – REST endpoints for auth, categories, products, cart, orders, profile.
- `src/routes/views.js` – Server-rendered pages (home, products, product detail, cart, orders, account).
- `src/controllers/*` – Business logic for each domain area.
- `src/utils/db.js` – SQL Server connection pool (mssql driver).
- `views/` – EJS views and partials.
- `public/` – Static assets (CSS, images, JS).
- `OnlineStore.sql` / `scripts/sqlserver-init.sql` – SQL Server schema + seed data (adapted from your original).
- `.env.example` – Environment variable template.

## Prerequisites

- Node.js 18+ and npm
- SQL Server reachable at `localhost` (or update `.env`)

## Setup & Run

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Create database and schema**
   - Open a SQL Server shell or `sqlcmd` and run:
     ```bash
     sqlcmd -S localhost -U sa -P "YourStrong!Passw0rd" -i OnlineStore.sql
     ```
     (Adjust user/password/server/port as needed.)
3. **Configure environment**
   - Copy `.env.example` to `.env` and set database credentials and `JWT_SECRET`.
4. **Start the app**
   ```bash
   npm start
   ```
   Visit `http://localhost:3000`.

## API Overview (all JSON, send cookies with `credentials: include`)

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- **Categories**: `GET /api/categories`, `POST /api/categories`, `PUT /api/categories/:id`, `DELETE /api/categories/:id`
- **Products**: `GET /api/products`, `GET /api/products/:id`, `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id`
- **Cart** (auth required): `GET /api/cart`, `POST /api/cart` (`product_id`, `quantity`), `PATCH /api/cart/:itemId`, `DELETE /api/cart/:itemId`
- **Orders** (auth required): `POST /api/orders/checkout` (`shipping_add?`, `payment_method?`), `GET /api/orders`, `GET /api/orders/:id`
- **Profile** (auth required): `GET /api/profile`, `PUT /api/profile`

## Frontend Pages

- `/` Home/hero + featured products
- `/products` Product listing with category filter
- `/products/:id` Product detail + add-to-cart
- `/account` Login/Register
- `/cart` Cart management + checkout (uses authenticated API)
- `/orders` Order history (auth required)

## Notes

- DB schema matches the provided `OnlineStore.sql` (converted to SQL Server types, `IDENTITY` keys, check constraints instead of `ENUM`, and triggers for totals/stock).
- Passwords are stored hashed (bcrypt) via the API.
- JWT is set as an httpOnly cookie after login/register.
- All SQL uses parameterized queries via the `mssql` driver.
- Seed data loads sample categories/products; create users via `/api/auth/register`.

## Deployment Hints

- Set `DB_ENCRYPT=true` when using Azure SQL or TLS-secured SQL Server.
- If hosting behind HTTPS, set the auth cookie `secure` flag to true.
