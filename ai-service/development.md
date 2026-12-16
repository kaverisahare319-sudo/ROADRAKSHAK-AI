# ROADRAKSHAK AI – GLOBAL DEVELOPMENT RULES

## 1. Project Identity
Project: ROADRAKSHAK AI  
Tagline: Detect. Prioritize. Repair. Protect.

Build a complete AI-powered road damage detection, reporting, monitoring, and maintenance management platform.

## 2. First Rule – Inspect Before Coding
- Always inspect the complete existing project before making changes.
- Understand the existing frontend, backend, database, and AI architecture.
- Read existing components, routes, models, configuration, and package files.
- Never assume existing functionality is missing.
- Make a development plan before major modifications.

## 3. UI Preservation
- Never redesign the existing UI unless explicitly requested.
- Preserve the existing theme, colors, typography, spacing, animations, and layouts.
- Never remove existing features or components unnecessarily.
- Make only the UI changes required for functionality.
- Maintain responsive layouts across desktop, tablet, and mobile.

## 4. Architecture Rules
Follow a modular architecture:

- Frontend: React.js
- Styling: Existing styling framework
- Main Backend: Node.js + Express.js
- AI Service: Python + FastAPI
- AI Model: YOLO + OpenCV
- Database: MongoDB
- Real-time communication: Socket.IO
- Maps: Leaflet + OpenStreetMap

Keep frontend, backend, AI processing, and database responsibilities separate.

## 5. Backend Rules
- Use modular routes, controllers, services, and middleware.
- Use REST APIs consistently.
- Implement centralized error handling.
- Validate every incoming request.
- Use proper HTTP status codes.
- Add pagination and filtering where required.
- Never expose internal errors or sensitive information.
- Do not create duplicate API routes or services.

## 6. Database Rules
- Use the existing MongoDB connection.
- Create reusable Mongoose models.
- Use schema validation and timestamps.
- Add appropriate indexes.
- Use GeoJSON and geospatial indexes for location queries.
- Store media references and metadata.
- Never delete important report or repair history without authorization.

## 7. AI Detection Rules
Detect:
- Potholes
- Longitudinal cracks
- Transverse cracks
- Alligator cracks
- Surface deterioration

AI output should include:
- Damage category
- Confidence score
- Bounding box
- Damage count
- Detection timestamp
- Model information

Never generate fake AI results. If trained YOLO weights are unavailable, clearly report that actual detection is not configured.

## 8. Live Camera Rules
- Camera permission must be requested through the browser.
- Capture frames using the frontend.
- Send frames to the AI service.
- Prevent overlapping inference requests.
- Support start, pause, resume, and stop.
- Store useful detection events.
- Release camera resources when the session ends.
- Never assume the backend can directly access the user's webcam.

## 9. GPS and Map Rules
- Use browser geolocation or manual map selection.
- Validate latitude and longitude.
- Store report locations.
- Support nearby hazard searches.
- Display damage markers according to severity and priority.
- Clearly distinguish actual GPS information from manually selected locations.

## 10. Smart Analysis Rules
Implement:
- Damage severity calculation.
- Urgency scoring.
- Traffic intensity assessment.
- Damage frequency analysis.
- Potential duplicate detection.

Keep severity and AI confidence separate.

If using the proposed urgency formula:
- 40% Damage Severity
- 30% Traffic Intensity
- 20% Damage Frequency
- 10% Citizen Verification

Normalize inputs to 0–100. Label simulated or estimated traffic data clearly.

Never present an urgency score as a guaranteed accident probability.

## 11. Duplicate Detection Rules
- Compare location, damage type, time, and image similarity where supported.
- Flag potential duplicates for review.
- Never silently delete duplicate submissions.
- Preserve the original report and submission history.

## 12. Authority and Repair Rules
Support:
- Report verification.
- Report rejection with reason.
- Repair assignment.
- Repair progress updates.
- Before-and-after image upload.
- Repair verification.
- Status history.

Never mark a repair verified merely because an image was uploaded.

## 13. Notification Rules
- Use Socket.IO for real-time notifications.
- Use email notifications where configured.
- Prevent duplicate alerts.
- Store important notifications in the database.
- Protect private user information.

## 14. Security Rules
- Use JWT authentication.
- Hash passwords using bcrypt.
- Implement role-based authorization.
- Validate uploads.
- Apply file-size limits.
- Use environment variables.
- Configure CORS and security headers.
- Apply rate limiting.
- Never expose passwords, tokens, or API secrets.
- Never commit `.env` files.

## 15. Code Quality Rules
- Write clean, modular, reusable code.
- Use meaningful names.
- Avoid unnecessary dependencies.
- Avoid duplicated code.
- Avoid eval and new Function.
- Remove unused imports and debug statements.
- Handle asynchronous errors.
- Follow existing coding conventions.

## 16. Integration Rules
- Connect frontend forms to real APIs.
- Replace mock data only when real endpoints are ready.
- Connect authentication, reports, maps, AI, notifications, and analytics.
- Ensure all important buttons perform their intended actions.
- Add loading, empty, success, and error states.
- Do not break existing frontend workflows.

## 17. Testing Rules
Test:
- Authentication.
- User permissions.
- Report submission.
- Image uploads.
- AI detection.
- Camera sessions.
- GPS handling.
- Severity and urgency.
- Duplicate detection.
- Map APIs.
- Authority workflows.
- Repair verification.
- Notifications.
- Dashboard analytics.

Run available build, lint, and test commands. Never claim a test passed unless it was actually executed.

## 18. Git and File Safety
- Never overwrite user changes unnecessarily.
- Never delete existing files without checking dependencies.
- Never reset Git history or force-push.
- Review changed files before finishing.
- Do not commit credentials or private uploads.

## 19. Mandatory Antigravity Workflow
For every development task:

1. Inspect existing code.
2. Understand the requested feature.
3. Identify affected modules.
4. Create an implementation plan.
5. Modify only required files.
6. Integrate frontend, backend, AI, and database as needed.
7. Test the feature.
8. Fix errors and regressions.
9. Review the final changes.
10. Explain what was implemented and what remains.

## 20. Definition of Complete
A feature is complete only when:
- Its workflow works end to end.
- Data is correctly stored.
- APIs are connected.
- Authentication and permissions work.
- Errors are handled.
- Existing functionality remains intact.
- Relevant testing is completed.
- Missing dependencies are clearly disclosed.

## FINAL GOLDEN RULE

Prioritize working functionality, accuracy, security, and maintainability over generating code quickly.

Never fake AI detection, never use hardcoded values as real analytics, never break existing UI, and never remove working functionality without permission.