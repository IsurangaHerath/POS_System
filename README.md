# POS System

A comprehensive Point of Sale (POS) System featuring a React frontend and Node.js/Express backend with a MySQL database. 

## Live Demo

🚀 Visit Application (Render):
https://pos-frontend-6zgs.onrender.com

Backend API (Render):
https://pos-backend-f1wt.onrender.com

Database Hosting:
The MySQL database is hosted and managed in **Aiven**.

## Quick Start Guide

### Prerequisites
1. **Node.js** (version 18 or higher)
2. **MySQL** (version 8.0 or higher)

### Step 1: Set Up the Database

1. Open MySQL Workbench or Command Line.
2. Create the Database:
   ```sql
   CREATE DATABASE pos_system;
   USE pos_system;
   ```
3. Run the SQL schema script located in `database/schema.sql`:
   ```bash
   mysql -u root -p pos_system < database/schema.sql
   ```
4. Insert Sample Data using `database/seed.sql`.

### Step 2: Set Up the Backend

1. Navigate to the backend folder:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure Environment: Create a `.env` file in the `backend` folder based on `.env.example`.
4. Start the server:
   ```bash
   npm run dev
   ```

### Step 3: Set Up the Frontend

1. Navigate to the frontend folder:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the application:
   ```bash
   npm run dev
   ```

### Step 4: Login to the Application

Once the application opens (usually at http://localhost:5173), you can register a new user or login.

## CI/CD Pipeline

[![Pipeline](https://github.com/IsurangaHerath/POS_System/actions/workflows/pipeline.yml/badge.svg?branch=main)](https://github.com/IsurangaHerath/POS_System/actions/workflows/pipeline.yml)

One GitHub Actions workflow, [`.github/workflows/pipeline.yml`](.github/workflows/pipeline.yml), takes every change through these stages:

```
SOURCE ─► BUILD ─► TEST ─► SECURITY ─► [CI passed] ─► DEPLOY ─► MONITOR
```

- **Pull requests:** lint, backend integration tests on MySQL, frontend tests, builds, `npm audit`, secret scan and CodeQL. Merging needs **CI passed**.
- **Merge to `main`:** the same checks run again, then the exact commit is deployed to staging, smoke-tested, deployed to production and smoke-tested. Production rolls back automatically on failure, and a release tag is created when it succeeds.
- **Every 15 minutes:** health checks of staging and production, reported in the run summary.

Setup (Render API key, service IDs, staging, branch protection) is described in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Project Structure Overview

```text
project-root
│
├── frontend          # React App
│   ├── src
│   ├── public
│   └── package.json
│
├── backend           # Node.js API Server
│   ├── src
│   │   ├── controllers
│   │   ├── models
│   │   ├── routes
│   │   ├── middleware
│   │   └── config
│   └── package.json
│
├── database          # SQL Scripts for schema and seed data
└── README.md
```

## Run with Docker

1. Open Docker Desktop (or just run the launcher, it starts it for you).
2. Double-click `start.cmd` (or run `powershell -File start.ps1`).
   - Frees ports 5000, 5173, 3307 from non-Docker processes.
   - Builds and starts MySQL, backend, and frontend; opens http://localhost:5173.
3. Stop with `stop.ps1` (`docker compose down`). Data persists; reset DB with `docker compose down -v`.

Ports: frontend 5173, backend 5000, MySQL 3307 (host) → 3306 (container).
