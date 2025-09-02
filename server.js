import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import twilio from "twilio";
import multer from "multer";
import fs from "fs";
import path from "path";

dotenv.config();

const app = express();
const port = 5000;

const ngrokUrl = process.env.NGROK_URL;

// CORS middleware
app.use(cors());

// Multer config for temporary uploads (10MB limit)
const upload = multer({
  dest: "uploads/",
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

// Serve uploads publicly (temporary)
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// WhatsApp route
app.post("/send-whatsapp", upload.single("file"), async (req, res) => {
  const { message, mobileNum, sender } = req.body;
  const file = req.file;

  console.log("Received:", sender, message, mobileNum, file?.filename);

  try {
    // Create media URL if file exists
    const mediaUrl = file
      ? [`${ngrokUrl}/uploads/${file.filename}`]
      : undefined;

    const result = await client.messages.create({
      from: "whatsapp:+14155238886", // Twilio sandbox number
      to: `whatsapp:${mobileNum}`,
      body: `You received a message from ${sender} (${mobileNum}):\n\n${message}`,
      ...(mediaUrl ? { mediaUrl } : {}),
    });

    // Delete the temporary file after sending
    if (file) {
      setTimeout(() => {
        fs.unlink(path.join(process.cwd(), "uploads", file.filename), (err) => {
          if (err) console.error("Error deleting temp file:", err);
          else console.log("Temp file deleted:", file.filename);
        });
      }, 10000); // Delay deletion to ensure Twilio has accessed it
    }

    console.log("Twilio response:", result);
    res.json({ success: true, sid: result.sid, status: result.status });
  } catch (error) {
    console.error("Error sending WhatsApp:", error);

    // Delete file even if sending fails
    if (file) {
      fs.unlink(path.join(process.cwd(), "uploads", file.filename), (err) => {
        if (err) console.error("Error deleting temp file:", err);
      });
    }

    res.status(500).json({ success: false, error: error.message });
  }
});

// Test echo route
app.post("/echo", (req, res) => {
  console.log("Echo endpoint hit, body:", req.body);
  res.json({ received: req.body });
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
