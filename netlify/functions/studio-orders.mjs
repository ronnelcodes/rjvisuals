import {
    json,
    supabase,
    requireAdmin
} from './_shared.mjs';

export const handler = async (event) => {
    if (event.httpMethod !== 'GET') {
        return json(405, {
            error: 'Method not allowed'
        });
    }

    try {
        await requireAdmin(event);
    } catch {
        return json(401, {
            error: 'Unauthorized'
        });
    }

    try {
        const orders = await supabase(
            '/rest/v1/orders?' +
            'select=id,customer_name,customer_email,' +
            'status,subtotal_cents,tax_cents,' +
            'shipping_cents,total_cents,currency,' +
            'created_at,updated_at,' +
            'order_items(id,product_name,quantity,' +
            'unit_price_cents,photo_id),' +
            'payments(id,amount_cents,status)' +
            '&order=created_at.desc&limit=100'
        );

        return json(200, { orders });

    } catch (error) {
        console.error('Studio orders request failed');

        return json(500, {
            error: 'Unable to retrieve orders'
        });
    }
};