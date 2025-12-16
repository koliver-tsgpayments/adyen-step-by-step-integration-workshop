import { v4 as uuid } from "uuid";
import config from "../config.js";

export function buildDropInPayment(stateData = {}, req, options = {}) {
  const reference = options.reference || `demo-order-${uuid()}`;
  const amount = options.amount || { currency: "EUR", value: 4999 };

  const paymentRequest = {
    amount,
    channel: "Web",
    merchantAccount: config.merchantAccount,
    reference,
    returnUrl: `${config.publicUrl}/handleShopperRedirect?orderRef=${encodeURIComponent(reference)}`,
    paymentMethod: stateData.paymentMethod,
    browserInfo: stateData.browserInfo,
    origin: `${req.protocol}://${req.get("host")}`,
    shopperIP: req.ip,
    shopperInteraction: "Ecommerce",
    billingAddress: options.billingAddress || config.billingAddress,
    storePaymentMethod: Boolean(options.storePaymentMethod || stateData.storePaymentMethod),
    shopperReference: stateData.shopperReference || config.defaultShopperReference,
  };

  if (stateData.amount) {
    paymentRequest.amount = stateData.amount;
  }

  if (stateData.telephoneNumber) {
    paymentRequest.telephoneNumber = stateData.telephoneNumber;
  }

  return paymentRequest;
}
