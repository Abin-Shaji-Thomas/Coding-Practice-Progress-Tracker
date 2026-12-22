// Main entry point of the backend.
// Sets up Express, CORS, JSON parsing, the database connection and all routes.
require("dotenv").config({ quiet: true });
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");

const app = express();

// Allow requests only from our frontend (CLIENT_URL)
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));
app.use("/api", require("./middleware/guard"));
app.use("/api", (req, res, next) => {
  if (Buffer.byteLength(process.env.JWT_SECRET || "") < 32)
    return res.status(503).json({ message: "Authentication is not configured" });
  next();
});

// Health check route, useful to see if the API is running
app.get("/", (req, res) => {
  res.json({ message: "Coding Practice Progress Tracker API is running" });
});

// Make sure the database is connected before any /api request
app.use("/api", async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error("Database connection failed");
    res.status(500).json({ message: "Could not connect to the database" });
  }
});

// Health check that also tests the database connection
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", database: "connected" });
});

// API routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/users", require("./routes/userRoutes"));
app.use("/api/records", require("./routes/recordRoutes"));
app.use("/api/stats", require("./routes/statsRoutes"));

// Unknown routes
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = [400, 413, 415].includes(err.status) ? err.status : 500;
  res.status(status).json({ message: status === 500 ? "Service error" : "Invalid request body" });
});

// Start the server only when this file is run directly (node server.js).
// On Vercel the app is imported instead, so we just export it.
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}

module.exports = app;
