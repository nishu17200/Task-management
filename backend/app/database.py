from sqlalchemy import create_engine
from sqlalchemy.engine import URL
from sqlalchemy.orm import declarative_base, sessionmaker
import os
import logging

logger = logging.getLogger(__name__)

def build_database_url():
    """Build the database URL from environment variables.

    Defaults to the local SQLite database for development. In Google Cloud,
    set either DATABASE_URL directly or use Cloud SQL variables.
    """
    database_url = os.getenv("DATABASE_URL")
    if database_url:
        return database_url

    db_name = os.getenv("DB_NAME")
    db_user = os.getenv("DB_USER")
    db_password = os.getenv("DB_PASSWORD")
    db_host = os.getenv("DB_HOST")
    db_port = int(os.getenv("DB_PORT", "3306"))
    cloud_sql_connection_name = os.getenv("CLOUD_SQL_CONNECTION_NAME")

    if db_name and db_user and db_password and cloud_sql_connection_name:
        return URL.create(
            drivername="mysql+pymysql",
            username=db_user,
            password=db_password,
            database=db_name,
            query={"unix_socket": f"/cloudsql/{cloud_sql_connection_name}"},
        )

    if db_name and db_user and db_password and db_host:
        return URL.create(
            drivername="mysql+pymysql",
            username=db_user,
            password=db_password,
            host=db_host,
            port=db_port,
            database=db_name,
        )

    return "sqlite:///./tasks.db"


# Database configuration
DATABASE_URL = build_database_url()


def is_sqlite_url(database_url) -> bool:
    if isinstance(database_url, URL):
        return database_url.drivername.startswith("sqlite")
    return str(database_url).startswith("sqlite")


engine_options = {
    "echo": False,
    "pool_pre_ping": True,
}

if is_sqlite_url(DATABASE_URL):
    engine_options["connect_args"] = {"check_same_thread": False}
else:
    engine_options["pool_recycle"] = 1800

# Create database engine
engine = create_engine(DATABASE_URL, **engine_options)

# Create session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Create base for models
Base = declarative_base()

# Run migrations on startup
def init_db():
    """Initialize database and run migrations"""
    try:
        from .migrations import run_migrations
        migration_result = run_migrations(engine)
        if migration_result['success']:
            logger.info("Database migrations completed successfully")
        else:
            logger.warning(f"Some migrations failed: {migration_result['failed']}")
    except Exception as e:
        logger.error(f"Failed to run migrations: {str(e)}")
        raise

# Dependency function for database session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
