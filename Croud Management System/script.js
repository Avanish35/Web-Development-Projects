
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, deleteDoc, doc, updateDoc, query, where, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyCxUPdFNnnLtfQxLUKpWQA921L5jSu81m8",
    authDomain: "event-management-dcf59.firebaseapp.com",
    projectId: "event-management-dcf59",
    storageBucket: "event-management-dcf59.firebasestorage.app",
    messagingSenderId: "866106046800",
    appId: "1:866106046800:web:1495de9bea3b0b0d7e5455"
  };

// Init Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

let currentUser = null;
let currentAuthMode = 'login';
let events = [];
let currentFilterMode = "all"; 
let currentCalendarDate = new Date();
let quill;
let categoryChartInstance = null;
let currentTasks = [];
let countdownInterval = null;

// DOM Elements
const searchInput = document.getElementById("search");
const categoryFilter = document.getElementById("categoryFilter");
const sortFilter = document.getElementById("sortFilter");
const eventList = document.getElementById("eventList");
const emptyState = document.getElementById("emptyState");
const modal = document.getElementById("eventModal");

async function init() {
  // 1. Theme Check
  const savedTheme = localStorage.getItem("theme");
  if (savedTheme === "light" || (!savedTheme && window.matchMedia('(prefers-color-scheme: light)').matches)) {
    document.body.classList.add("light-theme");
    document.body.classList.remove("dark-theme");
    updateThemeButton(true);
  } else {
    document.body.classList.add("dark-theme");
  }

  const savedThemeColor = localStorage.getItem("themeColor");
  const savedThemeHover = localStorage.getItem("themeHover");
  if (savedThemeColor) document.documentElement.style.setProperty('--accent-color', savedThemeColor);
  if (savedThemeHover) document.documentElement.style.setProperty('--accent-hover', savedThemeHover);

  quill = new Quill('#quillEditor', {
    theme: 'snow',
    modules: { toolbar: [['bold','italic','underline'],[{ list:'bullet'}]] }
  });

  initKanban();
  
  const urlParams = new URLSearchParams(window.location.search);
  const sharedEventId = urlParams.get('event');

  if (sharedEventId) {
    document.getElementById("authContainer").classList.add("hidden");
    document.getElementById("appContainer").classList.add("hidden");
    await loadPublicEvent(sharedEventId);
    return;
  }

  onAuthStateChanged(auth, async (user) => {
    if (user) {
      currentUser = user;
      document.getElementById("authContainer").classList.add("hidden");
      document.getElementById("appContainer").classList.remove("hidden");
      document.getElementById("authEmail").value = "";
      document.getElementById("authPassword").value = "";
      await loadEventsFromFirebase();
      checkForUpcomingAlerts();
    } else {
      currentUser = null;
      document.getElementById("authContainer").classList.remove("hidden");
      document.getElementById("appContainer").classList.add("hidden");
    }
  });
}

// -------------------------
// Authentication Logic
// -------------------------
async function handleAuthSubmit() {
  const email = document.getElementById("authEmail").value;
  const password = document.getElementById("authPassword").value;
  if(!email || !password) {
    showToast("Please enter email and password", "error");
    return;
  }
  
  try {
    if(currentAuthMode === 'login') {
      await signInWithEmailAndPassword(auth, email, password);
      showToast("Logged in successfully!");
    } else {
      await createUserWithEmailAndPassword(auth, email, password);
      showToast("Account created successfully!");
    }
  } catch(error) {
    showToast(error.message, "error");
  }
}

function switchAuthMode(mode) {
  currentAuthMode = mode;
  document.getElementById("tabLogin").classList.toggle("active", mode === 'login');
  document.getElementById("tabSignup").classList.toggle("active", mode === 'signup');
  document.getElementById("authSubmitBtn").innerText = mode === 'login' ? "Log In" : "Sign Up";
}

async function handleLogout() {
  try {
    await signOut(auth);
    showToast("Logged out successfully");
  } catch(error) {
    showToast("Error logging out", "error");
  }
}

