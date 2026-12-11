window.loadStudioOrders = async function(accessToken) {
    const container = document.querySelector('#studio-orders');

    if (!container) return;

    container.textContent = 'Loading orders...';

    const money = cents =>
        new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD'
        }).format((cents || 0) / 100);

    const localDate = value =>
        new Intl.DateTimeFormat('en-US', {
            timeZone: 'America/Los_Angeles',
            dateStyle: 'medium',
            timeStyle: 'short'
        }).format(new Date(value));

    try {
        const response = await fetch('/api/studio-orders', {
            headers: {
                Authorization: 'Bearer ' + accessToken
            },
            cache: 'no-store'
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Unable to load orders');
        }

        const orders = data.orders || [];

        container.replaceChildren();
        window.renderMonthlySales(orders);

        if (!orders.length) {
            container.textContent = 'No orders found.';
            return;
        }

        orders.forEach(order => {
            const card = document.createElement('article');
            card.className = 'studio-order-card';
            card.dataset.createdAt = order.created_at;

            const title = document.createElement('h3');
            title.textContent = order.customer_name ||
                order.customer_email || 'Customer';

            card.append(title);

            const details = [
                'Order: ' + order.id,
                'Email: ' + (order.customer_email || 'Not available'),
                'Date: ' + localDate(order.created_at),
                'Status: ' + order.status,
                'Subtotal: ' + money(order.subtotal_cents),
                'Tax: ' + money(order.tax_cents),
                'Shipping: ' + money(order.shipping_cents),
                'Total: ' + money(order.total_cents)
            ];

            details.forEach(detail => {
                const p = document.createElement('p');
                p.textContent = detail;
                card.append(p);
            });

            const items = document.createElement('ul');

            (order.order_items || []).forEach(item => {
                const li = document.createElement('li');

                li.textContent =
                    item.quantity + ' × ' +
                    item.product_name + ' | ' +
                    money(item.unit_price_cents * item.quantity);

                items.append(li);
            });

            card.append(items);
            container.append(card);
        });
        window.filterStudioOrders();

    } catch (error) {
        container.textContent = error.message;
    }
};
document.addEventListener('DOMContentLoaded', () => {
    const app = document.getElementById('admin-app');
    const sales = document.getElementById('studio-sales');

    if (!app || !sales || sales.hidden) return;

    const placeholder = sales.querySelector('.form-card');

    if (placeholder) placeholder.remove();

    const orders = document.createElement('div');
    orders.id = 'studio-orders';

    const refreshButton = document.createElement('button');
    refreshButton.type = 'button';
    refreshButton.className = 'button small';
    refreshButton.textContent = 'Refresh orders';

    sales.append(refreshButton, orders);

    async function refresh() {
        if (app.classList.contains('hidden')) {
            orders.replaceChildren();
            return;
        }

        try {
            const token = await ensureAccessToken();

            if (app.classList.contains('hidden')) return;

            await window.loadStudioOrders(token);

            if (app.classList.contains('hidden')) {
                orders.replaceChildren();
            }
        } catch {
            orders.textContent =
                'Unable to load orders. Please sign in again.';
        }
    }

    refreshButton.addEventListener('click', refresh);

    new MutationObserver(refresh).observe(app, {
        attributes: true,
        attributeFilter: ['class']
    });

    void refresh();
});
window.renderMonthlySales = function(orders) {
    const container = document.getElementById('studio-orders');
    if (!container) return;

    document.getElementById('monthly-sales-summary')?.remove();

    const summary = document.createElement('section');
    summary.id = 'monthly-sales-summary';

    const monthKey = date =>
        new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Los_Angeles',
            year: 'numeric',
            month: '2-digit'
        }).format(date);

    const selectedMonth = document.getElementById('sales-month')?.value;

const currentMonth = selectedMonth || monthKey(new Date());

    const monthlyOrders = orders.filter(order =>
        monthKey(new Date(order.created_at)) === currentMonth
    );

    const paidOrders = monthlyOrders.filter(order =>
        ['paid', 'processing', 'fulfilled'].includes(order.status)
    );

    const money = cents =>
        new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD'
        }).format(cents / 100);

    const sales = paidOrders.reduce(
        (total, order) => total + order.total_cents, 0
    );

    const awaiting = paidOrders.filter(order =>
        ['paid', 'processing'].includes(order.status)
    ).length;

    const fulfilled = paidOrders.filter(order =>
        order.status === 'fulfilled'
    ).length;

    const metrics = [
        ['Gross sales', money(sales)],
        ['Paid orders', paidOrders.length],
        ['Awaiting fulfillment', awaiting],
        ['Fulfilled orders', fulfilled]
    ];

    metrics.forEach(([label, value]) => {
        const card = document.createElement('div');
        card.className = 'sales-metric-card';

        const heading = document.createElement('p');
        heading.textContent = label;

        const amount = document.createElement('h2');
        amount.textContent = value;

        card.append(heading, amount);
        summary.append(card);
    });

    container.prepend(summary);
    const existingFilter = document.getElementById('sales-month-filter');

if (!existingFilter) {
    const filter = document.createElement('div');
    filter.id = 'sales-month-filter';

    const label = document.createElement('label');
    label.textContent = 'Reporting month';

    const selector = document.createElement('select');
selector.id = 'sales-month';

const now = new Date();
const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: 'numeric'
}).formatToParts(now);

const year = Number(parts.find(p => p.type === 'year').value);
const month = Number(parts.find(p => p.type === 'month').value);

for (let i = 0; i < 24; i++) {
    const date = new Date(Date.UTC(year, month - 1 - i, 15));
    const option = document.createElement('option');

    option.value = monthKey(date);

    option.textContent = new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'America/Los_Angeles'
    }).format(date);

    selector.append(option);
}

selector.value = currentMonth;

    selector.addEventListener('change', () => {
        window.renderMonthlySales(orders);
        window.filterStudioOrders();
    });

    label.append(selector);
    filter.append(label);
    container.before(filter);
}
};
window.filterStudioOrders = function() {
    const selectedMonth =
        document.getElementById('sales-month')?.value;

    if (!selectedMonth) return;

    const cards = document.querySelectorAll(
        '.studio-order-card'
    );

    let visibleOrders = 0;

    cards.forEach(card => {
        const date = new Date(card.dataset.createdAt);

        const orderMonth = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Los_Angeles',
            year: 'numeric',
            month: '2-digit'
        }).format(date);

        const matches = orderMonth === selectedMonth;

        card.hidden = !matches;

        if (matches) visibleOrders++;
    });

    document.getElementById('no-monthly-orders')?.remove();

    if (visibleOrders === 0) {
        const message = document.createElement('p');
        message.id = 'no-monthly-orders';
        message.textContent =
            'No orders found for the selected month.';

        document.getElementById('studio-orders')?.append(message);
    }
};