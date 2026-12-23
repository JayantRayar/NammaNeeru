BENGALURU WATER CRISIS PREDICTION SYSTEM
AI-powered smart water intelligence platform for predicting water shortages before they happen.

PROJECT TITLE: Namma Neeru

NAMES AND USN OF TEAM MEMBERS:
1. Kishor S      - 1BM25MC048
2. Channa Basava - 1BM25MC017
3. Keshavamurthy - 1BM25MC042
4. Husen F       - 1BM25MC032
5. Sree Ram      - 1BM25MC035
6. Bhumika HP    - 1BM25MC014
7. Dhanya Shetty - 1BM25MC026
8. Mayur P       - 1BM25MC057


PROJECT OVERVIEW:
The Bengaluru Water Crisis Prediction System is an AI-driven platform designed to:
•	Predict water shortages 7–20 days in advance
•	Detect high-risk areas using historical + live data
•	Visualize crisis zones using dynamic heatmaps
•	Optimize tanker allocation and supply routes
•	Help authorities make faster decisions
The system combines:
•	Machine Learning
•	Time-Series Forecasting
•	Geospatial Analysis
•	Real-Time Monitoring
•	Smart City Analytics


FEATURES:
AI WATER SHORTAGE PREDICTION - Predicts future water stress levels using:
•	Rainfall data
•	Reservoir levels
•	Tanker demand
•	Population density
•	Weather trends


INTERACTIVE CRISIS HEATMAP - Visual representation of:
•	Severe shortage zones
•	Moderate-risk regions
•	Safe areas


SMART TANKER OPTIMIZATION SUGGESTS:
•	Best tanker routes
•	Priority delivery zones
•	Fuel-efficient distribution



TECH STACK:
Frontend - ReactJS (Vite, Tailwind CSS, Mapbox GL)
Backend - Python (FastAPI, SQLAlchemy, PostgreSQL)
Machine Learning - scikit-learn, XGBoost
Database - PostgreSQL (`nammaneeru_db`)
Framework - FastAPI
Maps - Mapbox GL JS




PROJECT STRUCTURE:

User Registers
      |
Booking History Stored
      |
Daily Data Collection
      |
ML Demand Prediction 
      |
Decision Engine
      |
Notification Sent
      |
Customer Response
      |
Booking Confirmation 
      |
Tanker Route Optimization 
      |
  Delivery
      |
Feedback/Data stored again



REAL WORLD IMPACT - This project can help:
•	Smart city planning
•	Water conservation
•	Tanker management
•	Early crisis prevention
•	Sustainable urban development


FUTURE IMPROVEMENTS:
•	IoT sensor integration
•	Satellite imagery analysis
•	Mobile application
•	Live government API integration
•	AI-based consumption optimization
•	Citizen reporting system



FINAL VISION:
“Predict water crises before cities feel them.”
A city usually reacts to shortage after damage begins.
This platform aims to give Bengaluru a predictive water intelligence system powered by AI.

-- developed by Team Zypher @ BMSCE

---

## Windows Setup & Run Guide

### Prerequisites
- Python 3.12+ (tested with Python 3.14)
- Node.js 18+ and npm
- PostgreSQL running locally with database `nammaneeru_db`

### 1. Backend Setup (PowerShell)
```powershell
cd backend
.\venv\Scripts\Activate.ps1
# If creating a fresh venv:
# python -m venv venv
# .\venv\Scripts\Activate.ps1
# pip install -r requirements.txt
```

Configure `backend\.env` (see `backend\.env.example`):
```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_postgres_password
DB_NAME=nammaneeru_db
JWT_SECRET_KEY=replace_with_a_strong_random_secret
```

Run the consolidated FastAPI server:
```powershell
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```
API docs: `http://127.0.0.1:8000/docs`

### 2. Frontend Setup (PowerShell)
```powershell
cd namma_neeru_frontend
npm install
```

Configure `namma_neeru_frontend\.env` (see `namma_neeru_frontend\.env.example`):
```env
VITE_API_URL=http://127.0.0.1:8000
VITE_MAPBOX_TOKEN=your_mapbox_public_token
VITE_ENABLE_DEMO_MODE=false
```

Run the frontend dev server or production build:
```powershell
npm run dev
# Production build:
npm run build
```












