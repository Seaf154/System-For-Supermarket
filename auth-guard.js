    // auth-guard.js
    // Shared "is someone logged in?" check, imported at the top of every
    // protected page (index.html, clients.html, client-details.html).
    // If nobody is signed in, it redirects straight to the login screen —
    // so nobody can view or edit data by just opening one of these pages directly.

    import { auth, onAuthStateChanged, signOut } from "./firebase-config.js";

    function requireAuth() {
    return new Promise((resolve) => {
        onAuthStateChanged(auth, (user) => {
        if (!user) {
            window.location.href = "login.html";
        } else {
            resolve(user);
        }
        });
    });
    }

    async function logout() {
    await signOut(auth);
    window.location.href = "login.html";
    }

    export { requireAuth, logout };