import express from "express";
import { hmacValidator } from "../services/adyen.js";
import config from "../config.js";
import { addWebhookEvent, listWebhooks } from "../store/memoryStore.js";

const router = express.Router();

router.get("/webhooks/recent", (req, res) => {
  res.json({ events: listWebhooks() });
});

router.post("/webhooks", (req, res) => {
  const notification = req.body;
  const rawItems = notification?.notificationItems ?? (notification?.notificationRequestItem ? [notification.notificationRequestItem] : []);

  rawItems.forEach(({ NotificationRequestItem }) => {
    if (!NotificationRequestItem) return;
    const item = NotificationRequestItem;

    const isValid = hmacValidator.validateHMAC(item, config.hmacKey);
    if (!isValid) {
      return;
    }

    addWebhookEvent(item);
  });

  res.send("[accepted]");
});

export default router;
