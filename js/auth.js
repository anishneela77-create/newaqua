/**
 * Aqua Guard - Authentication & Role Management
 */

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  ref,
  set,
  get,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { auth, db, isFirebaseConfigured } from "./firebase-config.js";

const ADMIN_EMAILS = [
  "anish@aquaguard.com",
  "rithwika@aquaguard.com",
  "lasya@aquaguard.com"
];

/**
 * Sign in an existing user with email and password.
 * Supports admin passcode "996" for authorized admin emails.
 */
export async function signIn(email, password) {
  if (!isFirebaseConfigured()) {
    throw new Error("Firebase is not configured. Please update js/firebase-config.js.");
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (ADMIN_EMAILS.includes(normalizedEmail) && password === "996") {
    if (auth?.currentUser) {
      await signOut(auth);
    }
    localStorage.setItem("aqua_admin_email", normalizedEmail);
    return { email: normalizedEmail, uid: `admin_${normalizedEmail}` };
  }
  localStorage.removeItem("aqua_admin_email");
  const credential = await signInWithEmailAndPassword(auth, email, password);
  return credential.user;
}

/**
 * Register a new user and store their role ('owner' or 'household') in RTDB.
 */
export async function registerUser(name, email, password, residentsCount = 1, phone = "") {
  if (!isFirebaseConfigured()) {
    throw new Error("Firebase is not configured. Please update js/firebase-config.js.");
  }
  const residents = Math.max(1, Number(residentsCount) || 1);
  const bisLimit = residents * 135;
  const allowedRole = "household";
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  const user = credential.user;

  await set(ref(db, `users/${user.uid}`), {
    name: name.trim(),
    email: email.trim(),
    phone: phone.trim(),
    role: allowedRole,
    residents_count: residents,
    daily_limit_litres: bisLimit,
    createdAt: serverTimestamp()
  });

  return user;
}

/**
 * Update existing user's profile details (name, phone, residents_count).
 */
export async function updateUserProfile(uid, { name, phone, residents_count }) {
  if (!isFirebaseConfigured() || !db) {
    throw new Error("Firebase is not configured.");
  }
  const residents = Math.max(1, Number(residents_count) || 1);
  await set(ref(db, `users/${uid}`), {
    name: name.trim(),
    phone: phone.trim(),
    role: "household",
    residents_count: residents,
    daily_limit_litres: residents * 135
  });
}

/**
 * Sign out the current user.
 */
export async function signOutUser() {
  localStorage.removeItem("aqua_admin_email");
  if (!isFirebaseConfigured() || !auth) return;
  await signOut(auth);
}

/**
 * Send a password reset email.
 */
export async function resetPassword(email) {
  if (!isFirebaseConfigured()) {
    throw new Error("Firebase is not configured. Please update js/firebase-config.js.");
  }
  await sendPasswordResetEmail(auth, email);
}

/**
 * Fetch user profile (name, role) from /users/{uid}.
 */
export async function getUserProfile(uid) {
  if (!isFirebaseConfigured() || !db) return null;
  const snapshot = await get(ref(db, `users/${uid}`));
  if (snapshot.exists()) {
    return snapshot.val();
  }
  return { name: "User", role: "household" };
}

/**
 * Observe authentication state changes and resolve user profile.
 */
export function observeAuthState(callback) {
  if (!isFirebaseConfigured() || !auth) {
    callback({ configured: false, user: null, profile: null });
    return () => {};
  }

  return onAuthStateChanged(auth, async (user) => {
    const localAdmin = localStorage.getItem("aqua_admin_email");
    if (localAdmin && ADMIN_EMAILS.includes(localAdmin)) {
      callback({
        configured: true,
        user: { email: localAdmin, uid: `admin_${localAdmin}` },
        profile: { name: localAdmin.split("@")[0], role: "admin" }
      });
      return;
    }
    if (!user) {
      callback({ configured: true, user: null, profile: null });
      return;
    }
    try {
      const profile = await getUserProfile(user.uid);
      callback({ configured: true, user, profile });
    } catch (err) {
      console.error("Failed to fetch user profile:", err);
      callback({
        configured: true,
        user,
        profile: { name: user.email, role: "household" }
      });
    }
  });
}
