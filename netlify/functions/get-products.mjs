import { json, supabase } from './_shared.mjs';

export const handler = async (event) => {
    if (event.httpMethod !== 'GET') {
        return json(405, {
            error: 'Method not allowed'
        });
    }

    try {
        const products = await supabase(
            '/rest/v1/products?active=eq.true' +
            '&select=id,name,description,product_type,price_cents,currency' +
            '&order=product_type.asc,price_cents.asc'
        );

        return json(200, { products });
    } catch (error) {
        console.error('Product catalog request failed');

        return json(500, {
            error: 'Unable to retrieve products.'
        });
    }
};
