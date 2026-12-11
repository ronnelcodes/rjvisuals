document.addEventListener('DOMContentLoaded', async () => {
    const root = document.querySelector('#private-gallery');

    if (!root) return;

    let gallery;

    try {
        gallery = JSON.parse(
            sessionStorage.getItem('rj_gallery')
        );
    } catch {
        return;
    }

    if (!gallery?.photos?.length) return;
    if (!gallery.expiresAt || Date.now() >= gallery.expiresAt) return;

    let products = [];
    const cart = [];

    try {
        const response = await fetch('/api/get-products');

        if (!response.ok) return;

        const data = await response.json();

        products = (data.products || []).filter(
            p => p.currency === 'usd' && p.price_cents > 0
        );
    } catch {
        return;
    }

    if (!products.length) return;

    const money = cents =>
        new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD'
        }).format(cents / 100);

    const cartSection = document.createElement('section');
    cartSection.className = 'section shopping-cart';
    cartSection.id = 'shopping-cart';

    cartSection.innerHTML = `
        <div class="narrow">
            <p class="eyebrow">Print ordering</p>
            <h2>Your shopping cart</h2>
            <div id="cart-items"></div>
            <p id="cart-total"></p>
            <p>Minimum print order: $20.00</p>
            <p>Sandbox testing only.</p>
            <button id="cart-checkout"
                class="button gold" type="button">
                Proceed to checkout
            </button>
            <p id="cart-status" role="status"></p>
        </div>
    `;

    const fallback = document.querySelector(
        '.print-order-section'
    );

    if (fallback) {
        fallback.before(cartSection);
    } else {
        root.after(cartSection);
    }

    const itemsRoot = document.querySelector('#cart-items');
    const totalRoot = document.querySelector('#cart-total');
    const checkoutButton = document.querySelector('#cart-checkout');
    const statusRoot = document.querySelector('#cart-status');

    function renderCart() {
        itemsRoot.replaceChildren();

        let total = 0;
        let printTotal = 0;

        cart.forEach((item, index) => {
            const amount =
                item.product.price_cents * item.quantity;

            total += amount;

            if (item.product.product_type === 'print') {
                printTotal += amount;
            }

            const row = document.createElement('div');
            row.className = 'cart-item';

            const description = document.createElement('p');

            description.textContent =
                item.filename + ' | ' +
                item.product.name + ' | ' +
                money(amount);

            const quantity = document.createElement('input');
            quantity.type = 'number';
            quantity.min = '1';
            quantity.max = '25';
            quantity.value = item.quantity;
            quantity.setAttribute('aria-label', 'Quantity');

            quantity.addEventListener('change', () => {
                item.quantity = Math.max(
                    1,
                    Math.min(25, Math.trunc(Number(quantity.value) || 1))
                );

                renderCart();
            });

            const remove = document.createElement('button');
            remove.type = 'button';
            remove.textContent = 'Remove';

            remove.addEventListener('click', () => {
                cart.splice(index, 1);
                renderCart();
            });

            row.append(description, quantity, remove);
            itemsRoot.append(row);
        });

        if (!cart.length) {
            itemsRoot.textContent = 'Your cart is empty.';
        }

        totalRoot.textContent = 'Subtotal: ' + money(total);

        checkoutButton.disabled =
            !cart.length ||
            (printTotal > 0 && printTotal < 2000);
    }

    root.querySelectorAll('figure').forEach((figure, index) => {
        const photo = gallery.photos[index];

        if (!photo?.id) return;

        const controls = document.createElement('div');
        controls.className = 'photo-purchase-controls';

        const select = document.createElement('select');
        select.setAttribute('aria-label', 'Select product');

        products.forEach(product => {
            const option = document.createElement('option');
            option.value = product.id;
            option.textContent =
                product.name + ' | ' + money(product.price_cents);

            select.append(option);
        });

        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'button small';
        add.textContent = 'Add to cart';

        add.addEventListener('click', () => {
            const product = products.find(
                p => p.id === select.value
            );

            if (!product) return;

            const existing = cart.find(
                item =>
                    item.photo_id === photo.id &&
                    item.product.id === product.id
            );

            if (existing) {
                existing.quantity = Math.min(
                    25,
                    existing.quantity + 1
                );
            } else {
                if (cart.length >= 50) return;

                cart.push({
                    photo_id: photo.id,
                    filename: photo.filename,
                    product,
                    quantity: 1
                });
            }

            statusRoot.textContent = 'Photograph added to cart.';
            renderCart();
        });

        controls.append(select, add);
        figure.append(controls);
    });

    checkoutButton.addEventListener('click', () => {
        if (!cart.length) return;

        const dialog = document.createElement('dialog');

        dialog.innerHTML = `
            <form>
                <h3>Confirm gallery access</h3>
                <label>Gallery slug
                    <input name="slug" required>
                </label>
                <label>Gallery password
                    <input name="password"
                           type="password" required>
                </label>
                <button type="submit">Continue to payment</button>
                <button type="button" data-cancel>Cancel</button>
                <p role="status"></p>
            </form>
        `;

        document.body.append(dialog);

        const form = dialog.querySelector('form');

        dialog.querySelector('[data-cancel]')
            .addEventListener('click', () => dialog.close());

        dialog.addEventListener('close', () => dialog.remove());

        form.addEventListener('submit', async event => {
            event.preventDefault();

            const fields = new FormData(form);
            const submit = form.querySelector('[type="submit"]');
            const message = form.querySelector('[role="status"]');

            submit.disabled = true;
            message.textContent = 'Preparing checkout...';

            try {
                const response = await fetch('/api/create-checkout', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        slug: String(fields.get('slug')).trim().toLowerCase(),
                        password: fields.get('password'),
                        items: cart.map(item => ({
                            photo_id: item.photo_id,
                            product_id: item.product.id,
                            quantity: item.quantity
                        }))
                    })
                });

                const data = await response.json();

                if (!response.ok || !data.checkout_url) {
                    throw new Error(
                        data.error || 'Checkout unavailable'
                    );
                }

                const destination = new URL(data.checkout_url);

                if (
                    destination.protocol !== 'https:' ||
                    destination.hostname !== 'checkout.stripe.com'
                ) {
                    throw new Error('Invalid checkout destination');
                }

                form.reset();
                window.location.assign(destination.href);

            } catch (error) {
                message.textContent = error.message;
                submit.disabled = false;
            }
        });

        dialog.showModal();
    });

    renderCart();
});