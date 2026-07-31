    // clients.js
    // Logic for the clients overview page: clients.html
    // Responsibilities:
    //   1. Read every purchase AND every payment document from Firestore
    //   2. Aggregate per client: due = (sum of purchase totals) - (sum of payments)
    //   3. Render one row per client, sorted by highest outstanding balance first
    //   4. Support live search filtering
    //   5. Clicking a client's name navigates to client-details.html?client=NAME
    //   6. Allow deleting a client entirely (removes their purchases AND payments)

    import {
    db,
    collection,
    onSnapshot,
    query,
    where,
    getDocs,
    writeBatch,
    PURCHASES_COLLECTION,
    PAYMENTS_COLLECTION,
    } from "./firebase-config.js";
        
    import { requireAuth, logout } from "./auth-guard.js";

    await requireAuth();
    document.getElementById("logout-button")?.addEventListener("click", logout);

    const clientsList = document.getElementById("clients-list");
    const searchInput = document.getElementById("search-input");

    const purchasesRef = collection(db, PURCHASES_COLLECTION);
    const paymentsRef = collection(db, PAYMENTS_COLLECTION);

    let latestPurchases = [];
    let latestPayments = [];
    let aggregatedClients = [];

    function formatMoney(value) {
    return Number(value || 0).toFixed(2);
    }

    function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
    }

    function recomputeAggregation() {
    const totalsMap = new Map();

    latestPurchases.forEach((purchase) => {
        const key = purchase.clientName;
        const existing =
        totalsMap.get(key) || { clientName: key, purchased: 0, paid: 0, itemCount: 0 };
        existing.purchased += purchase.total || 0;
        existing.itemCount += 1;
        totalsMap.set(key, existing);
    });

    latestPayments.forEach((payment) => {
        const key = payment.clientName;
        const existing =
        totalsMap.get(key) || { clientName: key, purchased: 0, paid: 0, itemCount: 0 };
        existing.paid += payment.amount || 0;
        totalsMap.set(key, existing);
    });

    const clients = Array.from(totalsMap.values()).map((client) => ({
        ...client,
        due: client.purchased - client.paid,
    }));

    aggregatedClients = clients.sort((a, b) => b.due - a.due);
    applySearchFilter();
    }

    function renderClients(clients) {
    if (clients.length === 0) {
        clientsList.innerHTML = `
        <div class="empty-row" style="text-align:center; padding: 24px; color:#948a70;">
            لا يوجد عملاء مطابقين
        </div>`;
        return;
    }

    clientsList.innerHTML = clients
        .map((client) => {
        const statusText =
            client.due <= 0
            ? '<span class="badge paid">مسدد بالكامل</span>'
            : '<span class="badge unpaid">يوجد مستحق</span>';

        return `
        <div class="client-row">
            <a class="row-main" href="client-details.html?client=${encodeURIComponent(client.clientName)}">
            <div>
                <div class="name">${escapeHtml(client.clientName)}</div>
                <div class="meta">${client.itemCount} عملية شراء &middot; ${statusText}</div>
            </div>
            <div class="amount">${formatMoney(Math.max(client.due, 0))} ج.م</div>
            </a>
            <button class="danger" data-delete-client="${escapeHtml(client.clientName)}">حذف العميل</button>
        </div>`;
        })
        .join("");

    clientsList.querySelectorAll("button[data-delete-client]").forEach((btn) => {
        btn.addEventListener("click", () => deleteClient(btn.dataset.deleteClient));
    });
    }

    function applySearchFilter() {
    const searchTerm = searchInput.value.trim().toLowerCase();

    if (!searchTerm) {
        renderClients(aggregatedClients);
        return;
    }

    const filtered = aggregatedClients.filter((client) =>
        client.clientName.toLowerCase().includes(searchTerm)
    );
    renderClients(filtered);
    }

    searchInput.addEventListener("input", applySearchFilter);

    async function deleteClient(clientName) {
    const confirmed = confirm(
        `متأكد إنك عاوز تمسح "${clientName}" وكل عمليات الشراء والدفعات بتاعته؟ الإجراء ده مش هينفع يتراجع.`
    );
    if (!confirmed) return;

    try {
        const [purchaseSnap, paymentSnap] = await Promise.all([
        getDocs(query(purchasesRef, where("clientName", "==", clientName))),
        getDocs(query(paymentsRef, where("clientName", "==", clientName))),
        ]);

        const batch = writeBatch(db);
        purchaseSnap.forEach((docSnap) => batch.delete(docSnap.ref));
        paymentSnap.forEach((docSnap) => batch.delete(docSnap.ref));
        await batch.commit();
    } catch (error) {
        console.error("Error deleting client:", error);
        alert("تعذر حذف العميل، حاول تاني");
    }
    }

    onSnapshot(purchasesRef, (snapshot) => {
    latestPurchases = snapshot.docs.map((docSnap) => docSnap.data());
    recomputeAggregation();
    });

    onSnapshot(paymentsRef, (snapshot) => {
    latestPayments = snapshot.docs.map((docSnap) => docSnap.data());
    recomputeAggregation();
    });