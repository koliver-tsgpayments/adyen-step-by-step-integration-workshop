import express from "express";
import config from "../config.js";
import { getLogs } from "../store/memoryStore.js";

const router = express.Router();

router.get("/config", (req, res) => {
  res.json({
    clientKey: config.clientKey,
    merchantAccount: config.merchantAccount,
    publicUrl: config.publicUrl,
    defaultShopperReference: config.defaultShopperReference,
  });
});

router.get("/logs", (req, res) => {
  res.json({ logs: getLogs() });
});

export default router;
