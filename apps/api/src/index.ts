import { createApp } from "./app.js";

const port = Number(process.env.PORT || 4000);
const app = createApp();
const server = app.listen(port, () => console.log(JSON.stringify({ level: "info", event: "server_started", port })));

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
