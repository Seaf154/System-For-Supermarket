    // client-details.js
    // Logic for the single-client detail page: client-details.html
    // Reads the client name from the URL (?client=NAME), then live-listens to:
    //   - every purchase belonging to that client (itemized history, edit/delete)
    //   - every payment belonging to that client (payment history)
    // Outstanding balance = (sum of purchase totals) - (sum of payments)
    // The "تحصيل الحساب" button opens a modal to record a payment: either a
    // custom amount, or the full outstanding balance via "دفع الكل".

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
    PAYMENTS_COLLECTION,
    } from "./firebase-config.js";

    import { requireAuth, logout } from "./auth-guard.js";
    await requireAuth();
    document.getElementById("logout-button")?.addEventListener("click", logout);

    const clientTitle = document.getElementById("client-title");
    const grandTotalValue = document.getElementById("grand-total-value");
    const detailsBody = document.getElementById("details-body");
    const paymentsBody = document.getElementById("payments-body");
    const payButton = document.getElementById("pay-button");
    const toast = document.getElementById("toast");

    const quickAddForm = document.getElementById("quick-add-form");
    const qaProductName = document.getElementById("qa-productName");
    const qaQuantity = document.getElementById("qa-quantity");
    const qaPrice = document.getElementById("qa-price");
    const qaTotal = document.getElementById("qa-total");

    const editModal = document.getElementById("edit-modal");
    const editForm = document.getElementById("edit-form");
    const editProductName = document.getElementById("edit-productName");
    const editQuantity = document.getElementById("edit-quantity");
    const editPrice = document.getElementById("edit-price");
    const editTotal = document.getElementById("edit-total");
    const editCancelBtn = document.getElementById("edit-cancel");

    const payModal = document.getElementById("pay-modal");
    const payModalDueValue = document.getElementById("pay-modal-due-value");
    const payForm = document.getElementById("pay-form");
    const payAmountInput = document.getElementById("pay-amount");
    const payAllButton = document.getElementById("pay-all-button");
    const payCancelBtn = document.getElementById("pay-cancel");

    const purchasesRef = collection(db, PURCHASES_COLLECTION);
    const paymentsRef = collection(db, PAYMENTS_COLLECTION);

    let activeEditId = null;
    let currentPurchases = [];
    let currentPayments = [];
    let currentDue = 0;

    function formatMoney(value) {
    return Number(value || 0).toFixed(2);
    }

    function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
    }

    function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2200);
    }

    function formatDate(timestamp) {
    if (!timestamp || !timestamp.toDate) return "—";
    return timestamp.toDate().toLocaleString("ar-EG", {
        dateStyle: "medium",
        timeStyle: "short",
    });
    }

    const params = new URLSearchParams(window.location.search);
    const clientName = params.get("client");

    if (!clientName) {
    window.location.href = "clients.html";
    } else {
    clientTitle.textContent = clientName;
    document.title = `${clientName} — تفاصيل العميل`;

    const purchasesQuery = query(purchasesRef, orderBy("createdAt", "desc"));
    const paymentsQuery = query(paymentsRef, orderBy("createdAt", "desc"));

    onSnapshot(purchasesQuery, (snapshot) => {
        currentPurchases = snapshot.docs
        .filter((docSnap) => docSnap.data().clientName === clientName)
        .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
        renderEverything();
    });

    onSnapshot(paymentsQuery, (snapshot) => {
        currentPayments = snapshot.docs
        .filter((docSnap) => docSnap.data().clientName === clientName)
        .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
        renderEverything();
    });
    }

    function renderEverything() {
    renderPurchases();
    renderPayments();

    const totalPurchased = currentPurchases.reduce((sum, p) => sum + (p.total || 0), 0);
    const totalPaid = currentPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    currentDue = totalPurchased - totalPaid;

    grandTotalValue.textContent = `${formatMoney(Math.max(currentDue, 0))} ج.م`;
    payButton.disabled = currentDue <= 0;
    }

    function renderPurchases() {
    if (currentPurchases.length === 0) {
        detailsBody.innerHTML = `
        <tr class="empty-row">
            <td colspan="5">لا توجد مشتريات مسجلة لهذا العميل</td>
        </tr>`;
        return;
    }

    detailsBody.innerHTML = currentPurchases
        .map(
        (purchase) => `
        <tr>
            <td>${escapeHtml(purchase.productName)}</td>
            <td class="num">${purchase.quantity}</td>
            <td class="num">${formatMoney(purchase.price)}</td>
            <td class="total-cell">${formatMoney(purchase.total)}</td>
            <td>
            <div class="row-actions">
                <button class="secondary" data-edit="${purchase.id}">تعديل</button>
                <button class="danger" data-delete="${purchase.id}">حذف</button>
            </div>
            </td>
        </tr>`
        )
        .join("");

    detailsBody.querySelectorAll("button[data-delete]").forEach((btn) => {
        btn.addEventListener("click", () => deleteEntry(btn.dataset.delete));
    });

    detailsBody.querySelectorAll("button[data-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
        const purchase = currentPurchases.find((p) => p.id === btn.dataset.edit);
        if (purchase) openEditModal(purchase);
        });
    });
    }

    function renderPayments() {
    if (currentPayments.length === 0) {
        paymentsBody.innerHTML = `
        <tr class="empty-row">
            <td colspan="3">لا توجد دفعات مسجلة بعد</td>
        </tr>`;
        return;
    }

    paymentsBody.innerHTML = currentPayments
        .map(
        (payment) => `
        <tr>
            <td class="total-cell">${formatMoney(payment.amount)} ج.م</td>
            <td>${formatDate(payment.createdAt)}</td>
            <td>
            <div class="row-actions">
                <button class="danger" data-delete-payment="${payment.id}">حذف</button>
            </div>
            </td>
        </tr>`
        )
        .join("");

    paymentsBody.querySelectorAll("button[data-delete-payment]").forEach((btn) => {
        btn.addEventListener("click", () => deletePayment(btn.dataset.deletePayment));
    });
    }

    function recalcQuickAddTotal() {
    const quantity = parseFloat(qaQuantity.value) || 0;
    const price = parseFloat(qaPrice.value) || 0;
    qaTotal.value = formatMoney(quantity * price);
    }

    qaQuantity.addEventListener("input", recalcQuickAddTotal);
    qaPrice.addEventListener("input", recalcQuickAddTotal);

    quickAddForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const productName = qaProductName.value.trim();
    const quantity = parseFloat(qaQuantity.value);
    const price = parseFloat(qaPrice.value);

    if (!productName || !quantity || price < 0 || isNaN(price)) {
        showToast("من فضلك املأ كل الحقول بشكل صحيح");
        return;
    }

    try {
        await addDoc(purchasesRef, {
        clientName,
        productName,
        quantity,
        price,
        total: quantity * price,
        createdAt: serverTimestamp(),
        });

        showToast("تمت إضافة المنتج");
        quickAddForm.reset();
        qaTotal.value = "0.00";
        qaProductName.focus();
    } catch (error) {
        console.error("Error adding product:", error);
        showToast("حدث خطأ أثناء الحفظ، حاول تاني");
    }
    });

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

    function openEditModal(purchase) {
    activeEditId = purchase.id;
    editProductName.value = purchase.productName;
    editQuantity.value = purchase.quantity;
    editPrice.value = purchase.price;
    editTotal.value = formatMoney(purchase.total);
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

    function recalcEditTotal() {
    const quantity = parseFloat(editQuantity.value) || 0;
    const price = parseFloat(editPrice.value) || 0;
    editTotal.value = formatMoney(quantity * price);
    }

    editQuantity.addEventListener("input", recalcEditTotal);
    editPrice.addEventListener("input", recalcEditTotal);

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

    function openPayModal() {
    payModalDueValue.textContent = `${formatMoney(Math.max(currentDue, 0))} ج.م`;
    payAmountInput.value = "";
    payModal.classList.add("show");
    payAmountInput.focus();
    }

    function closePayModal() {
    payModal.classList.remove("show");
    }

    payButton.addEventListener("click", openPayModal);
    payCancelBtn.addEventListener("click", closePayModal);
    payModal.addEventListener("click", (event) => {
    if (event.target === payModal) closePayModal();
    });

    payAllButton.addEventListener("click", () => {
    payAmountInput.value = formatMoney(Math.max(currentDue, 0));
    });

    payForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const amount = parseFloat(payAmountInput.value);
    if (!amount || amount <= 0) {
        showToast("من فضلك اكتب مبلغ صحيح");
        return;
    }

    try {
        await addDoc(paymentsRef, {
        clientName,
        amount,
        createdAt: serverTimestamp(),
        });
        showToast("تم تسجيل الدفعة بنجاح");
        closePayModal();
    } catch (error) {
        console.error("Error recording payment:", error);
        showToast("تعذر تسجيل الدفعة");
    }
    });

    async function deletePayment(paymentId) {
    const confirmed = confirm("متأكد إنك عاوز تمسح الدفعة دي؟ المستحق هيزيد تاني بقيمتها.");
    if (!confirmed) return;

    try {
        await deleteDoc(doc(db, PAYMENTS_COLLECTION, paymentId));
        showToast("تم حذف الدفعة");
    } catch (error) {
        console.error("Error deleting payment:", error);
        showToast("تعذر حذف الدفعة");
    }
    }