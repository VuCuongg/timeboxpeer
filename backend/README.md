# Backend (Node.js + Express + MongoDB)

The frontend uses this API for authentication and application data. MongoDB must be available before the backend starts.

## Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` and replace `JWT_SECRET` with a random secret.
4. Start the backend from this directory with `npm run dev`.

The API listens on `http://localhost:3001`. The Vite development server proxies `/api` requests to it.

Create accounts through the app's registration page. The sample seed script contains placeholder password hashes and is not a login account source.