async function loadPublicEvent(eventId) {
  try {
    const docRef = doc(db, "events", eventId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const event = docSnap.data();
      document.getElementById("publicViewContainer").classList.remove("hidden");
      document.getElementById("publicEventTitle").innerText = event.title;
      
      document.getElementById("publicEventCategory").innerText = event.category;
      document.getElementById("publicEventCategory").className = `card-badge badge-${event.category.toLowerCase()}`;
      
      const eventDate = new Date(event.date);
      document.getElementById("publicEventDate").innerText = eventDate.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      document.getElementById("publicEventLocation").innerText = event.location || "TBA";
      
      document.getElementById("publicEventDesc").innerHTML = event.descHtml || "<p>No description provided.</p>";
      
      const attendeesDiv = document.getElementById("publicEventAttendees");
      if(event.attendees && event.attendees.length > 0) {
        attendeesDiv.innerHTML = `<h3>Attendees (${event.attendees.length})</h3>` + 
          `<div style="display:flex; gap: 8px; flex-wrap:wrap;">` + 
          event.attendees.map(a => `<span class="card-badge" style="background:var(--bg-color); border:1px solid var(--border-color); color:var(--text-color);">${a}</span>`).join('') +
          `</div>`;
      } else {
        attendeesDiv.innerHTML = "";
      }

      const timeElement = document.getElementById("publicEventTime");
      if(event.time) {
        timeElement.innerText = formatTime(event.time);
        timeElement.parentElement.classList.remove("hidden");
      } else {
        timeElement.parentElement.classList.add("hidden");
      }

      const eventDateCheck = new Date(event.date);
      const todayCheck = new Date(); todayCheck.setHours(0,0,0,0);
      if (eventDateCheck >= todayCheck && event.location && event.location !== 'TBA') {
        getWeatherData(event.location, event.date).then(w => {
          if(w) {
             const wWrap = document.getElementById("publicWeatherWrapper");
             const wText = document.getElementById("publicEventWeather");
             wText.innerText = `${w.icon} ${w.maxTemp}°C / ${w.minTemp}°C - ${w.condition}`;
             wWrap.classList.remove("hidden");
          }
        });
      }

    } else {
      showToast("Event not found or link is invalid.", "error");
    }
  } catch(err) {
    showToast("Error loading event.", "error");
  }
}

