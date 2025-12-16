# Scripted Payments Demo

Concise Adyen Drop-in demo with a Node.js API + React presenter. Toggle Card On File and manual capture flags live, narrate each API request/response, and show incoming webhooks without touching the back-end code between flows.

## What's inside

- **Express API (`server/`)** – serves `/paymentMethods`, `/payments`, `/payments/details`, `/webhooks`, and `/logs` with idempotency, HMAC verification, and manual-capture toggles baked in.
- **React presenter (`client/`)** – renders Adyen Drop-in, shopper selector, Card On File / manual capture switches, live API log viewer, webhook feed with payload inspector, and toast notifications.
- **Docs + env templates** – everything needed to configure TEST credentials, run locally, and brief the next developer.

```
scripted-demo/
├── server/   # Express API
└── client/   # React + Vite UI
```

## Configure Adyen credentials

1. Duplicate the sample env file:
   ```bash
   cd server
   cp .env.example .env
   ```
2. Fill in the values:

| Variable | Where to find it |
| --- | --- |
| `ADYEN_API_KEY` | Customer Area → Developers → API credentials → create/choose a `ws@Company` user → Generate API key |
| `ADYEN_CLIENT_KEY` | Same API credential page, Client key tab |
| `ADYEN_MERCHANT_ACCOUNT` | Customer Area → Developers → API credentials → Allowed merchant accounts |
| `ADYEN_HMAC_KEY` | Customer Area → Developers → Webhooks → your Standard webhook → "Generate HMAC key" |
| `PUBLIC_URL` | Optional. Defaults to `http://localhost:5173` for return URLs. |
| `SHOPPER_REFERENCE` / `BILLING_*` | Optional demo defaults for payloads. |

The API refuses to proxy requests until these values are present, keeping secrets off the browser.

## Install & run

```bash
# install deps
cd scripted-demo/server && npm install
cd ../client && npm install

# start the API (port 4000)
cd ../server
npm run dev

# start the presenter UI (port 5173)
cd ../client
npm run dev
```

Open http://localhost:5173 to fire up Drop-in.

## Webhooks + ngrok

1. `ngrok http 4000` (or similar) so `/api/webhooks` is reachable.
2. Customer Area → Developers → Webhooks → Add Standard webhook pointing to `https://YOUR_TUNNEL/api/webhooks`, enable “Test” events, and copy the generated HMAC key into `server/.env`.
3. Send a test notification. The webhook feed and payload inspector will populate, and a toast will confirm the event + PSP reference.

## Presenter walkthrough

- **Hero** – surfaces merchant account, default shopper, and test environment.
- **Presenter controls** – toggle Card On File (`storePaymentMethod` + `recurringProcessingModel`) and manual capture (`manualCapture`) without leaving `/payments`.
- **Shopper selector** – change the `shopperReference` live to show how cards are stored per shopper.
- **Drop-in panel** – adjust amount/currency and highlight the current flow sequence; results show the PSP reference for follow-up ops.
- **API log** – always-on JSON view of the latest request/response pair pulled from `/api/logs`.
- **Webhook feed** – clickable list of the latest events with a payload viewer and toast notifications for new arrivals.

## API surface quick reference

| Use case | Endpoint(s) |
| --- | --- |
| Discover methods | `POST /api/paymentMethods` |
| Authorise / Card On File / manual capture | `POST /api/payments`, `POST /api/payments/details` |
| Observability | `GET /api/logs` |
| Webhooks | `POST /api/webhooks`, `GET /api/webhooks/recent` |

## 3DS + redirect handling

- **Drop-in `onAdditionalDetails`** – `client/src/App.jsx` implements `onAdditionalDetails` exactly like the Java workshop example. When native 3DS2 completes inside the iframe, Drop-in supplies `state.data` (`{ details: {...}, paymentData }`); the handler posts it to `POST /api/payments/details` and resolves the component with the Adyen response.
- **Redirect 3DS flows** – `/payments` responses that contain an `action` with a redirect send the shopper to `${PUBLIC_URL}/handleShopperRedirect`. The React app boots on that path, spots `redirectResult`/`payload` query params, and makes the same `/api/payments/details` call before clearing the query string. This mirrors the Java controller’s `/handleShopperRedirect` endpoint, just handled client-side for the scripted demo.
- **Server endpoint parity** – `server/src/routes/payments.js` exposes `/api/payments/details` using the Checkout API client so both Drop-in callbacks and redirected shoppers hit the same code path, matching the documented Step 13 flow in `README.md`. Keep this route in sync with your Adyen Checkout version if you upgrade the API library.
- **Native 3DS2 payloads** – The Express `/api/payments` request now sets `authenticationData` (`attemptAuthentication: "always"` + `threeDSRequestData.nativeThreeDS: "preferred"`) alongside `allow3DS2: true`, matching the Java controller so the scripted demo always takes the native identify/challenge path when available.

## Hand-off tips

- Keep API/HMAC keys server-side; only expose the Client key in the browser.
- Switching to LIVE only requires updating `.env` and restarting both processes.
- The UI polls logs/webhooks every five seconds—swap the in-memory store for Redis/Postgres if you productionise it.
- Payment method availability mirrors your Adyen configuration; disable Klarna/iDEAL/etc. in the Customer Area if you want Drop-in to hide them.
