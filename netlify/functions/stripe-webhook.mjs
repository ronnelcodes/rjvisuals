import Stripe from 'stripe';
import { json, supabase } from './_shared.mjs';

export const handler = async (event) => {
    if (event.httpMethod !== 'POST') {
        return json(405, {
            error: 'Method not allowed'
        });
    }

    const key = process.env.STRIPE_SECRET_KEY;
    const secret = process.env.STRIPE_WEBHOOK_SECRET;

    if (
        !key?.startsWith('sk_test_') ||
        !secret ||
        process.env.SUPABASE_URL !==
        'https://xmkqjxoibwajarmizhxk.supabase.co'
    ) {
        return json(503, {
            error: 'Sandbox webhook unavailable'
        });
    }

    const stripe = new Stripe(key);

    const signature =
        event.headers['stripe-signature'] ||
        event.headers['Stripe-Signature'];

    let stripeEvent;

    try {
        const body = event.isBase64Encoded
            ? Buffer.from(event.body, 'base64')
            : event.body;

        stripeEvent = stripe.webhooks.constructEvent(
            body,
            signature,
            secret
        );
    } catch (error) {
        return json(400, {
            error: 'Invalid webhook signature'
        });
    }

    if (stripeEvent.livemode) {
        return json(400, {
            error: 'Live events are not accepted'
        });
    }

    const supportedEvents = [
        'checkout.session.completed',
        'checkout.session.async_payment_succeeded'
    ];

    if (!supportedEvents.includes(stripeEvent.type)) {
        return json(200, { received: true });
    }

    try {
        const session = await stripe.checkout.sessions.retrieve(
            stripeEvent.data.object.id
        );

        if (
            session.mode !== 'payment' ||
            session.payment_status !== 'paid'
        ) {
            return json(200, { received: true });
        }

        const orderId = session.metadata?.order_id;

        const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (!uuid.test(orderId || '')) {
            return json(200, { received: true });
        }

        const orders = await supabase(
            '/rest/v1/orders?id=eq.' + orderId +
            '&limit=1'
        );

        const order = orders[0];

        if (
            !order ||
            order.stripe_checkout_session_id !== session.id ||
            session.amount_total !== order.total_cents ||
            session.currency !== order.currency ||
            typeof session.payment_intent !== 'string'
        ) {
            return json(409, {
                error: 'Order verification failed'
            });
        }

        await supabase(
            '/rest/v1/payments?on_conflict=stripe_payment_intent_id',
            {
                method: 'POST',
                headers: {
                    Prefer: 'resolution=ignore-duplicates'
                },
                body: JSON.stringify({
                    order_id: orderId,
                    stripe_payment_intent_id:
                        session.payment_intent,
                    amount_cents: session.amount_total,
                    currency: session.currency,
                    status: 'succeeded'
                })
            }
        );

        await supabase(
            '/rest/v1/orders?id=eq.' + orderId +
            '&status=eq.pending',
            {
                method: 'PATCH',
                body: JSON.stringify({
                    status: 'paid',
                    customer_name:
                        session.customer_details?.name || null,
                    customer_email:
                        session.customer_details?.email || null,
                    updated_at: new Date().toISOString()
                })
            }
        );

        await supabase(
            '/rest/v1/stripe_events?on_conflict=event_id',
            {
                method: 'POST',
                headers: {
                    Prefer: 'resolution=ignore-duplicates'
                },
                body: JSON.stringify({
                    event_id: stripeEvent.id,
                    event_type: stripeEvent.type
                })
            }
        );

        return json(200, { received: true });

    } catch (error) {
        console.error('Webhook processing failed');

        return json(500, {
            error: 'Unable to process payment event'
        });
    }
};