function checkForUpcomingAlerts() {
  const today = new Date();
  today.setHours(0,0,0,0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const upcomingCount = events.filter(e => {
    const d = new Date(e.date);
    d.setHours(0,0,0,0);
    return d.getTime() === today.getTime() || d.getTime() === tomorrow.getTime();
  }).length;

  if (upcomingCount > 0) {
    const msg = `You have ${upcomingCount} event(s) happening soon!`;
    document.getElementById("alertMessage").innerText = msg;
    document.getElementById("alertBanner").classList.remove("hidden");
    
    // Native Notification
    if ("Notification" in window) {
      if (Notification.permission === "granted") {
        new Notification("Eventr Reminder", { body: msg });
      } else if (Notification.permission !== "denied") {
        Notification.requestPermission().then(permission => {
          if (permission === "granted") new Notification("Eventr Reminder", { body: msg });
        });
      }
    }
  }
}

// -------------------------
// Navigation & Views
// -------------------------
const views = {
  dashboard: document.getElementById("dashboardView"),
  board: document.getElementById("boardView"),
  calendar: document.getElementById("calendarView"),
  settings: document.getElementById("settingsView")
};
const navs = {
  navDashboard: document.getElementById("navDashboard"),
  navBoard: document.getElementById("navBoard"),
  navCalendar: document.getElementById("navCalendar"),
  navMyEvents: document.getElementById("navMyEvents"),
  navSettings: document.getElementById("navSettings")
};

function switchView(viewName, isMyEvents = false) {
  Object.values(views).forEach(v => v.classList.add("hidden"));
  Object.values(navs).forEach(n => n.classList.remove("active"));
  
  if(viewName === 'dashboard') {
    views.dashboard.classList.remove("hidden");
    document.getElementById("dashboardStatsSection").classList.remove("hidden");
    document.getElementById("eventsHeading").innerText = isMyEvents ? "My Registered Events" : "All Events";
    navs[isMyEvents ? 'navMyEvents' : 'navDashboard'].classList.add("active");
    currentFilterMode = isMyEvents ? "registered" : "all";
    filterEvents();
  } else {
    views[viewName].classList.remove("hidden");
    navs['nav' + viewName.charAt(0).toUpperCase() + viewName.slice(1)].classList.add("active");
    if(viewName === 'board') updateKanban();
    if(viewName === 'calendar') renderCalendar();
  }
}

navs.navDashboard.addEventListener("click", () => switchView('dashboard', false));
navs.navMyEvents.addEventListener("click", () => switchView('dashboard', true));
navs.navBoard.addEventListener("click", () => switchView('board'));
navs.navCalendar.addEventListener("click", () => switchView('calendar'));
navs.navSettings.addEventListener("click", () => switchView('settings'));

// -------------------------
// Data & Filtering
// -------------------------
async function loadEventsFromFirebase() {
  if (!currentUser) return;
  const q = query(collection(db, "events"), where("allowedEmails", "array-contains", currentUser.email));
  const querySnapshot = await getDocs(q);
  const fetchedEvents = [];
  querySnapshot.forEach((docSnap) => {
    fetchedEvents.push({ id: docSnap.id, ...docSnap.data() });
  });

  events = [];
  const limitDate = new Date();
  limitDate.setFullYear(limitDate.getFullYear() + 1);

  fetchedEvents.forEach(ev => {
    events.push(ev);
    if (ev.recurrence && ev.recurrence !== 'none') {
      let currentDate = new Date(ev.date);
      let counter = 1;
      while(true) {
        if (ev.recurrence === 'daily') currentDate.setDate(currentDate.getDate() + 1);
        else if (ev.recurrence === 'weekly') currentDate.setDate(currentDate.getDate() + 7);
        else if (ev.recurrence === 'monthly') currentDate.setMonth(currentDate.getMonth() + 1);
        else if (ev.recurrence === 'yearly') currentDate.setFullYear(currentDate.getFullYear() + 1);
        
        if (currentDate > limitDate) break;

        const clone = { ...ev, id: `${ev.id}_${counter}`, date: currentDate.toISOString().split('T')[0], isVirtual: true };
        events.push(clone);
        counter++;
        if(counter > 365) break;
      }
    }
  });

  updateStats();
  filterEvents();
  renderCalendar();
  updateKanban();
}

function filterEvents() {
  const query = searchInput.value.toLowerCase();
  const category = categoryFilter.value;
  const sort = sortFilter.value;
  
  let filtered = events.filter(e => {
    const text = (e.title + (e.descText || "")).toLowerCase();
    const matchesSearch = text.includes(query);
    const matchesCategory = category === "All" || e.category === category;
    const matchesMode = currentFilterMode === "all" || (currentFilterMode === "registered" && e.registered);
    return matchesSearch && matchesCategory && matchesMode;
  });

  // Sort
  filtered.sort((a, b) => {
    const dateA = new Date(a.date).getTime();
    const dateB = new Date(b.date).getTime();
    if (sort === "newest") return dateB - dateA;
    if (sort === "oldest") return dateA - dateB;
    if (sort === "az") return a.title.localeCompare(b.title);
    if (sort === "za") return b.title.localeCompare(a.title);
  });
  
  displayEvents(filtered);
}

function displayEvents(listToDisplay = events) {
  eventList.innerHTML = "";
  if (listToDisplay.length === 0) {
    emptyState.classList.remove("hidden");
  } else {
    emptyState.classList.add("hidden");
    listToDisplay.forEach((event) => {
      const card = createCardHTML(event);
      eventList.appendChild(card);
    });
  }
}

function createCardHTML(event, isKanban = false) {
  const eventDate = new Date(event.date);
  const day = eventDate.getDate().toString().padStart(2, '0');
  const month = eventDate.toLocaleString('default', { month: 'short' });
  const isPast = eventDate < new Date(new Date().setHours(0,0,0,0));
  
  // Highlight search text
  const query = searchInput.value.toLowerCase();
  const highlightText = (text) => {
    if(!query || !text) return text;
    const regex = new RegExp(`(${query})`, 'gi');
    return text.replace(regex, '<mark>$1</mark>');
  };

  const displayTitle = highlightText(event.title);
  
  const repeatBadge = event.recurrence && event.recurrence !== 'none' ? `<span class="card-badge" style="background:var(--bg-color);"><i class="ph ph-arrows-clockwise"></i></span>` : '';
  
  // Location HTML
  let locationHtml = `<span><i class="ph ph-map-pin"></i> TBA</span>`;
  if(event.location && event.location !== 'TBA') {
    locationHtml = `<span><i class="ph ph-map-pin"></i> <span class="location-link" onclick="openMapModal('${event.location.replace(/'/g, "\\'")}')">${highlightText(event.location)}</span></span>`;
  }
  
  // Weather HTML
  let weatherHtml = `<span id="weather-${event.id}"></span>`;
  if (!isPast && event.location && event.location !== 'TBA') {
     getWeatherData(event.location, event.date).then(w => {
        if(w) {
           const wEl = document.getElementById(`weather-${event.id}`);
           if(wEl) wEl.innerHTML = `<span title="${w.condition}" style="color:var(--text-secondary)"><i class="ph ph-cloud-sun"></i> ${w.icon} ${w.maxTemp}°C</span>`;
        }
     });
  }
  
  // Time HTML
  let timeHtml = event.time ? `<span><i class="ph ph-clock"></i> ${formatTime(event.time)}</span>` : '';

  // Avatars HTML
  let avatarsHtml = '';
  if (event.attendees && event.attendees.length > 0) {
    const attList = event.attendees.slice(0, 3);
    avatarsHtml = `<div class="avatars">` + attList.map(name => {
      const initials = name.split(' ').map(n=>n[0]).join('').substring(0,2).toUpperCase();
      return `<div class="avatar" title="${name}">${initials}</div>`;
    }).join('') + (event.attendees.length > 3 ? `<div class="avatar">+${event.attendees.length - 3}</div>` : '') + `</div>`;
  }

  const div = document.createElement("div");
  div.className = `event-card ${event.isVirtual ? 'virtual-event' : ''}`;
  div.dataset.id = event.id;
  div.style.opacity = isPast && !isKanban ? "0.6" : "1";
  
  div.innerHTML = `
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <span class="card-badge badge-${event.category.toLowerCase()}">${event.category}</span>
      ${repeatBadge}
    </div>
    <div style="display: flex; gap: 16px; align-items: flex-start;">
      <div class="event-date"><span class="day">${day}</span><span class="month">${month}</span></div>
      <div class="event-info">
        <h3>${displayTitle}</h3>
        ${!isKanban ? `<div class="desc">${event.descHtml || ""}</div>` : ""}
      </div>
    </div>
    <div class="event-meta" style="${isKanban ? 'flex-direction: column; align-items:flex-start; gap:8px;' : ''}">
      ${timeHtml}
      ${locationHtml}
      ${weatherHtml}
      ${avatarsHtml}
    </div>
    ${!isKanban ? `
    <div class="card-actions">
      <button class="btn-icon btn-register" onclick="toggleRegister('${event.id}')" title="Register">
        ${event.registered ? '<i class="ph-fill ph-check-circle"></i>' : '<i class="ph ph-ticket"></i>'}
      </button>
      <button class="btn-icon btn-edit" onclick="openEditModal('${event.id}')" title="Edit">
        <i class="ph ph-pencil-simple"></i>
      </button>
      <button class="btn-icon" onclick="shareEvent('${event.id}')" title="Share Event" style="background: rgba(16, 185, 129, 0.1); color: #10b981;">
        <i class="ph ph-share-network"></i>
      </button>
      <button class="btn-icon" onclick="downloadICS('${event.id}')" title="Export to Calendar" style="background: rgba(245, 158, 11, 0.1); color: #f59e0b;">
        <i class="ph ph-calendar-plus"></i>
      </button>
      <button class="btn-icon btn-delete" onclick="deleteEvent('${event.id}')" title="Delete">
        <i class="ph ph-trash"></i>
      </button>
    </div>` : ''}
  `;
  return div;
}

// -------------------------
// Modal & CRUD
// -------------------------
document.getElementById("openAddModalBtn").addEventListener("click", () => {
  document.getElementById("modalTitle").innerText = "Create New Event";
  document.getElementById("eventId").value = "";
  document.getElementById("title").value = "";
  document.getElementById("date").value = "";
  document.getElementById("time").value = "";
  document.getElementById("location").value = "";
  document.getElementById("attendees").value = "";
  document.getElementById("coHosts").value = "";
  document.getElementById("recurrence").value = "none";
  document.getElementById("category").value = "Work";
  quill.root.innerHTML = "";
  currentTasks = [];
  renderTasks();
  modal.classList.remove("hidden");
});

document.getElementById("closeModalBtn").addEventListener("click", () => modal.classList.add("hidden"));
modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.add("hidden"); });

