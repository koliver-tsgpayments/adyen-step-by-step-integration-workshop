# Scripted Adyen Integration Cards

These were the on-screen talking points. Keep them handy for presenter notes or reference decks.

1. **Server + client API credentials**  
   Drop-in only uses the public client key; Express keeps the API key and HMAC secret for Adyen Checkout calls.

2. **Adyen Web Components UI**  
   The React app boots Adyen Web Drop-in so the hosted component handles payment UX out of the box.

3. **Client-side encryption**  
   Sensitive card data is encrypted in the browser and forwarded as `state.data` to `/api/payments`.

4. **Shopper tokens**  
   Stored details live per `shopperReference` and automatically reappear as saved cards once the webhook lands.

5. **Request/response core**  
   Every authorisation is a synchronous `/payments -> /payments/details` pair; tokenisation + batches arrive via webhooks.

6. **HMAC webhooks + ngrok**  
   `/api/webhooks` validates signatures, and the README covers exposing localhost with `ngrok http 4000`.

7. **Token fingerprinting**  
   Recurring tokens include `recurringDetailReference`, `paymentMethodVariant`, and PSP references for analyst tracing.

8. **Native 3DS**  
   Checkout handles 3DS inline and calls `/api/payments/details` with `redirectResult` when a challenge is needed.

9. **EU-first value prop**  
   Defaults use EUR + NL, making it easy to highlight local payment acceptance (iDEAL, Klarna, etc.).
