# ROADRAKSHAK AI – OVERALL PROJECT DEVELOPMENT TASKS

**Project Name:** ROADRAKSHAK AI  
**Tagline:** Detect. Prioritize. Repair. Protect.

**Project Type:** AI-Powered Road Damage Detection and Smart Maintenance Management System.

---

# PROJECT OBJECTIVE

Develop a complete, responsive, intelligent road monitoring platform that detects road damage using AI, collects citizen complaints, identifies hazardous locations, calculates damage severity, prioritizes repair requirements, and helps authorities manage road maintenance.

The project must be developed as a fully functional web application with frontend, backend, AI integration, database, and authority management.

# PHASE 1 – PROJECT SETUP AND ARCHITECTURE

### Tasks

- [ ] Inspect the existing project repository.
- [ ] Understand existing frontend structure.
- [ ] Identify existing backend modules.
- [ ] Configure the development environment.
- [ ] Establish frontend-backend communication.
- [ ] Configure MongoDB connection.
- [ ] Configure Python FastAPI AI service.
- [ ] Create environment configuration.
- [ ] Establish API folder structure.
- [ ] Configure error handling and logging.

### Expected Result
A properly structured project with frontend, backend, database, and AI service connected.

---

# PHASE 2 – FRONTEND DEVELOPMENT

### Citizen Portal

- [ ] Citizen registration and login.
- [ ] Citizen dashboard.
- [ ] Road damage report submission.
- [ ] Image upload.
- [ ] Camera image capture.
- [ ] GPS location detection.
- [ ] Manual location selection.
- [ ] Road damage report history.
- [ ] Complaint status tracking.
- [ ] Nearby road hazard information.
- [ ] Notification panel.

### Authority Dashboard

- [ ] Authority login.
- [ ] Authority dashboard.
- [ ] View all road reports.
- [ ] View pending complaints.
- [ ] View verified complaints.
- [ ] View critical-priority reports.
- [ ] Manage repair assignments.
- [ ] Update repair progress.
- [ ] Upload repair images.
- [ ] View analytics.

### Admin Dashboard

- [ ] Admin authentication.
- [ ] Manage citizens.
- [ ] Manage authorities.
- [ ] Manage road reports.
- [ ] Monitor platform activity.
- [ ] View overall statistics.
- [ ] Manage system settings.

### Expected Result
All existing frontend pages should be functional and connected to actual backend operations.

---

# PHASE 3 – AI ROAD DAMAGE DETECTION

### Damage Categories

The AI model must identify:

1. Potholes
2. Longitudinal cracks
3. Transverse cracks
4. Alligator cracks
5. Surface deterioration

### Tasks

- [ ] Configure Python FastAPI.
- [ ] Integrate YOLO object detection.
- [ ] Configure trained model weights.
- [ ] Implement image preprocessing.
- [ ] Implement image detection.
- [ ] Generate bounding boxes.
- [ ] Generate confidence scores.
- [ ] Identify damage categories.
- [ ] Count detected damages.
- [ ] Return detection results to Node.js.
- [ ] Store detection information in MongoDB.
- [ ] Display detection results on the frontend.

### Expected Result
A citizen uploads a road image and receives actual AI-generated road damage detection results.

**Important:** Do not use fake detections or hardcoded confidence scores. Actual recognition requires a trained and compatible YOLO model.

---

# PHASE 4 – LIVE CAMERA DETECTION

### Tasks

- [ ] Implement browser camera access.
- [ ] Start camera.
- [ ] Stop camera.
- [ ] Pause detection.
- [ ] Resume detection.
- [ ] Switch camera where supported.
- [ ] Capture live frames.
- [ ] Send frames to the AI service.
- [ ] Process frames using YOLO.
- [ ] Display detection bounding boxes.
- [ ] Display confidence scores.
- [ ] Display damage categories.
- [ ] Save important detection events.
- [ ] Maintain camera session history.
- [ ] Connect GPS information when available.

### Expected Result
Users can monitor road conditions through a live camera feed and see AI detection results.

Camera access must happen in the browser. The backend must receive captured frames rather than attempting direct webcam access.

---

# PHASE 5 – GPS AND INTERACTIVE HAZARD MAP

### Tasks

- [ ] Integrate browser geolocation.
- [ ] Implement manual map location selection.
- [ ] Store latitude and longitude.
- [ ] Store optional address and landmark.
- [ ] Integrate Leaflet.
- [ ] Integrate OpenStreetMap.
- [ ] Display road damage markers.
- [ ] Display severity-based markers.
- [ ] Add damage category filters.
- [ ] Add priority filters.
- [ ] Add location filters.
- [ ] Display report details.
- [ ] Implement nearby hazard search.
- [ ] Implement area-wise report search.