async function saveEventData() {
  const id = document.getElementById("eventId").value;
  const title = document.getElementById("title").value.trim();
  const date = document.getElementById("date").value;
  const time = document.getElementById("time").value;
  const category = document.getElementById("category").value;
  const recurrence = document.getElementById("recurrence").value;
  const location = document.getElementById("location").value.trim() || "TBA";
  const attRaw = document.getElementById("attendees").value.trim();
  const attendees = attRaw ? attRaw.split(',').map(a => a.trim()).filter(a=>a) : [];
  
  const coHostsRaw = document.getElementById("coHosts").value.trim();
  const allowedEmails = [currentUser.email];
  if (coHostsRaw) {
    coHostsRaw.split(',').map(e => e.trim().toLowerCase()).filter(e=>e).forEach(email => {
      if(!allowedEmails.includes(email)) allowedEmails.push(email);
    });
  }
  
  const descHtml = quill.root.innerHTML;
  const descText = quill.getText();

  if (!title || !date) {
    showToast("Please fill in title and date!", "error");
    return;
  }

  // Determine board status based on date if new
  let status = "upcoming";
  const eventDate = new Date(date);
  if (eventDate < new Date(new Date().setHours(0,0,0,0))) status = "past";

  try {
    if (id) {
      // Edit
      const docRef = doc(db, "events", id);
      await updateDoc(docRef, { title, date, time, category, recurrence, location, attendees, allowedEmails, descHtml, descText, tasks: currentTasks });
      showToast("Event updated successfully!");
    } else {
      // Add
      await addDoc(collection(db, "events"), {
        title, date, time, category, recurrence, location, attendees, allowedEmails, descHtml, descText, tasks: currentTasks, registered: false, status, ownerId: currentUser.uid
      });
      showToast("Event created successfully!");
    }
    
    await loadEventsFromFirebase();
    modal.classList.add("hidden");
  } catch (err) {
    console.error("Error saving event:", err);
    showToast("Error saving event", "error");
  }
}

