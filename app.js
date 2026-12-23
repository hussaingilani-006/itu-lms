import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  addDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let mode = "login";
let courses = [];
let assignments = [];
let completedIds = new Set();
let selectedCourseId = null;
let unsubs = [];

const $ = (id) => document.getElementById(id);

function showBanner(msg, type = "ok") {
  const el = $("status-banner");
  el.textContent = msg;
  el.className = `banner ${type}`;
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => el.classList.add("hidden"), 4000);
}

function switchView(viewName) {
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === viewName);
  });
  $(`view-${viewName}`).classList.remove("hidden");
}

// Auth tabs
$("tab-login").addEventListener("click", () => {
  mode = "login";
  $("tab-login").classList.add("active");
  $("tab-register").classList.remove("active");
  $("name-field").classList.add("hidden");
  $("auth-submit").textContent = "Log In";
});

$("tab-register").addEventListener("click", () => {
  mode = "register";
  $("tab-register").classList.add("active");
  $("tab-login").classList.remove("active");
  $("name-field").classList.remove("hidden");
  $("auth-submit").textContent = "Create Account";
});

$("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("auth-email").value.trim();
  const password = $("auth-password").value;
  const name = $("auth-name").value.trim() || email.split("@")[0];

  try {
    if (mode === "register") {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      await setDoc(doc(db, "users", cred.user.uid), {
        name,
        email,
        role: "student", // Never elevate role from client registration
        createdAt: serverTimestamp()
      });
      showBanner("Account registered.");
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      showBanner("Logged in.");
    }
  } catch (err) {
    showBanner(err.message, "err");
  }
});

$("logout-btn").addEventListener("click", () => signOut(auth));

document.querySelectorAll(".nav-btn[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

$("back-to-courses").addEventListener("click", () => switchView("courses"));

// Courses
$("course-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  try {
    await addDoc(collection(db, "courses"), {
      code: $("course-code").value.trim().toUpperCase(),
      name: $("course-name").value.trim(),
      instructor: $("course-instructor").value.trim(),
      description: $("course-desc").value.trim(),
      createdBy: currentUser.uid,
      createdAt: serverTimestamp()
    });
    e.target.reset();
    showBanner("Course saved to Firestore.");
  } catch (err) {
    showBanner(err.message, "err");
  }
});

// Assignments
$("assignment-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  const courseId = $("assignment-course").value;
  const course = courses.find((c) => c.id === courseId);
  if (!course) return showBanner("Select a valid course first.", "err");

  try {
    await addDoc(collection(db, "assignments"), {
      courseId,
      courseCode: course.code,
      title: $("assignment-title").value.trim(),
      dueDate: $("assignment-due").value,
      description: $("assignment-desc").value.trim(),
      createdBy: currentUser.uid,
      createdAt: serverTimestamp()
    });
    e.target.reset();
    showBanner("Assignment created.");
  } catch (err) {
    showBanner(err.message, "err");
  }
});

async function toggleCompletion(assignmentId) {
  if (!currentUser) return;
  const ref = doc(db, "users", currentUser.uid, "completions", assignmentId);
  try {
    if (completedIds.has(assignmentId)) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, { completed: true, updatedAt: serverTimestamp() });
    }
  } catch (err) {
    showBanner(err.message, "err");
  }
}

function openCourseDetail(courseId) {
  selectedCourseId = courseId;
  renderCourseDetail();
  switchView("course-detail");
}