### Expected Result
An interactive map displaying road damage locations and their current status.

---

# PHASE 6 – SMART SEVERITY AND URGENCY ENGINE

### Damage Severity

Calculate severity based on:
- Damage type.
- Damage size.
- Damage extent.
- Number of detected damages.
- Road condition.

Generate a score from 0–100.

### Severity Levels

- 0–29: Low
- 30–59: Medium
- 60–79: High
- 80–100: Critical

### Urgency Calculation

Implement the configurable formula:

- 40% Damage Severity
- 30% Traffic Intensity
- 20% Damage Frequency
- 10% Citizen Verification

### Tasks

- [ ] Develop severity calculation.
- [ ] Develop urgency calculation.
- [ ] Generate priority categories.
- [ ] Display score breakdown.
- [ ] Generate recommended actions.
- [ ] Allow authorized priority review.
- [ ] Store priority history.

### Expected Result
Every eligible road report receives an explainable severity and urgency assessment.

---

# PHASE 7 – DUPLICATE REPORT DETECTION

### Tasks

- [ ] Compare GPS locations.
- [ ] Compare damage categories.
- [ ] Compare submission timestamps.
- [ ] Implement image similarity when supported.
- [ ] Identify potential duplicate complaints.
- [ ] Link duplicate reports.
- [ ] Display duplicate information.
- [ ] Allow authority review.

### Expected Result
The system identifies repeated complaints about the same road damage without automatically deleting submissions.

---

# PHASE 8 – AUTHORITY MANAGEMENT SYSTEM

### Tasks

- [ ] Display all submitted complaints.
- [ ] Verify road damage.
- [ ] Reject invalid reports with a reason.
- [ ] Assign repair responsibilities.
- [ ] Update complaint status.
- [ ] Track repair progress.
- [ ] Maintain authority action history.
- [ ] Display location-wise complaints.
- [ ] Display priority-wise complaints.
- [ ] Generate repair reports.

### Report Status Workflow

Submitted → Under Review → Verified → Assigned → In Progress → Repair Completed → Verified Completed

Rejected reports must retain their rejection reason and history.

### Expected Result
Authorities can manage the complete road complaint and repair process.

---

# PHASE 9 – BEFORE/AFTER REPAIR VERIFICATION

### Tasks

- [ ] Store original road damage image.
- [ ] Upload repaired road image.
- [ ] Display before-and-after comparison.
- [ ] Implement AI-assisted comparison when supported.
- [ ] Allow authority verification.
- [ ] Add verification remarks.
- [ ] Update repair status.
- [ ] Maintain repair history.

### Expected Result
Authorities can review road conditions before and after repair and confirm whether the repair is satisfactory.

---

# PHASE 10 – NOTIFICATION AND ALERT SYSTEM

### Citizen Alerts

- [ ] Report successfully submitted.
- [ ] Report received.
- [ ] Report verified.
- [ ] Report rejected.
- [ ] Repair started.
- [ ] Repair completed.
- [ ] Nearby critical hazard notification.

### Authority Alerts

- [ ] New road complaint.
- [ ] Critical-priority report.
- [ ] Pending verification.
- [ ] New repair assignment.
- [ ] Repeated damage reports.

### Technical Tasks

- [ ] Integrate Socket.IO.
- [ ] Create notification APIs.
- [ ] Store notification history.
- [ ] Implement read/unread functionality.
- [ ] Integrate email notifications.
- [ ] Prevent repeated alerts.

### Expected Result
Citizens and authorities receive relevant updates about road damage and repair progress.

---

# PHASE 11 – PREDICTIVE ROAD MAINTENANCE

### Tasks

- [ ] Analyze historical road reports.
- [ ] Identify frequently damaged locations.
- [ ] Analyze recurring potholes.
- [ ] Analyze damage frequency.
- [ ] Track previous repair records.
- [ ] Generate maintenance recommendations.
- [ ] Display high-risk road areas.
- [ ] Generate historical trend charts.

### Expected Result
The platform helps authorities identify roads that may require preventive inspection and maintenance.

Start with historical-data-based rules. Add machine learning only when sufficient data and evaluation are available.

---

# PHASE 12 – ANALYTICS AND REPORT GENERATION

### Citizen Analytics

- [ ] Total submitted reports.
- [ ] Pending reports.
- [ ] Verified reports.
- [ ] Completed repairs.

### Authority Analytics

