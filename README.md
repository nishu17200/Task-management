# 🚨 Incident Management System - ServiceNow Clone

ServiceNow जैसा एक complete Incident Management System जो Frontend और Backend दोनों के साथ आता है।

![Status](https://img.shields.io/badge/Status-Ready-brightgreen)
![Python](https://img.shields.io/badge/Python-3.8+-blue)
![React](https://img.shields.io/badge/React-18+-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-Latest-green)

---

## 📋 Features (विशेषताएं)

### ✅ Incident Management
- ✔️ **Create Incidents** - Auto-generated incident numbers (INC000001 format)
- ✔️ **Auto Priority Calculation** - Impact + Urgency matrix से priority calculate होती है
- ✔️ **State Tracking** - New → In Progress → Resolved → Closed
- ✔️ **Assignment** - किसी को assign करो, state auto-update होती है
- ✔️ **Resolution Notes** - Resolve करते time mandatory notes लेता है
- ✔️ **Search & Filter** - Number, caller, description से तेज़ी से खोजो

### 🎨 Frontend Features
- ✔️ ServiceNow-style clean UI
- ✔️ Sidebar navigation
- ✔️ Dashboard with statistics
- ✔️ Incident list with filters
- ✔️ Create/Edit/View incident forms
- ✔️ State and Priority badges
- ✔️ Responsive design
- ✔️ Real-time search

### ⚙️ Backend Features
- ✔️ FastAPI REST APIs
- ✔️ SQLAlchemy ORM
- ✔️ SQLite database
- ✔️ Pydantic validation
- ✔️ CORS enabled
- ✔️ Swagger/OpenAPI docs
- ✔️ Comprehensive error handling

---

## 🚀 Quick Start (5 मिनट में शुरु करो)

### 1. Backend को चलाओ

```bash
cd backend\app
python main.py
```

✓ Backend चलेगा: http://localhost:8000

### 2. Frontend को चलाओ (नया Terminal)

```bash
cd frontend
npm start
```

✓ Frontend खुलेगा: http://localhost:3000

### 3. तुरंत शुरुआत करो

1. "Create Incident" button click करो
2. Form भरो और submit करो
3. Dashboard में statistics देखो
4. Incident को assign, resolve, close करो

**विस्तार से देखने के लिए:** `QUICKSTART.md` पढ़ो

---

## 📁 Project Structure

```
incident-management/
│
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app entry point
│   │   ├── database.py          # Database connection
│   │   ├── models.py            # SQLAlchemy models
│   │   ├── schemas.py           # Pydantic schemas
│   │   ├── utils.py             # Helper functions
│   │   └── routes/
│   │       └── incidents.py     # API endpoints
│   ├── requirements.txt         # Python packages
│   └── incidents.db            # SQLite database
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Layout.js        # Main layout
│   │   │   ├── Dashboard.js     # Dashboard
│   │   │   ├── IncidentList.js  # Incidents table
│   │   │   ├── CreateIncident.js# Create form
│   │   │   └── IncidentDetail.js# Detail view
│   │   ├── services/
│   │   │   └── api.js           # API calls
│   │   ├── styles/
│   │   │   └── index.css        # Styling
│   │   ├── App.js               # Main component
│   │   └── index.js             # Entry point
│   ├── public/index.html        # HTML template
│   └── package.json             # Dependencies
│
├── QUICKSTART.md                # 5 मिनट में शुरुआत करो
├── SETUP_GUIDE.md               # विस्तार से guide
├── API_TESTING.md               # API testing guide
└── README.md                    # यह file
```

---

## 🔧 Tech Stack

### Backend
| Technology | Purpose |
|---|---|
| **FastAPI** | Modern Python web framework |
| **SQLAlchemy** | ORM for database |
| **SQLite** | Lightweight database |
| **Pydantic** | Data validation |
| **Uvicorn** | ASGI server |

### Frontend
| Technology | Purpose |
|---|---|
| **React 18** | UI library |
| **React Router** | Navigation |
| **Axios** | HTTP client |
| **CSS3** | Styling |

---

## 📚 API Endpoints

```
POST   /api/incidents              Create incident
GET    /api/incidents              Get all incidents (with filters)
GET    /api/incidents/{id}         Get single incident
PATCH  /api/incidents/{id}         Update incident
POST   /api/incidents/{id}/assign  Assign incident
POST   /api/incidents/{id}/resolve Resolve incident (with notes)
POST   /api/incidents/{id}/close   Close incident
GET    /api/incidents/search/quick Search incidents
```

**API Documentation:** http://localhost:8000/docs (Swagger UI)

---

## 🎯 Priority Matrix

Automatically calculated on creation/update:

```
Impact\Urgency   High    Medium   Low
High             P1      P1       P2
Medium           P1      P2       P3
Low              P2      P3       P4
```

---

## 🔄 State Workflow

```
     New
      ↓
In Progress ←────┐
      ↓         │
   On Hold ─────┤ (Optional)
      ↓         │
  Resolved ←────┘
      ↓
   Closed
```

### State Descriptions

| State | Description |
|---|---|
| **New** | Incident just created, not yet assigned |
| **In Progress** | Assigned to someone, work in progress |
| **On Hold** | Paused for some reason |
| **Resolved** | Issue fixed, resolution notes added |
| **Closed** | Final state, incident archived |

---

## 📖 Documentation

### Quick Reference
- 📄 `QUICKSTART.md` - 5 मिनट में शुरु करो
- 📄 `SETUP_GUIDE.md` - विस्तार से setup और usage
- 📄 `API_TESTING.md` - APIs को test करो (Swagger/cURL)

### Key Files
- Backend main: `backend/app/main.py`
- API endpoints: `backend/app/routes/incidents.py`
- Frontend app: `frontend/src/App.js`
- Styling: `frontend/src/styles/index.css`

---

## 🛠️ Installation

### Backend Setup

```bash
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1  # Windows PowerShell
pip install -r requirements.txt
```

### Frontend Setup

```bash
cd frontend
npm install
```

---

## ▶️ Running

### Two Terminal Windows

**Window 1 - Backend:**
```bash
cd backend\app
python main.py
```

**Window 2 - Frontend:**
```bash
cd frontend
npm start
```

### Or Single Window (Background Jobs)

```bash
# Start backend in background
Start-Job -ScriptBlock { cd backend\app; python main.py }

# Start frontend (foreground)
cd frontend
npm start
```

---

## 🧪 Testing

### Swagger UI (Recommended)
```
http://localhost:8000/docs
```
Interactive API documentation - try all endpoints directly!

### cURL Examples

```bash
# Create incident
curl -X POST "http://localhost:8000/api/incidents" \
  -H "Content-Type: application/json" \
  -d '{"caller":"John","short_description":"Test","description":"Test issue","category":"SW","subcategory":"Bug","impact":"High","urgency":"High","assignment_group":"Team A"}'

# Get all incidents
curl "http://localhost:8000/api/incidents"

# Assign incident
curl -X POST "http://localhost:8000/api/incidents/1/assign" \
  -H "Content-Type: application/json" \
  -d '{"assigned_to":"Jane","assignment_group":"Team A"}'

# Resolve incident
curl -X POST "http://localhost:8000/api/incidents/1/resolve" \
  -H "Content-Type: application/json" \
  -d '{"state":"Resolved","resolution_notes":"Fixed the issue"}'
```

---

## 🐛 Troubleshooting

### Backend Won't Start?

```bash
# Port 8000 in use?
netstat -ano | findstr :8000

# Kill the process
taskkill /PID <number> /F

# Or change port in main.py
```

### Frontend Won't Connect to Backend?

```bash
# Check backend is running
curl http://localhost:8000/health

# Check CORS is enabled (should be)
# Check API_BASE_URL in src/services/api.js
```

### Database Issues?

```bash
# Delete and recreate
Remove-Item backend\incidents.db

# Restart backend - new DB will be created
```

### npm Install Failed?

```bash
npm cache clean --force
Remove-Item -Recurse node_modules
npm install
```

---

## 📊 Database Schema

### incidents table

| Column | Type | Description |
|---|---|---|
| id | Integer | Primary key |
| incident_number | String | Unique: INC000001 format |
| caller | String | Who reported the issue |
| short_description | String | Summary |
| description | String | Detailed description |
| category | String | Category of incident |
| subcategory | String | Subcategory |
| impact | Enum | High/Medium/Low |
| urgency | Enum | High/Medium/Low |
| priority | Enum | P1/P2/P3/P4 (auto) |
| assignment_group | String | Team/group assigned |
| assigned_to | String | Person assigned |
| state | Enum | New/In Progress/Resolved/Closed |
| resolution_notes | String | How it was fixed |
| created_at | DateTime | Creation timestamp |
| updated_at | DateTime | Last update timestamp |
| resolved_at | DateTime | When resolved |
| closed_at | DateTime | When closed |

---

## 🔐 Security Notes

### Current Implementation
- No authentication (JWT ready structure for future)
- CORS enabled for all origins (development only)
- SQLite database (suitable for development)

### Future Improvements
- [ ] JWT authentication
- [ ] Role-based access control
- [ ] Audit logs
- [ ] Rate limiting
- [ ] Input sanitization

---

## 📈 Future Enhancements

- [ ] JWT authentication & login
- [ ] Role-based permissions (Admin, Support, User)
- [ ] Email notifications
- [ ] File attachments
- [ ] Comments/Discussion threads
- [ ] SLA tracking
- [ ] Dashboard charts
- [ ] Export to PDF/Excel
- [ ] Mobile app
- [ ] Integration with other services

---

## 📞 Support

### Documentation
- Quick start: `QUICKSTART.md`
- Full guide: `SETUP_GUIDE.md`
- API docs: `API_TESTING.md` or http://localhost:8000/docs

### Common Issues
See Troubleshooting section above

### Code Structure
- Clear file organization
- Separate concerns (models, routes, schemas)
- Comprehensive error handling
- Well-documented code

---

## 📝 Version History

| Version | Date | Changes |
|---|---|---|
| 1.0.0 | 2024-06-29 | Initial release with all features |

---

## 📄 License

Open source - Feel free to use and modify

---

## 🎉 Getting Started

1. **Read:** `QUICKSTART.md` (5 मिनट)
2. **Setup:** `SETUP_GUIDE.md` (Step-by-step)
3. **Explore:** API at http://localhost:8000/docs
4. **Test:** Use Swagger UI or cURL from `API_TESTING.md`

---

## 💡 Tips

- **Development:** Use Swagger UI for testing APIs
- **Learning:** Read the code structure, all well-organized
- **Debugging:** Check browser console (F12) and backend terminal
- **Database:** Can inspect with sqlite3 command line

---

## Happy Incident Managing! 🚀

Start by reading `QUICKSTART.md` for 5-minute setup guide.

---

**Created:** 2024-06-29
**Framework:** FastAPI + React
**Database:** SQLite
