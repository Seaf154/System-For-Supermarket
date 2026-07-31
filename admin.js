    // admin.js
    // Logic for the admin (registration) page: index.html
    // Responsibilities:
    //   1. Let the admin pick an existing client OR register a brand new one
    //      (prevents accidentally creating a duplicate client from a typo)
    //   2. Auto-calculate the total (quantity * price) as the admin types
    //   3. Save new purchase entries to Firestore
    //   4. Render a live-updating list of the most recent entries
    //   5. Edit or delete an existing entry

    import {
    db,
    collection,
    addDoc,
    updateDoc,
    deleteDoc,
    doc,
    onSnapshot,
    query,
    orderBy,
    serverTimestamp,
    PURCHASES_COLLECTION,
    } from "./firebase-config.js";
        
    import { requireAuth, logout } from "./auth-guard.js";

    await requireAuth();
    document.getElementById("logout-button")?.addEventListener("click", logout);

    // ---------- DOM references ----------
    const form = document.getElementById("purchase-form");

    const modeExistingRadio = document.getElementById("mode-existing");
    const modeNewRadio = document.getElementById("mode-new");
    const existingClientField = document.getElementById("existing-client-field");
    const newClientField = document.getElementById("new-client-field");
    const existingClientSelect = document.getElementById("existingClientSelect");
    const newClientNameInput = document.getElementById("newClientName");

    const productNameInput = document.getElementById("productName");
    const quantityInput = document.getElementById("quantity");
    const priceInput = document.getElementById("price");
    const totalInput = document.getElementById("total");
    const entriesBody = document.getElementById("entries-body");
    const toast = document.getElementById("toast");

    const editModal = document.getElementById("edit-modal");
    const editForm = document.getElementById("edit-form");
    const editProductName = document.getElementById("edit-productName");
    const editQuantity = document.getElementById("edit-quantity");
    const editPrice = document.getElementById("edit-price");
    const editTotal = document.getElementById("edit-total");
    const editCancelBtn = document.getElementById("edit-cancel");

    const purchasesRef = collection(db, PURCHASES_COLLECTION);

    let activeEditId = null;

    // Set of client names that already exist, kept up to date by the live
    // listener below. Used to stop the admin from accidentally re-typing
    // an existing client as if they were "new" (e.g. "احمد" vs "أحمد").
    let knownClientNames = [];

    // ---------- Helpers ----------

    function formatMoney(value) {
    return Number(value || 0).toFixed(2);
    }

    function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2200);
    }

    function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
    }

    function normalizeName(name) {
    return name.trim().replace(/\s+/g, " ").toLowerCase();
    }

    function recalcTotal() {
    const quantity = parseFloat(quantityInput.value) || 0;
    const price = parseFloat(priceInput.value) || 0;
    totalInput.value = formatMoney(quantity * price);
    }

    quantityInput.addEventListener("input", recalcTotal);
    priceInput.addEventListener("input", recalcTotal);

    function recalcEditTotal() {
    const quantity = parseFloat(editQuantity.value) || 0;
    const price = parseFloat(editPrice.value) || 0;
    editTotal.value = formatMoney(quantity * price);
    }

    editQuantity.addEventListener("input", recalcEditTotal);
    editPrice.addEventListener("input", recalcEditTotal);

    // ---------- Existing-vs-new client toggle ----------

    function applyClientModeVisibility() {
    const isExisting = modeExistingRadio.checked;
    existingClientField.style.display = isExisting ? "" : "none";
    newClientField.style.display = isExisting ? "none" : "";
    }

    modeExistingRadio.addEventListener("change", applyClientModeVisibility);
    modeNewRadio.addEventListener("change", applyClientModeVisibility);

    function refreshExistingClientSelect() {
    const previousValue = existingClientSelect.value;

    if (knownClientNames.length === 0) {
        existingClientSelect.innerHTML = `<option value="">-- لا يوجد عملاء بعد --</option>`;
        modeNewRadio.checked = true;
        modeExistingRadio.disabled = true;
        applyClientModeVisibility();
        return;
    }

    modeExistingRadio.disabled = false;
    existingClientSelect.innerHTML =
        `<option value="">-- اختر عميل --</option>` +
        knownClientNames
        .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
        .join("");

    if (previousValue && knownClientNames.includes(previousValue)) {
        existingClientSelect.value = previousValue;
    }
    }

    // ---------- Submit a new purchase ----------

    form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const isExistingMode = modeExistingRadio.checked;
    let clientName = "";

    if (isExistingMode) {
        clientName = existingClientSelect.value;
        if (!clientName) {
        showToast("من فضلك اختر عميل من القائمة");
        return;
        }
    } else {
        clientName = newClientNameInput.value.trim();
        if (!clientName) {
        showToast("من فضلك اكتب اسم العميل الجديد");
        return;
        }

        const normalizedNew = normalizeName(clientName);
        const matchingExisting = knownClientNames.find(
        (name) => normalizeName(name) === normalizedNew
        );

        if (matchingExisting) {
        showToast(`"${matchingExisting}" موجود بالفعل — تم اختياره من قائمة العملاء`);
        modeExistingRadio.checked = true;
        applyClientModeVisibility();
        refreshExistingClientSelect();
        existingClientSelect.value = matchingExisting;
        return;
        }
    }

    const productName = productNameInput.value.trim();
    const quantity = parseFloat(quantityInput.value);
    const price = parseFloat(priceInput.value);

    if (!productName || !quantity || price < 0 || isNaN(price)) {
        showToast("من فضلك املأ كل الحقول بشكل صحيح");
        return;
    }

    const total = quantity * price;

    try {
        await addDoc(purchasesRef, {
        clientName,
        productName,
        quantity,
        price,
        total,
        createdAt: serverTimestamp(),
        });

        showToast("تم تسجيل العملية بنجاح");

        productNameInput.value = "";
        quantityInput.value = "";
        priceInput.value = "";
        totalInput.value = "0.00";
        productNameInput.focus();
    } catch (error) {
        console.error("Error adding purchase:", error);
        showToast("حدث خطأ أثناء الحفظ، حاول تاني");
    }
    });

    // ---------- Delete an entry ----------

    async function deleteEntry(entryId) {
    const confirmed = confirm("متأكد إنك عاوز تمسح العملية دي؟");
    if (!confirmed) return;

    try {
        await deleteDoc(doc(db, PURCHASES_COLLECTION, entryId));
        showToast("تم حذف العملية");
    } catch (error) {
        console.error("Error deleting purchase:", error);
        showToast("تعذر حذف العملية");
    }
    }

    // ---------- Edit an entry ----------

    function openEditModal(entryId, data) {
    activeEditId = entryId;
    editProductName.value = data.productName;
    editQuantity.value = data.quantity;
    editPrice.value = data.price;
    editTotal.value = formatMoney(data.total);
    editModal.classList.add("show");
    }

    function closeEditModal() {
    activeEditId = null;
    editModal.classList.remove("show");
    }

    editCancelBtn.addEventListener("click", closeEditModal);
    editModal.addEventListener("click", (event) => {
    if (event.target === editModal) closeEditModal();
    });

    editForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!activeEditId) return;

    const productName = editProductName.value.trim();
    const quantity = parseFloat(editQuantity.value);
    const price = parseFloat(editPrice.value);

    if (!productName || !quantity || price < 0 || isNaN(price)) {
        showToast("من فضلك املأ كل الحقول بشكل صحيح");
        return;
    }

    try {
        await updateDoc(doc(db, PURCHASES_COLLECTION, activeEditId), {
        productName,
        quantity,
        price,
        total: quantity * price,
        });
        showToast("تم حفظ التعديل");
        closeEditModal();
    } catch (error) {
        console.error("Error updating purchase:", error);
        showToast("تعذر حفظ التعديل");
    }
    });

    // ---------- Live list of recent entries ----------

    const recentQuery = query(purchasesRef, orderBy("createdAt", "desc"));

    const entriesCache = new Map();

    onSnapshot(recentQuery, (snapshot) => {
    entriesCache.clear();

    const clientNames = new Set();
    snapshot.forEach((docSnap) => clientNames.add(docSnap.data().clientName));
    knownClientNames = Array.from(clientNames).sort((a, b) => a.localeCompare(b, "ar"));
    refreshExistingClientSelect();

    if (snapshot.empty) {
        entriesBody.innerHTML = `
        <tr class="empty-row">
            <td colspan="6">لسه مفيش أي عمليات مسجلة</td>
        </tr>`;
        return;
    }

    const rows = [];

    snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        entriesCache.set(docSnap.id, data);

        rows.push(`
        <tr>
            <td>${escapeHtml(data.clientName)}</td>
            <td>${escapeHtml(data.productName)}</td>
            <td class="num">${data.quantity}</td>
            <td class="num">${formatMoney(data.price)}</td>
            <td class="total-cell">${formatMoney(data.total)}</td>
            <td>
            <div class="row-actions">
                <button class="secondary" data-edit="${docSnap.id}">تعديل</button>
                <button class="danger" data-delete="${docSnap.id}">حذف</button>
            </div>
            </td>
        </tr>`);
    });

    entriesBody.innerHTML = rows.slice(0, 20).join("");

    entriesBody.querySelectorAll("button[data-delete]").forEach((btn) => {
        btn.addEventListener("click", () => deleteEntry(btn.dataset.delete));
    });

    entriesBody.querySelectorAll("button[data-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
        const data = entriesCache.get(btn.dataset.edit);
        if (data) openEditModal(btn.dataset.edit, data);
        });
    });
    });

    applyClientModeVisibility();