    // login.js
    // Logic for the login screen: login.html
    // The admin only ever types a password. Under the hood this signs in to
    // one fixed Firebase Authentication account, which is what actually lets
    // Firestore's security rules verify the request is coming from someone
    // who is logged in.

    import { auth, signInWithEmailAndPassword, onAuthStateChanged } from "./firebase-config.js";

    const ADMIN_EMAIL = "admin@supermarket.local";

    const form = document.getElementById("login-form");
    const passwordInput = document.getElementById("password");
    const errorText = document.getElementById("login-error");

    onAuthStateChanged(auth, (user) => {
    if (user) {
        window.location.href = "index.html";
    }
    });

    form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorText.textContent = "";

    const password = passwordInput.value;
    if (!password) return;

    try {
        await signInWithEmailAndPassword(auth, ADMIN_EMAIL, password);
        window.location.href = "index.html";
    } catch (error) {
        console.error("Login error:", error);
        errorText.textContent = "الباسورد غلط، حاول تاني";
        passwordInput.value = "";
        passwordInput.focus();
    }
    });