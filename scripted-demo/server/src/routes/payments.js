import express from "express";
import { checkout } from "../services/adyen.js";
import config from "../config.js";
import { buildDropInPayment } from "../utils/paymentRequest.js";
import { v4 as uuid } from "uuid";
import { addLog } from "../store/memoryStore.js";

const router = express.Router();

router.post("/paymentMethods", async (req, res, next) => {
  try {
    const response = await checkout.paymentMethods({
      merchantAccount: config.merchantAccount,
      channel: "Web",
      shopperReference: config.defaultShopperReference,
    });
    res.json(response);
  } catch (error) {
    next(error);
  }
});

router.post("/payments", async (req, res, next) => {
  try {
    const paymentRequest = buildDropInPayment(req.body, req, req.body ?? {});
    paymentRequest.recurringProcessingModel = req.body?.recurringProcessingModel || (req.body?.storePaymentMethod ? "CardOnFile" : undefined);
    paymentRequest.merchantRiskIndicator = {
      deliveryEmail: req.body?.email || "shopper@example.com",
    };
    paymentRequest.additionalData = {
      allow3DS2: true,
    };
    paymentRequest.authenticationData = {
      attemptAuthentication: "always",
      threeDSRequestData: {
        nativeThreeDS: "preferred",
      },
    };
    if (req.body?.manualCapture) {
      paymentRequest.additionalData.manualCapture = true;
      paymentRequest.captureDelayHours = 0;
    }

    const requestOptions = {
      idempotencyKey: uuid(),
    };
    const response = await checkout.payments(paymentRequest, requestOptions);
    addLog({
      type: "payments",
      request: paymentRequest,
      response,
      requestOptions,
    });
    res.json(response);
  } catch (error) {
    next(error);
  }
});

router.post("/payments/details", async (req, res, next) => {
  try {
    const response = await checkout.paymentsDetails(req.body);
    addLog({
      type: "payments/details",
      request: req.body,
      response,
    });
    res.json(response);
  } catch (error) {
    next(error);
  }
});

export default router;
