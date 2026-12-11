export const handler = async () => {
    const key = process.env.STRIPE_SECRET_KEY || '';
    const url = process.env.SUPABASE_URL || '';

    if (!key.startsWith('sk_test_')) {
        return { statusCode: 404, body: 'Not available' };
    }

    return {
        statusCode: 200,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store'
        },
        body: JSON.stringify({
            stripeTestKeyValid: key.startsWith('sk_test_'),
            sandboxDatabaseMatches: url ===
                'https://xmkqjxoibwajarmizhxk.supabase.co'
        })
    };
};