# Google Cloud Deployment

This project is prepared for Cloud Run + Cloud SQL MySQL.

Known Google Cloud values:

- Project ID: `taskmanagement-502509`
- Region: `us-central1`
- Cloud SQL instance: `taskdb`
- Cloud SQL connection name: `taskmanagement-502509:us-central1:taskdb`
- Database name: `taskmanagement`

## 1. Create an app database user

Use a strong password and keep it outside source control.

```powershell
gcloud sql users create taskapp `
  --instance=taskdb `
  --host=% `
  --password="<DB_PASSWORD>"
```

## 2. Create a Cloud Run service account

```powershell
gcloud iam service-accounts create task-management-run `
  --display-name="Task Management Cloud Run"

gcloud projects add-iam-policy-binding taskmanagement-502509 `
  --member="serviceAccount:task-management-run@taskmanagement-502509.iam.gserviceaccount.com" `
  --role="roles/cloudsql.client"
```

## 3. Deploy to Cloud Run

Run this from the `incident-management` directory.

Copy `cloudrun.env.example.yaml` to `cloudrun.env.yaml`, then fill `DB_PASSWORD` and `SECRET_KEY`.

```powershell
gcloud run deploy task-management `
  --source . `
  --region=us-central1 `
  --allow-unauthenticated `
  --service-account="task-management-run@taskmanagement-502509.iam.gserviceaccount.com" `
  --add-cloudsql-instances="taskmanagement-502509:us-central1:taskdb" `
  --env-vars-file=cloudrun.env.yaml
```

Get the service URL:

```powershell
gcloud run services describe task-management `
  --region=us-central1 `
  --format="value(status.url)"
```

Update `FRONTEND_URL` after you know the Cloud Run URL:

```powershell
gcloud run services update task-management `
  --region=us-central1 `
  --update-env-vars="FRONTEND_URL=<CLOUD_RUN_URL>"
```

## 4. Migrate local SQLite data to Cloud SQL MySQL

Run Cloud SQL Auth Proxy in one terminal:

```powershell
cloud-sql-proxy taskmanagement-502509:us-central1:taskdb --port 3306
```

Then run the migration in another terminal:

```powershell
cd backend
$env:DB_HOST="127.0.0.1"
$env:DB_PORT="3306"
$env:DB_NAME="taskmanagement"
$env:DB_USER="taskapp"
$env:DB_PASSWORD="<DB_PASSWORD>"

python -m pip install -r requirements.txt
python migrate_sqlite_to_mysql.py --sqlite tasks.db --clear-target
```

Use `--clear-target` only for the first import or when intentionally replacing the target data.
