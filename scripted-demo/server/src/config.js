import dotenv from "dotenv";

dotenv.config();

const required = ["ADYEN_API_KEY", "ADYEN_MERCHANT_ACCOUNT", "ADYEN_CLIENT_KEY", "ADYEN_HMAC_KEY"];
const missing = required.filter((key) => !process.env[key]);

if (missing.length) {
  console.warn(`⚠️  Missing env vars: ${missing.join(", ")}. Set them in .env to run live demos.`);
}

const config = {
  port: process.env.PORT || 4000,
  apiKey: process.env.ADYEN_API_KEY || "",
  clientKey: process.env.ADYEN_CLIENT_KEY || "",
  merchantAccount: process.env.ADYEN_MERCHANT_ACCOUNT || "",
  hmacKey: process.env.ADYEN_HMAC_KEY || "",
  publicUrl: process.env.PUBLIC_URL || "http://localhost:5173",
  defaultShopperReference: process.env.SHOPPER_REFERENCE || "scripted-shopper",
  billingAddress: {
    city: process.env.BILLING_CITY || "Amsterdam",
    country: process.env.BILLING_COUNTRY || "NL",
    postalCode: process.env.BILLING_POSTAL_CODE || "1012AB",
    street: process.env.BILLING_STREET || "Rokin",
    houseNumberOrName: process.env.BILLING_HOUSE || "49",
  },
};

export default config;
