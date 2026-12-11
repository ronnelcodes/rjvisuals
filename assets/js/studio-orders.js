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

        if (!orders.length) {
            container.textContent = 'No orders found.';
            return;
        }

        orders.forEach(order => {
            const card = document.createElement('article');
            card.className = 'studio-order-card';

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