import pkg from "@adyen/api-library";
import config from "../config.js";

const { Client, Config, CheckoutAPI, hmacValidator: HmacValidator } = pkg;

const adyenConfig = new Config();
adyenConfig.apiKey = config.apiKey;
adyenConfig.merchantAccount = config.merchantAccount;

const client = new Client({ config: adyenConfig });
client.setEnvironment("TEST");

export const checkout = new CheckoutAPI(client);
export const hmacValidator = new HmacValidator();
