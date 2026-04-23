# Eventr - Ultimate Event Management Platform

Eventr is a modern, responsive, and fully-featured event management platform built with Vanilla JavaScript, HTML5, CSS3, and Firebase.

## 🚀 Features

- **Authentication:** Secure Email/Password Sign Up and Log In using Firebase Auth.
- **Dynamic Dashboard:** Real-time metrics and dynamic Donut charts (Chart.js) breaking down event categories.
- **Collaborative Events:** Invite Co-Hosts by email so multiple users can edit and manage the same event.
- **Kanban Board:** Drag-and-drop events across statuses (Upcoming, In Progress, Past). Includes a celebratory confetti animation upon completion!
- **Interactive Calendar:** View your events on a beautiful, auto-generated monthly calendar.
- **Live Weather Forecasts:** Integrates with the Open-Meteo API to fetch 14-day weather forecasts for event locations.
- **Recurring Events:** Automatically projects daily, weekly, monthly, or yearly recurring events up to a year in the future.
- **Sub-tasks:** Dynamic to-do checklist embedded within events to track preparation progress.
- **Rich Text Descriptions:** Powered by Quill.js for advanced text formatting.
- **Customization:** A fully functional Theme Picker with Light/Dark mode and 5 customizable accent colors.
- **Public Event Links:** Shareable public viewing links for non-registered attendees.

## 🛠️ Technology Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES Modules)
- **Backend/Database:** Firebase Firestore, Firebase Authentication
- **External Libraries:** 
  - [Chart.js](https://www.chartjs.org/) (Analytics)
  - [SortableJS](https://sortablejs.github.io/Sortable/) (Drag and Drop)
  - [Quill.js](https://quilljs.com/) (Rich Text Editing)
  - [Canvas Confetti](https://www.kirilv.com/canvas-confetti/) (Animations)
- **APIs:** Open-Meteo (Weather Data)

## 📁 Project Structure

```
.
├── index.html       # The main application HTML file (Structure & Layout)
├── style.css        # Extensive stylesheet handling themes and responsiveness
├── script.js        # Core application logic, DOM manipulation, and Firebase integration
├── README.md        # Project documentation
└── .gitignore       # Untracked files configuration
```

## 🚀 Getting Started

1. Clone this repository.
2. Open `index.html` in your favorite web browser (or use an extension like VSCode Live Server for a better development experience).
3. Ensure you have an active internet connection so the external CDN libraries and Firebase config can load properly.

## 🔐 Firebase Configuration
If you wish to use your own Firebase database, locate the `firebaseConfig` object at the top of `script.js` and replace it with your own project's credentials.