- [ ] Total complaints.
- [ ] Critical reports.
- [ ] High-priority reports.
- [ ] Pending repairs.
- [ ] Completed repairs.
- [ ] Average repair time.

### Admin Analytics

- [ ] Total users.
- [ ] Total authorities.
- [ ] Total road reports.
- [ ] Damage category distribution.
- [ ] Severity distribution.
- [ ] Priority distribution.
- [ ] Monthly damage trends.
- [ ] Repair completion statistics.

### Expected Result
Dashboards display statistics from actual database records rather than hardcoded values.

---

# PHASE 13 – DATABASE AND API INTEGRATION

### Database Collections

- [ ] Users
- [ ] RoadReports
- [ ] DetectionResults
- [ ] CameraSessions
- [ ] RepairRecords
- [ ] Notifications
- [ ] AuthorityActions
- [ ] MaintenanceAnalytics

### API Integration

- [ ] Authentication APIs.
- [ ] User APIs.
- [ ] Road report APIs.
- [ ] AI detection APIs.
- [ ] Camera APIs.
- [ ] GPS and map APIs.
- [ ] Severity APIs.
- [ ] Urgency APIs.
- [ ] Duplicate detection APIs.
- [ ] Authority APIs.
- [ ] Repair APIs.
- [ ] Notification APIs.
- [ ] Analytics APIs.

### Expected Result
All major application modules communicate with the backend and persist their data correctly.

---

# PHASE 14 – SECURITY AND VALIDATION

- [ ] JWT authentication.
- [ ] Password hashing.
- [ ] Role-based access control.
- [ ] API input validation.
- [ ] File upload validation.
- [ ] File size restrictions.
- [ ] Rate limiting.
- [ ] CORS configuration.
- [ ] Secure environment variables.
- [ ] Protected admin routes.
- [ ] Centralized error handling.
- [ ] Secure user data handling.

### Expected Result
The application protects user information and prevents unauthorized access.

---

# PHASE 15 – FINAL TESTING AND DEPLOYMENT

### Testing

- [ ] Test citizen registration.
- [ ] Test login and logout.
- [ ] Test report submission.
- [ ] Test image uploads.
- [ ] Test actual AI detection.
- [ ] Test live camera.
- [ ] Test GPS.
- [ ] Test map markers.
- [ ] Test urgency scoring.
- [ ] Test duplicate detection.
- [ ] Test authority workflows.
- [ ] Test repair verification.
- [ ] Test notifications.
- [ ] Test analytics.
- [ ] Test mobile responsiveness.
- [ ] Test backend error handling.
- [ ] Test database connectivity.

### Deployment

- [ ] Configure production environment variables.
- [ ] Configure frontend hosting.
- [ ] Configure backend hosting.
- [ ] Configure AI service hosting.
- [ ] Configure MongoDB.
- [ ] Configure media storage.
- [ ] Configure CORS.
- [ ] Test production APIs.
- [ ] Prepare README documentation.

### Expected Result
A complete, tested, deployable ROADRAKSHAK AI web application.

---

# FINAL SYSTEM WORKFLOW

The completed system must support this complete process:

1. Citizen captures or uploads a road image.
2. GPS identifies the road location.
3. AI detects road damage.
4. System calculates damage severity.
5. Smart engine generates urgency and priority.
6. Duplicate detection checks existing reports.
7. Report and detection results are saved.
8. Hazard appears on the interactive map.
9. Authority receives the report.
10. Authority verifies the damage.
11. Repair task is assigned.
12. Repair progress is updated.
13. Authority uploads the after-repair image.
14. Repair is verified.
15. Citizen receives a notification.
16. Historical data is updated for future maintenance analysis.

---

# STRICT ANTIGRAVITY DEVELOPMENT INSTRUCTIONS

1. Read `AGENTS.md` before starting development.
2. Follow all global development rules.
3. Inspect existing code before modifying it.
4. Do not change the existing UI/theme unnecessarily.
5. Do not remove working functionality.
6. Do not create fake AI outputs.
7. Do not use dummy data as actual production analytics.
8. Do not create unnecessary duplicate files.
9. Complete each phase before moving to the next.
10. Test every major module.
11. Fix integration errors before marking a phase complete.
12. Maintain documentation.
13. Clearly identify external requirements such as YOLO weights, credentials, and third-party services.
14. Maintain a checklist of completed and pending tasks.
15. Never claim a task is completed unless it has been implemented and verified.

## FINAL GOAL

Deliver a fully integrated ROADRAKSHAK AI platform that connects citizens, AI-based road damage detection, smart prioritization, road authorities, and repair verification into one unified system.

**DETECT. PRIORITIZE. REPAIR. PROTECT.**