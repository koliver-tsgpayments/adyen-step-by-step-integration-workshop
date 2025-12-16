import express from "express";
import cors from "cors";
import morgan from "morgan";
import config from "./config.js";
import infoRouter from "./routes/info.js";
import paymentsRouter from "./routes/payments.js";
import webhookRouter from "./routes/webhooks.js";

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));

app.use("/api", infoRouter);
app.use("/api", paymentsRouter);
app.use("/api", webhookRouter);
app.use("/", webhookRouter); // allow POST /webhooks for legacy/demo tooling

app.get("/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: err.message, stack: err.stack });
});

app.listen(config.port, () => {
  console.log(`⚡️ Scripted demo API ready on http://localhost:${config.port}`);
});