function renderAll() {
  $("stat-courses").textContent = courses.length;
  $("stat-assignments").textContent = assignments.length;
  $("stat-completed").textContent = assignments.filter((a) => completedIds.has(a.id)).length;

  // Dashboard upcoming
  const upcoming = $("dashboard-upcoming");
  upcoming.innerHTML = assignments.length
    ? assignments
        .slice(0, 5)
        .map(
          (a) => `<li class="list-item">
            <div><strong>${escapeHtml(a.title)}</strong><div class="muted">${escapeHtml(a.courseCode || "")} · Due ${escapeHtml(a.dueDate || "TBD")}</div></div>
            <span>${completedIds.has(a.id) ? "✅ Done" : "Pending"}</span>
          </li>`
        )
        .join("")
    : `<li class="muted">No assignments yet.</li>`;

  // Dashboard courses
  const dashCourses = $("dashboard-courses");
  dashCourses.innerHTML = courses.length
    ? courses
        .slice(0, 5)
        .map(
          (c) => `<li class="list-item">
            <div><strong>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</strong><div class="muted">Instructor: ${escapeHtml(c.instructor)}</div></div>
          </li>`
        )
        .join("")
    : `<li class="muted">No courses yet.</li>`;

  // Course select
  const select = $("assignment-course");
  select.innerHTML = courses.length
    ? courses.map((c) => `<option value="${c.id}">${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join("")
    : `<option value="">Add a course first</option>`;

  // Course list
  const list = $("course-list");
  list.innerHTML = courses.length
    ? courses
        .map(
          (c) => `<div class="list-item">
            <div>
              <strong>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</strong>
              <div class="muted">Instructor: ${escapeHtml(c.instructor)}</div>
              <p>${escapeHtml(c.description)}</p>
            </div>
            <button type="button" class="btn btn-outline" data-open-course="${c.id}">Details</button>
          </div>`
        )
        .join("")
    : `<p class="muted">No courses in Firestore yet.</p>`;

  list.querySelectorAll("[data-open-course]").forEach((btn) => {
    btn.addEventListener("click", () => openCourseDetail(btn.dataset.openCourse));
  });

  // Assignments list
  const aList = $("assignment-list");
  aList.innerHTML = assignments.length
    ? assignments.map((a) => renderAssignmentItem(a)).join("")
    : `<li class="muted">No assignments yet.</li>`;

  bindCompletionButtons();
  if (selectedCourseId) renderCourseDetail();
}

function renderAssignmentItem(a) {
  const done = completedIds.has(a.id);
  return `<li class="list-item">
    <div>
      <strong>${escapeHtml(a.title)}</strong>
      <div class="muted">${escapeHtml(a.courseCode || "")} · Due ${escapeHtml(a.dueDate || "TBD")}</div>
      <p>${escapeHtml(a.description || "")}</p>
    </div>
    <button type="button" class="btn ${done ? "btn-outline" : "btn-primary"}" data-toggle-id="${a.id}">
      ${done ? "Completed ✓" : "Mark Completed"}
    </button>
  </li>`;
}

function bindCompletionButtons() {
  document.querySelectorAll("[data-toggle-id]").forEach((btn) => {
    btn.onclick = () => toggleCompletion(btn.dataset.toggleId);
  });
}

function renderCourseDetail() {
  const c = courses.find((x) => x.id === selectedCourseId);
  if (!c) return;
  $("course-detail-card").innerHTML = `
    <h2>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</h2>
    <p class="muted">Instructor: ${escapeHtml(c.instructor)}</p>
    <p>${escapeHtml(c.description)}</p>
  `;
  const related = assignments.filter((a) => a.courseId === c.id);
  $("course-detail-assignments").innerHTML = related.length
    ? related.map((a) => renderAssignmentItem(a)).join("")
    : `<li class="muted">No assignments for this course yet.</li>`;
  bindCompletionButtons();
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function subscribeData(uid) {
  unsubs.forEach((fn) => fn());
  unsubs = [
    onSnapshot(query(collection(db, "courses"), orderBy("createdAt", "desc")), (snap) => {
      courses = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderAll();
    }),
    onSnapshot(query(collection(db, "assignments"), orderBy("createdAt", "desc")), (snap) => {
      assignments = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderAll();
    }),
    onSnapshot(collection(db, "users", uid, "completions"), (snap) => {
      completedIds = new Set(snap.docs.map((d) => d.id));
      renderAll();
    })
  ];
}

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  if (user) {
    $("auth-view").classList.add("hidden");
    $("app-view").classList.remove("hidden");
    $("nav-bar").classList.remove("hidden");
    $("welcome-title").textContent = `Welcome, ${user.displayName || "ITU Student"}`;
    $("user-meta").textContent = user.email;
    subscribeData(user.uid);
    switchView("dashboard");
  } else {
    unsubs.forEach((fn) => fn());
    unsubs = [];
    courses = [];
    assignments = [];
    completedIds = new Set();
    $("auth-view").classList.remove("hidden");
    $("app-view").classList.add("hidden");
    $("nav-bar").classList.add("hidden");
  }
});