function openEditModal(id) {
  const realId = id.split('_')[0];
  const event = events.find(e => e.id === realId);
  if(event) {
    document.getElementById("modalTitle").innerText = "Edit Event";
    document.getElementById("eventId").value = event.id;
    document.getElementById("title").value = event.title;
    document.getElementById("date").value = event.date;
    document.getElementById("time").value = event.time || "";
    document.getElementById("category").value = event.category;
    document.getElementById("location").value = event.location !== 'TBA' ? event.location : '';
    document.getElementById("attendees").value = (event.attendees || []).join(', ');
    const coHosts = (event.allowedEmails || []).filter(e => e !== currentUser.email);
    document.getElementById("coHosts").value = coHosts.join(', ');
    document.getElementById("recurrence").value = event.recurrence || "none";
    quill.root.innerHTML = event.descHtml || "";
    currentTasks = event.tasks ? JSON.parse(JSON.stringify(event.tasks)) : [];
    renderTasks();
    modal.classList.remove("hidden");
  }
}

async function deleteEvent(id) {
  try {
    await deleteDoc(doc(db, "events", id));
    await loadEventsFromFirebase();
    showToast("Event deleted", "error");
  } catch (err) {
    showToast("Error deleting event", "error");
  }
}

async function toggleRegister(id) {
  const realId = id.split('_')[0];
  const event = events.find(e => e.id === realId);
  if(event) {
    try {
      const docRef = doc(db, "events", realId);
      await updateDoc(docRef, { registered: !event.registered });
      await loadEventsFromFirebase();
      showToast(!event.registered ? "Registered!" : "Registration cancelled");
    } catch (err) {
      showToast("Error updating registration", "error");
    }
  }
}

// -------------------------
// Kanban Board
// -------------------------
function initKanban() {
  const cols = ["kbUpcoming", "kbInProgress", "kbPast"];
  cols.forEach(colId => {
    new Sortable(document.getElementById(colId), {
      group: 'kanban',
      animation: 150,
      filter: '.virtual-event',
      onEnd: async function (evt) {
        const itemEl = evt.item;
        if (itemEl.classList.contains('virtual-event')) return;
        
        const newStatus = evt.to.id.replace('kb', '').toLowerCase();
        // upcoming, inprogress, past
        const eventId = itemEl.dataset.id;
        const event = events.find(e => e.id === eventId);
        if(event) {
          const statusVal = newStatus === 'inprogress' ? 'inProgress' : newStatus;
          try {
            const docRef = doc(db, "events", eventId);
            await updateDoc(docRef, { status: statusVal });
            if(newStatus === 'past') {
              confetti({
                  particleCount: 100,
                  spread: 70,
                  origin: { y: 0.6 },
                  colors: ['#10b981', '#6366f1', '#f59e0b']
              });
            }
            await loadEventsFromFirebase();
          } catch(err) {
            showToast("Error moving event", "error");
          }
        }
      }
    });
  });
}

function updateKanban() {
  const u = document.getElementById("kbUpcoming");
  const i = document.getElementById("kbInProgress");
  const p = document.getElementById("kbPast");
  u.innerHTML = ''; i.innerHTML = ''; p.innerHTML = '';
  
  events.forEach(ev => {
    const card = createCardHTML(ev, true);
    if(ev.status === 'inProgress') i.appendChild(card);
    else if(ev.status === 'past') p.appendChild(card);
    else u.appendChild(card);
  });
}

