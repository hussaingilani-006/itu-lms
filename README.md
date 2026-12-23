# ITU Pulse LMS (CS150 Lab 14)

A responsive student-developed Learning Management System (LMS) web app backed by **Firebase Authentication** and **Cloud Firestore**.

## Project Files
- `index.html` — App layout and views (Auth, Dashboard, Courses, Course Details, Assignments)
- `styles.css` — Responsive styling
- `firebase-config.js` — Firebase Web SDK configuration (replace placeholders with your Spark project keys)
- `app.js` — Authentication, Firestore real-time listeners, and UI logic
- `firestore.rules` — Authenticated Firestore security rules

## Setup
1. Create a free Firebase project (Spark plan).
2. Enable **Authentication → Email/Password** and **Cloud Firestore**.
3. Paste your web app config into `firebase-config.js`.
4. Copy `firestore.rules` into **Firestore Database → Rules** and publish.
5. Push to GitHub and enable **Settings → Pages → Deploy from a branch (`main` / root)**.
