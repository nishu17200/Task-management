import sqlite3
db = sqlite3.connect(r'C:\Users\Lenovo\Desktop\Task Management\incident-management\backend\tasks.db')
cursor = db.cursor()

# Check tables
cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
tables = cursor.fetchall()
print(f'Tables: {[t[0] for t in tables]}')

# Check users
cursor.execute('SELECT id, full_name, email, role, status, email_verified FROM users')
users = cursor.fetchall()
print(f'\nUsers ({len(users)}):')
for user in users:
    print(f'  ID={user[0]}, Name={user[1]}, Email={user[2]}, Role={user[3]}, Status={user[4]}, Verified={user[5]}')

# Check tasks
cursor.execute('SELECT COUNT(*) FROM tasks')
taskCount = cursor.fetchone()[0]
print(f'\nTasks: {taskCount}')

# Check task_state_history
cursor.execute('SELECT COUNT(*) FROM task_state_history')
historyCount = cursor.fetchone()[0]
print(f'TaskStateHistory: {historyCount}')

db.close()
print("\n[OK] Database schema is intact")
