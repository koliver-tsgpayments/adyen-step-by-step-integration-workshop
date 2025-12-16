import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import AdyenCheckout from "@adyen/adyen-web";
import "@adyen/adyen-web/dist/adyen.css";

const resultCopy = {
  Authorised: "Funds reserved. Capture or ship whenever you're ready.",
  Pending: "Adyen is waiting for the payment method to finish processing.",
  Received: "We've received your payment details. Check the PSP reference below.",
  Refused: "Issuer refused the transaction.",
};

const presenterOptions = [
  {
    key: "tokenization",
    label: "Card On File",
    detail: "Adds storePaymentMethod=true so Adyen issues a recurring detail reference.",
  },
  {
    key: "authOnly",
    label: "Authorise only",
    detail: "Sets manualCapture=true so you capture later via /api/capture.",
  },
];

export default function App() {
  const [config, setConfig] = useState();
  const [paymentMethodsResponse, setPaymentMethodsResponse] = useState();
  const [result, setResult] = useState();
  const [amountInput, setAmountInput] = useState("49.99");
  const [currency, setCurrency] = useState("EUR");
  const [webhooks, setWebhooks] = useState([]);
  const [logs, setLogs] = useState([]);
  const [toastQueue, setToastQueue] = useState([]);
  const [featureToggles, setFeatureToggles] = useState({
    tokenization: false,
    authOnly: false,
  });
  const [shopperReference, setShopperReference] = useState("");
  const [activeWebhookIndex, setActiveWebhookIndex] = useState(0);
  const [dropinMessage, setDropinMessage] = useState("");
  const dropinRef = useRef();
  const paymentDataRef = useRef(null);
  const latestWebhookTimestamp = useRef(null);
  const skipInitialWebhook = useRef(true);
  const toastIdRef = useRef(0);
  const handleResult = useCallback((data) => {
    const message = resultCopy[data.resultCode] || `Check CA for ${data.resultCode}`;
    setResult({
      resultCode: data.resultCode,
      message,
      pspReference: data.pspReference || data.details?.pspReference,
    });
    setDropinMessage(message);
  }, []);

  const toggleFeature = (key) => {
    setFeatureToggles((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const resolveAmount = useCallback(() => {
    const fallback = { currency, value: 4999 };
    const numericValue = Number.parseFloat(amountInput);
    if (Number.isNaN(numericValue) || numericValue <= 0) {
      return fallback;
    }
    return {
      currency,
      value: Math.round(numericValue * 100),
    };
  }, [amountInput, currency]);

  const loadOperationalData = useCallback(async () => {
    try {
      const [logRes, webhookRes] = await Promise.all([axios.get("/api/logs"), axios.get("/api/webhooks/recent")]);
      setLogs(logRes.data.logs || []);
      setWebhooks(webhookRes.data.events || []);
    } catch (error) {
      console.error("Unable to load operational data", error);
    }
  }, []);

  useEffect(() => {
    axios.get("/api/config").then((res) => setConfig(res.data));
    loadOperationalData();
    const interval = setInterval(loadOperationalData, 5000);
    return () => clearInterval(interval);
  }, [loadOperationalData]);

  useEffect(() => {
    if (config?.defaultShopperReference) {
      setShopperReference((prev) => prev || config.defaultShopperReference);
    }
  }, [config]);

  useEffect(() => {
    if (!config) return;
    axios
      .post("/api/paymentMethods")
      .then((res) => setPaymentMethodsResponse(res.data))
      .catch((error) => console.error(error));
  }, [config]);

  useEffect(() => {
    if (!config || !paymentMethodsResponse) return;

    const mountDropin = async () => {
      dropinRef.current?.unmount?.();

      const checkout = await AdyenCheckout({
        clientKey: config.clientKey,
        environment: "test",
        locale: "en-US",
        countryCode: "NL",
        showPayButton: true,
        paymentMethodsResponse,
        analytics: { enabled: false },
        onSubmit: async (state, dropin) => {
          if (!state.isValid) {
            dropin.setStatus("error", { message: "Please complete the form" });
            return;
          }
          try {
            setDropinMessage("");
            const payload = {
              ...state.data,
              amount: resolveAmount(),
            };
            if (featureToggles.tokenization) {
              payload.storePaymentMethod = true;
              payload.recurringProcessingModel = "CardOnFile";
            }
            if (featureToggles.authOnly) {
              payload.manualCapture = true;
            }
            payload.shopperReference = shopperReference || config?.defaultShopperReference || "scripted-shopper";
            const { data } = await axios.post("/api/payments", payload);
            if (data.action) {
              paymentDataRef.current = data.action.paymentData || data.paymentData || paymentDataRef.current;
              dropin.handleAction(data.action);
            } else {
              paymentDataRef.current = null;
              handleResult(data);
              dropin.setStatus("ready");
            }
          } catch (error) {
            console.error(error);
            dropin.setStatus("error", { message: error.message });
          }
        },
        onAdditionalDetails: async (state, dropin) => {
          try {
            const detailsPayload = {
              ...state.data,
            };
            if (!detailsPayload.paymentData && paymentDataRef.current) {
              detailsPayload.paymentData = paymentDataRef.current;
            }

            const { data } = await axios.post("/api/payments/details", detailsPayload);
            if (data.action) {
              paymentDataRef.current = data.action.paymentData || data.paymentData || paymentDataRef.current;
              dropin.handleAction(data.action);
            } else {
              paymentDataRef.current = null;
              handleResult(data);
              dropin.setStatus("ready");
            }
          } catch (error) {
            console.error(error);
            dropin.setStatus("error");
          }
        },
        onError: (error) => {
          console.error("Checkout error", error);
        },
      });

      dropinRef.current = checkout.create("dropin", {
        showStoredPaymentMethods: true,
        enableStoreDetails: true,
      });

      dropinRef.current.mount("#dropin-container");
    };

    mountDropin();
  }, [config, currency, paymentMethodsResponse, featureToggles, resolveAmount, shopperReference, handleResult]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const redirectResult = params.get("redirectResult");
    const payload = params.get("payload");
    if (!redirectResult && !payload) {
      return;
    }

    const finalizeRedirect = async () => {
      try {
        setDropinMessage("Finishing 3DS challenge...");
        dropinRef.current?.setStatus?.("loading", { message: "Processing 3DS" });
        const redirectPayload = {
          details: redirectResult ? { redirectResult } : { payload },
        };
        if (paymentDataRef.current) {
          redirectPayload.paymentData = paymentDataRef.current;
        }
        const { data } = await axios.post("/api/payments/details", redirectPayload);
        paymentDataRef.current = null;
        handleResult(data);
        dropinRef.current?.setStatus?.("ready");
      } catch (error) {
        console.error("Unable to finalize 3DS redirect", error);
        setDropinMessage("3DS verification failed. Try again.");
        dropinRef.current?.setStatus?.("error", { message: "3DS failed" });
      } finally {
        params.delete("redirectResult");
        params.delete("payload");
        params.delete("orderRef");
        const updatedQuery = params.toString();
        const newUrl = updatedQuery ? `${window.location.pathname}?${updatedQuery}` : window.location.pathname;
        window.history.replaceState({}, document.title, newUrl);
      }
    };

    finalizeRedirect();
  }, [handleResult]);

  useEffect(() => {
    if (webhooks.length === 0) {
      setActiveWebhookIndex(0);
    } else if (activeWebhookIndex >= webhooks.length) {
      setActiveWebhookIndex(0);
    }
  }, [webhooks, activeWebhookIndex]);

  useEffect(() => {
    if (!webhooks.length) return;

    if (skipInitialWebhook.current) {
      latestWebhookTimestamp.current = webhooks[0]?.receivedAt;
      skipInitialWebhook.current = false;
      return;
    }

    const newEvents = [];
    for (const webhook of webhooks) {
      if (!latestWebhookTimestamp.current || new Date(webhook.receivedAt) > new Date(latestWebhookTimestamp.current)) {
        newEvents.push(webhook);
      } else {
        break;
      }
    }

    if (!newEvents.length) return;
    latestWebhookTimestamp.current = webhooks[0]?.receivedAt;

    newEvents
      .reverse()
      .forEach((hook) => {
        const toast = {
          id: `toast-${toastIdRef.current++}`,
          eventCode: hook.event?.eventCode,
          pspReference: hook.event?.pspReference,
          success: hook.event?.success === "true",
        };
        setToastQueue((queue) => [...queue, toast]);
        setTimeout(() => {
          setToastQueue((queue) => queue.filter((item) => item.id !== toast.id));
        }, 6000);
      });
  }, [webhooks]);

  return (
    <>
      <main>
      <section className="panel hero">
        <div>
          <span className="badge">TSG Payments Tech Talk</span>
          <h1>Scripted Adyen integration</h1>
          <p>Drop-in + Express demoing real-time authorisations, Card On File, and manual capture without swapping code.</p>
          <div className="hero-metadata">
            <div>
              <p className="meta-label">Merchant account</p>
              <p className="meta-value">{config?.merchantAccount || "Set server/.env"}</p>
            </div>
            <div>
              <p className="meta-label">Default shopper</p>
              <p className="meta-value">{config?.defaultShopperReference || "demo-shopper"}</p>
            </div>
            <div>
              <p className="meta-label">Environment</p>
              <p className="meta-value">Adyen test</p>
            </div>
          </div>
        </div>
      </section>

      <section className="panel controls-panel">
        <div className="panel-header">
          <div>
            <h2>Presenter controls</h2>
            <p>Blend Card On File and manual capture flags on a single /api/payments call.</p>
          </div>
        </div>
        <div className="presenter-controls">
          {presenterOptions.map((option) => (
            <button
              key={option.key}
              type="button"
              role="switch"
              aria-checked={featureToggles[option.key]}
              className={`toggle-control ${featureToggles[option.key] ? "active" : ""}`}
              onClick={() => toggleFeature(option.key)}
            >
              <div className="toggle-indicator" aria-hidden="true">
                <span />
              </div>
              <div>
                <strong>{option.label}</strong>
                <p className="muted">{option.detail}</p>
              </div>
            </button>
          ))}
        </div>
        <p className="muted toggle-note">Mix and match: enable either flag or both to demonstrate different outcomes.</p>
      </section>

      <section className="panel checkout-panel">
        <div className="panel-header">
          <div>
            <h2>Adyen Drop-in checkout</h2>
            <p>
              Standard `/api/payments` call. Flags below adjust the payload so you can show Card On File and manual capture without
              switching endpoints.
            </p>
          </div>
          <div className="status-pill">
            {featureToggles.tokenization || featureToggles.authOnly ? "Customised payload" : "Authorise + capture"}
          </div>
        </div>

        <div className="flow-summary">
          <div>
            <p className="meta-label">Endpoint</p>
            <p className="meta-value">/api/payments</p>
          </div>
          <div>
            <p className="meta-label">3DS continuation</p>
            <p className="meta-value">/api/payments/details</p>
          </div>
          <div>
            <p className="meta-label">Flags applied</p>
            <p className="meta-value">
              {featureToggles.tokenization || featureToggles.authOnly
                ? [
                    featureToggles.tokenization ? "Card On File" : null,
                    featureToggles.authOnly ? "Manual capture" : null,
                  ]
                    .filter(Boolean)
                    .join(" + ")
                : "None"}
            </p>
          </div>
          <div className="shopper-field">
            <label className="meta-label" htmlFor="shopper-input">
              Shopper reference
            </label>
            <input
              id="shopper-input"
              className="shopper-input"
              value={shopperReference}
              onChange={(event) => setShopperReference(event.target.value)}
              placeholder="shopper-id"
            />
          </div>
        </div>

        <div className="amount-panel">
          <label>
            <span className="amount-label">Amount</span>
            <input type="number" step="0.01" min="0.01" value={amountInput} onChange={(event) => setAmountInput(event.target.value)} />
          </label>
          <label>
            <span className="amount-label">Currency</span>
            <select value={currency} onChange={(event) => setCurrency(event.target.value)}>
              <option value="EUR">Euro (EUR)</option>
              <option value="USD">US Dollar (USD)</option>
              <option value="CAD">Canadian Dollar (CAD)</option>
              <option value="MXN">Mexican Peso (MXN)</option>
            </select>
          </label>
        </div>

        <div className="flow-path">
          {[
            "Drop-in -> /api/payments",
            "3DS -> /api/payments/details",
            featureToggles.tokenization ? "Webhook -> RECURRING_CONTRACT" : null,
            featureToggles.authOnly ? "Ops -> /api/capture" : "Webhook -> AUTHORISATION",
          ]
            .filter(Boolean)
            .map((step, index, arr) => (
              <div key={`${step}-${index}`} className="flow-step">
                <span>{step}</span>
                {index < arr.length - 1 && <span className="flow-arrow" aria-hidden="true">{">"}</span>}
              </div>
            ))}
        </div>

        <div className="dropin-shell" id="dropin-container">
          {dropinMessage && <div className="dropin-overlay">{dropinMessage}</div>}
        </div>

        {result && (
          <div className="result-card">
            <div>
              <p className="meta-label">Result code</p>
              <p className="meta-value">{result.resultCode}</p>
            </div>
            <p>{result.message}</p>
            {result.pspReference && (
              <p>
                PSP reference: <code>{result.pspReference}</code>
              </p>
            )}
          </div>
        )}
      </section>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>API request / response</h2>
            <p>Express logs the last Adyen call so you can narrate the payload.</p>
          </div>
        </div>
        {logs.length === 0 ? (
          <div className="empty-state">No API calls yet. Run a payment to populate the feed.</div>
        ) : (
          <div className="log-grid">
            <div>
              <p className="meta-label">Request ({logs[0].type})</p>
              <pre>{JSON.stringify({ timestamp: logs[0].timestamp, payload: logs[0].request }, null, 2)}</pre>
            </div>
            <div>
              <p className="meta-label">Response</p>
              <pre>{JSON.stringify(logs[0].response, null, 2)}</pre>
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Webhook feed</h2>
            <p>Recent signed events arriving at /api/webhooks (ngrok-friendly).</p>
          </div>
        </div>
        {webhooks.length === 0 ? (
          <div className="empty-state">No webhooks received yet.</div>
        ) : (
          <>
            <ul className="webhook-list">
              {webhooks.slice(0, 5).map((hook, index) => (
                <li
                  key={`${hook.receivedAt}-${hook.event?.pspReference || hook.event?.eventCode}`}
                  className={index === activeWebhookIndex ? "active" : ""}
                  onClick={() => setActiveWebhookIndex(index)}
                >
                  <div className="event-header">
                    <span className="event-code">{hook.event?.eventCode || "Webhook"}</span>
                    <span className={`event-status ${hook.event?.success === "true" ? "success" : "warning"}`}>
                      {hook.event?.success === "true" ? "HMAC ok" : "Check CA"}
                    </span>
                  </div>
                  <p className="muted">
                    PSP ref: <code>{hook.event?.pspReference || "--"}</code>
                  </p>
                  <p className="muted">Received: {hook.receivedAt}</p>
                </li>
              ))}
            </ul>
            {webhooks[activeWebhookIndex]?.event && (
              <div className="webhook-payload">
                <p className="meta-label">Payload ({webhooks[activeWebhookIndex].event.eventCode || "Webhook"})</p>
                <pre>{JSON.stringify(webhooks[activeWebhookIndex].event, null, 2)}</pre>
              </div>
            )}
          </>
        )}
      </section>
    </main>

    {toastQueue.length > 0 && (
      <div className="toast-stack">
        {toastQueue.map((toast) => (
          <div key={toast.id} className={`toast ${toast.success ? "success" : "warning"}`}>
            <strong>{toast.eventCode || "Webhook"}</strong>
            <p>
              PSP reference: <code>{toast.pspReference || "--"}</code>
            </p>
          </div>
        ))}
      </div>
    )}
    </>
  );
}
