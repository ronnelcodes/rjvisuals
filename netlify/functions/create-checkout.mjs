import Stripe from 'stripe';
import {
    json,
    supabase,
    verifyPassword
} from './_shared.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const handler = async (event) => {
    if (event.httpMethod !== 'POST') {
        return json(405, { error: 'Method not allowed' });
    }

    try {
        const key = process.env.STRIPE_SECRET_KEY;
        console.log('Checkout configuration:', {
    stripeKeyPresent: Boolean(key),
    stripeTestKeyValid: Boolean(key?.startsWith('sk_test_')),
    sandboxDatabaseMatches:
        process.env.SUPABASE_URL ===
        'https://xmkqjxoibwajarmizhxk.supabase.co'
});
        const siteUrl = 'https://deploy-preview-6--rjvisuals.netlify.app';

        if (!key?.startsWith('sk_test_') ||
            process.env.SUPABASE_URL !== 'https://xmkqjxoibwajarmizhxk.supabase.co' ||
            !siteUrl) {
            return json(503, {
                error: 'Sandbox checkout unavailable'
            });
        }

        const stripe = new Stripe(key);

        const {
            slug,
            password,
            items
        } = JSON.parse(event.body || '{}');

        if (
            typeof slug !== 'string' ||
            typeof password !== 'string' ||
            !Array.isArray(items) ||
            items.length === 0 ||
            items.length > 50
        ) {
            return json(400, {
                error: 'Invalid checkout request'
            });
        }

        const galleries = await supabase(
            '/rest/v1/galleries?slug=eq.' +
            encodeURIComponent(slug) +
            '&status=eq.published&limit=1'
        );

        const gallery = galleries[0];

        if (!gallery || !verifyPassword(
            password,
            gallery.password_salt,
            gallery.password_hash
        )) {
            return json(401, {
                error: 'Gallery access denied'
            });
        }

        const lineItems = [];
        const orderItems = [];
        let subtotal = 0;
        let printSubtotal = 0;

        for (const item of items) {
            const quantity = item.quantity;

            if (
                !uuid.test(item.product_id || '') ||
                !uuid.test(item.photo_id || '') ||
                !Number.isInteger(quantity) ||
                quantity < 1 ||
                quantity > 25
            ) {
                return json(400, {
                    error: 'Invalid order item'
                });
            }

            const products = await supabase(
                '/rest/v1/products?id=eq.' +
                item.product_id +
                '&active=eq.true&limit=1'
            );

            const product = products[0];

            if (!product ||
                product.currency !== 'usd' ||
                !Number.isInteger(product.price_cents) ||
                product.price_cents < 1) {
                return json(400, {
                    error: 'Product unavailable'
                });
            }

            const photos = await supabase(
                '/rest/v1/gallery_photos?id=eq.' +
                item.photo_id +
                '&gallery_id=eq.' +
                gallery.id +
                '&limit=1'
            );

            if (!photos.length) {
                return json(403, {
                    error: 'Photograph unavailable'
                });
            }

            const amount = product.price_cents * quantity;
            subtotal += amount;

            if (product.product_type === 'print') {
                printSubtotal += amount;
            }

            lineItems.push({
                price_data: {
                    currency: 'usd',
                    product_data: {
                        name: product.name
                    },
                    unit_amount: product.price_cents
                },
                quantity
            });

            orderItems.push({
                product_id: product.id,
                photo_id: photos[0].id,
                product_name: product.name,
                quantity,
                unit_price_cents: product.price_cents
            });
        }

        if (printSubtotal > 0 && printSubtotal < 2000) {
            return json(400, {
                error: 'Print orders require a $20 minimum'
            });
        }

        const orders = await supabase(
            '/rest/v1/orders',
            {
                method: 'POST',
                headers: {
                    Prefer: 'return=representation'
                },
                body: JSON.stringify({
                    gallery_id: gallery.id,
                    status: 'pending',
                    subtotal_cents: subtotal,
                    total_cents: subtotal,
                    currency: 'usd'
                })
            }
        );

        const order = orders[0];

        await supabase('/rest/v1/order_items', {
            method: 'POST',
            body: JSON.stringify(
                orderItems.map(item => ({
                    ...item,
                    order_id: order.id
                }))
            )
        });

        const session = await stripe.checkout.sessions.create({
            mode: 'payment',
            line_items: lineItems,
            client_reference_id: order.id,
            metadata: {
                order_id: order.id
            },
            success_url:
                siteUrl + '/order-confirmation.html?session_id={CHECKOUT_SESSION_ID}',
            cancel_url:
                siteUrl + '/?checkout=cancelled'
        }, {
            idempotencyKey: 'checkout-' + order.id
        });

        await supabase(
            '/rest/v1/orders?id=eq.' + order.id,
            {
                method: 'PATCH',
                body: JSON.stringify({
                    stripe_checkout_session_id: session.id
                })
            }
        );

        return json(200, {
            checkout_url: session.url,
            order_id: order.id
        });

    } catch (error) {
        console.error('Checkout creation failed');

        return json(500, {
            error: 'Unable to create checkout session'
        });
    }
};