// -------------------------
// Calendar View
// -------------------------
function renderCalendar() {
  const year = currentCalendarDate.getFullYear();
  const month = currentCalendarDate.getMonth();
  document.getElementById("calendarMonthYear").innerText = currentCalendarDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  
  const daysContainer = document.getElementById("calendarDays");
  daysContainer.innerHTML = "";
  
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  // Empty slots
  for(let i=0; i<firstDay; i++) {
    const d = document.createElement("div");
    d.className = "calendar-day empty";
    daysContainer.appendChild(d);
  }

  // Days
  for(let i=1; i<=daysInMonth; i++) {
    const d = document.createElement("div");
    d.className = "calendar-day";
    if(year === today.getFullYear() && month === today.getMonth() && i === today.getDate()) {
      d.classList.add("today");
    }
    d.innerText = i;
    
    const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(i).padStart(2,'0')}`;
    d.dataset.date = dateStr;
    
    // Find events for this day
    const dayEvents = events.filter(e => e.date === dateStr);
    
    dayEvents.forEach(ev => {
      const chip = document.createElement("div");
      chip.className = "cal-event-chip";
      chip.dataset.id = ev.id;
      chip.innerText = ev.title;
      chip.onclick = () => openEditModal(ev.id);
      d.appendChild(chip);
    });

    daysContainer.appendChild(d);
  }

  // Initialize Calendar Drag & Drop
  const dayElements = document.querySelectorAll('.calendar-day:not(.empty)');
  dayElements.forEach(dayEl => {
    new Sortable(dayEl, {
      group: 'calendar',
      animation: 150,
      filter: '.virtual-event',
      onEnd: async function(evt) {
        const itemEl = evt.item;
        if (itemEl.classList.contains('virtual-event')) return;

        const newDate = evt.to.dataset.date;
        const eventId = itemEl.dataset.id;
        const event = events.find(e => e.id === eventId);
        
        if(event && newDate && event.date !== newDate) {
          try {
            const docRef = doc(db, "events", eventId);
            let newStatus = "upcoming";
            if (new Date(newDate) < new Date(new Date().setHours(0,0,0,0))) newStatus = "past";
            
            await updateDoc(docRef, { date: newDate, status: newStatus });
            await loadEventsFromFirebase();
            showToast("Event rescheduled successfully!");
          } catch(err) {
            showToast("Error rescheduling event", "error");
            renderCalendar(); // revert UI
          }
        }
      }
    });
  });
}
document.getElementById("prevMonth").addEventListener("click", () => {
  currentCalendarDate.setMonth(currentCalendarDate.getMonth() - 1);
  renderCalendar();
});
document.getElementById("nextMonth").addEventListener("click", () => {
  currentCalendarDate.setMonth(currentCalendarDate.getMonth() + 1);
  renderCalendar();
});

// -------------------------
// Settings & Utilities
// -------------------------
function exportData() {
  // Omit firebase IDs from backup to allow clean import
  const exportable = events.map(({id, ...rest}) => rest);
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportable, null, 2));
  const downloadAnchorNode = document.createElement('a');
  downloadAnchorNode.setAttribute("href", dataStr);
  downloadAnchorNode.setAttribute("download", "eventr_backup.json");
  document.body.appendChild(downloadAnchorNode);
  downloadAnchorNode.click();
  downloadAnchorNode.remove();
  showToast("Data exported!");
}

async function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async function(e) {
    try {
      const imported = JSON.parse(e.target.result);
      if(Array.isArray(imported)) {
        showToast("Restoring backup... please wait.");
        for (const ev of imported) {
          ev.allowedEmails = [currentUser.email];
          ev.ownerId = currentUser.uid;
          await addDoc(collection(db, "events"), ev);
        }
        await loadEventsFromFirebase();
        switchView('dashboard');
        showToast("Backup restored successfully!");
      } else { throw new Error("Invalid format"); }
    } catch(err) {
      showToast("Failed to parse JSON backup", "error");
    }
  };
  reader.readAsText(file);
}

async function clearAllData() {
  if(confirm("Are you SURE you want to delete all events?")) {
    showToast("Clearing data... please wait");
    try {
      for (const event of events) {
        await deleteDoc(doc(db, "events", event.id));
      }
      await loadEventsFromFirebase();
      showToast("All data cleared", "error");
    } catch (err) {
      showToast("Error clearing data", "error");
    }
  }
}

function updateStats() {
  const today = new Date(); today.setHours(0,0,0,0);
  let upcoming = 0; let past = 0;
  const categoryCounts = { Work: 0, Personal: 0, Meetup: 0, Workshop: 0, Other: 0 };

  events.forEach(e => {
    if(new Date(e.date) >= today) upcoming++; else past++;
    if(categoryCounts[e.category] !== undefined) categoryCounts[e.category]++;
    else categoryCounts['Other']++;
  });
  
  document.getElementById("totalEventsCount").innerText = events.length;
  document.getElementById("upcomingEventsCount").innerText = upcoming;
  document.getElementById("pastEventsCount").innerText = past;
  
  updateChart(categoryCounts);
  startCountdown();
}

function startCountdown() {
  if (countdownInterval) clearInterval(countdownInterval);
  const banner = document.getElementById("countdownBanner");
  const msg = document.getElementById("countdownMessage");
  
  if(!banner) return;
  
  const now = new Date();
  const upcomingReal = events.filter(e => !e.isVirtual && new Date(e.date) >= new Date(now.setHours(0,0,0,0)));
  
  let closest = null;
  let closestTime = Infinity;
  const realNow = new Date().getTime();
  
  upcomingReal.forEach(e => {
    let dStr = e.date;
    if(e.time) dStr += 'T' + e.time;
    else dStr += 'T00:00:00';
    const t = new Date(dStr).getTime();
    if (t > realNow && t < closestTime) {
      closestTime = t;
      closest = e;
    }
  });

  if (!closest) {
    banner.classList.add("hidden");
    return;
  }

  banner.classList.remove("hidden");
  
  countdownInterval = setInterval(() => {
    const diff = closestTime - new Date().getTime();
    if (diff <= 0) {
      banner.classList.add("hidden");
      clearInterval(countdownInterval);
      return;
    }
    const d = Math.floor(diff / (1000 * 60 * 60 * 24));
    const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const m = Math.floor((diff / 1000 / 60) % 60);
    const s = Math.floor((diff / 1000) % 60);
    msg.innerHTML = `<strong>${closest.title}</strong> starts in: ${d}d ${h}h ${m}m ${s}s`;
  }, 1000);
}

function updateChart(dataCounts) {
  const ctx = document.getElementById('categoryChart').getContext('2d');
  if (categoryChartInstance) categoryChartInstance.destroy();
  
  if (events.length === 0) {
    document.getElementById('dashboardChartsSection').classList.add('hidden');
    return;
  }
  
  categoryChartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Work', 'Personal', 'Meetup', 'Workshop', 'Other'],
      datasets: [{
        data: [dataCounts.Work, dataCounts.Personal, dataCounts.Meetup, dataCounts.Workshop, dataCounts.Other],
        backgroundColor: ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#94a3b8'],
        borderWidth: 0,
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { color: 'var(--text-secondary)' } }
      }
    }
  });
  document.getElementById('dashboardChartsSection').classList.remove('hidden');
}

document.getElementById("toggleMode").addEventListener("click", () => {
  document.body.classList.toggle("light-theme");
  document.body.classList.toggle("dark-theme");
  const isLight = document.body.classList.contains("light-theme");
  updateThemeButton(isLight);
  localStorage.setItem("theme", isLight ? "light" : "dark");
});

function updateThemeButton(isLight) {
  document.getElementById("toggleMode").innerHTML = isLight ? '<i class="ph ph-moon"></i> Dark Mode' : '<i class="ph ph-sun"></i> Light Mode';
}

function showToast(msg, type = "success") {
  const toast = document.getElementById("toast");
  const toastIcon = document.getElementById("toastIcon");
  toast.className = `toast show ${type}`;
  document.getElementById("toastMsg").innerText = msg;
  toastIcon.className = type === "success" ? "ph-fill ph-check-circle" : "ph-fill ph-warning-circle";
  setTimeout(() => toast.classList.remove("show"), 3000);
}

// Start App
init();

// Map Modal Logic
function openMapModal(location) {
  const mapModal = document.getElementById("mapModal");
  const mapIframe = document.getElementById("mapIframe");
  document.getElementById("mapModalTitle").innerText = location;
  mapIframe.src = `https://maps.google.com/maps?q=${encodeURIComponent(location)}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
  mapModal.classList.remove("hidden");
}
document.getElementById("closeMapModalBtn").addEventListener("click", () => document.getElementById("mapModal").classList.add("hidden"));

