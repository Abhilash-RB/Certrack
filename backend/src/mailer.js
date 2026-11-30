import nodemailer from "nodemailer";
import { randomBytes, createHash } from "node:crypto";
import { pool } from "./db.js";
export const hashToken = (value) =>
  createHash("sha256").update(value).digest("hex");
export const newToken = () => randomBytes(32).toString("hex");
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const mail = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
      connectionTimeout: 5000,
      socketTimeout: 10000,
    })
  : null;
export async function sendMail(to, title, body, link) {
  try {
    if (!mail) throw new Error("SMTP is not configured");
    const html =
      '<main style="background:#002b42;color:white;padding:32px"><h1 style="font-family:serif">CerTrack®</h1><h2>' +
      escape(title) +
      "</h2><p>" +
      escape(body) +
      "</p>" +
      (link
        ? '<a style="color:white" href="' +
          escape(link) +
          '">Continue to CerTrack</a>'
        : "") +
      "</main>";
    const result = await mail.sendMail({
      from: process.env.MAIL_FROM,
      to,
      subject: title,
      text: [body, link].filter(Boolean).join("\n"),
      html,
    });
    return result.accepted.length > 0;
  } catch (e) {
    console.warn("CerTrack mail delivery failed", e.code || "SMTP unavailable");
    return false;
  }
}
export async function accountMail(user, purpose) {
  const token = newToken(),
    reset = purpose === "reset";
  await pool.query(
    "INSERT INTO account_tokens VALUES($1,$2,$3,now()+$4::interval)",
    [hashToken(token), user.id, purpose, reset ? "30 minutes" : "24 hours"],
  );
  return sendMail(
    user.email,
    reset ? "Reset your password" : "Verify your email",
    reset
      ? "Use this link within 30 minutes to choose a new password."
      : "Confirm your address within 24 hours.",
    (process.env.FRONTEND_URL || "http://localhost:5173") +
      "/" +
      (reset ? "reset" : "verify-email") +
      "/" +
      token,
  );
}
