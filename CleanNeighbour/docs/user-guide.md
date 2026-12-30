# User Guide

## For Residents

1. **Explore Schedules:** Visit `collection-info.html` to check public upcoming waste collection routes and sorting tips.
2. **Create an Account:** Open `register.html`, enter your full name, email, collection area, and password.
3. **Sign In:** Open `login.html` to access the Resident Dashboard (`resident/dashboard.html`).
4. **View Schedules & Reminders:**
   - Use **Schedules** (`resident/schedules.html`) to search by keyword, area, or waste type.
   - Use **Reminders** (`resident/reminders.html`) to view upcoming **24-hour** and **7-day** alerts for your area.
5. **Report a Missed Pickup:** Open **Report Complaint** (`resident/report-complaint.html`), select area, waste type, expected date, enter subject and description, and submit.
6. **Track Progress:** Open **My Complaints** (`resident/complaints.html`) and click a complaint to view the admin's status updates and notes in `complaint-details.html`.
7. **Manage Notifications & Account:** Mark notifications as read under `notifications.html`, update details under `profile.html`, or change your password under `change-password.html`.

## For Administrators

1. **Sign In:** Open `admin-login.html` using an administrator account created in the database.
2. **Monitor Overview:** Review KPIs, complaint status distribution, recent complaints, upcoming schedules, and alerts on `admin/dashboard.html`.
3. **Manage Schedules:**
   - View, search, filter, and delete routes in `admin/schedules.html`.
   - Create routes in `admin/add-schedule.html` (the selected weekday must match the chosen calendar date, end time must be after start time, and duplicates are blocked).
   - Edit existing routes in `admin/edit-schedule.html`.
4. **Resolve Complaints:** Open `admin/complaints.html`, select a report (`admin/complaint-details.html`), change status (`Pending` → `In Progress` → `Resolved`), add an admin note, and save. The resident is automatically notified and the audit timeline is updated.
5. **Review Residents & Alerts:** View registered residents and their complaint totals in `admin/residents.html`, and manage system alerts in `admin/notifications.html`.

## Demo Mode vs Live API Mode

While `frontend/assets/js/api-config.js` still holds the default placeholder URL, the frontend runs with built-in demo data so every page can be previewed cleanly. Once you configure a real PHP backend URL, live API mode turns on automatically.
