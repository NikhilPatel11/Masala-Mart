import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    mapsConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY),
  });
});

// Server-side Google Geocoding API proxy (avoids CORS trap CF1 and keeps REST calls off the browser)
app.post('/api/maps/reverse-geocode', async (req: Request, res: Response) => {
  try {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Invalid latitude or longitude.' });
      return;
    }

    const apiKey = process.env.VITE_GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      res.status(503).json({ error: 'Google Maps API key is not configured.' });
      return;
    }

    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(
      `${lat},${lng}`
    )}&key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(url);
    if (response.status === 429) {
      res.status(429).json({ error: 'RESOURCE_EXHAUSTED', message: 'Google Maps quota reached.' });
      return;
    }
    const payload = (await response.json()) as {
      status?: string;
      error_message?: string;
      results?: Array<{
        formatted_address?: string;
        address_components?: Array<{
          long_name?: string;
          types?: string[];
        }>;
      }>;
    };

    if (payload.status === 'OVER_QUERY_LIMIT') {
      res.status(429).json({ error: 'RESOURCE_EXHAUSTED', message: 'Google Maps quota reached.' });
      return;
    }

    const first = payload.results?.[0];
    if (!first) {
      res.json({ formattedAddress: '', city: '', pincode: '', status: payload.status || 'ZERO_RESULTS' });
      return;
    }

    const components = first.address_components || [];
    const cityComp =
      components.find((c) => c.types?.includes('locality')) ||
      components.find((c) => c.types?.includes('administrative_area_level_2'));
    const pinComp = components.find((c) => c.types?.includes('postal_code'));

    res.json({
      formattedAddress: first.formatted_address || '',
      city: cityComp?.long_name || '',
      pincode: pinComp?.long_name || '',
      status: payload.status || 'OK',
    });
  } catch (err) {
    console.error('Reverse geocode proxy error:', err);
    res.status(500).json({ error: 'Failed to resolve address from coordinates.' });
  }
});

// Create payment order (Razorpay live order when keys are configured, or clearly flagged preview verification)
app.post('/api/payments/create-order', async (req: Request, res: Response) => {
  try {
    const amountInRupees = Number(req.body?.amount);
    const receipt = typeof req.body?.receipt === 'string' ? req.body.receipt.slice(0, 40) : `MM-${Date.now()}`;

    if (!Number.isFinite(amountInRupees) || amountInRupees <= 0 || amountInRupees > 500000) {
      res.status(400).json({ error: 'Invalid order amount.' });
      return;
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const amountPaise = Math.round(amountInRupees * 100);

    if (keyId && keySecret) {
      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
        }),
      });
      if (!rzpRes.ok) {
        const text = await rzpRes.text();
        console.error('Razorpay order creation failed:', text);
        res.status(502).json({ error: 'Could not initialize payment gateway.' });
        return;
      }
      const orderData = (await rzpRes.json()) as { id: string; amount: number; currency: string };
      res.json({
        mode: 'live',
        keyId,
        orderId: orderData.id,
        amount: orderData.amount,
        currency: orderData.currency,
      });
      return;
    }

    // Preview fallback when Razorpay keys are not yet configured in server environment
    const previewRef = `PRE-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    res.json({
      mode: 'preview',
      orderId: previewRef,
      amount: amountPaise,
      currency: 'INR',
    });
  } catch (err) {
    console.error('Payment create-order error:', err);
    res.status(500).json({ error: 'Payment initialization failed.' });
  }
});

// Cryptographic HMAC-SHA256 verification for Razorpay payments
app.post('/api/payments/verify', (req: Request, res: Response) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body ?? {};
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keySecret) {
      if (typeof razorpay_order_id === 'string' && razorpay_order_id.startsWith('PRE-')) {
        res.json({ verified: true, mode: 'preview', paymentRef: razorpay_order_id });
        return;
      }
      res.status(400).json({ verified: false, error: 'Payment verification key not configured.' });
      return;
    }

    if (
      typeof razorpay_order_id !== 'string' ||
      typeof razorpay_payment_id !== 'string' ||
      typeof razorpay_signature !== 'string'
    ) {
      res.status(400).json({ verified: false, error: 'Missing payment verification fields.' });
      return;
    }

    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(razorpay_signature, 'utf8');
    const valid = expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!valid) {
      res.status(400).json({ verified: false, error: 'Invalid payment signature.' });
      return;
    }

    res.json({ verified: true, mode: 'live', paymentRef: razorpay_payment_id });
  } catch (err) {
    console.error('Payment verify error:', err);
    res.status(500).json({ verified: false, error: 'Payment verification failed.' });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) {
        res.status(404).send('Build output not found.');
        return;
      }
      if (req.path === '/admin' || req.path.startsWith('/admin/')) {
        const html = fs
          .readFileSync(indexPath, 'utf8')
          .replace(/<title>.*?<\/title>/, '<title>MasalaMart Owner App — Order Operations</title>')
          .replace(/href="\/manifest\.webmanifest"/g, 'href="/admin-manifest.webmanifest"')
          .replace(/content="#156B3F"/g, 'content="#0F301E"')
          .replace(/content="MasalaMart"/g, 'content="MM Owner"')
          .replace(/href="\/apple-touch-icon\.png"/g, 'href="/admin-apple-touch-icon.png"')
          .replace(/href="\/icon\.svg"/g, 'href="/admin-icon.svg"');
        res.type('html').send(html);
        return;
      }
      res.sendFile(indexPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MasalaMart server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
