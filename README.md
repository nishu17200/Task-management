# Task Management System

A full-stack task management application built with FastAPI and React. The project provides role-based access, task assignment workflows, team and branch management, attendance tracking, notifications, and operational dashboards for internal work coordination.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Backend | FastAPI, SQLAlchemy, Pydantic |
| Frontend | React, React Router, Axios, Material UI |
| Database | SQLite for local development, MySQL-compatible configuration for deployment |
| Authentication | JWT-based authentication with role-aware routing |
| Deployment | Docker and Cloud Run compatible configuration |

## Key Features

- User authentication with admin, branch manager, team lead, and employee flows
- Task creation, assignment, status tracking, comments, and attachments
- Team, branch, and user management screens for administrative users
- Attendance, leave, work-from-home, and daily work tracking
- Dashboard views for operational summaries and user-specific workload
- Notifications, email hooks, birthday reminders, and task history logs
- Automated startup checks for default users, branches, teams, migrations, and retention cleanup

## Project Structure

```text
backend/
  app/
    routes/              API route modules
    main.py              FastAPI application entry point
    models.py            SQLAlchemy data models
    schemas.py           Pydantic request/response models
    database.py          Database configuration
  requirements.txt       Python dependencies

frontend/
  public/                Static HTML and public assets
  src/
    components/          React screens and reusable UI components
    context/             Authentication and sync contexts
    services/            API client and frontend services
    styles/              CSS modules and theme styles
    utils/               Client-side helper functions
  package.json           Frontend dependencies and scripts

Dockerfile               Production container build
cloudrun.env.example.yaml
```

## Local Setup

### Backend

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd app
python main.py
```

The API runs at `http://localhost:8000`.

### Frontend

```powershell
cd frontend
npm install
npm start
```

The frontend runs at `http://localhost:3000`.

## Environment Variables

Create `backend/.env` for local secrets. Do not commit this file.

```env
SECRET_KEY=change-this-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60

FRONTEND_URL=http://localhost:3000

# Optional SMTP configuration
SMTP_HOST=
SMTP_PORT=
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM_EMAIL=
```

Database configuration can be supplied through environment variables when deploying to a managed database. Local development can use the default SQLite database.

## Development Notes

- `backend/.env`, local databases, logs, virtual environments, build output, and dependency folders are excluded from Git.
- Run the backend before starting the frontend so API requests resolve correctly.
- API documentation is available at `http://localhost:8000/docs` when the backend is running.
- The Dockerfile can be used to build a production image that serves the backend and compiled frontend together.
