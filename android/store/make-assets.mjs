import sharp from "sharp";
import { readFileSync } from "node:fs";

const logo = readFileSync("D:/Auto-crm/public/brand-logo.png");
const size = 512;
const logoSize = Math.round(size * 0.72);
const iconLogo = await sharp(logo).resize(logoSize, logoSize, { fit: "contain" }).png().toBuffer();
await sharp({
  create: { width: size, height: size, channels: 3, background: "#FFFFFF" },
})
  .composite([{ input: iconLogo, gravity: "centre" }])
  .png()
  .toFile("D:/Auto-crm/android/store/icon-512.png");

const featureLogo = await sharp(logo).resize(280, 280, { fit: "contain" }).png().toBuffer();
const caption = Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<svg width="1024" height="500" xmlns="http://www.w3.org/2000/svg">
  <rect width="1024" height="500" fill="#FFF8F6"/>
  <text x="470" y="230" font-family="Arial, sans-serif" font-size="68" font-weight="700" fill="#1C1917">Import CRM</text>
  <text x="470" y="290" font-family="Arial, sans-serif" font-size="28" fill="#78716C">CRM для импорта автомобилей</text>
</svg>`);
await sharp(caption)
  .composite([{ input: featureLogo, left: 90, top: 110 }])
  .png()
  .toFile("D:/Auto-crm/android/store/feature-1024x500.png");
