import { createServer, connect } from "node:net";

const proxies = [
  { port: 3000, target: "frontend", targetPort: 3000 },
  { port: 8000, target: "backend", targetPort: 8000 },
];

for (const proxy of proxies) {
  createServer((client) => {
    const connection = connect(proxy.targetPort, proxy.target);
    client.pipe(connection);
    connection.pipe(client);
    connection.on("error", () => client.destroy());
    client.on("error", () => connection.destroy());
  }).listen(proxy.port, "0.0.0.0");
}
