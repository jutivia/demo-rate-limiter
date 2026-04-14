const express = require("express");
const redis = require("ioredis");
const { createMiddleware } = require("./middleware/rate-ilmiter");

const main = async () => {
  const app = express();
  const port = 3000;

  const client = new redis("redis://localhost:6379");
  client.on("ready", () => {
    console.log("Redis is connected");

    app.listen(port, () => {
      console.log(`Rate limiter app listening on port ${port}`);
    });
  });

  client.on("error", (err) => {
    console.log("Error connecting with redis", err);
    process.exit(1);
  });

  app.get("/api/resource", createMiddleware(client), (req, res) => {
    res.send("success");
  });
};



main();