// Download ICS
function downloadICS(id) {
  const event = events.find(e => e.id === id);
  if(!event) return;
  
  let startStr = event.date.replace(/-/g, '') + 'T090000Z';
  let endStr = event.date.replace(/-/g, '') + 'T100000Z';

  if (event.time) {
    const timeClean = event.time.replace(':', '');
    startStr = event.date.replace(/-/g, '') + 'T' + timeClean + '00';
    // Add 1 hour to end time roughly
    const startHour = parseInt(timeClean.substring(0, 2), 10);
    const endHour = (startHour + 1).toString().padStart(2, '0');
    endStr = event.date.replace(/-/g, '') + 'T' + endHour + timeClean.substring(2) + '00';
  }
  
  const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Eventr//EN
BEGIN:VEVENT
UID:${event.id}@eventr.local
DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z
DTSTART:${startStr}
DTEND:${endStr}
SUMMARY:${event.title}
DESCRIPTION:${event.descText || ''}
LOCATION:${event.location !== 'TBA' ? event.location : ''}
END:VEVENT
END:VCALENDAR`;

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${event.title.replace(/\\s+/g, '_')}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function shareEvent(id) {
  const url = window.location.origin + window.location.pathname + "?event=" + id;
  navigator.clipboard.writeText(url).then(() => {
    showToast("Share link copied to clipboard!");
  }).catch(err => {
    showToast("Failed to copy link", "error");
  });
}

function formatTime(timeStr) {
  if (!timeStr) return "";
  const [h, m] = timeStr.split(':');
  const d = new Date(); d.setHours(h, m);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function setThemeColor(primary, hover) {
  document.documentElement.style.setProperty('--accent-color', primary);
  document.documentElement.style.setProperty('--accent-hover', hover);
  localStorage.setItem("themeColor", primary);
  localStorage.setItem("themeHover", hover);
}

// Tasks & Contacts logic
function addTaskToMemory(text) {
  if(!text.trim()) return;
  currentTasks.push({ text: text.trim(), completed: false });
  renderTasks();
}

function toggleTask(index) {
  currentTasks[index].completed = !currentTasks[index].completed;
  renderTasks();
}

function removeTask(index) {
  currentTasks.splice(index, 1);
  renderTasks();
}

function renderTasks() {
  const list = document.getElementById("taskList");
  if(!list) return;
  list.innerHTML = "";
  currentTasks.forEach((t, i) => {
    const li = document.createElement("li");
    li.style = "display:flex; align-items:center; gap:8px; background:var(--bg-color); padding:8px 12px; border-radius:6px; border:1px solid var(--border-color);";
    li.innerHTML = `
      <input type="checkbox" ${t.completed ? 'checked' : ''} onchange="toggleTask(${i})" style="width:16px; height:16px;">
      <span style="flex:1; ${t.completed ? 'text-decoration:line-through; color:var(--text-secondary);' : ''}">${t.text}</span>
      <button class="btn-icon" onclick="removeTask(${i})" style="color:var(--danger-color); padding:4px;"><i class="ph ph-trash"></i></button>
    `;
    list.appendChild(li);
  });
}

async function getWeatherData(location, dateStr) {
  if (!location || location === 'TBA') return null;
  
  const eventDate = new Date(dateStr);
  const today = new Date();
  today.setHours(0,0,0,0);
  const diffTime = eventDate - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays < 0 || diffDays > 14) return null;

  try {
    const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1`);
    const geoData = await geoRes.json();
    if (!geoData.results || geoData.results.length === 0) return null;
    
    const lat = geoData.results[0].latitude;
    const lon = geoData.results[0].longitude;

    const weatherRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,weathercode&timezone=auto`);
    const weatherData = await weatherRes.json();
    
    if (!weatherData.daily) return null;

    const targetDateString = eventDate.toISOString().split('T')[0];
    const dayIndex = weatherData.daily.time.findIndex(t => t === targetDateString);
    
    if (dayIndex === -1) return null;

    const maxTemp = Math.round(weatherData.daily.temperature_2m_max[dayIndex]);
    const minTemp = Math.round(weatherData.daily.temperature_2m_min[dayIndex]);
    const code = weatherData.daily.weathercode[dayIndex];
    
    let icon = "🌤️";
    let condition = "Clear/Cloudy";
    if (code <= 3) { icon = "☀️"; condition = "Clear/Partly Cloudy"; }
    else if (code <= 49) { icon = "🌫️"; condition = "Fog"; }
    else if (code <= 69) { icon = "🌧️"; condition = "Rain"; }
    else if (code <= 79) { icon = "❄️"; condition = "Snow"; }
    else if (code <= 99) { icon = "⛈️"; condition = "Thunderstorm"; }

    return { icon, condition, maxTemp, minTemp };
  } catch (err) {
    console.error("Weather fetch error", err);
    return null;
  }
}

window.saveEventData = saveEventData;
window.openEditModal = openEditModal;
window.deleteEvent = deleteEvent;
window.toggleRegister = toggleRegister;
window.exportData = exportData;
window.importData = importData;
window.clearAllData = clearAllData;
window.filterEvents = filterEvents;
window.openMapModal = openMapModal;
window.downloadICS = downloadICS;
window.handleAuthSubmit = handleAuthSubmit;
window.switchAuthMode = switchAuthMode;
window.handleLogout = handleLogout;
window.shareEvent = shareEvent;
window.setThemeColor = setThemeColor;
window.addTaskToMemory = addTaskToMemory;
window.toggleTask = toggleTask;
window.removeTask = removeTask;